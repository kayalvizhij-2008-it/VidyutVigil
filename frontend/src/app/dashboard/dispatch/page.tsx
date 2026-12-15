"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import DispatchOptimizerPanel from "@/components/dashboard/DispatchOptimizerPanel";
import { shapPlainEnglish } from "@/components/dashboard/ShapDriverChart";
import { useToast } from "@/components/layout/Toasts";
import { api } from "@/lib/api";
import { MOCK_DTRS } from "@/lib/mock";
import { badgeClass, formatINR, formatProbability, riskColor } from "@/lib/format";
import type { DTRResponse } from "@/types/vidyut";

/** Field checklist derived from the recommended playbook + NLP fault tags. */
function checklistFor(d: DTRResponse): string[] {
  const action = d.recommendation ?? d.recommended_actions[0] ?? "Routine Watch";
  const items = new Set<string>();
  if (action.includes("Swap")) items.add("Isolate & earth the DTR; arrange crane + replacement unit");
  if (action.includes("Load Balancing")) items.add("Measure phase-wise LT currents; redistribute load to H/V phase");
  if (action.includes("Oil") || action.includes("Bushing")) {
    items.add("Check oil level & sample for BDV/moisture; inspect lid gasket seepage");
    items.add("Torque-check HV/LV jumper connections; inspect bushing sheds for tracking");
  }
  if (d.nlp_tags.includes("lt_fuse_blow")) items.add("Replace & torque LT fuse links; log blow count");
  if (d.nlp_tags.includes("earthing_defect")) items.add("Measure earth electrode resistance; repair earthing lead");
  if (d.nlp_tags.includes("frequent_tripping")) items.add("Review relay/protection settings & trip history");
  items.add("Record pre/post load factor, oil temp and ambient for the health model");
  items.add("Photograph nameplate & bushing condition for the asset file");
  return [...items];
}

