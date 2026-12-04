import { FilterBar } from "@/components/admin/filter-bar";
import { PageHeader } from "@/components/admin/ui";
import { ResponsesTable, type ResponseTableRow } from "@/components/admin/responses-table";
import { requireAdmin } from "@/lib/admin/auth";
import { loadFiltered } from "@/lib/admin/data";
import { hasAnswerFilters, parseFilters } from "@/lib/admin/filters";
import { effectiveStatus } from "@/lib/analytics/compute";
import { pseudonym } from "@/lib/server/participant";

export const metadata = { title: "Responses" };

export default async function ResponsesPage({ searchParams }: PageProps<"/admin/responses">) {
  await requireAdmin();
  const filters = parseFilters(await searchParams);
  // The table needs no events; answers are only fetched when an answer filter needs them.
  const ds = await loadFiltered(filters, { events: false, answers: hasAnswerFilters(filters) });
  const abandonMs = ds.settings.abandon_after_minutes * 60_000;

  const rows: ResponseTableRow[] = ds.responses.map((r) => ({
    id: r.id,
    pseudonym: pseudonym(r.participant_id),
    name: ds.contacts.get(r.participant_id)?.name ?? "",
    email: ds.contacts.get(r.participant_id)?.email ?? "",
    started_at: r.started_at,
    completed_at: r.completed_at,
    status: effectiveStatus(r, ds.now, abandonMs),
    duration_ms: r.elapsed_ms,
    device: r.device_category ?? "unknown",
  }));

  return (
    <div className="grid gap-6">
      <PageHeader title="Responses" description="Every questionnaire response, with the participant's name and email." />
      <FilterBar basePath="/admin/responses" filters={filters} facets={ds.facets} matching={rows.length} exportHref="/api/admin/export?type=responses" />
      <ResponsesTable rows={rows} />
    </div>
  );
}
