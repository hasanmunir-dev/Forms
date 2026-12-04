/**
 * Pure analytics calculations over rows loaded from the database. No I/O, no
 * React, no `server-only`, so it is unit-testable. Every dashboard number comes
 * from these functions; nothing is hard-coded or mocked.
 */
import { addDays, addMonths, addWeeks, format, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import type { AnswerValue, QuestionConfig, QuestionnaireConfig } from "../questionnaire/types";

export type ResponseRow = {
  id: string;
  participant_id: string;
  status: "in_progress" | "completed";
  started_at: string;
  completed_at: string | null;
  last_activity_at: string;
  elapsed_ms: number | null;
  active_ms: number | null;
  device_category: string | null;
  browser: string | null;
  os: string | null;
  referrer_source: string | null;
};
export type SessionRow = {
  id: string;
  response_id: string | null;
  started_at: string;
  device_category: string | null;
  browser: string | null;
  referrer_source: string | null;
};
export type EventRow = {
  name: string;
  session_id: string | null;
  response_id: string | null;
  question_key: string | null;
  section_key: string | null;
  props: Record<string, unknown> | null;
  received_at: string;
  path: string | null;
};
export type AnswerRow = {
  response_id: string;
  key: string;
  value: AnswerValue;
  skipped: boolean;
  change_count: number;
};

export type Status = "completed" | "in_progress" | "abandoned";

/** A response that has not completed and has been idle longer than the threshold is "abandoned". */
export function effectiveStatus(r: ResponseRow, nowMs: number, abandonAfterMs: number): Status {
  if (r.status === "completed") return "completed";
  return nowMs - new Date(r.last_activity_at).getTime() > abandonAfterMs ? "abandoned" : "in_progress";
}

/* ───────────── small statistics helpers ───────────── */

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Sample standard deviation (n-1), the convention for survey reporting. */
export function stdev(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

const pct = (n: number, d: number) => (d ? (n / d) * 100 : 0);

/* ───────────── KPIs ───────────── */

export type Kpis = {
  participants: number;
  starts: number;
  completed: number;
  incomplete: number;
  abandoned: number;
  completionRate: number;
  abandonmentRate: number;
  avgCompletionMs: number | null;
  medianCompletionMs: number | null;
  avgActiveMs: number | null;
  avgQuestionMs: number | null;
  visitors: number;
};

export function computeKpis(
  responses: ResponseRow[],
  sessions: SessionRow[],
  timings: QuestionTimings,
  nowMs: number,
  abandonAfterMs: number,
): Kpis {
  const completed = responses.filter((r) => r.status === "completed");
  const abandoned = responses.filter((r) => effectiveStatus(r, nowMs, abandonAfterMs) === "abandoned");
  const durations = completed.map((r) => r.elapsed_ms).filter((x): x is number => x !== null);
  const actives = completed.map((r) => r.active_ms).filter((x): x is number => x !== null);
  const allQuestionTimes = [...timings.values()].flatMap((byResp) => [...byResp.values()].map((t) => t.active_ms));
  return {
    participants: new Set(responses.map((r) => r.participant_id)).size,
    starts: responses.length,
    completed: completed.length,
    incomplete: responses.length - completed.length,
    abandoned: abandoned.length,
    completionRate: pct(completed.length, responses.length),
    abandonmentRate: pct(abandoned.length, responses.length),
    avgCompletionMs: mean(durations),
    medianCompletionMs: median(durations),
    avgActiveMs: mean(actives),
    avgQuestionMs: mean(allQuestionTimes),
    visitors: sessions.length,
  };
}

/* ───────────── time series & distributions ───────────── */

export type Bucket = "day" | "week" | "month";
export type SeriesPoint = { date: string; label: string; starts: number; completions: number; newParticipants: number; cumulativeParticipants: number; sessions: number };

const bucketStart = (d: Date, b: Bucket) => (b === "day" ? startOfDay(d) : b === "week" ? startOfWeek(d, { weekStartsOn: 1 }) : startOfMonth(d));
const bucketNext = (d: Date, b: Bucket) => (b === "day" ? addDays(d, 1) : b === "week" ? addWeeks(d, 1) : addMonths(d, 1));
const bucketKey = (d: Date) => format(d, "yyyy-MM-dd");
const bucketLabel = (d: Date, b: Bucket) => (b === "month" ? format(d, "MMM yyyy") : format(d, "d MMM"));

export function timeSeries(responses: ResponseRow[], sessions: SessionRow[], bucket: Bucket): SeriesPoint[] {
  const times = [...responses.map((r) => r.started_at), ...sessions.map((s) => s.started_at)].map((t) => new Date(t).getTime());
  if (!times.length) return [];
  const first = bucketStart(new Date(Math.min(...times)), bucket);
  const last = bucketStart(new Date(Math.max(...times)), bucket);

  const map = new Map<string, SeriesPoint>();
  for (let d = first; d <= last; d = bucketNext(d, bucket)) {
    map.set(bucketKey(d), { date: bucketKey(d), label: bucketLabel(d, bucket), starts: 0, completions: 0, newParticipants: 0, cumulativeParticipants: 0, sessions: 0 });
  }
  const at = (iso: string) => map.get(bucketKey(bucketStart(new Date(iso), bucket)));

  const firstSeen = new Map<string, string>();
  for (const r of responses) {
    const cur = firstSeen.get(r.participant_id);
    if (!cur || r.started_at < cur) firstSeen.set(r.participant_id, r.started_at);
    const p = at(r.started_at);
    if (p) p.starts += 1;
    if (r.completed_at) {
      const c = at(r.completed_at);
      if (c) c.completions += 1;
    }
  }
  for (const iso of firstSeen.values()) {
    const p = at(iso);
    if (p) p.newParticipants += 1;
  }
  for (const s of sessions) {
    const p = at(s.started_at);
    if (p) p.sessions += 1;
  }
  let running = 0;
  return [...map.values()].map((p) => ({ ...p, cumulativeParticipants: (running += p.newParticipants) }));
}

export type Slice = { name: string; value: number; percent: number };

export function distribution<T>(rows: T[], pick: (r: T) => string | null | undefined, fallback = "Unknown"): Slice[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = pick(r) || fallback;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const total = rows.length;
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value, percent: pct(value, total) }))
    .sort((a, b) => b.value - a.value);
}

