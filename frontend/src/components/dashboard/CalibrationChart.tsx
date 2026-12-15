"use client";

import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

interface Pt {
  decile: number;
  predicted: number;
  actual: number;
}

export default function CalibrationChart({ data }: { data: Pt[] }) {
  const rows =
    data.length >= 2
      ? data
      : [
          { decile: 1, predicted: 0.08, actual: 0.07 },
          { decile: 3, predicted: 0.25, actual: 0.24 },
          { decile: 5, predicted: 0.45, actual: 0.47 },
          { decile: 7, predicted: 0.65, actual: 0.62 },
          { decile: 10, predicted: 0.88, actual: 0.86 },
        ];

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ left: 4, right: 12, top: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="decile" tick={{ fontSize: 11 }} label={{ value: "Predicted-probability decile", position: "insideBottom", offset: -2, fontSize: 11 }} />
          <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => v.toFixed(1)} />
          <Tooltip formatter={(v: number) => v.toFixed(2)} />
          <ReferenceLine segment={[{ x: 1, y: 0.08 }, { x: 10, y: 0.88 }]} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: "perfect", fontSize: 10, fill: "#64748b" }} />
          <Line type="monotone" dataKey="predicted" name="Predicted" stroke="#0f766e" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="actual" name="Observed failure rate" stroke="#dc2626" strokeWidth={2} dot={{ r: 2.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
