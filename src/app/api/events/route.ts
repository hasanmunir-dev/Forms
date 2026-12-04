import { eventBatchSchema } from "@/lib/tracking/events";
import { SERVER_RECORDED_EVENTS } from "@/lib/tracking/events";
import { ApiError, readJson, withErrorHandling } from "@/lib/server/errors";
import { insertEvents } from "@/lib/server/events";
import { rateLimit } from "@/lib/server/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Batched first-party event ingestion. Idempotent: duplicate event_ids are ignored. */
export const POST = withErrorHandling(async (req) => {
  rateLimit(req, "events", 120, 60_000);
  const { sessionId, events } = await readJson(req, eventBatchSchema, 128_000);
  const db = supabaseAdmin();

  const session = await db.from("questionnaire_sessions").select("id, response_id").eq("id", sessionId).maybeSingle();
  if (session.error) throw session.error;
  if (!session.data) throw new ApiError(404, "Unknown session.", "unknown_session");

  // The server records start/resume/complete/consent itself; ignore client copies.
  const accepted = events.filter((e) => !SERVER_RECORDED_EVENTS.has(e.name));
  const n = await insertEvents(session.data, accepted);

  const now = new Date().toISOString();
  await db.from("questionnaire_sessions").update({ last_seen_at: now }).eq("id", sessionId);
  return Response.json({ accepted: n });
});
