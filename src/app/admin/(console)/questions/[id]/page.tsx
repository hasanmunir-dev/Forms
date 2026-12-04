import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { HBarChart } from "@/components/admin/charts";
import { TextResponses } from "@/components/admin/text-responses";
import { ChartCard, PageHeader, StatCard } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin/auth";
import { buildOverview } from "@/lib/admin/overview";
import { FilterBar } from "@/components/admin/filter-bar";
import { parseFilters } from "@/lib/admin/filters";
import { formatDuration } from "@/lib/analytics/compute";
import { getQuestion } from "@/lib/questionnaire";

export default async function QuestionDetailPage({ params, searchParams }: PageProps<"/admin/questions/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const q = getQuestion(id);
  if (!q) notFound();

  const filters = parseFilters(await searchParams);
  const o = await buildOverview(filters, "day");
  const stat = o.stats.find((s) => s.question.id === id)!;
  const isText = q.type === "long_text" || q.type === "short_text";
  const completed = new Set(o.ds.responses.filter((r) => r.status === "completed").map((r) => r.id));
  const texts = isText
    ? o.ds.answers.filter((a) => a.key === id && completed.has(a.response_id) && typeof a.value === "string" && a.value).map((a) => ({ id: a.response_id, text: a.value as string }))
    : [];

  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href="/admin/questions"><ArrowLeft /> All questions</Link>
      </Button>
      <PageHeader title={q.text} description={`${q.variable} · ${q.objectives.join("; ")}`} />
      <FilterBar basePath={`/admin/questions/${id}`} filters={filters} facets={o.facets} matching={o.ds.responses.length} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Responses" value={stat.answered} hint={`of ${stat.shown} completed`} />
        <StatCard label="Skipped" value={stat.skipped} />
        <StatCard label="Answer changes" value={stat.modifications} />
        <StatCard label="Avg active time" value={formatDuration(stat.avgTimeMs)} hint={`${stat.timedResponses} timed`} />
        <StatCard label="Median active time" value={formatDuration(stat.medianTimeMs)} />
      </div>

      {stat.numeric ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Mean" value={stat.numeric.mean?.toFixed(2) ?? "—"} />
          <StatCard label="Median" value={stat.numeric.median ?? "—"} />
          <StatCard label="Std. deviation" value={stat.numeric.sd?.toFixed(2) ?? "—"} />
          <StatCard label="Min – max" value={stat.numeric.min !== null ? `${stat.numeric.min} – ${stat.numeric.max}` : "—"} />
          {stat.numeric.agreePercent !== null ? <StatCard label="% Agree (4–5)" value={`${stat.numeric.agreePercent.toFixed(1)}%`} /> : null}
        </div>
      ) : null}

      {isText ? (
        <ChartCard title="Text responses" description="Completed responses. May contain identifying details a participant typed; handle accordingly and do not paste into third-party AI tools.">
          <TextResponses items={texts} exportHref={`/api/admin/export?type=text&questionId=${id}`} />
        </ChartCard>
      ) : (
        <ChartCard title="Answer distribution" description="Count of respondents. For multiple choice, percentages are of respondents and can exceed 100% in total." empty={!stat.answered}>
          <HBarChart data={stat.options.map((x) => ({ name: x.label, value: x.count }))} label={`Distribution of answers to: ${q.text}`} nameWidth={220} />
          <ul className="mt-4 grid gap-1 text-sm">
            {stat.options.map((x) => (
              <li key={x.value} className="flex justify-between gap-4 border-b py-1 last:border-0">
                <span>{x.label}</span>
                <span className="tabular-nums text-muted-foreground">{x.count} · {x.percent.toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        </ChartCard>
      )}
    </div>
  );
}
