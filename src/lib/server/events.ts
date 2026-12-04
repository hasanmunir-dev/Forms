import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { deterministicEventId, type EventInput, type EventName } from "@/lib/tracking/events";

const FORBIDDEN_PROP_KEYS = new Set(["value", "answer", "answers", "text", "email", "name"]);
const MAX_PAST_MS = 60 * 60 * 1000; // an event older than 1h is clamped to receipt time
const MAX_FUTURE_MS = 10 * 1000;
const MAX_SEGMENT_MS = 30 * 60 * 1000; // no single question view can be credited with >30 min

export type SessionRef = { id: string; response_id: string | null };

function cleanProps(props: EventInput["props"]): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(props ?? {})) {
    if (FORBIDDEN_PROP_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

/** Server-side plausibility rules for timing props: clamp, never trust. */
function clampTiming(props: Record<string, string | number | boolean | null>) {
  for (const k of ["active_ms", "elapsed_ms", "hidden_ms", "first_interaction_ms", "first_answer_ms"]) {
    const v = props[k];
    if (typeof v === "number") props[k] = Math.max(0, Math.min(Math.round(v), MAX_SEGMENT_MS));
  }
  if (typeof props.active_ms === "number" && typeof props.elapsed_ms === "number" && props.active_ms > props.elapsed_ms) {
    props.active_ms = props.elapsed_ms; // active time can never exceed wall-clock time
  }
}

export async function insertEvents(session: SessionRef, events: EventInput[], receivedAt = new Date()): Promise<number> {
  if (!events.length) return 0;
  const now = receivedAt.getTime();
  const rows = events.map((e) => {
    const props = cleanProps(e.props);
    clampTiming(props);
    const t = e.occurred_at;
    const occurred = t < now - MAX_PAST_MS || t > now + MAX_FUTURE_MS ? now : t;
    return {
      event_id: e.event_id,
      session_id: session.id,
      response_id: session.response_id,
      name: e.name,
      occurred_at: new Date(occurred).toISOString(),
      received_at: receivedAt.toISOString(),
      path: e.path ?? null,
      question_key: e.question_key ?? null,
      section_key: e.section_key ?? null,
      props,
    };
  });
  const db = supabaseAdmin();
  // ignoreDuplicates => a retried batch or duplicate event_id is a no-op.
  const { error } = await db.from("analytics_events").upsert(rows, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) throw error;
  return rows.length;
}

/** Records an authoritative server-side event once (idempotent per seed). */
export async function recordServerEvent(
  session: SessionRef | null,
  responseId: string | null,
  name: EventName,
  seed: string,
  extra: { section_key?: string; props?: Record<string, string | number | boolean | null> } = {},
) {
  const db = supabaseAdmin();
  const { error } = await db.from("analytics_events").upsert(
    {
      event_id: await deterministicEventId(`${name}:${seed}`),
      session_id: session?.id ?? null,
      response_id: responseId,
      name,
      occurred_at: new Date().toISOString(),
      section_key: extra.section_key ?? null,
      props: extra.props ?? {},
    },
    { onConflict: "event_id", ignoreDuplicates: true },
  );
  if (error) throw error;
}
