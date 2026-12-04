import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { PageHeader, StatCard } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/admin/auth";
import { loadResponseDetail, loadSettings, nowMs } from "@/lib/admin/data";
import { effectiveStatus, formatDuration, questionTimings } from "@/lib/analytics/compute";
import { formatAnswer } from "@/lib/questionnaire/format";
import { questionnaire } from "@/lib/questionnaire";
import { pseudonym } from "@/lib/server/participant";

export const metadata = { title: "Response" };

export default async function ResponseDetailPage({ params }: PageProps<"/admin/responses/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [detail, settings] = await Promise.all([loadResponseDetail(id), loadSettings()]);
  if (!detail) notFound();

  const { response: r, answers, events, version, contact } = detail;
  const status = effectiveStatus(r, await nowMs(), settings.abandon_after_minutes * 60_000);
  const timings = questionTimings(events).entries();
  const timingByQ = new Map([...timings].map(([q, m]) => [q, [...m.values()][0]]));
  const answerByQ = new Map(answers.map((a) => [a.key, a]));
  const fmt = (iso: string | null) => (iso ? format(new Date(iso), "d MMM yyyy, HH:mm:ss") : "—");

  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href="/admin/responses"><ArrowLeft /> All responses</Link>
      </Button>
      <PageHeader
        title={contact.name || `Response ${r.id.slice(0, 8)}`}
        description={`${contact.email ?? "no email"} · response ${r.id.slice(0, 8)} · participant ${pseudonym(r.participant_id)} · questionnaire v${version ?? "?"} · consent ${r.consent_version}`}
        actions={<Badge variant={status === "completed" ? "default" : status === "abandoned" ? "destructive" : "secondary"}>{status.replace("_", " ")}</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Started" value={<span className="text-base">{fmt(r.started_at)}</span>} />
        <StatCard label="Completed" value={<span className="text-base">{fmt(r.completed_at)}</span>} />
        <StatCard label="Total time" value={formatDuration(r.elapsed_ms)} hint={`Active ${formatDuration(r.active_ms)}`} />
        <StatCard label="Device" value={<span className="text-base capitalize">{r.device_category ?? "—"}</span>} hint={`${r.browser ?? "?"} · ${r.os ?? "?"} · ${r.referrer_source ?? "?"}`} />
      </div>

      <Card className="gap-6 py-6">
        <CardHeader>
          <CardTitle className="text-2xl">Submitted answers</CardTitle>
          <CardDescription className="text-base">The answers exactly as the participant saw them on the review screen.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          {questionnaire.sections.map((s) => {
            const qs = questionnaire.questions.filter((q) => q.sectionId === s.id);
            if (!qs.length) return null;
            return (
              <section key={s.id} aria-labelledby={`review-${s.id}`} className="grid gap-3">
                <h3 id={`review-${s.id}`} className="font-semibold text-primary">{s.title}</h3>
                <ol className="grid gap-3">
                  {qs.map((q) => {
                    const a = answerByQ.get(q.id);
                    const t = timingByQ.get(q.id);
                    const n = questionnaire.questions.indexOf(q) + 1;
                    return (
                      <li key={q.id} className="grid gap-1 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-4">
                        <div className="grid gap-1">
                          <p className="text-sm text-muted-foreground">{n}. {q.text}</p>
                          {a && !a.skipped ? (
                            <p className="whitespace-pre-wrap break-words font-medium">{formatAnswer(q, a.value)}</p>
                          ) : (
                            <p className="italic text-muted-foreground">{a ? "Skipped" : t ? "Not answered" : "Not shown"}</p>
                          )}
                        </div>
                        <p className="text-xs tabular-nums text-muted-foreground sm:text-right">
                          {t ? formatDuration(t.active_ms) : "—"} · {a?.change_count ?? 0} changes
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event timeline</CardTitle>
          <CardDescription>{events.length} events recorded for this response (server receipt time).</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid max-h-96 gap-1 overflow-y-auto font-mono text-xs">
            {events.map((e, i) => (
              <li key={i} className="flex gap-3 border-b py-1 last:border-0">
                <time className="w-20 shrink-0 text-muted-foreground" dateTime={e.received_at}>{format(new Date(e.received_at), "HH:mm:ss")}</time>
                <span className="w-44 shrink-0">{e.name}</span>
                <span className="text-muted-foreground">{e.question_key ?? e.section_key ?? e.path ?? ""}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
