import Link from "next/link";
import { FunnelView } from "@/components/admin/funnel";
import { DonutChart, HBarChart, TrendChart, VBarChart } from "@/components/admin/charts";
import { ChartCard, EmptyState, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/admin/filter-bar";
import { ParamSelect } from "@/components/admin/param-select";
import { StackedBarChart } from "@/components/admin/charts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { filtersToParams, parseFilters } from "@/lib/admin/filters";
import { optionList } from "@/lib/analytics/compute";
import { questionnaire } from "@/lib/questionnaire";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/admin/auth";
import { buildOverview, parseBucket } from "@/lib/admin/overview";
import { formatDuration } from "@/lib/analytics/compute";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/admin/analytics">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const bucket = parseBucket(sp.bucket);
  const pick = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined)) ?? "";
  const cx = pick("cx") || "role";
  const cy = pick("cy") || "ai_tools";
  const mq = pick("mq") || "q_overall";
  const mg = pick("mg") || "role";
  const o = await buildOverview(filters, bucket, { cx, cy, mq, mg });
  const extra = { bucket, cx, cy, mq, mg };
  const bar = <FilterBar basePath="/admin/analytics" filters={filters} facets={o.facets} extra={extra} matching={o.ds.responses.length} exportHref="/api/admin/export?type=responses" />;

  if (!o.kpis.starts && !o.kpis.visitors) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Analytics" />
        {bar}
        <EmptyState title={o.filtered ? "No responses match these filters" : "No data yet"} description={o.filtered ? "Loosen or clear a filter to see results." : "Analytics are calculated from real events and responses. They appear after the first participant starts."} />
      </div>
    );
  }
  const metricQs = questionnaire.questions.filter((q) => q.type === "likert" || q.type === "rating" || q.type === "number");
  const groupQs = questionnaire.questions.filter((q) => optionList(q) && q.type !== "likert" && q.type !== "rating");
  const qOpt = (q: { id: string; text: string }) => ({ value: q.id, label: q.text.length > 70 ? `${q.text.slice(0, 69)}…` : q.text });
  const qText = (id: string) => questionnaire.questions.find((q) => q.id === id)?.text ?? id;

  const scaleQs = o.stats.filter((s) => s.question.type === "likert");
  const timeData = o.stats.filter((s) => s.avgTimeMs !== null).map((s) => ({ name: `Q${s.position + 1}`, value: Math.round((s.avgTimeMs ?? 0) / 100) / 10 }));
  const dropData = o.dropOff.map((d) => ({ name: `Q${d.position + 1}`, value: d.droppedHere }));
  const reachData = o.dropOff.map((d) => ({ name: `Q${d.position + 1}`, value: d.reached }));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Analytics"
        description="Behaviour and results, calculated from stored events and completed responses."
        />
      {bar}

      <ChartCard
        title="Questionnaire funnel"
        description="Landing page → consent → start → sections → review → submission. Respondents who skip a section through skip logic still count as having passed it."
      >
        <FunnelView stages={o.funnel} />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Response trend" description="Starts and completions by period">
          <div className="mb-2 flex gap-1">
            {(["day", "week", "month"] as const).map((b) => (
              <Button key={b} asChild size="sm" variant={b === bucket ? "default" : "outline"} className="h-7">
                <Link href={`/admin/analytics?${filtersToParams(filters, { ...extra, bucket: b })}`} scroll={false}>
                  {b === "day" ? "Daily" : b === "week" ? "Weekly" : "Monthly"}
                </Link>
              </Button>
            ))}
          </div>
          <TrendChart data={o.series} label="Starts and completions over time" />
        </ChartCard>
        <ChartCard title="Completion and abandonment">
          <DonutChart data={o.status} label="Completed, in-progress and abandoned" />
        </ChartCard>
        <ChartCard title="Device distribution" description="Sessions">
          <DonutChart data={o.devices} label="Device categories" />
        </ChartCard>
        <ChartCard title="Browser distribution" description="Sessions">
          <HBarChart data={o.browsers.map((b) => ({ name: b.name, value: b.value }))} label="Browsers" />
        </ChartCard>
        <ChartCard title="Traffic sources" description="Referrer / utm_source, sessions">
          <HBarChart data={o.sources.map((b) => ({ name: b.name, value: b.value }))} label="Traffic sources" />
        </ChartCard>
        <ChartCard
          title="Country (self-reported)"
          description={`Top countries from the country question (${o.locationAnswered} completed responses). No IP-based geolocation is collected.`}
          empty={!o.locationAnswered}
        >
          <HBarChart data={o.location} label="Self-reported country of residence" />
        </ChartCard>
        <ChartCard title="Average active time per question" description="Seconds. Hidden-tab and idle time excluded." empty={!timeData.length}>
          <VBarChart data={timeData} unit=" s" label="Average seconds per question" color="var(--chart-3)" />
        </ChartCard>
        <ChartCard title="Question drop-off" description="Participants whose last viewed question was this one and who did not finish" empty={!dropData.some((d) => d.value)}>
          <VBarChart data={dropData} label="Drop-offs per question" color="var(--chart-5)" />
        </ChartCard>
        <ChartCard title="Participants reaching each question" empty={!reachData.some((d) => d.value)}>
          <VBarChart data={reachData} label="Participants reaching each question" />
        </ChartCard>
        <ChartCard title="Section-level completion" description="Entered vs moved past each section">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Section</TableHead>
                <TableHead className="text-right">Entered</TableHead>
                <TableHead className="text-right">Completed</TableHead>
                <TableHead className="text-right">Rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.sections.map((s) => (
                <TableRow key={s.sectionId}>
                  <TableCell className="font-medium">{s.title}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.entered}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.completed}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.completionRate.toFixed(1)}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ChartCard>
      </div>

      {scaleQs.length ? (
        <ChartCard title="Likert items: descriptive statistics" description="Completed responses only. Agree = 4 or 5. SD is the sample standard deviation.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">n</TableHead>
                <TableHead className="text-right">Mean</TableHead>
                <TableHead className="text-right">SD</TableHead>
                <TableHead className="text-right">Median</TableHead>
                <TableHead className="text-right">% Agree</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scaleQs.map((s) => (
                <TableRow key={s.question.id}>
                  <TableCell>
                    <Link className="underline-offset-4 hover:underline" href={`/admin/questions/${s.question.id}`}>
                      {s.question.text}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.answered}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.numeric?.mean?.toFixed(2) ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.numeric?.sd?.toFixed(2) ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.numeric?.median ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.numeric?.agreePercent !== null && s.numeric?.agreePercent !== undefined ? `${s.numeric.agreePercent.toFixed(1)}%` : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ChartCard>
      ) : null}

      <ChartCard title="Question-level summary" description="Completed responses. Times are active seconds per response. Select a question for its full distribution.">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Question</TableHead>
              <TableHead className="text-right">Responses</TableHead>
              <TableHead className="text-right">Skipped</TableHead>
              <TableHead className="text-right">Changes</TableHead>
              <TableHead className="text-right">Avg time</TableHead>
              <TableHead className="text-right">Median time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.stats.map((s) => (
              <TableRow key={s.question.id}>
                <TableCell className="tabular-nums text-muted-foreground">{s.position + 1}</TableCell>
                <TableCell className="max-w-md">
                  <Link className="underline-offset-4 hover:underline" href={`/admin/questions/${s.question.id}`}>
                    {s.question.text}
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{s.answered}</TableCell>
                <TableCell className="text-right tabular-nums">{s.skipped}</TableCell>
                <TableCell className="text-right tabular-nums">{s.modifications}</TableCell>
                <TableCell className="text-right tabular-nums">{formatDuration(s.avgTimeMs)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatDuration(s.medianTimeMs)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ChartCard>

      <section className="grid gap-4" aria-label="Answer distributions">
        <div>
          <h2 className="text-lg font-semibold">Answer distributions</h2>
          <p className="text-sm text-muted-foreground">One chart per question, for completed responses matching the filters. Bars show how many respondents chose each option.</p>
        </div>
        <Tabs defaultValue={questionnaire.sections[0].id}>
          <TabsList className="h-auto w-full justify-start overflow-x-auto">
            {questionnaire.sections.map((sec) => (
              <TabsTrigger key={sec.id} value={sec.id} className="shrink-0">{sec.title}</TabsTrigger>
            ))}
          </TabsList>
          {questionnaire.sections.map((sec) => (
            <TabsContent key={sec.id} value={sec.id} className="grid gap-4 lg:grid-cols-2">
              {o.stats
                .filter((st) => st.question.sectionId === sec.id && st.options.length > 0)
                .map((st) => (
                  <ChartCard
                    key={st.question.id}
                    title={st.question.text}
                    description={`n = ${st.answered}${st.numeric?.mean != null ? ` · mean ${st.numeric.mean.toFixed(2)}` : ""}${st.skipped ? ` · ${st.skipped} skipped` : ""}`}
                    empty={!st.answered}
                  >
                    <HBarChart data={st.options.map((x) => ({ name: x.label, value: x.count }))} label={`Answers to: ${st.question.text}`} nameWidth={120} />
                  </ChartCard>
                ))}
              {o.stats.filter((st) => st.question.sectionId === sec.id && st.options.length > 0).length === 0 ? (
                <p className="text-sm text-muted-foreground">This section only has free-text questions. See the Questions page for the written answers.</p>
              ) : null}
            </TabsContent>
          ))}
        </Tabs>
      </section>

      <ChartCard title="Compare two questions" description="How answers to one question split by answers to another (completed responses that answered both). Multi-select answers count once per selection.">
        <div className="mb-4 flex flex-wrap gap-3">
          <ParamSelect param="cx" label="Rows" value={cx} placeholder="Choose a question" options={groupQs.map(qOpt)} />
          <ParamSelect param="cy" label="Split by" value={cy} placeholder="Choose a question" options={questionnaire.questions.filter((q) => optionList(q)).map(qOpt)} />
        </div>
        {o.cross && o.cross.rows.length ? (
          <>
            <p className="mb-2 text-xs text-muted-foreground">n = {o.cross.n} responses · rows: {qText(cx)} · colours: {qText(cy)}</p>
            <StackedBarChart data={o.cross.rows} series={o.cross.series} label={`${qText(cx)} by ${qText(cy)}`} />
          </>
        ) : (
          <EmptyState title="Nothing to compare yet" description="No completed response answered both questions under the current filters." compact />
        )}
      </ChartCard>

      <ChartCard title="Average score by group" description="Mean of a rating, Likert or numeric question for each answer of another question (completed responses).">
        <div className="mb-4 flex flex-wrap gap-3">
          <ParamSelect param="mq" label="Average of" value={mq} placeholder="Choose a question" options={metricQs.map(qOpt)} />
          <ParamSelect param="mg" label="For each answer to" value={mg} placeholder="Choose a question" options={groupQs.map(qOpt)} />
        </div>
        {o.grouped && o.grouped.length ? (
          <>
            <p className="mb-2 text-xs text-muted-foreground">{qText(mq)}</p>
            <HBarChart data={o.grouped.map((g) => ({ name: `${g.name} (n=${g.n})`, value: g.value }))} label={`Mean of ${qText(mq)} by ${qText(mg)}`} nameWidth={150} color="var(--chart-2)" />
          </>
        ) : (
          <EmptyState title="Nothing to average yet" description="No completed response answered both questions under the current filters." compact />
        )}
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Completion time distribution" description="Minutes from start to submit (server clock), completed responses" empty={!o.durations.some((d) => d.value)}>
          <VBarChart data={o.durations} label="Histogram of completion times" color="var(--chart-4)" />
        </ChartCard>
        <ChartCard title="Operating system" description="Responses" empty={!o.osDistribution.length}>
          <DonutChart data={o.osDistribution} label="Operating systems" />
        </ChartCard>
        <ChartCard title="Starts by weekday" description="UTC" empty={!o.byTime.weekday.some((d) => d.value)}>
          <VBarChart data={o.byTime.weekday} label="Starts by weekday" color="var(--chart-2)" />
        </ChartCard>
        <ChartCard title="Starts by hour of day" description="UTC" empty={!o.byTime.hour.some((d) => d.value)}>
          <VBarChart data={o.byTime.hour} label="Starts by hour" color="var(--chart-3)" />
        </ChartCard>
      </div>
    </div>
  );
}
