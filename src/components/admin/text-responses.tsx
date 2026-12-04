"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "./ui";

export type TextItem = { id: string; text: string };

/** Searchable list of free-text answers. Runs entirely in the browser; nothing is sent to third parties. */
export function TextResponses({ items, exportHref }: { items: TextItem[]; exportHref: string }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? items.filter((i) => i.text.toLowerCase().includes(needle)) : items;
  }, [items, q]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search responses" placeholder="Search responses" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="text-sm text-muted-foreground" aria-live="polite">{shown.length} of {items.length}</span>
        <Button asChild variant="outline" className="ml-auto">
          <a href={exportHref} download><Download /> Export CSV</a>
        </Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState compact title={items.length ? "No matches" : "No text responses yet"} />
      ) : (
        <ul className="grid gap-2">
          {shown.map((i) => (
            <li key={i.id} className="rounded-lg border p-3">
              <p className="whitespace-pre-wrap break-words">{i.text}</p>
              <a href={`/admin/responses/${i.id}`} className="mt-1 inline-block font-mono text-xs text-muted-foreground underline-offset-4 hover:underline">{i.id.slice(0, 8)}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