export function statusDistribution(responses: ResponseRow[], nowMs: number, abandonAfterMs: number): Slice[] {
  const labels: Record<Status, string> = { completed: "Completed", in_progress: "In progress", abandoned: "Abandoned" };
  return distribution(responses, (r) => labels[effectiveStatus(r, nowMs, abandonAfterMs)]);
}

/* ───────────── question timings (from question_exited segments) ───────────── */

export type Timing = { active_ms: number; elapsed_ms: number; views: number };
/** question key → response id → summed timing across all of that response's segments. */
export type QuestionTimings = Map<string, Map<string, Timing>>;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function questionTimings(events: EventRow[]): QuestionTimings {
  const out: QuestionTimings = new Map();
  const get = (q: string, r: string) => {
    let byResp = out.get(q);
    if (!byResp) out.set(q, (byResp = new Map()));
    let t = byResp.get(r);
    if (!t) byResp.set(r, (t = { active_ms: 0, elapsed_ms: 0, views: 0 }));
    return t;
  };
  for (const e of events) {
    if (!e.question_key || !e.response_id) continue;
    if (e.name === "question_exited") {
      const t = get(e.question_key, e.response_id);
      t.active_ms += num(e.props?.active_ms);
      t.elapsed_ms += num(e.props?.elapsed_ms);
    } else if (e.name === "question_viewed" && e.props?.reason !== "resumed") {
      get(e.question_key, e.response_id).views += 1;
    }
  }
  return out;
}

