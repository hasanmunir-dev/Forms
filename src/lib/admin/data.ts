import "server-only";
import { io } from "next/cache";
import { subDays } from "date-fns";
import type { RangeKey } from "./range";
import { hasAnswerFilters, hasResponseFilters, type AdminFilters } from "./filters";
import { selectResponseIds } from "@/lib/analytics/filter";
import { supabaseServer } from "@/lib/supabase/server";
import type { AnswerRow, EventRow, ResponseRow, SessionRow } from "@/lib/analytics/compute";
import type { AnswerValue } from "@/lib/questionnaire/types";

/**
 * All admin reads go through the signed-in admin's own Supabase client, so RLS
 * decides what is returned. Rows are paged because PostgREST caps responses at 1000.
 */
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

async function fetchAll<T>(build: (from: number, to: number) => Page<T>, pageSize = 1000, max = 50_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(`Database read failed: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

/**
 * Wall-clock helper kept out of components so render stays pure. `await io()` marks the read as
 * request-time, which Cache Components requires before any Date.now() in a Server Component.
 */
export async function nowMs(): Promise<number> {
  await io();
  return Date.now();
}

export { parseRange, RANGES, type RangeKey } from "./range";
const rangeStart = (r: RangeKey, now: number) => (r === "all" ? null : subDays(new Date(now), r === "7d" ? 7 : r === "30d" ? 30 : 90).toISOString());

export type Settings = { retention_days: number; abandon_after_minutes: number; collection_open: boolean };

export async function loadSettings(): Promise<Settings> {
  const sb = await supabaseServer();
  const { data } = await sb.from("app_settings").select("key, value");
  const m = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    retention_days: Number(m.retention_days ?? 730),
    abandon_after_minutes: Number(m.abandon_after_minutes ?? 30),
    collection_open: m.collection_open !== false,
  };
}

export type Dataset = {
  responses: ResponseRow[];
  sessions: SessionRow[];
  events: EventRow[];
  answers: AnswerRow[];
  settings: Settings;
  now: number;
  range: RangeKey;
};

const RESPONSE_COLS = "id, participant_id, status, started_at, completed_at, last_activity_at, elapsed_ms, active_ms, device_category, browser, os, referrer_source";
const EVENT_COLS = "name, session_id, response_id, question_key, section_key, props, received_at, path";

type LoadOpts = { events?: boolean; answers?: boolean };

export async function loadDataset(range: RangeKey, opts: LoadOpts = {}): Promise<Dataset> {
  const withEvents = opts.events !== false;
  const withAnswers = opts.answers !== false;
  const sb = await supabaseServer();
  const now = await nowMs();
  const since = rangeStart(range, now);
  const settings = await loadSettings();

  const [responses, sessions, events, allAnswers] = await Promise.all([
    fetchAll<ResponseRow>((f, t) => {
      let q = sb.from("questionnaire_responses").select(RESPONSE_COLS).order("started_at", { ascending: false });
      if (since) q = q.gte("started_at", since);
      return q.range(f, t) as unknown as Page<ResponseRow>;
    }),
    fetchAll<SessionRow>((f, t) => {
      let q = sb.from("questionnaire_sessions").select("id, response_id, started_at, device_category, browser, referrer_source").order("started_at", { ascending: false });
      if (since) q = q.gte("started_at", since);
      return q.range(f, t) as unknown as Page<SessionRow>;
    }),
    !withEvents ? Promise.resolve([] as EventRow[]) : fetchAll<EventRow>((f, t) => {
      let q = sb
        .from("analytics_events")
        .select(EVENT_COLS)
        .in("name", ["question_viewed", "question_exited", "question_answered", "section_viewed", "review_screen_viewed", "page_viewed", "consent_accepted", "question_skipped"])
        .order("id", { ascending: true });
      if (since) q = q.gte("received_at", since);
      return q.range(f, t) as unknown as Page<EventRow>;
    }, 1000, 200_000),
    withAnswers ? loadAnswerRows() : Promise.resolve([] as AnswerRow[]),
  ]);

  const ids = new Set(responses.map((r) => r.id));
  const answers = allAnswers.filter((a) => ids.has(a.response_id));
  return { responses, sessions, events: events.filter((e) => !e.response_id || ids.has(e.response_id) || !since), answers, settings, now, range };
}

type RawAnswer = { response_id: string; value: AnswerValue; skipped: boolean; change_count: number; questions: { key: string } | { key: string }[] | null };

export async function loadAnswerRows(responseId?: string): Promise<AnswerRow[]> {
  const sb = await supabaseServer();
  const rows = await fetchAll<RawAnswer>(
    (f, t) => {
      let q = sb.from("question_answers").select("response_id, value, skipped, change_count, questions(key)").order("id");
      if (responseId) q = q.eq("response_id", responseId);
      return q.range(f, t) as unknown as Page<RawAnswer>;
    },
    1000,
    200_000,
  );
  return rows.flatMap((r) => {
    const key = Array.isArray(r.questions) ? r.questions[0]?.key : r.questions?.key;
    return key ? [{ response_id: r.response_id, key, value: r.value, skipped: r.skipped, change_count: r.change_count }] : [];
  });
}

export async function loadResponseDetail(id: string) {
  const sb = await supabaseServer();
  const { data: response } = await sb.from("questionnaire_responses").select(`${RESPONSE_COLS}, consent_version, consented_at, third_party_analytics, questionnaire_id`).eq("id", id).maybeSingle();
  if (!response) return null;
  const [answers, events] = await Promise.all([
    loadAnswerRows(id),
    fetchAll<EventRow & { id: number }>((f, t) => sb.from("analytics_events").select(`id, ${EVENT_COLS}, props`).eq("response_id", id).order("id").range(f, t) as unknown as Page<EventRow & { id: number }>),
  ]);
  const { data: person } = await sb.from("participants").select("full_name, email").eq("id", response.participant_id).maybeSingle();
  const { data: version } = await sb.from("questionnaires").select("version").eq("id", response.questionnaire_id).maybeSingle();
  return { response: response as ResponseRow & { consent_version: string; consented_at: string; third_party_analytics: boolean }, answers, events, version: version?.version as number | undefined, contact: { name: person?.full_name ?? null, email: person?.email ?? null } as Contact };
}

/**
 * Loads the dataset and narrows it to the responses matching the admin filters. When any
 * response-level filter is active, visitor-only sessions and events are excluded too, so
 * every chart describes exactly the filtered group.
 */
export async function loadFiltered(f: AdminFilters, opts: LoadOpts = {}): Promise<Dataset & { contacts: Map<string, Contact>; filtered: boolean; facets: Facets }> {
  const [ds, contacts] = await Promise.all([loadDataset(f.range, { ...opts, answers: opts.answers ?? true }), loadContacts()]);
  const filtered = hasResponseFilters(f);
  const uniq = (pick: (r: ResponseRow) => string | null) => [...new Set(ds.responses.map((r) => pick(r) ?? "unknown"))].sort();
  const facets: Facets = { devices: uniq((r) => r.device_category), browsers: uniq((r) => r.browser), os: uniq((r) => r.os), sources: uniq((r) => r.referrer_source) };
  if (!filtered) return { ...ds, contacts, filtered, facets };
  // Answer filters need answers; if the caller skipped them, the filter cannot match anything sensible.
  if (hasAnswerFilters(f) && opts.answers === false) throw new Error("Answer filters require answers to be loaded.");
  const ids = selectResponseIds(ds.responses, ds.answers, contacts, f, ds.now, ds.settings.abandon_after_minutes * 60_000);
  return {
    ...ds,
    contacts,
    filtered,
    facets,
    responses: ds.responses.filter((r) => ids.has(r.id)),
    answers: ds.answers.filter((a) => ids.has(a.response_id)),
    sessions: ds.sessions.filter((s) => s.response_id !== null && ids.has(s.response_id)),
    events: ds.events.filter((e) => e.response_id !== null && ids.has(e.response_id)),
  };
}

export type ParticipantRow = { id: string; full_name: string | null; email: string | null; created_at: string; last_seen_at: string; responses: number; completed: number; sessions: number };
export type Facets = { devices: string[]; browsers: string[]; os: string[]; sources: string[] };
export type Contact = { name: string | null; email: string | null };

/** participant id -> name/email. Admin-only (RLS); used by the response table and CSV export. */
export async function loadContacts(): Promise<Map<string, Contact>> {
  const sb = await supabaseServer();
  const rows = await fetchAll<{ id: string; full_name: string | null; email: string | null }>(
    (f, t) => sb.from("participants").select("id, full_name, email").order("id").range(f, t) as unknown as Page<{ id: string; full_name: string | null; email: string | null }>,
  );
  return new Map(rows.map((r) => [r.id, { name: r.full_name, email: r.email }]));
}

export async function loadParticipants(): Promise<ParticipantRow[]> {
  const sb = await supabaseServer();
  const [participants, responses, sessions] = await Promise.all([
    fetchAll<{ id: string; full_name: string | null; email: string | null; created_at: string; last_seen_at: string }>((f, t) => sb.from("participants").select("id, full_name, email, created_at, last_seen_at").order("created_at", { ascending: false }).range(f, t) as unknown as Page<{ id: string; full_name: string | null; email: string | null; created_at: string; last_seen_at: string }>),
    fetchAll<{ participant_id: string; status: string }>((f, t) => sb.from("questionnaire_responses").select("participant_id, status").order("id").range(f, t) as unknown as Page<{ participant_id: string; status: string }>),
    fetchAll<{ participant_id: string | null }>((f, t) => sb.from("questionnaire_sessions").select("participant_id").not("participant_id", "is", null).order("id").range(f, t) as unknown as Page<{ participant_id: string | null }>),
  ]);
  return participants.map((p) => ({
    ...p,
    responses: responses.filter((r) => r.participant_id === p.id).length,
    completed: responses.filter((r) => r.participant_id === p.id && r.status === "completed").length,
    sessions: sessions.filter((s) => s.participant_id === p.id).length,
  }));
}
