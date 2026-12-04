"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** A select bound to one URL query param; keeps every other param (filters) intact. */
export function ParamSelect({ param, label, value, options, placeholder }: { param: string; label: string; value: string; options: { value: string; label: string }[]; placeholder: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
      <Label className="flex items-center gap-1 text-xs text-muted-foreground">{label} {pending ? <Loader2 className="size-3 animate-spin" /> : null}</Label>
      <Select
        value={value}
        onValueChange={(v) => {
          const next = new URLSearchParams(sp.toString());
          next.set(param, v);
          start(() => router.push(`${pathname}?${next}`, { scroll: false }));
        }}
      >
        <SelectTrigger className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent className="max-h-72">
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
