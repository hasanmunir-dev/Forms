import { z } from "zod";

/** Every event the platform records. Shared by the client tracker and the server validator. */
export const EVENT_NAMES = [
  // page level
  "page_viewed",
  "page_exited",
  "navigation_clicked",
  "external_link_clicked",
  // questionnaire level
  "questionnaire_started",
  "questionnaire_resumed",
  "questionnaire_completed",
  "questionnaire_abandoned",
  "section_viewed",
  // question level
  "question_viewed",
  "question_answered",
  "answer_changed",
  "question_skipped",
  "question_exited",
  // other interactions
  "button_clicked",
  "form_validation_failed",
  "review_screen_viewed",
  "consent_accepted",
  "visibility_changed",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** Events the SERVER records authoritatively; the client must not send these to the first-party endpoint. */
export const SERVER_RECORDED_EVENTS: ReadonlySet<EventName> = new Set([
  "questionnaire_started",
  "questionnaire_resumed",
  "questionnaire_completed",
  "consent_accepted",
]);

export const propValue = z.union([z.string().max(100), z.number(), z.boolean(), z.null()]);

export const eventInputSchema = z.object({
  event_id: z.uuid(),
  name: z.enum(EVENT_NAMES),
  /** Client epoch ms. Clamped by the server; the server's received_at is authoritative. */
  occurred_at: z.number().int(),
  path: z.string().max(200).optional(),
  question_key: z.string().regex(/^[a-z0-9_]+$/).max(60).optional(),
  section_key: z.string().regex(/^[a-z0-9_]+$/).max(60).optional(),
  props: z.record(z.string().regex(/^[a-z0-9_]{1,40}$/), propValue).optional(),
});
export type EventInput = z.infer<typeof eventInputSchema>;

export const eventBatchSchema = z.object({
  sessionId: z.uuid(),
  events: z.array(eventInputSchema).min(1).max(50),
});

/**
 * Property names that may be forwarded to GA4 / PostHog. Anything else is dropped.
 * Notably absent: any answer value, free text, or identifier beyond the pseudonym.
 */
export const THIRD_PARTY_PROP_ALLOWLIST: ReadonlySet<string> = new Set([
  "question_id",
  "section_id",
  "question_index",
  "total_questions",
  "step",
  "label",
  "destination",
  "reason",
  "active_ms",
  "elapsed_ms",
  "changes",
  "skipped",
  "completed",
  "error_count",
  "hidden",
  "path",
  "type",
]);

/** Deterministic UUID-shaped id so server-recorded events can be inserted idempotently. */
export async function deterministicEventId(seed: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  const h = createHash("sha256").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
