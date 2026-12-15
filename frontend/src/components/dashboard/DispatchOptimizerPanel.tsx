"use client";

import { useEffect, useMemo, useState } from "react";
import type { DTRResponse, DispatchResponse } from "@/types/vidyut";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useToast } from "@/components/layout/Toasts";

const ACTION_CREW: Record<string, number> = {
  "Load Balancing & Phase Redistribution": 2,
  "Oil Level / Bushing & Jumper Inspection": 1,
  "Priority Pre-Peak DTR Swap": 5,
  "Routine Watch": 0,
};

function localPlan(dtrs: DTRResponse[], crewDays: number, spares: number): DispatchResponse {
  const cands = dtrs
    .map((d) => ({
      d,
      action: d.recommended_actions[0] ?? d.recommendation ?? "Routine Watch",
      ev: d.expected_net_value ?? 0,
    }))
    .sort((a, b) => b.ev - a.ev);
  let crew = crewDays;
  let spare = spares;
  const assignments: DispatchResponse["assignments"] = [];
  const deferred: string[] = [];
  for (const c of cands) {
    const cd = ACTION_CREW[c.action] ?? 2;
    const usesSpare = c.action === "Priority Pre-Peak DTR Swap";
    if (cd > crew || (usesSpare && spare <= 0)) {
      deferred.push(c.d.dtr_id);
      continue;
    }
    crew -= cd;
    if (usesSpare) spare -= 1;
    assignments.push({
      dtr_id: c.d.dtr_id,
      action: c.action,
      priority: assignments.length + 1,
      expected_net_value: c.ev,
      status: "pending",
      reason: `Risk ${(c.d.failure_probability * 100).toFixed(0)}% · ${c.d.division} · ${c.d.feeder}`,
    });
  }
  return { assignments, deferred, total_crew_days_used: crewDays - crew, total_actions: assignments.length };
}

