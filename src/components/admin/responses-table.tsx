"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "./ui";

export type ResponseTableRow = {
  id: string;
  pseudonym: string;
  name: string;
  email: string;
  started_at: string;
  completed_at: string | null;
  status: "completed" | "in_progress" | "abandoned";
  duration_ms: number | null;
  device: string;
};

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});
const helper = createColumnHelper<typeof features, ResponseTableRow>();

const fmtDate = (iso: string | null) => (iso ? format(new Date(iso), "d MMM yyyy, HH:mm") : "—");
const fmtDur = (ms: number | null) => {
  if (ms === null) return "—";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
const STATUS_LABEL = { completed: "Completed", in_progress: "In progress", abandoned: "Abandoned" } as const;

const columns = helper.columns([
  helper.accessor("id", { header: "Response ID", cell: (c) => <Link href={`/admin/responses/${c.row.original.id}`} className="font-mono text-xs underline-offset-4 hover:underline">{c.getValue().slice(0, 8)}</Link> }),
  helper.accessor("name", { header: "Name", cell: (c) => <Link href={`/admin/responses/${c.row.original.id}`} className="font-medium underline-offset-4 hover:underline">{c.getValue() || "View response"}</Link> }),
  helper.accessor("email", { header: "Email", cell: (c) => <span className="break-all">{c.getValue() || "—"}</span> }),
  helper.accessor("started_at", { header: "Started at", cell: (c) => fmtDate(c.getValue()) }),
  helper.accessor((r) => r.completed_at ?? "", { id: "completed_at", header: "Completed at", cell: (c) => fmtDate(c.getValue() || null) }),
  helper.accessor("status", {
    header: "Status",
    cell: (c) => <Badge variant={c.getValue() === "completed" ? "default" : c.getValue() === "abandoned" ? "destructive" : "secondary"}>{STATUS_LABEL[c.getValue()]}</Badge>,
  }),
  helper.accessor((r) => r.duration_ms ?? -1, { id: "duration", header: "Duration", cell: (c) => fmtDur(c.getValue() < 0 ? null : c.getValue()) }),
  helper.accessor("device", { header: "Device", cell: (c) => <span className="capitalize">{c.getValue()}</span> }),
]);

export function ResponsesTable({ rows }: { rows: ResponseTableRow[] }) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "started_at", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) => (!q || r.id.toLowerCase().includes(q) || r.pseudonym.includes(q) || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const table = useTable({
    features,
    columns,
    data: filtered,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  const pageCount = Math.max(1, Math.ceil(filtered.length / pagination.pageSize));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Quick search in this table"
            placeholder="Quick search name, email or ID"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPagination((p) => ({ ...p, pageIndex: 0 }));
            }}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No responses match" description={rows.length ? "Try clearing the search or filters." : "Responses appear here once participants start the questionnaire."} />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead key={header.id} aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}>
                        <Button variant="ghost" size="sm" className="-ml-3 h-8" onClick={header.column.getToggleSortingHandler()}>
                          <table.FlexRender header={header} />
                          {sorted === "asc" ? <ArrowUp /> : sorted === "desc" ? <ArrowDown /> : <ArrowUpDown className="opacity-40" />}
                        </Button>
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>{filtered.length} response{filtered.length === 1 ? "" : "s"}</span>
        <div className="flex items-center gap-2">
          <Select value={String(pagination.pageSize)} onValueChange={(v) => setPagination({ pageIndex: 0, pageSize: Number(v) })}>
            <SelectTrigger className="h-8 w-28" aria-label="Rows per page"><SelectValue /></SelectTrigger>
            <SelectContent>{[10, 25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}</SelectContent>
          </Select>
          <span aria-live="polite">Page {pagination.pageIndex + 1} of {pageCount}</span>
          <Button variant="outline" size="icon" className="size-8" aria-label="Previous page" disabled={pagination.pageIndex === 0} onClick={() => setPagination((p) => ({ ...p, pageIndex: p.pageIndex - 1 }))}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" className="size-8" aria-label="Next page" disabled={pagination.pageIndex >= pageCount - 1} onClick={() => setPagination((p) => ({ ...p, pageIndex: p.pageIndex + 1 }))}><ChevronRight /></Button>
        </div>
      </div>
    </div>
  );
}
