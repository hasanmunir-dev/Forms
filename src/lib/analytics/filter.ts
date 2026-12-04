/** Pure response filtering (no I/O) so it is unit-testable. */
import type { AdminFilters } from "../admin/filters";
import { effectiveStatus, type AnswerRow, type ResponseRow } from "./compute";

export type ContactLike = { name: string | null; email: string | null };

const matchesAnswer = (value: AnswerRow["value"] | undefined, accepted: string[]) => {
  if (value === undefined || value === null) return false;
  const vals = Array.isArray(value) ? value : [String(value)];
  return vals.some((v) => accepted.includes(v));
};

export function selectResponseIds(
  responses: ResponseRow[],
  answers: AnswerRow[],
  contacts: Map<string, ContactLike>,
  f: AdminFilters,
  now: number,
  abandonMs: number,
): Set<string> {
  // Only build the answer index when answer filters are present.
  const wanted = Object.keys(f.answers);
  const byResponse = new Map<string, Map<string, AnswerRow["value"]>>();
  if (wanted.length) {
    const keys = new Set(wanted);
    for (const a of answers) {
      if (!keys.has(a.key) || a.skipped) continue;
      (byResponse.get(a.response_id) ?? byResponse.set(a.response_id, new Map()).get(a.response_id)!).set(a.key, a.value);
    }
  }
  const q = f.q.toLowerCase();
  const from = f.from ? Date.parse(`${f.from}T00:00:00.000Z`) : null;
  const to = f.to ? Date.parse(`${f.to}T23:59:59.999Z`) : null;
  const ids = new Set<string>();

  for (const r of responses) {
    const started = Date.parse(r.started_at);
    if (from !== null && started < from) continue;
    if (to !== null && started > to) continue;
    if (f.status !== "all" && effectiveStatus(r, now, abandonMs) !== f.status) continue;
    if (f.device && (r.device_category ?? "unknown") !== f.device) continue;
    if (f.browser && (r.browser ?? "unknown") !== f.browser) continue;
    if (f.os && (r.os ?? "unknown") !== f.os) continue;
    if (f.source && (r.referrer_source ?? "unknown") !== f.source) continue;
    if (f.minMinutes !== null || f.maxMinutes !== null) {
      if (r.status !== "completed" || r.elapsed_ms === null) continue;
      const minutes = r.elapsed_ms / 60_000;
      if (f.minMinutes !== null && minutes < f.minMinutes) continue;
      if (f.maxMinutes !== null && minutes > f.maxMinutes) continue;
    }
    if (q) {
      const c = contacts.get(r.participant_id);
      const hay = `${c?.name ?? ""}\n${c?.email ?? ""}\n${r.id}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    if (wanted.length) {
      const mine = byResponse.get(r.id);
      if (!mine || !wanted.every((id) => matchesAnswer(mine.get(id), f.answers[id]))) continue;
    }
    ids.add(r.id);
  }
  return ids;
}
