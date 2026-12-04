import Link from "next/link";
import { CheckCircle2, Clock, Hourglass, PlayCircle, Timer, TrendingDown, TrendingUp, Users } from "lucide-react";
import { CumulativeChart, DonutChart, TrendChart } from "@/components/admin/charts";
import { ChartCard, EmptyState, PageHeader, StatCard } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/admin/filter-bar";
import { VBarChart } from "@/components/admin/charts";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { filtersToParams, parseFilters } from "@/lib/admin/filters";
import { effectiveStatus } from "@/lib/analytics/compute";
import { format } from "date-fns";
import { requireAdmin } from "@/lib/admin/auth";
import { buildOverview, parseBucket } from "@/lib/admin/overview";
import { formatDuration } from "@/lib/analytics/compute";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const bucket = parseBucket(sp.bucket);
  const { kpis, series, status, devices, ds, facets, filtered, contacts, durations } = await buildOverview(filters, bucket);
  const bar = <FilterBar basePath="/admin/dashboard" filters={filters} facets={facets} extra={{ bucket }} matching={ds.responses.length} exportHref="/api/admin/export?type=responses" />;
  const recent = [...ds.responses].sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 8);
  const pct = (n: number) => `${n.toFixed(1)}%`;

  if (!kpis.starts && !kpis.visitors) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Dashboard" description="Overview of participation and completion." />
        {bar}
        <EmptyState title={filtered ? "No responses match these filters" : "No responses yet"} description={filtered ? "Loosen or clear a filter to see results." : "Share the survey link. Participants appear here as soon as they enter their details and start."} />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Dashboard"
        description={`Live figures from the database · abandoned = no activity for ${ds.settings.abandon_after_minutes} min`}
      />
      {bar}

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total participants" value={kpis.participants} icon={<Users className="size-4" />} hint={`${kpis.visitors} sessions in range`} />
        <StatCard label="Questionnaire starts" value={kpis.starts} icon={<PlayCircle className="size-4" />} hint="Consented and started" />
        <StatCard label="Completed" value={kpis.completed} icon={<CheckCircle2 className="size-4" />} />
        <StatCard label="Incomplete" value={kpis.incomplete} icon={<Hourglass className="size-4" />} hint={`${kpis.abandoned} abandoned · ${kpis.incomplete - kpis.abandoned} in progress`} />
        <StatCard label="Completion rate" value={pct(kpis.completionRate)} icon={<TrendingUp className="size-4" />} hint="Completed ÷ starts" />
        <StatCard label="Abandonment rate" value={pct(kpis.abandonmentRate)} icon={<TrendingDown className="size-4" />} hint="Abandoned ÷ starts" />
        <StatCard label="Avg completion time" value={formatDuration(kpis.avgCompletionMs)} icon={<Clock className="size-4" />} hint={`Median ${formatDuration(kpis.medianCompletionMs)} · active ${formatDuration(kpis.avgActiveMs)}`} />
        <StatCard label="Avg time per question" value={formatDuration(kpis.avgQuestionMs)} icon={<Timer className="size-4" />} hint="Active time (tab visible, engaged)" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Starts vs completions" description="By start / finish date" empty={!series.length}>
          <div className="mb-2 flex gap-1">
            {(["day", "week", "month"] as const).map((b) => (
              <Button key={b} asChild size="sm" variant={b === bucket ? "default" : "outline"} className="h-7">
                <Link href={`/admin/dashboard?${filtersToParams(filters, { bucket: b })}`} scroll={false}>
                  {b === "day" ? "Daily" : b === "week" ? "Weekly" : "Monthly"}
                </Link>
              </Button>
            ))}
          </div>
          <TrendChart data={series} label="Line chart of questionnaire starts and completions over time" />
        </ChartCard>
        <ChartCard title="Participant acquisition" description="New participants and running total" empty={!series.length}>
          <CumulativeChart data={series} label="Chart of new and cumulative participants over time" />
        </ChartCard>
        <ChartCard title="Completion and abandonment" empty={!status.length}>
          <DonutChart data={status} label="Distribution of completed, in-progress and abandoned responses" />
        </ChartCard>
        <ChartCard title="Device categories" description="All sessions in range" empty={!devices.length}>
          <DonutChart data={devices} label="Distribution of device categories" />
        </ChartCard>
      </div>
      <ChartCard title="Completion time distribution" description="Minutes from start to submit, completed responses" empty={!durations.some((d) => d.value)}>
        <VBarChart data={durations} label="Histogram of completion times" color="var(--chart-4)" />
      </ChartCard>

      <ChartCard title="Latest respondents" description="Most recent starts matching the filters">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((r) => {
                const st = effectiveStatus(r, ds.now, ds.settings.abandon_after_minutes * 60_000);
                const c = contacts.get(r.participant_id);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium"><Link className="underline-offset-4 hover:underline" href={`/admin/responses/${r.id}`}>{c?.name ?? "—"}</Link></TableCell>
                    <TableCell className="break-all">{c?.email ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{format(new Date(r.started_at), "d MMM, HH:mm")}</TableCell>
                    <TableCell><Badge variant={st === "completed" ? "default" : st === "abandoned" ? "destructive" : "secondary"}>{st.replace("_", " ")}</Badge></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </ChartCard>

      <p className="text-sm text-muted-foreground">
        Funnel, drop-off and question-level results are on the{" "}
        <Link href="/admin/analytics" className="underline underline-offset-4">
          Analytics
        </Link>{" "}
        page.
      </p>
    </div>
  );
}
