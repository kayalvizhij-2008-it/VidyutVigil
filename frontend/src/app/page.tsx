"use client";

import Link from "next/link";
import { useState } from "react";
import HeroFlowCanvas from "@/components/three/HeroFlowCanvas";
import FeederPreview from "@/components/landing/FeederPreview";
import { MOCK_DTRS } from "@/lib/mock";
import { formatINR, formatProbability } from "@/lib/format";

const PILLARS = [
  {
    id: "flow",
    label: "Division Risk Flow",
    title: "See risk accumulate across divisions & feeders",
    body: "Every DTR carries a calibrated 30-day failure probability and a 0–100 Health Index. The Command Overview rolls risk up by DISCOM division and feeder so a Sub-Divisional Engineer sees where thermal stress and fault history are concentrating — not just a flat alarm list.",
    stat: "15 sample DTRs · TPCODL / TPWODL / TPNODL / TPSODL",
  },
  {
    id: "shap",
    label: "SHAP Explainability",
    title: "Why is this transformer risky? In engineering language.",
    body: "TreeSHAP attributions from the gradient-boosted model are translated into plain O&M statements — '3 prior faults in 180 days', 'peak load factor 1.24 p.u. accelerating hot-spot aging' — and coupled to technician-note NLP tags like oil seepage or phase unbalance.",
    stat: "Top-3 drivers per DTR · IsolationForest anomaly score alongside",
  },
  {
    id: "dispatch",
    label: "Crew Dispatch Optimisation",
    title: "The right crew, on the right DTR, this week",
    body: "High-risk DTRs are mapped to concrete playbooks (Load Balancing & Jumper Check, Oil/Bushing Inspection, Priority Pre-Peak Swap, Routine Watch) and scheduled by Expected Net Value under your weekly crew-day and spare-transformer limits.",
    stat: "EV = p_fail × Δrisk × C_failure+outage − C_action",
  },
] as const;