/* ───────────── per-question statistics ───────────── */

export type OptionCount = { value: string; label: string; count: number; percent: number };
export type QuestionStat = {
  question: QuestionConfig;
  position: number;
  /** completed responses that answered this question */
  answered: number;
  /** completed responses that were shown this question */
  shown: number;
  skipped: number;
  modifications: number;
  options: OptionCount[];
  numeric: { mean: number | null; median: number | null; sd: number | null; min: number | null; max: number | null; agreePercent: number | null } | null;
  avgTimeMs: number | null;
  medianTimeMs: number | null;
  timedResponses: number;
};

export function questionStats(config: QuestionnaireConfig, answers: AnswerRow[], timings: QuestionTimings, completedIds: Set<string>): QuestionStat[] {
  const byQuestion = new Map<string, AnswerRow[]>();
  for (const a of answers) {
    if (!completedIds.has(a.response_id)) continue;
    const list = byQuestion.get(a.key) ?? [];
    list.push(a);
    byQuestion.set(a.key, list);
  }

  return config.questions.map((q, position) => {
    const rows = byQuestion.get(q.id) ?? [];
    const answered = rows.filter((r) => !r.skipped && r.value !== null && r.value !== "");
    const times = [...(timings.get(q.id)?.values() ?? [])].map((t) => t.active_ms).filter((x) => x > 0);

    let options: OptionCount[] = [];
    let numeric: QuestionStat["numeric"] = null;

    if (q.type === "likert" || q.type === "rating") {
      const scale = q.scale!;
      const values = answered.map((r) => r.value).filter((v): v is number => typeof v === "number");
      options = Array.from({ length: scale.max - scale.min + 1 }, (_, i) => {
        const v = scale.min + i;
        const count = values.filter((x) => x === v).length;
        return { value: String(v), label: scale.labels?.[i] ?? String(v), count, percent: pct(count, values.length) };
      });
      numeric = {
        mean: mean(values),
        median: median(values),
        sd: stdev(values),
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
        agreePercent: q.type === "likert" ? pct(values.filter((v) => v >= scale.max - 1).length, values.length) : null,
      };
    } else if (q.type === "number") {
      const values = answered.map((r) => r.value).filter((v): v is number => typeof v === "number");
      const { min = 0, max = 100 } = q.validation ?? {};
      const width = (max - min) / 5;
      options = Array.from({ length: 5 }, (_, i) => {
        const lo = min + i * width;
        const hi = i === 4 ? max : lo + width - 1;
        const count = values.filter((v) => v >= lo && (i === 4 ? v <= max : v < lo + width)).length;
        return { value: `${lo}-${hi}`, label: `${lo}–${hi}`, count, percent: pct(count, values.length) };
      });
      numeric = {
        mean: mean(values),
        median: median(values),
        sd: stdev(values),
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
        agreePercent: null,
      };
    } else if (q.options?.length || q.type === "yes_no") {
      const opts = q.options?.length
        ? q.options
        : [
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ];
      const counts = new Map<string, number>();
      for (const r of answered) {
        const vals = Array.isArray(r.value) ? r.value : [String(r.value)];
        for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      // Percent of respondents (not of selections), so multi-select options can sum past 100.
      options = opts.map((o) => ({ value: o.value, label: o.label, count: counts.get(o.value) ?? 0, percent: pct(counts.get(o.value) ?? 0, answered.length) }));
    }

    return {
      question: q,
      position,
      answered: answered.length,
      shown: rows.length,
      skipped: rows.filter((r) => r.skipped).length,
      modifications: rows.reduce((s, r) => s + r.change_count, 0),
      options,
      numeric,
      avgTimeMs: mean(times),
      medianTimeMs: median(times),
      timedResponses: times.length,
    };
  });
}

/* ───────────── drop-off, sections, funnel ───────────── */

export type DropOffRow = { questionId: string; position: number; reached: number; answered: number; droppedHere: number; dropOffRate: number };

/** Highest question (in config order) each response viewed. */
function furthestQuestion(config: QuestionnaireConfig, events: EventRow[]): Map<string, number> {
  const order = new Map(config.questions.map((q, i) => [q.id, i]));
  const furthest = new Map<string, number>();
  for (const e of events) {
    if (e.name !== "question_viewed" || !e.question_key || !e.response_id) continue;
    const i = order.get(e.question_key);
    if (i === undefined) continue;
    if (i > (furthest.get(e.response_id) ?? -1)) furthest.set(e.response_id, i);
  }
  return furthest;
}

export function dropOff(config: QuestionnaireConfig, responses: ResponseRow[], events: EventRow[]): DropOffRow[] {
  const furthest = furthestQuestion(config, events);
  const viewedBy = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.name !== "question_viewed" || !e.question_key || !e.response_id) continue;
    (viewedBy.get(e.question_key) ?? viewedBy.set(e.question_key, new Set()).get(e.question_key)!).add(e.response_id);
  }
  const answeredBy = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.name !== "question_answered" || !e.question_key || !e.response_id) continue;
    (answeredBy.get(e.question_key) ?? answeredBy.set(e.question_key, new Set()).get(e.question_key)!).add(e.response_id);
  }
  const incomplete = responses.filter((r) => r.status !== "completed");
  return config.questions.map((q, position) => {
    const reached = viewedBy.get(q.id)?.size ?? 0;
    const droppedHere = incomplete.filter((r) => furthest.get(r.id) === position).length;
    return { questionId: q.id, position, reached, answered: answeredBy.get(q.id)?.size ?? 0, droppedHere, dropOffRate: pct(droppedHere, reached) };
  });
}