export default function DispatchOptimizerPanel({ dtrs }: { dtrs: DTRResponse[] }) {
  const toast = useToast();
  const [crewDays, setCrewDays] = useState(12);
  const [spares, setSpares] = useState(2);
  const [plan, setPlan] = useState<DispatchResponse | null>(null);
  const [source, setSource] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [approved, setApproved] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    api.listApprovals().then((rows) => {
      if (!active) return;
      const map: Record<string, boolean> = {};
      rows.forEach((r) => { map[r.dtr_id] = r.approved; });
      setApproved(map);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const fallback = useMemo(() => localPlan(dtrs, crewDays, spares), [dtrs, crewDays, spares]);
  const shown = plan ?? fallback;
  const totalEv = shown.assignments.reduce((s, a) => s + Math.max(0, a.expected_net_value), 0);

  /** Local CSV generated from the currently shown plan (works offline too). */
  function downloadLocalCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const header = "priority,dtr_id,action,expected_net_value_inr,reason,status";
    const rows = shown.assignments.map((a) =>
      [a.priority, a.dtr_id, a.action, Math.round(a.expected_net_value), a.reason, approved[a.dtr_id] ? "approved" : a.status]
        .map(esc).join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "work_orders.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  /** Backend-first CSV export with a local fallback so the demo never dead-ends. */
  async function exportCsv() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
      const res = await fetch(`${base}/api/v1/export/work-orders.csv`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "work_orders.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast("Work-orders CSV exported (live backend)");
    } catch {
      downloadLocalCsv();
      toast("Backend offline — work-orders CSV generated locally from the shown plan");
    }
  }

  async function run() {
    setLoading(true);
    try {
      const res = await api.optimizeDispatch({
        dtrs: dtrs.map((d) => ({
          dtr_id: d.dtr_id, division: d.division, circle: d.circle, sub_division: d.sub_division,
          feeder: d.feeder, capacity_kva: d.capacity_kva, age_years: d.age_years,
          feeder_load_kw: d.feeder_load_kw, ambient_temp_c: d.ambient_temp_c, oil_temp_c: d.oil_temp_c,
          past_fault_count: d.past_fault_count, maintenance_notes: d.maintenance_notes,
          risk_score_30d: d.risk_score_30d, health_index: d.health_index,
          data_confidence: d.data_confidence, latitude: d.latitude, longitude: d.longitude,
        })),
        weekly_crew_days: crewDays,
        spare_transformers: spares,
      });
      setPlan(res);
      setSource("Live plan from POST /api/v1/optimize/dispatch");
      toast(`Dispatch optimised — ${res.total_actions} work orders scheduled within ${crewDays} crew-days`);
    } catch {
      setPlan(null);
      setSource("Backend offline — showing equivalent local optimiser (same EV ranking & constraints).");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Crew and spare optimiser">
      <div className="flex flex-wrap items-end gap-5">
        <div>
          <label htmlFor="crew-days" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">
            Weekly crew-days available
          </label>
          <input
            id="crew-days" type="range" min={0} max={60} step={1} value={crewDays}
            onChange={(e) => { setCrewDays(Number(e.target.value)); setPlan(null); }}
            className="mt-1 block w-56 accent-emerald-400"
          />
          <span className="tnum text-sm font-bold">{crewDays} crew-days</span>
        </div>
        <div>
          <label htmlFor="spares" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">
            Spare DTRs available
          </label>
          <input
            id="spares" type="range" min={0} max={10} step={1} value={spares}
            onChange={(e) => { setSpares(Number(e.target.value)); setPlan(null); }}
            className="mt-1 block w-44 accent-emerald-400"
          />
          <span className="tnum text-sm font-bold">{spares} spare DTR{spares === 1 ? "" : "s"}</span>
        </div>
        <button
          type="button" onClick={run} disabled={loading}
          className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-[#F8F7F4] hover:bg-champagne disabled:opacity-50"
        >
          {loading ? "Optimising…" : "Run optimiser"}
        </button>
        <button
          type="button"
          onClick={exportCsv}
          className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/[0.03]"
        >
          Export work orders (CSV)
        </button>
      </div>

      <p className="mt-3 text-[13px] text-slate-400">
        Ranking rule: <span className="font-medium">EV = p<sub>fail,30d</sub> × Δrisk<sub>mitigation</sub> × C<sub>failure+outage</sub> − C<sub>action</sub></span>,
        greedily scheduled within crew-day &amp; spare-DTR constraints.{" "}
        <span className="tnum font-semibold text-[#171715]">
          Scheduled: {shown.total_actions} · Crew used: {shown.total_crew_days_used}/{crewDays} · Portfolio EV: {formatINR(totalEv)}
        </span>
      </p>
      {source && <p className="mt-1 text-[12px] italic text-slate-400">{source}</p>}

      {/* Visual allocation bar: scheduled EV work vs deferred, crew + spares usage. */}
      <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-4" aria-label="Capacity allocation">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Crew-day allocation</p>
          <p className="tnum text-[12px] text-slate-400">
            Scheduled <strong className="text-emerald-300">{shown.total_crew_days_used}/{crewDays} crew-days</strong>
            {" · "}Deferred <strong className="text-amber-300">{shown.deferred.length} DTR(s)</strong>
            {" · "}Portfolio EV <strong className="text-champagne">{formatINR(totalEv)}</strong>
          </p>
        </div>
        <div className="mt-2 flex h-3.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`Crew utilisation ${crewDays ? Math.round((shown.total_crew_days_used / crewDays) * 100) : 0} percent`}>
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${crewDays ? Math.min(100, (shown.total_crew_days_used / crewDays) * 100) : 0}%` }}
          />
          <div className="h-full flex-1 bg-[repeating-linear-gradient(45deg,rgba(245,158,11,0.25),rgba(245,158,11,0.25)_6px,transparent_6px,transparent_12px)]" aria-hidden />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-400" aria-hidden />Scheduled high-EV work orders</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-400/60" aria-hidden />Deferred / unallocated capacity</span>
          <span className="tnum">Spare DTRs committed: <strong className="text-slate-300">{shown.assignments.filter((a) => a.action === "Priority Pre-Peak DTR Swap").length}/{spares}</strong></span>
        </div>
      </div>

      {shown.assignments.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">DTR</th>
                <th className="py-2 pr-3 font-semibold">Action (playbook)</th>
                <th className="py-2 pr-3 font-semibold">Expected net value</th>
                <th className="py-2 pr-3 font-semibold">Why</th>
                <th className="py-2 font-semibold">Approve (human-in-loop)</th>
              </tr>
            </thead>
            <tbody>
              {shown.assignments.map((a) => (
                <tr key={a.dtr_id} className="border-b border-white/5">
                  <td className="tnum py-2 pr-3">{a.priority}</td>
                  <td className="py-2 pr-3 font-mono text-[12px]">{a.dtr_id}</td>
                  <td className="py-2 pr-3">{a.action}</td>
                  <td className="tnum py-2 pr-3 font-semibold">{formatINR(a.expected_net_value)}</td>
                  <td className="py-2 pr-3 text-slate-400">{a.reason}</td>
                  <td className="py-2">
                    <input
                      type="checkbox" aria-label={`Approve ${a.dtr_id}`}
                      checked={Boolean(approved[a.dtr_id])}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setApproved((s) => ({ ...s, [a.dtr_id]: val }));
                        api.approveWorkOrder(a.dtr_id, val).catch(() => {});
                        toast(val
                          ? `Work order ${a.dtr_id} approved (human-in-the-loop)`
                          : `Approval withdrawn for ${a.dtr_id}`);
                      }}
                      className="h-4 w-4 accent-emerald-400"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-400">No DTRs can be scheduled under current constraints — increase crew-days or spares.</p>
      )}

      {shown.deferred.length > 0 && (
        <p className="mt-3 text-[13px] text-amber-300">
          Deferred (constraints): <span className="font-mono text-[12px]">{shown.deferred.join(", ")}</span>
        </p>
      )}
      {shown.crew_routes && shown.crew_routes.length > 0 && (
        <div className="mt-4 rounded-lg border border-white/5 bg-[#F8F7F4] p-3">
          <h3 className="text-sm font-semibold text-[#171715]">Crew routes (travel-time aware)</h3>
          {shown.crew_routes.map((r) => (
            <div key={r.crew} className="mt-2 text-[12px] text-slate-300">
              <span className="font-semibold text-champagne">{r.crew}</span> — {r.total_route_km} km, {r.estimated_shift_hours} h shift
              <span className="ml-2 font-mono text-[11px] text-slate-500">{r.stops.map((s) => s.dtr_id).join(" → ")}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
