import "server-only";
import { questionnaire } from "@/lib/questionnaire";
import {
  computeKpis, distribution, dropOff, funnel, questionStats, questionTimings, sectionCompletion, statusDistribution, timeSeries,
  type Bucket,
} from "@/lib/analytics/compute";
import { crosstab, durationHistogram, groupedMean, startsByTime } from "@/lib/analytics/compute";
import { loadFiltered } from "./data";
import type { AdminFilters } from "./filters";

export function parseBucket(v: string | string[] | undefined): Bucket {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "week" || s === "month" ? s : "day";
}

/** Loads real rows and derives every dashboard figure from them. Nothing here is mocked. */
export async function buildOverview(filters: AdminFilters, bucket: Bucket, pick: { cx?: string; cy?: string; mq?: string; mg?: string } = {}) {
  const ds = await loadFiltered(filters);
  const abandonMs = ds.settings.abandon_after_minutes * 60_000;
  const timings = questionTimings(ds.events);
  const completedIds = new Set(ds.responses.filter((r) => r.status === "completed").map((r) => r.id));
  const consented = ds.sessions.filter((s) => s.response_id);

  const stats = questionStats(questionnaire, ds.answers, timings, completedIds);
  const location = stats.find((s) => s.question.id === "country");

  const countries = (key: "os") => distribution(ds.responses, (r) => r[key]);
  return {
    ds,
    filtered: ds.filtered,
    facets: ds.facets,
    contacts: ds.contacts,
    durations: durationHistogram(ds.responses),
    byTime: startsByTime(ds.responses),
    osDistribution: countries("os"),
    cross: pick.cx && pick.cy ? crosstab(questionnaire, ds.answers, completedIds, pick.cx, pick.cy) : null,
    grouped: pick.mq && pick.mg ? groupedMean(questionnaire, ds.answers, completedIds, pick.mq, pick.mg) : null,
    kpis: computeKpis(ds.responses, ds.sessions, timings, ds.now, abandonMs),
    series: timeSeries(ds.responses, ds.sessions, bucket),
    status: statusDistribution(ds.responses, ds.now, abandonMs),
    devices: distribution(ds.sessions, (s) => s.device_category),
    browsers: distribution(ds.sessions, (s) => s.browser),
    sources: distribution(ds.sessions, (s) => s.referrer_source),
    consentedSessions: consented.length,
    location: (location?.options ?? []).filter((o) => o.count > 0).sort((a, b) => b.count - a.count).slice(0, 10).map((o) => ({ name: o.label, value: o.count })),
    locationAnswered: location?.answered ?? 0,
    stats,
    dropOff: dropOff(questionnaire, ds.responses, ds.events),
    sections: sectionCompletion(questionnaire, ds.responses, ds.events),
    funnel: funnel(questionnaire, ds.sessions, ds.responses, ds.events),
  };
}