export type SectionRow = { sectionId: string; title: string; entered: number; completed: number; completionRate: number };

/** Index of the furthest section each response reached (skipped sections count as passed). */
function furthestSection(config: QuestionnaireConfig, responses: ResponseRow[], events: EventRow[]): Map<string, number> {
  const order = new Map(config.sections.map((s, i) => [s.id, i]));
  const reached = new Map<string, number>();
  for (const e of events) {
    if (!e.response_id) continue;
    const key = e.section_key ?? (e.props?.section_id as string | undefined);
    if ((e.name === "section_viewed" || e.name === "question_viewed") && key) {
      const i = order.get(key);
      if (i !== undefined && i > (reached.get(e.response_id) ?? -1)) reached.set(e.response_id, i);
    }
  }
  for (const r of responses) if (r.status === "completed") reached.set(r.id, config.sections.length); // passed everything
  return reached;
}

export function sectionCompletion(config: QuestionnaireConfig, responses: ResponseRow[], events: EventRow[]): SectionRow[] {
  const reached = furthestSection(config, responses, events);
  const reviewed = new Set(events.filter((e) => e.name === "review_screen_viewed" && e.response_id).map((e) => e.response_id!));
  return config.sections.map((s, i) => {
    const entered = responses.filter((r) => (reached.get(r.id) ?? -1) >= i).length;
    // "Completed" = moved past this section: reached a later section, or the review screen.
    const completed = responses.filter((r) => (reached.get(r.id) ?? -1) > i || reviewed.has(r.id)).length;
    return { sectionId: s.id, title: s.title, entered, completed: Math.min(completed, entered), completionRate: pct(Math.min(completed, entered), entered) };
  });
}

export type FunnelStage = { id: string; label: string; entered: number; exited: number; conversion: number; dropOff: number; fromStart: number };

