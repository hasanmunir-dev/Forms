import { z } from "zod";
import { isAnswered, normaliseAnswer, pruneHiddenAnswers, questionnaire, validateAnswers, visibleQuestions } from "@/lib/questionnaire";
import type { AnswerMap } from "@/lib/questionnaire";
import { ApiError, readJson, withErrorHandling } from "@/lib/server/errors";
import { recordServerEvent } from "@/lib/server/events";
import { rateLimit } from "@/lib/server/rate-limit";
import { getCurrentResponse } from "@/lib/server/response-service";
import { supabaseAdmin } from "@/lib/supabase/admin";

const bodySchema = z.object({
  sessionId: z.uuid().optional(),
  answers: z.record(z.string().regex(/^[a-z0-9_]+$/).max(60), z.union([z.string().max(5000), z.number(), z.array(z.string().max(100)).max(40), z.null()])),
  /** Per-question count of edits after the first answer (counted in the browser draft). */
  changes: z.record(z.string().max(60), z.number().int().min(0).max(500)).optional(),
});

/**
 * The ONLY place answers reach the database. The browser keeps the draft; on submit
 * the server validates the complete set with the same rules the form uses, drops
 * answers hidden by skip logic, and stores everything in one go. Durations come from
 * the server clock. A response that is already completed is never overwritten, which
 * is what makes "one submission per email" hold.
 */
export const POST = withErrorHandling(async (req) => {
  rateLimit(req, "submit", 10, 60_000);
  const { sessionId, answers: sent, changes = {} } = await readJson(req, bodySchema, 256_000);
  const cur = await getCurrentResponse();
  if (!cur) throw new ApiError(401, "No active questionnaire. Please start from the beginning.", "no_response");
  if (cur.status === "completed") throw new ApiError(409, "This email address has already submitted the questionnaire.", "already_submitted");

  const known = new Set(questionnaire.questions.map((q) => q.id));
  const cleaned: AnswerMap = {};
  for (const [k, v] of Object.entries(sent)) if (known.has(k)) cleaned[k] = normaliseAnswer(v);
  const answers = pruneHiddenAnswers(questionnaire, cleaned);
  const issues = validateAnswers(questionnaire, answers);
  if (issues.length) {
    return Response.json({ error: { code: "incomplete", message: "Some answers need attention.", issues } }, { status: 422 });
  }

  const db = supabaseAdmin();
  const visible = visibleQuestions(questionnaire, answers);
  const now = new Date().toISOString();

  const rows = visible.map((q) => {
    const answered = isAnswered(answers[q.id]);
    return {
      response_id: cur.responseId,
      question_id: cur.synced.questionIds[q.id],
      value: answered ? answers[q.id] : null,
      skipped: !answered,
      first_answered_at: answered ? now : null,
      answered_at: answered ? now : null,
      change_count: answered ? Math.min(changes[q.id] ?? 0, 500) : 0,
    };
  });
  if (rows.some((r) => !r.question_id)) throw new ApiError(400, "Unknown question.", "unknown_question");
  const saved = await db.from("question_answers").upsert(rows, { onConflict: "response_id,question_id" });
  if (saved.error) throw saved.error;

  // Durations: elapsed from the server clock; active from validated segment events.
  const completedAt = new Date();
  const elapsedMs = Math.max(0, completedAt.getTime() - new Date(cur.startedAt).getTime());
  const seg = await db.from("analytics_events").select("props").eq("response_id", cur.responseId).eq("name", "question_exited").limit(5000);
  if (seg.error) throw seg.error;
  const activeRaw = seg.data.reduce((sum, e) => sum + (typeof e.props?.active_ms === "number" ? e.props.active_ms : 0), 0);
  const activeMs = Math.min(activeRaw, elapsedMs);

  const upd = await db
    .from("questionnaire_responses")
    .update({ status: "completed", completed_at: completedAt.toISOString(), last_activity_at: completedAt.toISOString(), elapsed_ms: elapsedMs, active_ms: activeMs })
    .eq("id", cur.responseId)
    .eq("status", "in_progress") // guards against double-submit
    .select("id");
  if (upd.error) throw upd.error;
  if (!upd.data?.length) throw new ApiError(409, "This email address has already submitted the questionnaire.", "already_submitted");

  await recordServerEvent(sessionId ? { id: sessionId, response_id: cur.responseId } : null, cur.responseId, "questionnaire_completed", cur.responseId, {
    props: { elapsed_ms: Math.min(elapsedMs, 2 ** 31), active_ms: activeMs },
  });
  return Response.json({ completed: true });
});
