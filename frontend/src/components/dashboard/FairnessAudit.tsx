"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function FairnessAudit() {
  const [data, setData] = useState<{ by_discom: Array<{ discom: string; n: number; high: number; sparse: number; avg_risk: number }>; total: number } | null>(null);

  useEffect(() => {
    let active = true;
    api.fairnessSummary().then((d) => { if (active) setData(d); }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!data) {
    return <p className="mt-3 text-sm text-slate-400">Loading fairness summary… (backend offline → run backend for live data)</p>;
  }

  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-white/10 text-slate-400">
            <th className="py-2 pr-3 font-semibold">DISCOM</th>
            <th className="py-2 pr-3 font-semibold">DTRs</th>
            <th className="py-2 pr-3 font-semibold">High risk (≥70%)</th>
            <th className="py-2 pr-3 font-semibold">Sparse telemetry</th>
            <th className="py-2 font-semibold">Avg risk %</th>
          </tr>
        </thead>
        <tbody>
          {data.by_discom.map((r) => (
            <tr key={r.discom} className="border-b border-white/5">
              <td className="py-2 pr-3 font-mono text-[12px]">{r.discom}</td>
              <td className="tnum py-2 pr-3">{r.n}</td>
              <td className="tnum py-2 pr-3 text-red-300">{r.high}</td>
              <td className="tnum py-2 pr-3 text-amber-300">{r.sparse}</td>
              <td className="tnum py-2">{r.avg_risk}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tnum mt-2 text-[11px] text-slate-500">Total assets in scope: {data.total}</p>
    </div>
  );
}
