"use client";

import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ShapDriver } from "@/types/vidyut";

export function shapPlainEnglish(d: ShapDriver): string {
  const pct = Math.round(Math.abs(d.value) * 100);
  const dir = d.value >= 0 ? "raises" : "lowers";
  return `${d.feature} ${dir} risk (${d.magnitude} impact, ~${pct}% contribution in sample model)`;
}

export default function ShapDriverChart({ drivers }: { drivers: ShapDriver[] }) {
  const data = [...drivers]
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 5)
    .map((d) => ({
      name: d.feature.length > 34 ? `${d.feature.slice(0, 32)}…` : d.feature,
      value: Math.round(d.value * 100),
      full: d.feature,
      magnitude: d.magnitude,
    }));

  if (data.length === 0) {
    return <p className="text-sm text-slate-400">No SHAP drivers available for this record.</p>;
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
            <XAxis type="number" domain={[-100, 100]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} />
            <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} />
            <Tooltip
              formatter={(v: number, _n, item) => [
                `${v}% risk contribution`,
                (item?.payload as { full?: string })?.full ?? "",
              ]}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.value >= 0 ? "#dc2626" : "#059669"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 space-y-1 text-[13px] text-slate-300">
        {drivers.slice(0, 3).map((d) => (
          <li key={d.feature} className="rounded-md bg-white/[0.03] px-2.5 py-1.5">
            {shapPlainEnglish(d)}
          </li>
        ))}
      </ul>
    </div>
  );
}
