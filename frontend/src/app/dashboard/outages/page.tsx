"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/layout/Toasts";

export default function OutagesPage() {
  const [data, setData] = useState<{ events: Array<{ feeder: string; division: string; status: string; high_risk_dtrs: string[]; total_dtrs: number }> } | null>(null);
  const [feeder, setFeeder] = useState("");
  const toast = useToast();

  const load = () => api.outagesCorrelation().then(setData).catch(() => setData({ events: [] }));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#171715]">Outage correlation</h1>
      <p className="text-sm text-slate-400">High-risk DTRs on or adjacent to active feeder faults.</p>
      <div className="flex gap-2">
        <input value={feeder} onChange={(e) => setFeeder(e.target.value)} placeholder="Feeder name" className="rounded border border-white/15 bg-[#FFFFFF] px-3 py-1.5 text-sm" />
        <button onClick={async () => { if (!feeder) return; await api.simulateOutage(feeder); toast("Outage simulated"); load(); }} className="rounded bg-emerald-500/20 px-3 py-1.5 text-sm text-champagne">Simulate event</button>
      </div>
      <div className="grid gap-3">
        {(data?.events ?? []).map((e, i) => (
          <div key={i} className="rounded-xl border border-white/10 bg-[#FFFFFF] p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#171715]">{e.feeder}</span>
              <span className="text-xs text-slate-400">{e.status} · {e.total_dtrs} DTRs</span>
            </div>
            <p className="mt-2 text-sm text-red-300">High-risk: {e.high_risk_dtrs.join(", ") || "none"}</p>
          </div>
        ))}
        {!data?.events?.length && <p className="text-sm text-slate-400">No active outage events. Simulate one above.</p>}
      </div>
    </div>
  );
}
