"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { clearDraft, loadDraft, saveDraft } from "@/lib/questionnaire/draft";
import { isAnswered, visibleQuestions } from "@/lib/questionnaire/logic";
import type { AnswerMap, AnswerValue, QuestionnaireConfig } from "@/lib/questionnaire/types";
import { identifyPseudonym } from "@/lib/tracking/third-party";
import { tracker } from "@/lib/tracking/tracker";
import { QuestionStep } from "./question-step";
import { ReviewScreen } from "./review-screen";

type Phase = "loading" | "error" | "question" | "review";
const TEXT_TYPES = new Set(["short_text", "long_text", "number"]);
/** Typing is one edit per burst, not one per keystroke. */
const BURST_MS = 800;

async function api<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export function QuestionnaireRunner({ config }: { config: QuestionnaireConfig }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [currentId, setCurrentId] = useState<string>(config.questions[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fromReview, setFromReview] = useState(false);
  const [email, setEmail] = useState<string>("");

  const answersRef = useRef(answers);
  const emailRef = useRef("");
  const changesRef = useRef<Record<string, number>>({});
  const bursts = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const warnedStorage = useRef(false);
  const lastSection = useRef<string | null>(null);

  const visible = useMemo(() => visibleQuestions(config, answers), [config, answers]);

  /* ───────── load: who is answering + the draft kept on this device ───────── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sessionId = await tracker.init();
      const qs = sessionId ? "?sessionId=" + sessionId : "";
      const res = await api<{ state: string; email?: string | null; pseudonym?: string }>("/api/response/current" + qs);
      if (cancelled) return;
      if (!res.ok) {
        setLoadError("We could not load the questionnaire. Please check your connection and try again.");
        setPhase("error");
        return;
      }
      if (res.data.state === "completed") return void router.replace("/thank-you");
      if (res.data.state !== "in_progress" || !res.data.email) return void router.replace("/");

      if (res.data.pseudonym) identifyPseudonym(res.data.pseudonym);
      emailRef.current = res.data.email;
      setEmail(res.data.email);
      const draft = loadDraft(config, res.data.email);
      const saved = draft?.answers ?? {};
      changesRef.current = draft?.changes ?? {};
      answersRef.current = saved;
      setAnswers(saved);
      const count = Object.keys(saved).length;
      if (count > 0) toast.success("Welcome back. Restored " + count + " saved " + (count === 1 ? "answer" : "answers") + " from this device.", { id: "draft-restored" });
      // Resume at the first visible question without a usable answer.
      const vis = visibleQuestions(config, saved);
      const firstOpen = vis.find((q) => q.required && !isAnswered(saved[q.id])) ?? vis.find((q) => !isAnswered(saved[q.id]));
      setCurrentId((firstOpen ?? vis[0]).id);
      setPhase("question");
    })();
    return () => {
      cancelled = true;
    };
  }, [config, router]);

  /* ───────── draft (this device only; nothing reaches the database until submit) ───────── */
  const persistDraft = useCallback(() => {
    const ok = saveDraft(emailRef.current, answersRef.current, changesRef.current);
    if (!ok && !warnedStorage.current) {
      warnedStorage.current = true;
      toast.warning("Your browser is blocking storage, so your progress cannot be kept if you close this tab. Please finish in one go.");
    }
  }, []);

  const handleValueChange = useCallback(
    (questionId: string, value: AnswerValue) => {
      const previous = answersRef.current[questionId];
      const next = { ...answersRef.current };
      if (isAnswered(value)) next[questionId] = value;
      else delete next[questionId];

      // Count an edit when an already-answered question changes (once per typing burst).
      const q = config.questions.find((x) => x.id === questionId)!;
      const inBurst = bursts.current.has(questionId);
      if (!inBurst && isAnswered(previous) && JSON.stringify(previous) !== JSON.stringify(value ?? null)) {
        changesRef.current = { ...changesRef.current, [questionId]: (changesRef.current[questionId] ?? 0) + 1 };
      }
      if (TEXT_TYPES.has(q.type)) {
        if (inBurst) clearTimeout(bursts.current.get(questionId));
        bursts.current.set(questionId, setTimeout(() => bursts.current.delete(questionId), BURST_MS));
      }

      answersRef.current = next;
      setAnswers(next);
      persistDraft();
    },
    [config.questions, persistDraft],
  );

  /* ───────── section tracking ───────── */
  const current = visible.find((q) => q.id === currentId) ?? visible[0];
  useEffect(() => {
    if (phase !== "question" || !current) return;
    if (lastSection.current !== current.sectionId) {
      lastSection.current = current.sectionId;
      tracker.track("section_viewed", { sectionKey: current.sectionId, props: { question_index: visible.indexOf(current) + 1, total_questions: visible.length } });
    }
  }, [phase, current, visible]);

  /* ───────── navigation ───────── */
  async function goNext(value: AnswerValue): Promise<boolean> {
    if (!current) return false;
    // The draft is already saved on every change; just make sure the latest value is in it.
    if (isAnswered(value)) answersRef.current = { ...answersRef.current, [current.id]: value };
    else delete answersRef.current[current.id];
    persistDraft();

    const before = visible.map((q) => q.id).join(",");
    const updated = { ...answersRef.current };
    if (isAnswered(value)) updated[current.id] = value;
    else delete updated[current.id];
    const after = visibleQuestions(config, updated);
    const afterIds = after.map((q) => q.id);

    if (fromReview && afterIds.join(",") === before) {
      setFromReview(false);
      setPhase("review");
      return true;
    }
    setFromReview(false);
    const pos = config.questions.findIndex((q) => q.id === current.id);
    const next = config.questions.slice(pos + 1).find((q) => afterIds.includes(q.id));
    if (next) setCurrentId(next.id);
    else setPhase("review");
    return true;
  }

  function goPrevious() {
    if (!current) return;
    const idx = visible.indexOf(current);
    if (idx > 0) setCurrentId(visible[idx - 1].id);
  }

  function editFromReview(questionId: string) {
    setFromReview(true);
    setCurrentId(questionId);
    setPhase("question");
  }

  async function submit() {
    setSubmitting(true);
    setIssues({});
    try {
      const res = await api<{ error?: { code?: string; message?: string; issues?: { questionId: string; message: string }[] } }>("/api/response/submit", {
        method: "POST",
        body: JSON.stringify({ sessionId: tracker.getSessionId() ?? undefined, answers: answersRef.current, changes: changesRef.current }),
      });
      if (res.ok) {
        tracker.track("questionnaire_completed", { props: { total_questions: visible.length } });
        await tracker.flush();
        clearDraft(emailRef.current);
        router.push("/thank-you");
        return;
      }
      const list = res.data.error?.issues;
      if (res.status === 422 && list?.length) {
        setIssues(Object.fromEntries(list.map((i) => [i.questionId, i.message])));
        toast.error("Some answers need attention before you can submit.");
      } else if (res.data.error?.code === "already_submitted") {
        clearDraft(emailRef.current);
        toast.info("This email has already submitted the questionnaire.");
        router.replace("/thank-you");
      } else if (res.status === 401) {
        toast.error("Your session expired. Please enter your email again; your answers are still saved on this device.");
        router.replace("/");
      } else {
        toast.error(res.data.error?.message ?? "We could not submit your answers. Please try again.");
      }
    } catch {
      toast.error("Network problem. Your answers are still saved on this device; please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ───────── render ───────── */
  if (phase === "loading") {
    return (
      <Card role="status" aria-live="polite">
        <CardContent className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
          <Loader2 className="animate-spin" /> Loading your questionnaire…
        </CardContent>
      </Card>
    );
  }
  if (phase === "error") {
    return (
      <Alert variant="destructive">
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          <p>{loadError}</p>
          <Button className="mt-3" variant="outline" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (phase === "review") {
    return (
      <div className="grid gap-3">
      <ReviewScreen
        sections={config.sections}
        questions={visible}
        answers={answers}
        submitting={submitting}
        issues={issues}
        onEdit={editFromReview}
        onBack={() => {
          setCurrentId(visible[visible.length - 1].id);
          setPhase("question");
        }}
        onSubmit={submit}
      />
      <DraftNote email={email} />
      </div>
    );
  }

  const index = visible.indexOf(current);
  const section = config.sections.find((s) => s.id === current.sectionId)!;
  return (
    <div className="grid gap-3">
      {section.description && (index === 0 || visible[index - 1].sectionId !== current.sectionId) ? (
        <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground">{section.description}</p>
      ) : null}
      <QuestionStep
        key={current.id}
        question={current}
        section={section}
        index={index}
        total={visible.length}
        initialValue={answers[current.id]}
        isFirst={index === 0}
        isLast={index === visible.length - 1}
        onValueChange={(v) => handleValueChange(current.id, v)}
        onNext={goNext}
        onPrevious={goPrevious}
      />
      <DraftNote email={email} />
    </div>
  );
}

function DraftNote({ email }: { email: string }) {
  return (
    <p className="text-center text-xs text-muted-foreground">
      Answering as <span className="font-medium text-foreground">{email}</span>. Unfinished answers are saved on this device only.
    </p>
  );
}