export function funnel(config: QuestionnaireConfig, _sessions: SessionRow[], responses: ResponseRow[], events: EventRow[]): FunnelStage[] {
  const landingSessions = new Set(events.filter((e) => e.name === "page_viewed" && e.path === "/" && e.session_id).map((e) => e.session_id!));
  const consented = new Set(events.filter((e) => e.name === "consent_accepted" && e.response_id).map((e) => e.response_id!));
  const started = new Set(events.filter((e) => e.name === "question_viewed" && e.response_id).map((e) => e.response_id!));
  const reviewed = new Set(events.filter((e) => e.name === "review_screen_viewed" && e.response_id).map((e) => e.response_id!));
  for (const r of responses) if (r.status === "completed") {
    started.add(r.id);
    reviewed.add(r.id);
    consented.add(r.id);
  }
  const reached = furthestSection(config, responses, events);

  const raw: { id: string; label: string; count: number }[] = [
    { id: "landing", label: "Landing page", count: landingSessions.size },
    { id: "consent", label: "Consent", count: consented.size },
    { id: "started", label: "Questionnaire started", count: started.size },
    ...config.sections.map((s, i) => ({
      id: `section_${s.id}`,
      label: `Section ${i + 1}: ${s.title.replace(/^[A-Z]\.\s*/, "")}`,
      count: responses.filter((r) => (reached.get(r.id) ?? -1) >= i).length,
    })),
    { id: "review", label: "Review", count: reviewed.size },
    { id: "submitted", label: "Submission", count: responses.filter((r) => r.status === "completed").length },
  ];

  // Funnels are monotonic by definition: a stage can never have more people than the one before it.
  let prev = Infinity;
  const stages = raw.map((s) => {
    const entered = Math.min(s.count, prev);
    prev = entered;
    return { ...s, entered };
  });
  const top = stages[0].entered || stages[1]?.entered || 0;
  return stages.map((s, i) => {
    const before = i === 0 ? s.entered : stages[i - 1].entered;
    return {
      id: s.id,
      label: s.label,
      entered: s.entered,
      exited: i === 0 ? 0 : before - s.entered,
      conversion: i === 0 ? 100 : pct(s.entered, before),
      dropOff: i === 0 ? 0 : 100 - pct(s.entered, before),
      fromStart: pct(s.entered, top),
    };
  });
}

/** Format milliseconds as "m:ss" or "Ns" for compact display. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

/* ───────────── breakdowns used by the filterable analytics page ───────────── */

/** Option list (value, label) for any choice-like question; null for free text / number / date. */
export function optionList(q: QuestionConfig): { value: string; label: string }[] | null {
  if (q.type === "yes_no") return q.options?.length ? q.options : [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }];
  if (q.type === "likert" || q.type === "rating") {
    const s = q.scale!;
    return Array.from({ length: s.max - s.min + 1 }, (_, i) => ({ value: String(s.min + i), label: s.labels?.[i] ?? String(s.min + i) }));
  }
  return q.options?.length ? q.options : null;
}

const asValues = (v: AnswerValue): string[] => (Array.isArray(v) ? v : v === null || v === "" ? [] : [String(v)]);

export type Crosstab = { series: { key: string; label: string }[]; rows: Record<string, string | number>[]; n: number };

