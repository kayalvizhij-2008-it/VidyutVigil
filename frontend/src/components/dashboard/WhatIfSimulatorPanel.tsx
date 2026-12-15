"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WhatIfResponse } from "@/types/vidyut";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/format";

const N_ASSETS = 200;
const HIGH_RISK_SHARE = 0.6; // illustrative sample assumption, labelled in UI

function localSimulate(prevention: number, failureCost: number, outageCost: number, pilotCost: number) {
  const run = (eff: number) => {
    const prevented = Math.round(N_ASSETS * HIGH_RISK_SHARE * Math.max(0, Math.min(1, eff)));
    const avoided = prevented * (failureCost + outageCost);
    return { prevented, avoided, net: avoided - pilotCost };
  };
  const base = run(prevention);
  return {
    prevented: base.prevented,
    avoided: base.avoided,
    net: base.net,
    payback: base.net > 0 ? (pilotCost / base.net) * 12 : null,
    sensitivity: [
      { scenario: "Conservative", avoided: run(prevention - 0.15).avoided, net: run(prevention - 0.15).net },
      { scenario: "Base", avoided: base.avoided, net: base.net },
      { scenario: "Upside", avoided: run(prevention + 0.15).avoided, net: run(prevention + 0.15).net },
    ],
  };
}

export default function WhatIfSimulatorPanel() {
  const [prevention, setPrevention] = useState(50); // %
  const [failureCostLakh, setFailureCostLakh] = useState(5); // ₹ lakh
  const [outageCostLakh, setOutageCostLakh] = useState(0.8);
  const [pilotCostLakh, setPilotCostLakh] = useState(2.5);
  const [live, setLive] = useState<WhatIfResponse | null>(null);

  const local = useMemo(
    () =>
      localSimulate(
        prevention / 100,
        failureCostLakh * 1e5,
        outageCostLakh * 1e5,
        pilotCostLakh * 1e5
      ),
    [prevention, failureCostLakh, outageCostLakh, pilotCostLakh]
  );

  // Debounced live call to backend simulator; local result remains the instant fallback.
  useEffect(() => {
    const id = setTimeout(() => {
      api
        .simulateWhatIf({
          prevention_rate: prevention / 100,
          failure_cost: failureCostLakh * 1e5,
          outage_cost: outageCostLakh * 1e5,
          pilot_cost: pilotCostLakh * 1e5,
          weekly_crew_days: 40,
          spare_transformers: 2,
          horizon_years: 1,
        })
        .then(setLive)
        .catch(() => setLive(null));
    }, 400);
    return () => clearTimeout(id);
  }, [prevention, failureCostLakh, outageCostLakh, pilotCostLakh]);

  const avoided = live?.avoided_cost ?? local.avoided;
  const net = live?.net_operational_savings ?? local.net;
  const payback = live?.payback_period_months ?? local.payback;
  const prevented = live?.avoided_failures ?? local.prevented;
  const chartData = live
    ? Object.entries(live.sensitivity).map(([scenario, v]) => ({ scenario, avoided: v[1] ?? 0, net: v[2] ?? 0 }))
    : local.sensitivity;

  const slider = (
    id: string, label: string, value: number, min: number, max: number, step: number,
    set: (n: number) => void, display: string
  ) => (
    <div key={id}>
      <label htmlFor={id} className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </label>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={display}
        onChange={(e) => set(Number(e.target.value))}
        className="mt-1 block w-full accent-emerald-400"
      />
      <span className="tnum text-sm font-bold text-[#171715]">{display}</span>
    </div>
  );

  return (
    <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="What-if ROI simulator">
      <h3 className="text-base font-bold text-[#171715]">Pilot ROI — What-If Simulator</h3>
      <p className="mt-1 text-[13px] text-slate-400">
        <strong>Model outputs</strong> (risk distribution, sample fleet of {N_ASSETS} DTRs) are kept
        separate from your <strong>editable financial assumptions</strong> below. {live ? "Live backend simulation active." : "Showing instant local calculation (backend offline)."}
      </p>

      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {slider("prev", "Failure-prevention efficacy", prevention, 5, 95, 1, setPrevention, `${prevention}%`)}
        {slider("fcost", "Cost per failure (replacement)", failureCostLakh, 1, 20, 0.5, setFailureCostLakh, `₹${failureCostLakh.toFixed(1)} L`)}
        {slider("ocost", "Outage cost per failure", outageCostLakh, 0.1, 5, 0.1, setOutageCostLakh, `₹${outageCostLakh.toFixed(1)} L`)}
        {slider("pcost", "Pilot software cost (one-time)", pilotCostLakh, 0.5, 25, 0.5, setPilotCostLakh, `₹${pilotCostLakh.toFixed(1)} L`)}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Avoided burnouts (sample yr)", value: String(prevented) },
          { label: "Gross avoided cost", value: formatINR(avoided) },
          { label: "Net operational savings", value: formatINR(net) },
          { label: "Simple payback", value: payback != null ? `${payback.toFixed(1)} months` : "— (no net saving)" },
        ].map((c) => (
          <div key={c.label} className="rounded-lg bg-white/[0.03] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{c.label}</p>
            <p className="tnum mt-1 text-lg font-bold text-[#171715]">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ left: 8, right: 12, top: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="scenario" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => formatINR(v)} />
            <Tooltip formatter={(v: number) => formatINR(v)} />
            <Legend />
            <Bar dataKey="avoided" name="Gross avoided cost" fill="#0f766e" radius={[4, 4, 0, 0]} />
            <Bar dataKey="net" name="Net of pilot cost" fill="#334155" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Automated break-even callout */}
      <div className="tnum mt-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-4 py-3.5 text-sm leading-relaxed text-emerald-100" role="status">
        <strong className="text-champagne">Break-even:</strong>{" "}
        preventing just{" "}
        <strong>{Math.max(1, Math.ceil((pilotCostLakh * 1e5) / Math.max(1, (failureCostLakh + outageCostLakh) * 1e5)))} burnout(s) per year</strong>{" "}
        covers 100% of the {formatINR(pilotCostLakh * 1e5)} pilot cost — each additional prevented burnout
        (at {formatINR((failureCostLakh + outageCostLakh) * 1e5)} avoided per event) drops straight to net savings.
        {net < 0
          ? " At the current prevention slider the pilot does not yet break even — raise efficacy or lower pilot cost."
          : ` At current settings the pilot prevents ~${prevented} burnouts/yr, well past break-even.`}
      </div>
      <p className="mt-2 text-[12px] text-slate-400">
        Sensitivity assumes prevention efficacy −15 pts (Conservative) / base / +15 pts (Upside), all
        else held constant. Sample fleet &amp; economics are illustrative — replace with DISCOM finance figures for a pilot business case.
      </p>
    </section>
  );
}
