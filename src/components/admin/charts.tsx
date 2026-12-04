"use client";

import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "#0ea5e9", "#a855f7", "#f59e0b", "#64748b", "#14b8a6"];
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" } as const;
const TOOLTIP = { contentStyle: { borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 } } as const;

type Datum = Record<string, string | number | null>;

function Frame({ label, height, children }: { label: string; height: number; children: React.ReactElement }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ data, label }: { data: Datum[]; label: string }) {
  return (
    <Frame label={label} height={280}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="starts" name="Starts" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="completions" name="Completions" stroke="var(--chart-2)" strokeWidth={2} dot={false} />
      </LineChart>
    </Frame>
  );
}

export function CumulativeChart({ data, label }: { data: Datum[]; label: string }) {
  return (
    <Frame label={label} height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip {...TOOLTIP} />
        <Area type="monotone" dataKey="cumulativeParticipants" name="Total participants" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.15} strokeWidth={2} />
        <Bar dataKey="newParticipants" name="New participants" fill="var(--chart-2)" />
      </ComposedChart>
    </Frame>
  );
}

export function DonutChart({ data, label }: { data: { name: string; value: number }[]; label: string }) {
  return (
    <Frame label={label} height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} stroke="var(--background)">
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </Frame>
  );
}

/** Horizontal bars; `value` is the plotted number, `unit` appended in the tooltip. */
export function HBarChart({ data, label, unit = "", color = "var(--chart-1)", nameWidth = 150 }: { data: { name: string; value: number }[]; label: string; unit?: string; color?: string; nameWidth?: number }) {
  const height = Math.max(160, data.length * 34 + 24);
  return (
    <Frame label={label} height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={nameWidth} tick={AXIS} tickLine={false} axisLine={false} interval={0} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
        <Tooltip {...TOOLTIP} formatter={(v) => `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`} cursor={{ fill: "var(--muted)" }} />
        <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} />
      </BarChart>
    </Frame>
  );
}

export function VBarChart({ data, label, unit = "", color = "var(--chart-1)", dataKey = "value", name }: { data: Datum[]; label: string; unit?: string; color?: string; dataKey?: string; name?: string }) {
  return (
    <Frame label={label} height={280}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...TOOLTIP} formatter={(v) => `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`} cursor={{ fill: "var(--muted)" }} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </Frame>
  );
}

/** Stacked horizontal bars: one bar per row, one segment per series. */
export function StackedBarChart({ data, series, label, nameWidth = 130 }: { data: Datum[]; series: { key: string; label: string }[]; label: string; nameWidth?: number }) {
  const height = Math.max(200, data.length * 40 + 72);
  return (
    <Frame label={label} height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={nameWidth} tick={AXIS} tickLine={false} axisLine={false} interval={0} />
        <Tooltip {...TOOLTIP} cursor={{ fill: "var(--muted)" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {series.map((x, i) => (
          <Bar key={x.key} dataKey={x.key} name={x.label} stackId="a" fill={COLORS[i % COLORS.length]} />
        ))}
      </BarChart>
    </Frame>
  );
}