/** Counts of (x answer, y answer) pairs among completed responses that answered both. Multi-select questions count each selection. */
export function crosstab(config: QuestionnaireConfig, answers: AnswerRow[], completedIds: Set<string>, xId: string, yId: string): Crosstab | null {
  const qx = config.questions.find((q) => q.id === xId);
  const qy = config.questions.find((q) => q.id === yId);
  const ox = qx && optionList(qx);
  const oy = qy && optionList(qy);
  if (!ox || !oy) return null;
  const x = new Map<string, AnswerValue>();
  const y = new Map<string, AnswerValue>();
  for (const a of answers) {
    if (!completedIds.has(a.response_id) || a.skipped) continue;
    if (a.key === xId) x.set(a.response_id, a.value);
    else if (a.key === yId) y.set(a.response_id, a.value);
  }
  const cell = new Map<string, number>();
  let n = 0;
  for (const [rid, xv] of x) {
    const yv = y.get(rid);
    if (yv === undefined) continue;
    const xs = asValues(xv);
    const ys = asValues(yv);
    if (!xs.length || !ys.length) continue;
    n++;
    for (const a of xs) for (const b of ys) cell.set(`${a}|${b}`, (cell.get(`${a}|${b}`) ?? 0) + 1);
  }
  const usedY = oy.filter((o) => ox.some((p) => cell.has(`${p.value}|${o.value}`)));
  const series = usedY.map((o, i) => ({ key: `s${i}`, label: o.label }));
  const rows = ox
    .map((p) => {
      const row: Record<string, string | number> = { name: p.label };
      let total = 0;
      usedY.forEach((o, i) => {
        const c = cell.get(`${p.value}|${o.value}`) ?? 0;
        row[`s${i}`] = c;
        total += c;
      });
      return { row, total };
    })
    .filter((r) => r.total > 0)
    .map((r) => r.row);
  return { series, rows, n };
}

/** Mean of a numeric / Likert question for each answer of a grouping question (completed responses). */
export function groupedMean(config: QuestionnaireConfig, answers: AnswerRow[], completedIds: Set<string>, metricId: string, groupId: string): { name: string; value: number; n: number }[] | null {
  const qm = config.questions.find((q) => q.id === metricId);
  const qg = config.questions.find((q) => q.id === groupId);
  const og = qg && optionList(qg);
  if (!qm || !og || !(qm.type === "likert" || qm.type === "rating" || qm.type === "number")) return null;
  const metric = new Map<string, number>();
  const group = new Map<string, AnswerValue>();
  for (const a of answers) {
    if (!completedIds.has(a.response_id) || a.skipped) continue;
    if (a.key === metricId && typeof a.value === "number") metric.set(a.response_id, a.value);
    else if (a.key === groupId) group.set(a.response_id, a.value);
  }
  const sums = new Map<string, { sum: number; n: number }>();
  for (const [rid, m] of metric) {
    for (const g of asValues(group.get(rid) ?? null)) {
      const s = sums.get(g) ?? { sum: 0, n: 0 };
      s.sum += m;
      s.n += 1;
      sums.set(g, s);
    }
  }
  return og.filter((o) => sums.has(o.value)).map((o) => ({ name: o.label, value: Math.round((sums.get(o.value)!.sum / sums.get(o.value)!.n) * 100) / 100, n: sums.get(o.value)!.n }));
}

const DURATION_BUCKETS: [string, number, number][] = [
  ["< 2 min", 0, 2], ["2–4", 2, 4], ["4–6", 4, 6], ["6–8", 6, 8], ["8–10", 8, 10], ["10–15", 10, 15], ["15–20", 15, 20], ["20–30", 20, 30], ["30+", 30, Infinity],
];
/** Histogram of total completion time (server-measured) for completed responses. */
export function durationHistogram(responses: ResponseRow[]): { name: string; value: number }[] {
  const mins = responses.filter((r) => r.status === "completed" && r.elapsed_ms !== null).map((r) => (r.elapsed_ms as number) / 60_000);
  return DURATION_BUCKETS.map(([name, lo, hi]) => ({ name, value: mins.filter((m) => m >= lo && m < hi).length }));
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Starts by weekday and by hour of day (UTC). */
export function startsByTime(responses: ResponseRow[]): { weekday: { name: string; value: number }[]; hour: { name: string; value: number }[] } {
  const wd = new Array(7).fill(0) as number[];
  const hr = new Array(24).fill(0) as number[];
  for (const r of responses) {
    const d = new Date(r.started_at);
    wd[(d.getUTCDay() + 6) % 7]++;
    hr[d.getUTCHours()]++;
  }
  return { weekday: WEEKDAYS.map((name, i) => ({ name, value: wd[i] })), hour: hr.map((value, h) => ({ name: String(h).padStart(2, "0"), value })) };
}
