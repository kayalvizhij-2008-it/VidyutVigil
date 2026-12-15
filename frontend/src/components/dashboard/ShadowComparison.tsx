"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function ShadowComparisonPanel() {
  const [data, setData] = useState<{ disagreement_count: number; topk_rank_flips: number; mean_delta: number; rows: Array<{ dtr_id: string; champion: number; shadow: number; delta: number }> } | null>(null);
  useEffect(() => { api.shadowComparison().then(setData).catch(() => setData(null)); }, []);
  if (!data) return <p className="text-sm text-slate-400">Loading shadow comparison…</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-300">Disagreements: {data.disagreement_count} · Rank flips: {data.topk_rank_flips} · Mean delta: {data.mean_delta}</p>
      <table className="w-full text-xs">
        <thead className="text-slate-400"><tr><th className="p-1 text-left">DTR</th><th>Champion</th><th>Shadow</th><th>Delta</th></tr></thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.dtr_id} className="border-t border-white/5">
              <td className="p-1 font-mono">{r.dtr_id}</td>
              <td className="tnum p-1 text-center">{r.champion}</td>
              <td className="tnum p-1 text-center">{r.shadow}</td>
              <td className="tnum p-1 text-center">{r.delta}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
