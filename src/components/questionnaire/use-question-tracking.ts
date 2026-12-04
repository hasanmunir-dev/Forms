"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { QuestionTimer, type SegmentSnapshot } from "@/lib/tracking/question-timer";
import { tracker } from "@/lib/tracking/tracker";
import type { QuestionConfig } from "@/lib/questionnaire/types";

export type ExitReason = "next" | "previous" | "review" | "unmount" | "hidden" | "unload";

type Args = {
  question: QuestionConfig;
  index: number;
  total: number;
  /** Whether a saved answer already existed when the question opened (resume / back-navigation). */
  hadAnswer: boolean;
};

/**
 * Wires one on-screen question to the timer and tracker.
 *
 * Emitted per question: question_viewed, question_answered (first answer),
 * answer_changed, question_skipped, question_exited. Exits are emitted as
 * *segments* (on tab hide, navigation, unload) so a refresh or closed tab never
 * loses already-measured time; the server sums segments per question.
 */
export function useQuestionTracking({ question, index, total, hadAnswer }: Args) {
  const timer = useRef<QuestionTimer | null>(null);
  const exitReason = useRef<ExitReason>("unmount");
  const answeredNow = useRef(hadAnswer);
  const answeredThisView = useRef(false);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstPending = useRef(false);

  const emitExit = useEffectEvent((reason: ExitReason, snap: SegmentSnapshot) => {
    const completed = answeredNow.current;
    tracker.track("question_exited", {
      questionKey: question.id,
      sectionKey: question.sectionId,
      props: {
        reason,
        elapsed_ms: snap.elapsed_ms,
        active_ms: snap.active_ms,
        hidden_ms: snap.hidden_ms,
        first_interaction_ms: snap.first_interaction_ms,
        first_answer_ms: snap.first_answer_ms,
        changes: snap.changes,
        completed,
        skipped: !completed && !question.required && reason === "next",
      },
    });
  });

  const emitViewed = useEffectEvent((reason: "initial" | "resumed") => {
    tracker.track("question_viewed", {
      questionKey: question.id,
      sectionKey: question.sectionId,
      props: { reason, question_index: index + 1, total_questions: total, type: question.type },
    });
  });

  // Plain ref-held function: it is also called from a timeout started in an event handler,
  // which useEffectEvent does not allow.
  const commitChange = useRef<() => void>(() => {});
  useEffect(() => {
    commitChange.current = () => {
    if (burstTimer.current) clearTimeout(burstTimer.current);
    burstTimer.current = null;
    if (!burstPending.current) return;
    burstPending.current = false;
    timer.current?.answered(true);
    const snap = timer.current?.peek();
    tracker.track("answer_changed", { questionKey: question.id, sectionKey: question.sectionId, props: { changes: snap?.changes ?? 1 } });
    };
  }, [question.id, question.sectionId]);

  useEffect(() => {
    const t = new QuestionTimer();
    timer.current = t;
    emitViewed("initial");

    const interval = window.setInterval(() => t.tick(), 1000);
    const onActivity = () => t.activity();
    const activityEvents = ["pointermove", "pointerdown", "keydown", "touchstart", "scroll", "wheel"] as const;
    activityEvents.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const onVisibility = () => {
      if (document.hidden) {
        t.setVisible(false);
        emitExit("hidden", t.endSegment());
        tracker.track("visibility_changed", { questionKey: question.id, props: { hidden: true } });
        void tracker.flush({ beacon: true });
      } else {
        t.setVisible(true);
        tracker.track("visibility_changed", { questionKey: question.id, props: { hidden: false } });
        emitViewed("resumed");
      }
    };
    const onPageHide = () => {
      if (document.hidden) return; // already flushed by the visibility handler
      emitExit("unload", t.endSegment());
      void tracker.flush({ beacon: true });
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.clearInterval(interval);
      commitChange.current(); // count a typing burst that was still pending
      activityEvents.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      if (!document.hidden) {
        const reason = exitReason.current;
        if (reason === "next" && !answeredNow.current && !question.required) {
          tracker.track("question_skipped", { questionKey: question.id, sectionKey: question.sectionId });
        }
        emitExit(reason, t.endSegment());
      }
      timer.current = null;
    };
    // One effect instance per mounted question (the step is keyed by question id).
  }, [question.id, question.required, question.sectionId]);

  return {
    /** The participant touched this question's controls. */
    interact() {
      timer.current?.interaction();
    },
    /** A new value was committed. `nowAnswered` is false when the participant cleared the answer. */
    /**
     * @param typed true for free-text/number input: edits are grouped into one
     * "modification" per typing burst instead of one per keystroke.
     */
    valueChanged(nowAnswered: boolean, typed = false) {
      const wasAnswered = answeredNow.current;
      answeredNow.current = nowAnswered;
      if (!nowAnswered) return;
      const isChange = wasAnswered || answeredThisView.current;
      if (typed && isChange) {
        timer.current?.interaction();
        burstPending.current = true;
        if (burstTimer.current) clearTimeout(burstTimer.current);
        burstTimer.current = setTimeout(() => commitChange.current(), 800);
        return;
      }
      timer.current?.answered(isChange);
      const snap = timer.current?.peek();
      if (!wasAnswered && !answeredThisView.current) {
        tracker.track("question_answered", {
          questionKey: question.id,
          sectionKey: question.sectionId,
          props: { first_answer_ms: snap?.first_answer_ms ?? null },
        });
      } else {
        tracker.track("answer_changed", { questionKey: question.id, sectionKey: question.sectionId, props: { changes: snap?.changes ?? 1 } });
      }
      answeredThisView.current = true;
    },
    validationFailed(errorCount: number) {
      tracker.track("form_validation_failed", { questionKey: question.id, sectionKey: question.sectionId, props: { error_count: errorCount } });
    },
    setExitReason(reason: ExitReason) {
      exitReason.current = reason;
    },
  };
}
