"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ClipboardCopy, FileText, Printer, X } from "lucide-react";
import KpiStrip from "@/components/dashboard/KpiStrip";
import CalibrationChart from "@/components/dashboard/CalibrationChart";
import { api } from "@/lib/api";
import { MOCK_DTRS, MOCK_METRICS } from "@/lib/mock";
import { badgeClass, DISCOMS, discomOf, formatINR, formatProbability, riskColor } from "@/lib/format";
import { useToast } from "@/components/layout/Toasts";
import type { DTRResponse, ModelMetrics } from "@/types/vidyut";

export default function DashboardOverviewPage() {
  const toast = useToast();
  const [dtrs, setDtrs] = useState<DTRResponse[]>(MOCK_DTRS);
  const [metrics, setMetrics] = useState<ModelMetrics>(MOCK_METRICS);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [discom, setDiscom] = useState<(typeof DISCOMS)[number]>("All Odisha");
  const [circleFilter, setCircleFilter] = useState<string | null>(null);
  const [feederFilter, setFeederFilter] = useState<string | null>(null);
  const [divisionFilter, setDivisionFilter] = useState<string | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    api.listDTRs(ac.signal)
      .then((rows) => { if (rows.length) { setDtrs(rows); setLive(true); } })
      .catch(() => {})
      .finally(() => setLoading(false));
    api.modelMetrics().then(setMetrics).catch(() => {});
    return () => ac.abort();
  }, []);

  const scopedByDiscom = useMemo(
    () => (discom === "All Odisha" ? dtrs : dtrs.filter((d) => discomOf(d.division) === discom)),
    [dtrs, discom]
  );

  const circles = useMemo(
    () => [...new Set(scopedByDiscom.map((d) => d.circle).filter(Boolean))].sort(),
    [scopedByDiscom]
  );
  const feeders = useMemo(
    () => [...new Set(scopedByDiscom.map((d) => d.feeder).filter(Boolean))].sort(),
    [scopedByDiscom]
  );

  const scoped = useMemo(
    () => scopedByDiscom.filter((d) => {
      if (circleFilter && d.circle !== circleFilter) return false;
      if (feederFilter && d.feeder !== feederFilter) return false;
      return true;
    }),
    [scopedByDiscom, circleFilter, feederFilter]
  );

  const byDivision = useMemo(() => {
    const map = new Map<string, { division: string; high: number; medium: number; low: number }>();
    for (const d of scoped) {
      const key = d.division || "Unknown";
      const cur = map.get(key) ?? { division: key, high: 0, medium: 0, low: 0 };
      if (d.failure_probability >= 0.7) cur.high++;
      else if (d.failure_probability >= 0.45) cur.medium++;
      else cur.low++;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.high - a.high).slice(0, 10);
  }, [scoped]);

  const byFeeder = useMemo(() => {
    const map = new Map<string, { feeder: string; high: number; medium: number; low: number }>();
    for (const d of scoped) {
      const key = d.feeder || "Unknown";
      const cur = map.get(key) ?? { feeder: key, high: 0, medium: 0, low: 0 };
      if (d.failure_probability >= 0.7) cur.high++;
      else if (d.failure_probability >= 0.45) cur.medium++;
      else cur.low++;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.high - a.high || b.medium - a.medium).slice(0, 12);
  }, [scoped]);

  const alerts = useMemo(() => {
    const base = divisionFilter ? scoped.filter((d) => d.division === divisionFilter) : scoped;
    return [...base].sort((a, b) => b.failure_probability - a.failure_probability).slice(0, 8);
  }, [scoped, divisionFilter]);

  const sparseCount = scoped.filter((d) => d.data_confidence_badge === "Sparse").length;
  const critical = scoped.filter((d) => d.failure_probability >= 0.7);
  const avoidedValue = critical.reduce((s, d) => s + Math.max(0, d.expected_net_value ?? 0), 0);

  const briefText = useMemo(() => {
    const lines = [
      `VIDYUTVIGIL — SUB-DIVISION O&M BRIEF (${discom})`,
      `Generated ${new Date().toLocaleString("en-IN")} · ${live ? "Live backend data" : "Sample/illustrative data (backend offline)"}`,
      "",
      `Fleet in scope: ${scoped.length} DTRs · High risk (≥70%): ${critical.length} · Sparse telemetry: ${sparseCount}`,
      `Expected avoided failure value (critical set): ${formatINR(avoidedValue)}`,
      "",
      "TOP CRITICAL DTRS (30-day risk · recommended action):",
      ...critical.slice(0, 8).map(
        (d, i) => `${i + 1}. ${d.dtr_id} — ${formatProbability(d.failure_probability)} · ${d.division} / ${d.feeder} · ${d.recommendation ?? d.recommended_actions[0] ?? "Routine Watch"} · ${d.data_confidence_badge} confidence`
      ),
      "",
      "CREW ALLOCATION GUIDANCE:",
      "- Schedule P1 swaps/inspections first (Expected Net Value order in Dispatch Optimiser).",
      "- Reserve spare DTRs for ≥70% risk units; defer Routine Watch under crew crunch.",
      "- Human approval required on every work order before issue.",
      "",
      `Model (unseen test): PR-AUC ${metrics.pr_auc.toFixed(2)} · ROC-AUC ${metrics.roc_auc.toFixed(2)} · Brier ${metrics.brier_score.toFixed(2)} · PSI ${metrics.psi.toFixed(2)}`,
      "Note: sparse-telemetry scores carry a confidence badge — missing data is not evidence of health.",
    ];
    return lines.join("\n");
  }, [discom, live, scoped, critical, sparseCount, avoidedValue, metrics]);

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(briefText);
      toast("Sub-division O&M brief copied to clipboard");
    } catch {
      toast("Clipboard blocked by browser — select the text and copy manually", "info");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading command overview">
        <div className="skeleton h-8 w-64" />
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-24" />)}
        </div>
        <div className="skeleton mt-4 h-80" />
        <div className="skeleton mt-4 h-48" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Command Overview</h1>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${live ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
          {live ? "Live backend data" : "Sample data (backend offline)"}
        </span>
        <button
          type="button"
          onClick={() => setBriefOpen(true)}
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-[#070B14] transition-colors hover:bg-champagne"
        >
          <FileText className="h-4 w-4" aria-hidden />
          Generate Sub-Division O&amp;M Brief
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-400">
        DISCOM = TPCODL · TPWODL · TPNODL · TPSODL. Risk = calibrated 30-day failure probability.
      </p>

      {/* DISCOM filter bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="DISCOM filter">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Scope:</span>
        {DISCOMS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={discom === c}
            onClick={() => { setDiscom(c); setCircleFilter(null); setFeederFilter(null); setDivisionFilter(null); }}
            className={`tnum rounded-full border px-3 py-1.5 text-[12px] font-bold transition-colors ${
              discom === c
                ? "border-champagne bg-emerald-400 text-[#070B14]"
                : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-white/30"
            }`}
          >
            {c}
          </button>
        ))}
        <select
          aria-label="Circle filter" value={circleFilter ?? "all"}
          onChange={(e) => setCircleFilter(e.target.value === "all" ? null : e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0D1424] px-3 py-1.5 text-[12px] text-slate-200"
        >
          <option value="all">All circles</option>
          {circles.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          aria-label="Feeder filter" value={feederFilter ?? "all"}
          onChange={(e) => setFeederFilter(e.target.value === "all" ? null : e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0D1424] px-3 py-1.5 text-[12px] text-slate-200"
        >
          <option value="all">All feeders</option>
          {feeders.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        {(circleFilter || feederFilter) && (
          <button
            type="button"
            onClick={() => { setCircleFilter(null); setFeederFilter(null); }}
            className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-champagne hover:bg-emerald-400/20"
          >
            Clear circle/feeder ✕
          </button>
        )}
        <span className="tnum ml-1 text-[12px] text-slate-500">{scoped.length} DTRs in scope</span>
      </div>

      <div className="mt-5">
        <KpiStrip dtrs={scoped} crewUtilisationPct={72} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm lg:col-span-3" aria-label="Risk by division">
          <h2 className="font-bold text-[#F8FAFC]">30-day failure risk by division</h2>
          <p className="text-[12px] text-slate-400">
            Count of DTRs per risk tier (High ≥70% · Medium 45–70% · Low &lt;45%).{" "}
            <strong className="text-champagne">Click a bar to filter the urgent alerts below.</strong>
          </p>
          <div className="mt-3 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDivision} margin={{ left: 4, right: 12, top: 8, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="division" tick={{ fontSize: 10 }} angle={-28} textAnchor="end" interval={0} height={52} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ fill: "rgba(6,182,212,0.08)" }} />
                <Legend />
                <Bar
                  dataKey="high" name="High" stackId="a" fill="#EF4444" cursor="pointer"
                  onClick={(data: { payload?: { division?: string } }) => {
                    const div = data?.payload?.division;
                    if (div) setDivisionFilter((cur) => (cur === div ? null : div));
                  }}
                />
                <Bar dataKey="medium" name="Medium" stackId="a" fill="#F59E0B" />
                <Bar dataKey="low" name="Low" stackId="a" fill="#10B981" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm lg:col-span-2" aria-label="Calibration">
          <h2 className="font-bold text-[#F8FAFC]">Calibration — unseen test</h2>
          <p className="tnum text-[12px] text-slate-400">
            PR-AUC {metrics.pr_auc.toFixed(2)} · ROC-AUC {metrics.roc_auc.toFixed(2)} · Brier {metrics.brier_score.toFixed(2)} · PSI {metrics.psi.toFixed(2)}
          </p>
          <div className="mt-2">
            <CalibrationChart data={metrics.calibration_deciles} />
          </div>
          <p className="mt-2 text-[12px] text-slate-400">
            Temporal split (train → validation → unseen test). Sparse-telemetry DTRs:{" "}
            <span className="tnum font-semibold text-slate-200">{sparseCount}</span> in this view — treat their scores with the confidence badge, not as reassurance.
          </p>
          {/* Fairness / observability summary */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {(["High", "Moderate", "Sparse"] as const).map((lvl) => {
              const n = scoped.filter((d) => d.data_confidence_badge === lvl).length;
              const pct = scoped.length ? Math.round((n / scoped.length) * 100) : 0;
              return (
                <div key={lvl} className="rounded-lg bg-white/[0.03] px-2 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{lvl} conf.</p>
                  <p className="tnum text-base font-bold text-slate-100">{pct}%</p>
                  <p className="tnum text-[11px] text-slate-500">{n} DTRs</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm" aria-label="Feeder risk breakdown">
        <h2 className="font-bold text-[#F8FAFC]">30-day failure risk by feeder</h2>
        <p className="text-[12px] text-slate-400">Click a feeder bar to filter the urgent alerts below. Top 12 feeders by high-risk count.</p>
        <div className="mt-3 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byFeeder} margin={{ left: 4, right: 12, top: 8, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="feeder" tick={{ fontSize: 9 }} angle={-35} textAnchor="end" interval={0} height={52} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ fill: "rgba(6,182,212,0.08)" }} />
              <Bar dataKey="high" name="High" stackId="a" fill="#EF4444" cursor="pointer"
                onClick={(data: { payload?: { feeder?: string } }) => {
                  const f = data?.payload?.feeder;
                  if (f) setFeederFilter((cur) => (cur === f ? null : f));
                }}
              />
              <Bar dataKey="medium" name="Medium" stackId="a" fill="#F59E0B" />
              <Bar dataKey="low" name="Low" stackId="a" fill="#10B981" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-red-400/20 bg-[#0D1424] p-5 shadow-sm" aria-label="Urgent alerts">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-bold text-red-300">Urgent DTR alerts — highest 30-day risk</h2>
          {divisionFilter && (
            <button
              type="button"
              onClick={() => setDivisionFilter(null)}
              className="tnum inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[12px] font-bold text-champagne hover:bg-emerald-400/20"
              aria-label={`Clear division filter ${divisionFilter}`}
            >
              {divisionFilter} ✕ clear
            </button>
          )}
        </div>
        <div className="mt-3 divide-y divide-white/5">
          {alerts.map((d) => (
            <div key={d.dtr_id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <Link href={`/dashboard/assets/${d.dtr_id}`} className="font-mono text-[13px] font-bold text-champagne hover:underline">
                {d.dtr_id}
              </Link>
              <span className="text-slate-400">{d.division} · {d.feeder}</span>
              <span className={`tnum rounded-full border px-2 py-0.5 text-[12px] font-bold ${riskColor(d.failure_probability)} ${d.failure_probability >= 0.7 ? "severity-pulse" : ""}`}>
                {formatProbability(d.failure_probability)}
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass(d.data_confidence_badge)}`}>
                {d.data_confidence_badge} confidence
              </span>
              <span className="text-slate-300">{d.recommendation ?? d.recommended_actions[0]}</span>
            </div>
          ))}
          {alerts.length === 0 && <p className="py-3 text-sm text-slate-400">No DTRs match this DISCOM/division scope.</p>}
        </div>
      </section>

      {/* Executive brief modal */}
      {briefOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Sub-division O&M brief" onMouseDown={() => setBriefOpen(false)}>
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0D1424] shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3.5">
              <FileText className="h-4 w-4 text-champagne" aria-hidden />
              <h3 className="font-bold text-slate-50">Sub-Division O&amp;M Brief — {discom}</h3>
              <button type="button" onClick={() => setBriefOpen(false)} aria-label="Close brief" className="ml-auto text-slate-500 hover:text-slate-200">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <pre className="tnum max-h-[52vh] overflow-y-auto whitespace-pre-wrap px-5 py-4 font-mono text-[12.5px] leading-relaxed text-slate-300">{briefText}</pre>
            <div className="flex flex-wrap gap-2 border-t border-white/10 px-5 py-3.5">
              <button type="button" onClick={copyBrief} className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-[#070B14] hover:bg-champagne">
                <ClipboardCopy className="h-4 w-4" aria-hidden /> Copy brief
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5">
                <Printer className="h-4 w-4" aria-hidden /> Print
              </button>
              <button type="button" onClick={() => setBriefOpen(false)} className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-slate-400 hover:text-slate-100">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
