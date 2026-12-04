"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { questionnaire } from "@/config/questionnaire";
import { activeFilterCount, filtersToParams, type AdminFilters, type StatusFilter } from "@/lib/admin/filters";
import { RANGES, type RangeKey } from "@/lib/admin/range";
import { optionList } from "@/lib/analytics/compute";

const ANY = "__any";
const STATUS_LABEL: Record<StatusFilter, string> = { all: "Any status", completed: "Completed", in_progress: "In progress", abandoned: "Abandoned" };

/** Questions that can be filtered by answer: those with a fixed option list. */
const FILTERABLE = questionnaire.questions.flatMap((q) => {
  const options = optionList(q);
  return options ? [{ id: q.id, text: q.text, options }] : [];
});

type Facets = { devices: string[]; browsers: string[]; os: string[]; sources: string[] };

type Props = {
  basePath: string;
  filters: AdminFilters;
  facets: Facets;
  /** Page-level params to keep when filters change (bucket, chart pickers). */
  extra?: Record<string, string>;
  /** Number of responses matching the current filters. */
  matching: number;
  /** Adds an "Export CSV" button that carries the current filters. */
  exportHref?: string;
};

export function FilterBar({ basePath, filters, facets, extra = {}, matching, exportHref }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AdminFilters>(filters);
  const [search, setSearch] = useState(filters.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = activeFilterCount(filters);

  const go = (next: AdminFilters) =>
    startTransition(() => router.push(`${basePath}?${filtersToParams(next, extra)}`, { scroll: false }));

  const onSearch = (value: string) => {
    setSearch(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ ...filters, q: value.trim() }), 400);
  };

  const clearAll = (): AdminFilters => ({ ...filters, from: "", to: "", q: "", status: "all", device: "", browser: "", os: "", source: "", minMinutes: null, maxMinutes: null, answers: {} });

  const chips = [
    filters.q && { key: "q", label: `Search: “${filters.q}”`, clear: () => { setSearch(""); go({ ...filters, q: "" }); } },
    filters.status !== "all" && { key: "status", label: `Status: ${STATUS_LABEL[filters.status]}`, clear: () => go({ ...filters, status: "all" }) },
    filters.from && { key: "from", label: `From ${filters.from}`, clear: () => go({ ...filters, from: "" }) },
    filters.to && { key: "to", label: `To ${filters.to}`, clear: () => go({ ...filters, to: "" }) },
    ...(["device", "browser", "os", "source"] as const).map((k) => filters[k] && { key: k, label: `${k === "os" ? "OS" : k[0].toUpperCase() + k.slice(1)}: ${filters[k]}`, clear: () => go({ ...filters, [k]: "" }) }),
    filters.minMinutes !== null && { key: "min", label: `≥ ${filters.minMinutes} min`, clear: () => go({ ...filters, minMinutes: null }) },
    filters.maxMinutes !== null && { key: "max", label: `≤ ${filters.maxMinutes} min`, clear: () => go({ ...filters, maxMinutes: null }) },
    ...Object.entries(filters.answers).map(([id, values]) => {
      const q = FILTERABLE.find((f) => f.id === id);
      const labels = values.map((v) => q?.options.find((o) => o.value === v)?.label ?? v);
      return { key: `a_${id}`, label: `${shorten(q?.text ?? id)}: ${labels.join(", ")}`, clear: () => { const { [id]: _removed, ...rest } = filters.answers; void _removed; go({ ...filters, answers: rest }); } };
    }),
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const setAnswer = (id: string, value: string, on: boolean) =>
    setDraft((d) => {
      const cur = d.answers[id] ?? [];
      const next = on ? [...new Set([...cur, value])] : cur.filter((v) => v !== value);
      return { ...d, answers: { ...d.answers, [id]: next } };
    });
  const removeAnswer = (id: string) =>
    setDraft((d) => {
      const { [id]: _removed, ...rest } = d.answers;
      void _removed;
      return { ...d, answers: rest };
    });

  const exportUrl = exportHref ? `${exportHref}${exportHref.includes("?") ? "&" : "?"}${filtersToParams(filters)}` : null;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search by name or email" placeholder="Search name or email" className="pl-9" value={search} onChange={(e) => onSearch(e.target.value)} />
        </div>

        <Select value={filters.range} onValueChange={(v) => go({ ...filters, range: v as RangeKey })}>
          <SelectTrigger className="w-40" aria-label="Date range"><SelectValue /></SelectTrigger>
          <SelectContent>{RANGES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
        </Select>

        <Sheet open={open} onOpenChange={(o) => { if (o) setDraft(filters); setOpen(o); }}>
          <SheetTrigger asChild>
            <Button variant="outline">
              <SlidersHorizontal /> Filters{count ? <Badge className="ml-1">{count}</Badge> : null}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
            <div className="border-b p-4 pr-12">
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>Every chart and table on this page reflects these filters.</SheetDescription>
            </div>

            <div className="grid flex-1 content-start gap-6 overflow-y-auto p-4">
              <section className="grid gap-3" aria-label="Who and when">
                <h3 className="text-sm font-semibold">Respondent and dates</h3>
                <Field label="Name or email contains">
                  <Input value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} placeholder="e.g. ann@ or Lee" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Started from"><Input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></Field>
                  <Field label="Started to"><Input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></Field>
                </div>
                <Field label="Status">
                  <PickOne value={draft.status === "all" ? "" : draft.status} onChange={(v) => setDraft({ ...draft, status: (v || "all") as StatusFilter })} options={["completed", "in_progress", "abandoned"].map((v) => ({ value: v, label: STATUS_LABEL[v as StatusFilter] }))} anyLabel="Any status" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Completion time, min (minutes)"><NumberInput value={draft.minMinutes} onChange={(v) => setDraft({ ...draft, minMinutes: v })} /></Field>
                  <Field label="Completion time, max (minutes)"><NumberInput value={draft.maxMinutes} onChange={(v) => setDraft({ ...draft, maxMinutes: v })} /></Field>
                </div>
              </section>

              <section className="grid gap-3" aria-label="Device and source">
                <h3 className="text-sm font-semibold">Device and source</h3>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Device"><PickOne value={draft.device} onChange={(v) => setDraft({ ...draft, device: v })} options={facets.devices.map((v) => ({ value: v, label: v }))} anyLabel="Any device" /></Field>
                  <Field label="Browser"><PickOne value={draft.browser} onChange={(v) => setDraft({ ...draft, browser: v })} options={facets.browsers.map((v) => ({ value: v, label: v }))} anyLabel="Any browser" /></Field>
                  <Field label="Operating system"><PickOne value={draft.os} onChange={(v) => setDraft({ ...draft, os: v })} options={facets.os.map((v) => ({ value: v, label: v }))} anyLabel="Any OS" /></Field>
                  <Field label="Traffic source"><PickOne value={draft.source} onChange={(v) => setDraft({ ...draft, source: v })} options={facets.sources.map((v) => ({ value: v, label: v }))} anyLabel="Any source" /></Field>
                </div>
              </section>

              <section className="grid gap-3" aria-label="Answers">
                <h3 className="text-sm font-semibold">Answers</h3>
                <p className="-mt-2 text-xs text-muted-foreground">Keeps responses whose answer is any of the ticked options. Several questions must all match. Only submitted responses have answers.</p>
                {Object.keys(draft.answers).map((id) => {
                  const q = FILTERABLE.find((f) => f.id === id);
                  if (!q) return null;
                  return (
                    <fieldset key={id} className="grid gap-2 rounded-lg border p-3">
                      <legend className="sr-only">{q.text}</legend>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">{q.text}</p>
                        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" onClick={() => removeAnswer(id)} aria-label={`Remove filter: ${q.text}`}><X /></Button>
                      </div>
                      <div className="grid max-h-48 gap-1 overflow-y-auto">
                        {q.options.map((o) => (
                          <Label key={o.value} className="flex min-h-9 items-center gap-2 rounded-md px-1 font-normal hover:bg-accent">
                            <Checkbox checked={(draft.answers[id] ?? []).includes(o.value)} onCheckedChange={(c) => setAnswer(id, o.value, c === true)} />
                            <span className="text-sm">{o.label}</span>
                          </Label>
                        ))}
                      </div>
                    </fieldset>
                  );
                })}
                <Select value="" onValueChange={(id) => setDraft((d) => ({ ...d, answers: { ...d.answers, [id]: d.answers[id] ?? [] } }))}>
                  <SelectTrigger aria-label="Add an answer filter"><Plus className="size-4" /> <SelectValue placeholder="Add an answer filter" /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    {FILTERABLE.filter((f) => !(f.id in draft.answers)).map((f) => <SelectItem key={f.id} value={f.id}>{shorten(f.text, 70)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </section>
            </div>

            <div className="flex gap-2 border-t p-4">
              <Button variant="outline" className="flex-1" onClick={() => { setSearch(""); go(clearAll()); setOpen(false); }}>Clear all</Button>
              <Button className="flex-1" onClick={() => {
                // Drop answer filters with nothing ticked.
                const answers = Object.fromEntries(Object.entries(draft.answers).filter(([, v]) => v.length));
                setSearch(draft.q);
                go({ ...draft, q: draft.q.trim(), answers });
                setOpen(false);
              }}>Apply filters</Button>
            </div>
          </SheetContent>
        </Sheet>

        {exportUrl ? (
          <Button asChild variant="outline" className="sm:ml-auto">
            <a href={exportUrl} download><Download /> Export CSV</a>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
        {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating" /> : null}
        <span className="text-muted-foreground">
          <strong className="text-foreground">{matching}</strong> {matching === 1 ? "response" : "responses"} match
        </span>
        {chips.map((c) => (
          <Button key={c.key} type="button" size="sm" variant="secondary" className="h-7 max-w-full gap-1 px-2" onClick={c.clear} aria-label={`Remove filter ${c.label}`}>
            <span className="truncate">{c.label}</span> <X className="size-3 shrink-0" />
          </Button>
        ))}
        {chips.length > 1 ? (
          <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => { setSearch(""); go(clearAll()); }}>Clear all</Button>
        ) : null}
      </div>
    </div>
  );
}

function shorten(text: string, max = 40) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function PickOne({ value, onChange, options, anyLabel }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; anyLabel: string }) {
  return (
    <Select value={value || ANY} onValueChange={(v) => onChange(v === ANY ? "" : v)}>
      <SelectTrigger className="w-full capitalize"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value} className="capitalize">{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function NumberInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return <Input type="number" inputMode="numeric" min={0} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))} />;
}
