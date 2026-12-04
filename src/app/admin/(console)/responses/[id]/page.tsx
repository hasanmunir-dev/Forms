import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { PageHeader, StatCard } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

      {questionnaire.sections.map((s) => {
        const qs = questionnaire.questions.filter((q) => q.sectionId === s.id);
        return (
          <Card key={s.id}>
            <CardHeader>
              <CardTitle className="text-base">{s.title}</CardTitle>
              <CardDescription>{s.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Question</TableHead>
                    <TableHead>Answer</TableHead>
                    <TableHead className="text-right">Active time</TableHead>
                    <TableHead className="text-right">Changes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {qs.map((q) => {
                    const a = answerByQ.get(q.id);
                    const t = timingByQ.get(q.id);
                    const index = questionnaire.questions.indexOf(q) + 1;
                    return (
                      <TableRow key={q.id}>
                        <TableCell className="tabular-nums text-muted-foreground">{index}</TableCell>
                        <TableCell className="max-w-xs text-muted-foreground">{q.text}</TableCell>
                        <TableCell className="max-w-md whitespace-pre-wrap break-words font-medium">
                          {a ? (a.skipped ? <span className="font-normal italic text-muted-foreground">Skipped</span> : formatAnswer(q, a.value)) : <span className="font-normal italic text-muted-foreground">{t ? "Not answered" : "Not shown"}</span>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{t ? formatDuration(t.active_ms) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{a?.change_count ?? 0}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}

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
