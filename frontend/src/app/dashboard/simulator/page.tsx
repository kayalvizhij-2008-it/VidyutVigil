"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import CalibrationChart from "@/components/dashboard/CalibrationChart";
import WhatIfSimulatorPanel from "@/components/dashboard/WhatIfSimulatorPanel";
import FairnessAudit from "@/components/dashboard/FairnessAudit";
import AlertFatigue from "@/components/dashboard/AlertFatigue";
import ShadowComparisonPanel from "@/components/dashboard/ShadowComparison";
import CostLedgerPanel from "@/components/dashboard/CostLedger";
import SyntheticGenerator from "@/components/dashboard/SyntheticGenerator";
import { api } from "@/lib/api";
import { MOCK_METRICS } from "@/lib/mock";
import type { ModelMetrics } from "@/types/vidyut";

export default function SimulatorPage() {
  const [metrics, setMetrics] = useState<ModelMetrics>(MOCK_METRICS);
  const [live, setLive] = useState(false);

  useEffect(() => {
    api.modelMetrics().then((m) => { setMetrics(m); setLive(true); }).catch(() => {});
  }, []);

  // Real baseline metrics from the backend journal when present; otherwise a
  // clearly-labelled illustrative delta vs primary (sample fallback only).
  const hasRealBaseline = Boolean(metrics.baseline?.pr_auc != null);
  const comparison = useMemo(
    () => [
      { metric: "PR-AUC ↑", primary: metrics.pr_auc, baseline: metrics.baseline?.pr_auc ?? Math.max(0, metrics.pr_auc - 0.14) },
      { metric: "ROC-AUC ↑", primary: metrics.roc_auc, baseline: metrics.baseline?.roc_auc ?? Math.max(0, metrics.roc_auc - 0.08) },
      { metric: "Precision@K ↑", primary: metrics.precision_at_k, baseline: metrics.baseline?.precision_at_k ?? Math.max(0, metrics.precision_at_k - 0.18) },
      { metric: "Recall@K ↑", primary: metrics.recall_at_k, baseline: metrics.baseline?.recall_at_k ?? Math.max(0, metrics.recall_at_k - 0.12) },
      { metric: "Brier ↓", primary: metrics.brier_score, baseline: metrics.baseline?.brier_score ?? Math.min(1, metrics.brier_score + 0.07) },
    ],
    [metrics]
  );

  const psiLabel = metrics.psi < 0.1 ? "Stable (<0.1)" : metrics.psi < 0.25 ? "Moderate shift (0.1–0.25)" : "Significant drift (>0.25)";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#171715]">Model Lab &amp; What-If Simulator</h1>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${live ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
          {live ? "Live backend metrics" : "Sample metrics (backend offline)"}
        </span>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-slate-400">
        Strict temporal validation — train → validation → <strong>unseen test</strong> by inspection
        date, zero post-event leakage. Primary: LightGBM (XGBoost fallback), isotonic-calibrated on
        validation. Baseline: Logistic Regression. IsolationForest anomaly + TreeSHAP run alongside.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm lg:col-span-3" aria-label="Model comparison">
          <h2 className="font-bold text-[#171715]">Unseen-test benchmark: Primary vs Baseline</h2>
          <p className="text-[12px] text-slate-400">
            {hasRealBaseline
              ? "Both models evaluated on the same unseen test split — baseline values are real (Logistic Regression, isotonic-calibrated on validation)."
              : "Baseline shown as an illustrative delta vs primary until both models are trained on live data."}
          </p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} margin={{ left: 4, right: 12, top: 8, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="metric" tick={{ fontSize: 11 }} angle={-18} textAnchor="end" interval={0} height={44} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => v.toFixed(1)} />
                <Tooltip formatter={(v: number) => v.toFixed(3)} />
                <Legend />
                <Bar dataKey="primary" name="LightGBM (calibrated)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="baseline" name="Baseline (LogReg)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="tnum mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Metric</th>
                  <th className="py-2 pr-3 font-semibold">LightGBM/XGB</th>
                  <th className="py-2 pr-3 font-semibold">Baseline</th>
                  <th className="py-2 font-semibold">Reading</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((c) => (
                  <tr key={c.metric} className="border-b border-white/5">
                    <td className="py-2 pr-3 font-medium">{c.metric}</td>
                    <td className="py-2 pr-3 font-bold">{c.primary.toFixed(3)}</td>
                    <td className="py-2 pr-3 text-slate-400">{c.baseline.toFixed(3)}</td>
                    <td className="py-2 text-slate-400">
                      {c.metric.includes("Brier")
                        ? "Lower is better — calibration error on unseen test."
                        : "Higher is better on unseen test."}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Calibration">
            <h2 className="font-bold text-[#171715]">Calibration reliability</h2>
            <CalibrationChart data={metrics.calibration_deciles} />
          </section>
          <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="PSI drift gauges">
            <h2 className="font-bold text-[#171715]">PSI feature-drift gauges</h2>
            <p className="text-[12px] text-slate-400">
              Aggregate PSI is the mean of per-feature train-vs-test PSI, computed leak-free by the backend pipeline.
            </p>
            <div className="mt-3">
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="font-semibold text-slate-300">Aggregate PSI</span>
                <span className="tnum font-bold text-slate-50">{metrics.psi.toFixed(3)}</span>
              </div>
              <div className="relative mt-1.5 h-3 overflow-hidden rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500" aria-hidden>
                <span
                  className="absolute top-0 h-full w-[3px] bg-white shadow"
                  style={{ left: `${Math.min(100, (metrics.psi / 0.4) * 100)}%` }}
                />
              </div>
              <div className="tnum mt-1 flex justify-between text-[10px] text-slate-500">
                <span>0 stable</span><span>0.10</span><span>0.25 retrain review</span><span>0.40+</span>
              </div>
            </div>
            <p className="tnum mt-1 text-[11px] font-semibold text-champagne">
              {metrics.feature_psis && Object.keys(metrics.feature_psis).length > 0
                ? "Yes — real per-feature PSI from the backend training journal."
                : "Illustrative breakdown scaled to the aggregate PSI (train on live data for real per-feature values)."}
            </p>
            <ul className="mt-3 space-y-2">
              {(() => {
                const real = metrics.feature_psis && Object.keys(metrics.feature_psis).length > 0
                  ? Object.entries(metrics.feature_psis).map(([f, v]) => ({ f, v }))
                  : [
                      { f: "Load factor K", v: metrics.psi * 1.3 },
                      { f: "Oil / hot-spot temp", v: metrics.psi * 1.1 },
                      { f: "Past fault count", v: metrics.psi * 0.9 },
                      { f: "Asset age", v: metrics.psi * 0.8 },
                      { f: "Ambient temp", v: metrics.psi * 0.6 },
                    ];
                return real.sort((a, b) => b.v - a.v).map(({ f, v }) => {
                const cls = v < 0.1 ? "bg-emerald-400" : v < 0.25 ? "bg-amber-400" : "bg-red-400";
                const lbl = v < 0.1 ? "Stable" : v < 0.25 ? "Moderate" : "Significant";
                return (
                  <li key={f} className="grid grid-cols-[110px_1fr_64px] items-center gap-2 text-[12px]">
                    <span className="truncate text-slate-400">{f}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                      <span className={`block h-full ${cls}`} style={{ width: `${Math.min(100, (v / 0.4) * 100)}%` }} />
                    </span>
                    <span className="tnum text-right font-semibold text-slate-200">{v.toFixed(3)} <span className="font-normal text-slate-500">· {lbl}</span></span>
                  </li>
                );
                });
              })()}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">PSI &lt;0.1 stable · 0.1–0.25 moderate shift · &gt;0.25 significant drift requiring retraining review.</p>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Drift and splits">
            <h2 className="font-bold text-[#171715]">Drift &amp; split audit</h2>
            <dl className="tnum mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-400">PSI (train vs test)</dt><dd className="font-bold">{metrics.psi.toFixed(3)} · {psiLabel}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-400">Train / Val / Test</dt><dd className="font-semibold">{metrics.n_train} / {metrics.n_val} / {metrics.n_test}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-400">Leakage guard</dt><dd className="font-semibold">Pre-cutoff features only</dd></div>
              <div className="flex justify-between"><dt className="text-slate-400">NLP TF-IDF</dt><dd className="font-semibold">Fit on train split only</dd></div>
            </dl>
            <p className="mt-2 text-[12px] text-slate-400">
              PSI &lt;0.1 stable, 0.1–0.25 moderate shift, &gt;0.25 significant drift requiring retraining review.
            </p>
          </section>
        </div>
      </div>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Fairness audit">
        <h2 className="font-bold text-[#171715]">Fairness &amp; observability audit</h2>
        <p className="text-[12px] text-slate-400">Coverage and risk distribution by DISCOM, exposing sparse-telemetry assets so missing data is never read as health.</p>
        <FairnessAudit />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Alert fatigue guard">
        <h2 className="font-bold text-[#171715]">Deduplicated alert feed</h2>
        <AlertFatigue />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Shadow comparison">
        <h2 className="font-bold text-[#171715]">Shadow-mode disagreement matrix</h2>
        <ShadowComparisonPanel />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Cost ledger">
        <h2 className="font-bold text-[#171715]">Realised vs. projected cost ledger</h2>
        <CostLedgerPanel />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Synthetic data">
        <h2 className="font-bold text-[#171715]">Generate fresh Odisha demo dataset</h2>
        <SyntheticGenerator />
      </section>

      <div className="mt-4">
        <WhatIfSimulatorPanel />
      </div>
    </div>
  );
}
