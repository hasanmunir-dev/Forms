import Link from "next/link";
import { Inbox, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RANGES, type RangeKey } from "@/lib/admin/range";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function StatCard({ label, value, hint, icon }: { label: string; value: React.ReactNode; hint?: string; icon?: React.ReactNode }) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardDescription>{label}</CardDescription>
        {icon ? <span className="text-muted-foreground" aria-hidden>{icon}</span> : null}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

export function ChartCard({ title, description, children, className, empty }: { title: string; description?: string; children: React.ReactNode; className?: string; empty?: boolean }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{empty ? <EmptyState title="No data yet" description="This chart fills in as responses arrive." compact /> : children}</CardContent>
    </Card>
  );
}

export function EmptyState({ title, description, compact }: { title: string; description?: string; compact?: boolean }) {
  return (
    <div className={cn("grid justify-items-center gap-2 text-center text-muted-foreground", compact ? "py-8" : "py-16")}>
      <Inbox className="size-8" aria-hidden />
      <p className="font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-sm">{description}</p> : null}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", description }: { title?: string; description?: string }) {
  return (
    <div role="alert" className="grid justify-items-center gap-2 rounded-xl border border-destructive/30 py-12 text-center">
      <TriangleAlert className="size-8 text-destructive" aria-hidden />
      <p className="font-medium">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function RangeSelect({ basePath, current, extra }: { basePath: string; current: RangeKey; extra?: Record<string, string> }) {
  return (
    <nav aria-label="Date range" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
      {RANGES.map((r) => {
        const qs = new URLSearchParams({ ...extra, range: r.key }).toString();
        return (
          <Button key={r.key} asChild size="sm" variant={r.key === current ? "default" : "ghost"} className="h-7">
            <Link href={`${basePath}?${qs}`} aria-current={r.key === current ? "true" : undefined} scroll={false}>
              {r.label}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}

export function PageSkeleton() {
  return (
    <div className="grid gap-6" role="status" aria-label="Loading">
      <div className="grid gap-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

export function SetupNotice() {
  return (
    <div className="mx-auto grid max-w-xl gap-3 py-24">
      <ErrorState
        title="Supabase is not configured"
        description="Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and PSEUDONYM_SECRET in .env.local, run the migrations in supabase/migrations, then restart. See docs/SETUP.md."
      />
    </div>
  );
}
