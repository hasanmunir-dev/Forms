import type { FunnelStage } from "@/lib/analytics/compute";

export function FunnelView({ stages }: { stages: FunnelStage[] }) {
  const max = Math.max(1, ...stages.map((s) => s.entered));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="sr-only">Questionnaire funnel</caption>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Stage</th>
            <th className="w-1/3 py-2 pr-3 font-medium">Participants entering</th>
            <th className="px-3 py-2 text-right font-medium">Exited</th>
            <th className="px-3 py-2 text-right font-medium">Conversion</th>
            <th className="px-3 py-2 text-right font-medium">Drop-off</th>
            <th className="py-2 pl-3 text-right font-medium">Of first stage</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((s) => (
            <tr key={s.id} className="border-b last:border-0">
              <th scope="row" className="py-2 pr-3 text-left font-medium">{s.label}</th>
              <td className="py-2 pr-3">
                <div className="flex items-center gap-2">
                  <div className="h-5 flex-1 rounded bg-muted" aria-hidden>
                    <div className="h-5 rounded bg-chart-1" style={{ width: `${(s.entered / max) * 100}%` }} />
                  </div>
                  <span className="w-10 text-right tabular-nums">{s.entered}</span>
                </div>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{s.exited}</td>
              <td className="px-3 py-2 text-right tabular-nums">{s.conversion.toFixed(1)}%</td>
              <td className="px-3 py-2 text-right tabular-nums">{s.dropOff.toFixed(1)}%</td>
              <td className="py-2 pl-3 text-right tabular-nums">{s.fromStart.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
