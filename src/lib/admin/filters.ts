/**
 * Dashboard filters. They live in the URL (shareable, back-button friendly) and are
 * applied on the SERVER, so the browser never receives rows it is not showing.
 * No server-only imports: the filter bar (client) shares these types.
 */
import { questionnaire } from "@/config/questionnaire";
import { parseRange, type RangeKey } from "./range";

export type StatusFilter = "all" | "completed" | "in_progress" | "abandoned";
export type AdminFilters = {
  range: RangeKey;
  /** Custom dates, yyyy-MM-dd (UTC). Combine with, or instead of, the preset range. */
  from: string;
  to: string;
  /** Free text: matches name, email or response id. */
  q: string;
  status: StatusFilter;
  device: string;
  browser: string;
  os: string;
  source: string;
  /** Completion time bounds in minutes (completed responses only). */
  minMinutes: number | null;
  maxMinutes: number | null;
  /** questionId -> accepted option values (OR within a question, AND across questions). */
  answers: Record<string, string[]>;
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const num = (v: string) => (v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Number(v), 10_000) : null);
const token = (v: string) => v.slice(0, 60);

export const ANSWER_PREFIX = "a_";

export function parseFilters(sp: SP): AdminFilters {
  const status = one(sp.status);
  const answers: Record<string, string[]> = {};
  const known = new Set(questionnaire.questions.map((q) => q.id));
  for (const [key, raw] of Object.entries(sp)) {
    if (!key.startsWith(ANSWER_PREFIX)) continue;
    const id = key.slice(ANSWER_PREFIX.length);
    if (!known.has(id)) continue;
    const values = one(raw).split(",").map((v) => token(v.trim())).filter(Boolean).slice(0, 30);
    if (values.length) answers[id] = values;
  }
  return {
    range: parseRange(sp.range),
    from: date(one(sp.from)),
    to: date(one(sp.to)),
    q: one(sp.q).trim().slice(0, 100),
    status: status === "completed" || status === "in_progress" || status === "abandoned" ? status : "all",
    device: token(one(sp.device)),
    browser: token(one(sp.browser)),
    os: token(one(sp.os)),
    source: token(one(sp.source)),
    minMinutes: num(one(sp.min)),
    maxMinutes: num(one(sp.max)),
    answers,
  };
}

/** Filters -> URL params (defaults omitted). `extra` carries page-level params such as bucket or chart pickers. */
export function filtersToParams(f: AdminFilters, extra: Record<string, string> = {}): URLSearchParams {
  const p = new URLSearchParams();
  if (f.range !== "all") p.set("range", f.range);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.q) p.set("q", f.q);
  if (f.status !== "all") p.set("status", f.status);
  for (const k of ["device", "browser", "os", "source"] as const) if (f[k]) p.set(k, f[k]);
  if (f.minMinutes !== null) p.set("min", String(f.minMinutes));
  if (f.maxMinutes !== null) p.set("max", String(f.maxMinutes));
  for (const [id, values] of Object.entries(f.answers)) if (values.length) p.set(ANSWER_PREFIX + id, values.join(","));
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  return p;
}

export const hasAnswerFilters = (f: AdminFilters) => Object.keys(f.answers).length > 0;

/** Anything narrower than "all responses in the date preset". */
export function activeFilterCount(f: AdminFilters): number {
  return (
    (f.from ? 1 : 0) + (f.to ? 1 : 0) + (f.q ? 1 : 0) + (f.status !== "all" ? 1 : 0) +
    (["device", "browser", "os", "source"] as const).filter((k) => f[k]).length +
    (f.minMinutes !== null ? 1 : 0) + (f.maxMinutes !== null ? 1 : 0) + Object.keys(f.answers).length
  );
}

/** True when the filters constrain individual responses (so visitor-only sessions/events are excluded). */
export const hasResponseFilters = (f: AdminFilters) => activeFilterCount(f) > 0;