export default function DispatchPage() {
  const toast = useToast();
  const [selected, setSelected] = useState<DTRResponse | null>(null);
  const [approved, setApproved] = useState<Record<string, boolean>>({});
  const [dtrs, setDtrs] = useState<DTRResponse[]>(MOCK_DTRS);
  const [live, setLive] = useState(false);
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState("all");
  const [division, setDivision] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [confidence, setConfidence] = useState("all");

  useEffect(() => {
    const ac = new AbortController();
    api.listDTRs(ac.signal).then((rows) => { if (rows.length) { setDtrs(rows); setLive(true); } }).catch(() => {});
    api.listApprovals().then((rows) => {
      const map: Record<string, boolean> = {};
      rows.forEach((r) => { map[r.dtr_id] = r.approved; });
      setApproved(map);
    }).catch(() => {});
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const divisions = useMemo(() => [...new Set(dtrs.map((d) => d.division))], [dtrs]);
  const actions = useMemo(
    () => [...new Set(dtrs.flatMap((d) => d.recommended_actions))],
    [dtrs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dtrs.filter((d) => {
      if (q && !`${d.dtr_id} ${d.feeder} ${d.division}`.toLowerCase().includes(q)) return false;
      if (tier === "high" && d.failure_probability < 0.7) return false;
      if (tier === "medium" && (d.failure_probability < 0.45 || d.failure_probability >= 0.7)) return false;
      if (tier === "low" && d.failure_probability >= 0.45) return false;
      if (division !== "all" && d.division !== division) return false;
      if (actionFilter !== "all" && !d.recommended_actions.includes(actionFilter) && d.recommendation !== actionFilter) return false;
      if (confidence !== "all" && d.data_confidence_badge !== confidence) return false;
      return true;
    }).sort((a, b) => b.failure_probability - a.failure_probability);
  }, [dtrs, query, tier, division, actionFilter, confidence]);

  const selectCls = "rounded-lg border border-white/15 bg-[#0D1424] px-3 py-2 text-sm text-slate-200";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Prioritised Dispatch &amp; Resource Optimiser</h1>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${live ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
          {live ? "Live backend data" : "Sample data (backend offline)"}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-400">
        Search/filter the priority queue, then set weekly crew-days &amp; spare DTRs below — the optimiser
        schedules by Expected Net Value and defers what does not fit. Every work order needs human approval.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <input
          type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search DTR ID / feeder / division…"
          aria-label="Search DTRs"
          className="w-full rounded-lg border border-white/15 bg-[#0D1424] px-3 py-2 text-sm sm:w-64"
        />
        <select aria-label="Risk tier" value={tier} onChange={(e) => setTier(e.target.value)} className={selectCls}>
          <option value="all">All risk tiers</option>
          <option value="high">High (≥70%)</option>
          <option value="medium">Medium (45–70%)</option>
          <option value="low">Low (&lt;45%)</option>
        </select>
        <select aria-label="Division" value={division} onChange={(e) => setDivision(e.target.value)} className={selectCls}>
          <option value="all">All divisions</option>
          {divisions.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select aria-label="Recommended action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className={selectCls}>
          <option value="all">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select aria-label="Data confidence" value={confidence} onChange={(e) => setConfidence(e.target.value)} className={selectCls}>
          <option value="all">All confidence</option>
          <option>High</option><option>Moderate</option><option>Sparse</option>
        </select>
        <span className="tnum self-center text-sm text-slate-400">
          {filtered.length} of {dtrs.length} DTRs
        </span>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#0D1424] shadow-sm">
        <table className="w-full min-w-[860px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.03] text-slate-400">
              <th className="px-4 py-3 font-semibold">DTR</th>
              <th className="px-3 py-3 font-semibold">Division / Feeder</th>
              <th className="px-3 py-3 font-semibold">30-day risk</th>
              <th className="px-3 py-3 font-semibold">Health</th>
              <th className="px-3 py-3 font-semibold">Confidence</th>
              <th className="px-3 py-3 font-semibold">Recommended action</th>
              <th className="px-3 py-3 font-semibold">Expected net value</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr
                key={d.dtr_id}
                onClick={() => setSelected(d)}
                className={`cursor-pointer border-b border-white/5 transition-colors hover:bg-emerald-400/[0.06] ${selected?.dtr_id === d.dtr_id ? "bg-emerald-400/[0.08]" : ""}`}
                aria-label={`Open work-order inspector for ${d.dtr_id}`}
              >
                <td className="px-4 py-2.5">
                  <Link href={`/dashboard/assets/${d.dtr_id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-[12px] font-bold text-champagne hover:underline">
                    {d.dtr_id}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-slate-300">{d.division} · {d.feeder}</td>
                <td className="px-3 py-2.5">
                  <span className={`tnum rounded-full border px-2 py-0.5 text-[12px] font-bold ${riskColor(d.failure_probability)}`}>
                    {formatProbability(d.failure_probability)}
                  </span>
                </td>
                <td className="tnum px-3 py-2.5 font-semibold">{d.health_score}/100</td>
                <td className="px-3 py-2.5">
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass(d.data_confidence_badge)}`}>
                    {d.data_confidence_badge}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-slate-300">{d.recommendation ?? d.recommended_actions[0] ?? "Routine Watch"}</td>
                <td className="tnum px-3 py-2.5 font-semibold">{d.expected_net_value != null ? formatINR(d.expected_net_value) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="px-4 py-6 text-sm text-slate-400">No DTRs match these filters.</p>}
      </div>

      <div className="mt-4">
        <DispatchOptimizerPanel dtrs={dtrs} />
      </div>

      {/* Split-view work-order drawer — table scroll position is preserved. */}
      {selected && (
        <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px]" onMouseDown={() => setSelected(null)}>
          <aside
            className="drawer-in absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#0D1424] shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={`Work-order inspector ${selected.dtr_id}`}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 border-b border-white/10 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-lg font-bold text-slate-50">{selected.dtr_id}</p>
                <p className="truncate text-[13px] text-slate-400">{selected.division} · {selected.feeder} · {selected.capacity_kva ?? "—"} kVA</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close work-order inspector" className="rounded-md p-1 text-slate-500 hover:bg-white/5 hover:text-slate-100">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`tnum rounded-full border px-2.5 py-1 text-[13px] font-bold ${riskColor(selected.failure_probability)}`}>
                  {formatProbability(selected.failure_probability)} / 30 d
                </span>
                <span className="tnum rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[13px] font-semibold text-slate-200">
                  Health {selected.health_score}/100
                </span>
                <span className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${badgeClass(selected.data_confidence_badge)}`}>
                  {selected.data_confidence_badge} confidence
                </span>
              </div>

              <section aria-label="Top SHAP drivers">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-champagne">Why this DTR — top SHAP drivers</h3>
                <ul className="mt-2 space-y-1.5">
                  {selected.shap_drivers.slice(0, 3).map((s) => (
                    <li key={s.feature} className="rounded-lg bg-white/[0.03] px-3 py-2 text-[13px] text-slate-300">{shapPlainEnglish(s)}</li>
                  ))}
                  {selected.shap_drivers.length === 0 && <li className="text-[13px] text-slate-500">No drivers available.</li>}
                </ul>
              </section>

              <section aria-label="Technician note tags">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-champagne">Technician-note NLP tags</h3>
                {selected.maintenance_notes && (
                  <p className="mt-2 rounded-lg bg-white/[0.03] px-3 py-2 text-[13px] italic leading-relaxed text-slate-300">“{selected.maintenance_notes}”</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selected.nlp_tags.map((t) => (
                    <span key={t} className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[12px] font-semibold text-amber-200">
                      {t.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </section>

              <section aria-label="Recommended field checklist">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-champagne">Recommended field checklist</h3>
                <p className="mt-1 text-[13px] font-semibold text-slate-200">{selected.recommendation ?? selected.recommended_actions[0]}</p>
                <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-slate-400">
                  {checklistFor(selected).map((item) => (
                    <li key={item} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />{item}</li>
                  ))}
                </ul>
              </section>

              <p className="tnum rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-200">
                Expected net value: <strong>{selected.expected_net_value != null ? formatINR(selected.expected_net_value) : "—"}</strong>
                <span className="block text-[12px] text-emerald-300/70">EV = p<sub>fail</sub> × Δrisk × (failure + outage cost) − action cost</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(approved[selected.dtr_id])}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setApproved((s) => ({ ...s, [selected.dtr_id]: val }));
                    api.approveWorkOrder(selected.dtr_id, val).catch(() => {});
                    toast(val
                      ? `Work order for ${selected.dtr_id} approved (human-in-the-loop)`
                      : `Approval withdrawn for ${selected.dtr_id}`);
                  }}
                  className="h-4 w-4 accent-emerald-400"
                />
                Approve work order
              </label>
              <Link
                href={`/dashboard/assets/${selected.dtr_id}`}
                className="ml-auto rounded-lg border border-white/15 px-3.5 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5"
              >
                Full asset inspector →
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
