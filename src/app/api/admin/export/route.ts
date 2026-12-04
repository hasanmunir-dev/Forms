import { getAdmin } from "@/lib/admin/auth";
import { loadFiltered } from "@/lib/admin/data";
import { parseFilters } from "@/lib/admin/filters";
import { effectiveStatus, questionTimings } from "@/lib/analytics/compute";
import { formatAnswer } from "@/lib/questionnaire/format";
import { questionnaire } from "@/lib/questionnaire";
import { pseudonym } from "@/lib/server/participant";
import { withErrorHandling } from "@/lib/server/errors";
import { csvRow } from "@/lib/csv";

/** CSV exports. Admin only (re-verified here; proxy.ts is not relied on). Formula-injection protection lives in lib/csv.ts. */
const row = csvRow;

function csv(name: string, lines: string[]) {
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}

export const GET = withErrorHandling(async (req) => {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: { code: "forbidden", message: "Administrator access required." } }, { status: 403 });

  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "responses";
  // Same filters as the on-screen dashboard (query string), so the CSV matches what the admin is looking at.
  const ds = await loadFiltered(parseFilters(Object.fromEntries(url.searchParams)));
  const contacts = ds.contacts;
  const abandonMs = ds.settings.abandon_after_minutes * 60_000;

  if (type === "text") {
    const q = questionnaire.questions.find((x) => x.id === url.searchParams.get("questionId"));
    if (!q || (q.type !== "long_text" && q.type !== "short_text")) return Response.json({ error: { code: "bad_request", message: "Unknown text question." } }, { status: 400 });
    const completed = new Set(ds.responses.filter((r) => r.status === "completed").map((r) => r.id));
    const lines = [row(["response_id", "participant", q.id])];
    for (const a of ds.answers) {
      if (a.key !== q.id || !completed.has(a.response_id) || typeof a.value !== "string" || !a.value) continue;
      const r = ds.responses.find((x) => x.id === a.response_id)!;
      lines.push(row([a.response_id, pseudonym(r.participant_id), a.value]));
    }
    return csv(`text-${q.id}`, lines);
  }

  if (type === "timings") {
    const t = questionTimings(ds.events);
    const changes = new Map(ds.answers.map((a) => [`${a.response_id}:${a.key}`, a.change_count]));
    const lines = [row(["response_id", "question_id", "active_seconds", "elapsed_seconds", "views", "answer_changes"])];
    for (const [qid, byResp] of t) for (const [rid, x] of byResp) lines.push(row([rid, qid, (x.active_ms / 1000).toFixed(1), (x.elapsed_ms / 1000).toFixed(1), x.views, changes.get(`${rid}:${qid}`) ?? 0]));
    return csv("question-timings", lines);
  }

  // Wide export: one row per response, one column per question (option labels, not codes).
  const statusFilter = url.searchParams.get("status");
  const byResp = new Map<string, Map<string, (typeof ds.answers)[number]>>();
  for (const a of ds.answers) (byResp.get(a.response_id) ?? byResp.set(a.response_id, new Map()).get(a.response_id)!).set(a.key, a);

  const header = ["response_id", "participant", "name", "email", "status", "started_at", "completed_at", "elapsed_seconds", "active_seconds", "device", "browser", "os", "source", ...questionnaire.questions.map((q, i) => `Q${i + 1}_${q.id}`)];
  const lines = [row(header)];
  for (const r of ds.responses) {
    const status = effectiveStatus(r, ds.now, abandonMs);
    if (statusFilter && statusFilter !== "all" && status !== statusFilter) continue;
    const answers = byResp.get(r.id);
    lines.push(
      row([
        r.id, pseudonym(r.participant_id), contacts.get(r.participant_id)?.name ?? "", contacts.get(r.participant_id)?.email ?? "", status, r.started_at, r.completed_at ?? "",
        r.elapsed_ms !== null ? (r.elapsed_ms / 1000).toFixed(1) : "", r.active_ms !== null ? (r.active_ms / 1000).toFixed(1) : "",
        r.device_category ?? "", r.browser ?? "", r.os ?? "", r.referrer_source ?? "",
        ...questionnaire.questions.map((q) => {
          const a = answers?.get(q.id);
          return a && !a.skipped && a.value !== null ? formatAnswer(q, a.value) : "";
        }),
      ]),
    );
  }
  return csv("responses", lines);
});