export default function LandingPage() {
  const [active, setActive] = useState<(typeof PILLARS)[number]["id"]>("flow");
  const [split, setSplit] = useState(50); // Before/After comparison divider (% from left)

  function onSplitPointer(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(8, Math.min(92, pct)));
  }
  const pillar = PILLARS.find((p) => p.id === active) ?? PILLARS[0];
  const top = [...MOCK_DTRS].sort((a, b) => b.failure_probability - a.failure_probability)[0];

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0">
          <HeroFlowCanvas stress={0.45} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-transparent to-slate-950/70" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pb-24 pt-20 sm:px-6 lg:pb-32 lg:pt-28">
          <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-teal-300">
            Odisha Energy Innovation Challenge 2027 · Problem 4
          </p>
          <h1 className="mt-4 max-w-3xl text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Predict. Prioritise. Prevent.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-200">
            VidyutVigil scores every distribution transformer for 30-day failure risk under{" "}
            <strong className="text-white">partial metering</strong>, explains why in plain
            engineering language, and dispatches limited crews and spare DTRs where they prevent
            the most costly burnout — for TPCODL, TPWODL, TPNODL and TPSODL.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-lg bg-cyan-400/100 px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-teal-400"
            >
              Launch O&M Dashboard
            </Link>
            <Link
              href="/dashboard/simulator"
              className="rounded-lg border border-white/40 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Explore What-If Simulator
            </Link>
            <Link
              href="/dashboard/twin"
              className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
            >
              Open Digital Twin Studio
            </Link>
          </div>
          <p className="mt-4 text-[12px] text-slate-500">
            Prototype on clearly-labelled sample data · drop in a real DISCOM CSV via the schema adapter to go live.
          </p>
        </div>
      </section>

      {/* Three pillars */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6" aria-label="How VidyutVigil works">
        <h2 className="text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
          How flow &amp; risk work
        </h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          Three differentiators built for Odisha&apos;s real operating conditions — sparse
          telemetry, technician knowledge trapped in free text, and hard crew/spare constraints.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
          <div className="flex flex-col gap-2" role="tablist" aria-label="Pillar previews">
            {PILLARS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active === p.id}
                onClick={() => setActive(p.id)}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                  active === p.id
                    ? "border-cyan-300 bg-cyan-400 text-[#070B14]"
                    : "border-white/10 bg-[#0D1424] text-slate-300 hover:border-white/25"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0D1424] p-6 shadow-sm" role="tabpanel">
            <h3 className="text-xl font-bold text-[#F8FAFC]">{pillar.title}</h3>
            <p className="mt-3 leading-relaxed text-slate-400">{pillar.body}</p>
            <p className="tnum mt-4 inline-block rounded-md bg-cyan-400/10 px-3 py-1.5 text-[13px] font-semibold text-cyan-300">
              {pillar.stat}
            </p>
          </div>
        </div>
      </section>

      {/* Before vs After split comparison */}
      <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6" aria-label="Before and after VidyutVigil">
        <h2 className="text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
          Reactive O&amp;M vs. predictive dispatch
        </h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          The same overloaded DTR, two operating philosophies. Drag the divider to compare —
          VidyutVigil moves the decision 30 days earlier, and tells the crew exactly why.
        </p>
        <div
          className="relative mt-6 grid touch-none select-none"
          role="slider"
          aria-label="Before versus after comparison divider"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split)}
          aria-valuetext={`${Math.round(split)}% reactive O&M, ${100 - Math.round(split)}% VidyutVigil predictive dispatch`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplit((s) => Math.max(8, s - 4));
            if (e.key === "ArrowRight") setSplit((s) => Math.min(92, s + 4));
          }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onSplitPointer(e); }}
          onPointerMove={(e) => { if (e.buttons === 1) onSplitPointer(e); }}
        >
          <article className="rounded-2xl border border-red-400/20 bg-red-400/[0.04] p-6 [grid-area:1/1]">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-red-400">Before · Reactive run-to-failure</p>
            <h3 className="mt-2 text-lg font-bold text-slate-100">Burnout first, paperwork later</h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
              <li><strong className="text-slate-200">Unplanned outage</strong> — the DTR fails at peak load, taking the LT feeder down with it.</li>
              <li><strong className="text-slate-200">Emergency dispatch</strong> — crew, crane and spare mobilised blind, at premium cost.</li>
              <li><strong className="text-slate-200">Blind inspection</strong> — no idea whether it was overload, oil starvation or a loose jumper until the tank is open.</li>
            </ul>
            <p className="tnum mt-4 rounded-lg bg-black/30 px-3 py-2 text-[13px] text-red-300">
              Cost driver: full burnout + outage hours ≈ ₹5.0 L + ₹0.8 L per event (sample economics)
            </p>
          </article>
          <article
            className="rounded-2xl border border-cyan-400/25 bg-[#0D1424] p-6 [grid-area:1/1]"
            style={{ clipPath: `inset(0 0 0 ${split}%)` }}
            aria-hidden={split < 20}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300">After · VidyutVigil predictive dispatch</p>
            <h3 className="mt-2 text-lg font-bold text-slate-100">30-day early warning, root cause attached</h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
              <li><strong className="text-slate-200">30-day calibrated risk</strong> per DTR, with a Data Confidence badge so sparse telemetry is never read as health.</li>
              <li><strong className="text-slate-200">SHAP root cause + technician-note NLP</strong> — oil seepage, phase unbalance, loose bushing, named before the crew rolls.</li>
              <li><strong className="text-slate-200">Optimal crew &amp; spare routing</strong> — Expected Net Value knapsack under weekly crew-day and spare-DTR limits, human-approved.</li>
            </ul>
            <p className="tnum mt-4 rounded-lg bg-black/30 px-3 py-2 text-[13px] text-cyan-200">
              Prevented fraction × (failure + outage) cost − action cost = expected net value per work order
            </p>
          </article>
          {/* Draggable divider */}
          <div className="pointer-events-none absolute inset-y-0 z-20" style={{ left: `${split}%` }} aria-hidden>
            <span className="absolute inset-y-0 -left-px w-[2px] bg-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.8)]" />
            <span className="absolute top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-cyan-200 bg-cyan-400 text-[13px] font-black text-[#070B14] shadow-lg">
              ⇔
            </span>
            <span className="absolute left-2 top-3 rounded-full bg-red-400/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#070B14]">Before</span>
            <span className="absolute right-2 top-3 rounded-full bg-cyan-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#070B14]">After</span>
          </div>
        </div>
        <p className="tnum mt-2 text-[12px] text-slate-500">
          Drag (or use ← → keys when focused) — {Math.round(split)}% reactive O&amp;M · {100 - Math.round(split)}% VidyutVigil predictive dispatch. Sample economics.
        </p>
      </section>

      {/* Live interactive mini-preview */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6" aria-label="Live feeder stress preview">
        <h2 className="text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">Try the stress states</h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          Toggle a feeder condition — the waveform, Health Index and dispatch priority recompute
          through the same IEC 60076-7 hot-spot physics the Digital Twin uses. Sample data.
        </p>
        <div className="mt-5">
          <FeederPreview />
        </div>
      </section>

      {/* Live sample preview */}
      <section className="border-y border-white/10 bg-[#0D1424]" aria-label="Sample data preview">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Highest-risk sample DTR</h2>
            <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-300">
              Sample / illustrative
            </span>
          </div>
          {top && (
            <div className="mt-6 grid gap-4 md:grid-cols-4">
              <div className="rounded-xl bg-white/[0.03] p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Asset</p>
                <p className="mt-1 font-mono text-lg font-bold">{top.dtr_id}</p>
                <p className="text-sm text-slate-400">{top.division} · {top.feeder}</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-400">30-day failure probability</p>
                <p className="tnum mt-1 text-lg font-bold text-red-400">{formatProbability(top.failure_probability)}</p>
                <p className="text-sm text-slate-400">Health Index {top.health_score}/100</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Top SHAP driver</p>
                <p className="mt-1 text-sm font-semibold text-[#F8FAFC]">{top.shap_drivers[0]?.feature}</p>
                <p className="text-sm text-slate-400">NLP tags: {top.nlp_tags.join(", ")}</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Recommended action · EV</p>
                <p className="mt-1 text-sm font-semibold text-[#F8FAFC]">{top.recommendation}</p>
                <p className="tnum text-sm text-slate-400">{formatINR(top.expected_net_value ?? 0)} expected net value</p>
              </div>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/dashboard" className="rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-[#070B14] hover:bg-cyan-300">
              See the full dashboard
            </Link>
            <Link href="/dashboard/dispatch" className="rounded-lg border border-white/15 px-5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.03]">
              Try the dispatch optimiser
            </Link>
            {top && (
              <Link href={`/dashboard/assets/${top.dtr_id}`} className="rounded-lg border border-white/15 px-5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.03]">
                Inspect {top.dtr_id} (SHAP + notes)
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Differentiators detail */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: "Sparse-telemetry & observability awareness",
              body: "Metered and unmetered DTRs are never scored the same way. A Data Confidence badge (High / Moderate / Sparse) with explicit missingness flags stops 'missing data' being mistaken for 'healthy asset'.",
            },
            {
              title: "Maintenance-note NLP + thermal priors",
              body: "Domain patterns plus leak-free TF-IDF extract oil seepage, overheating, phase unbalance, loose jumper/bushing, LT fuse blow and frequent tripping from technician remarks — fused with IEC 60076-7 / IEEE C57.91 hot-spot aging physics.",
            },
            {
              title: "Constrained risk-to-action dispatch",
              body: "Risk is converted into playbooks and ranked by Expected Net Value, then scheduled under weekly crew-day and spare-DTR limits — with a human approval toggle before any work order leaves the building.",
            },
          ].map((c) => (
            <article key={c.title} className="rounded-xl border border-white/10 bg-[#0D1424] p-6 shadow-sm">
              <h3 className="font-bold text-[#F8FAFC]">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{c.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
