import { CheckCircle2, CircleDashed, Download } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/settings-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/admin/auth";
import { loadSettings } from "@/lib/admin/data";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await loadSettings();
  const integrations = [
    { name: "Google Analytics 4", ok: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID), env: "NEXT_PUBLIC_GA_MEASUREMENT_ID" },
    { name: "PostHog", ok: Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY), env: "NEXT_PUBLIC_POSTHOG_KEY" },
  ];
  return (
    <div className="grid gap-6">
      <PageHeader title="Settings" description="Collection, retention and exports." />
      <Card>
        <CardHeader><CardTitle className="text-base">Collection and retention</CardTitle></CardHeader>
        <CardContent><SettingsForm initial={settings} /></CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data export</CardTitle>
          <CardDescription>CSV files are generated on request for administrators only. Free text is escaped against spreadsheet formula injection.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><a href="/api/admin/export?type=responses" download><Download /> All responses</a></Button>
          <Button asChild variant="outline"><a href="/api/admin/export?type=timings" download><Download /> Question timings</a></Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Analytics integrations</CardTitle>
          <CardDescription>Both load only for participants who opted in. Answers are never sent.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {integrations.map((i) => (
            <div key={i.name} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span className="font-medium">{i.name}</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {i.ok ? <CheckCircle2 className="size-4 text-chart-2" aria-hidden /> : <CircleDashed className="size-4" aria-hidden />}
                {i.ok ? "Configured" : <>Not configured (<code className="font-mono text-xs">{i.env}</code>)</>}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
