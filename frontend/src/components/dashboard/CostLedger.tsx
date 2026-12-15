"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function CostLedgerPanel() {
  const [rows, setRows] = useState<Array<{ id: number; dtr_id: string; predicted_avoided_cost: number; actual_repair_cost: number; note: string }>>([]);
  const [dtrId, setDtrId] = useState("");
  const [cost, setCost] = useState("");
  const load = () => api.ledger().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={dtrId} onChange={(e) => setDtrId(e.target.value)} placeholder="DTR id" className="rounded border border-white/15 bg-[#0D1424] px-2 py-1 text-xs" />
        <input value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Actual cost" className="rounded border border-white/15 bg-[#0D1424] px-2 py-1 text-xs" />
        <button onClick={async () => { if (!dtrId || !cost) return; await api.closeWorkOrder(dtrId, Number(cost)); setDtrId(""); setCost(""); load(); }} className="rounded bg-emerald-500/20 px-2 py-1 text-xs text-champagne">Close WO</button>
      </div>
      <table className="w-full text-xs">
        <thead className="text-slate-400"><tr><th className="p-1 text-left">DTR</th><th>Predicted</th><th>Actual</th><th>Note</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-white/5">
              <td className="p-1 font-mono">{r.dtr_id}</td>
              <td className="tnum p-1 text-center">{r.predicted_avoided_cost}</td>
              <td className="tnum p-1 text-center">{r.actual_repair_cost}</td>
              <td className="p-1">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
