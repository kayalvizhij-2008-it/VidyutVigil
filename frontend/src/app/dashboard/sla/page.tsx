"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function SLAPage() {
  const [rows, setRows] = useState<Array<{ division: string; mttr_hours: number; mtti_hours: number; compliance_pct: number; breaches: number }>>([]);
  useEffect(() => { api.slaDivisions().then(setRows).catch(() => setRows([])); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#F8FAFC]">Division SLA</h1>
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D1424]">
        <table className="w-full text-sm">
          <thead className="text-slate-400">
            <tr><th className="p-3 text-left">Division</th><th className="p-3">MTTR (h)</th><th className="p-3">MTTI (h)</th><th className="p-3">Compliance %</th><th className="p-3">Breaches</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.division} className="border-t border-white/5">
                <td className="p-3 font-mono text-xs">{r.division}</td>
                <td className="tnum p-3 text-center">{r.mttr_hours}</td>
                <td className="tnum p-3 text-center">{r.mtti_hours}</td>
                <td className="tnum p-3 text-center">{r.compliance_pct}</td>
                <td className="tnum p-3 text-center text-red-300">{r.breaches}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
