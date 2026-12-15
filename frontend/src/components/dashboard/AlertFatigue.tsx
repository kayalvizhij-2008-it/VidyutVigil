"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function AlertFatigue() {
  const [raw, setRaw] = useState(true);
  const [data, setData] = useState<{ raw_alert_count: number; deduplicated_count: number; suppressed_count: number; groups: Array<{ feeder: string; count: number; dtr_ids: string[] }> } | null>(null);
  useEffect(() => { api.alerts(24).then(setData).catch(() => setData(null)); }, []);
  if (!data) return <p className="text-sm text-slate-400">Loading alerts…</p>;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button onClick={() => setRaw(true)} className={`rounded px-2 py-1 text-xs ${raw ? "bg-emerald-500/20 text-champagne" : "text-slate-400"}`}>All raw signals</button>
        <button onClick={() => setRaw(false)} className={`rounded px-2 py-1 text-xs ${!raw ? "bg-emerald-500/20 text-champagne" : "text-slate-400"}`}>Alert fatigue guard active</button>
      </div>
      <p className="text-sm text-slate-300">
        Raw: {data.raw_alert_count} · Deduplicated: {data.deduplicated_count} · Suppressed: {data.suppressed_count}
      </p>
      {!raw && (
        <ul className="text-xs text-slate-400">
          {data.groups.map((g) => <li key={g.feeder}>{g.feeder}: {g.count} ({g.dtr_ids.join(", ")})</li>)}
        </ul>
      )}
      {raw && <p className="text-xs text-slate-500">Showing all {data.raw_alert_count} raw high-risk signals.</p>}
    </div>
  );
}
