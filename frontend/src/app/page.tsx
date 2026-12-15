"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import HeroScene from "@/components/three/HeroScene";
import ScrollStory from "@/components/landing/ScrollStory";
import TransformerScenario from "@/components/three/TransformerScenario";
import AtmosphericBg from "@/components/three/AtmosphericBg";
import { MOCK_DTRS } from "@/lib/mock";
import { formatINR, formatProbability } from "@/lib/format";

const HeroSceneDynamic = dynamic(() => Promise.resolve(HeroScene), { ssr: false });

const STRESS_STATES = [
  { id: "healthy", label: "Healthy", risk: 0.12, health: 88, priority: "Routine Watch", color: "#16A34A" },
  { id: "stressed", label: "Stressed", risk: 0.58, health: 52, priority: "Load Balancing", color: "#D97706" },
  { id: "critical", label: "Critical", risk: 0.86, health: 24, priority: "Priority Swap", color: "#DC2626" },
] as const;

const FEATURES = [
  { title: "Division Risk Flow", body: "Calibrated 30-day failure probability rolled up by DISCOM division and feeder." },
  { title: "SHAP Explainability", body: "TreeSHAP drivers translated into plain O&M language with technician-note NLP tags." },
  { title: "Crew Dispatch Optimisation", body: "Schedule by Expected Net Value under crew-day and spare-transformer limits." },
  { title: "Confidence Decay", body: "Time-decayed observability with a clear re-inspect-by date." },
  { title: "Operational Twins", body: "Nearest-neighbour DTR families and proven peer mitigations." },
  { title: "Alert Fatigue Guard", body: "Feeder and time-window deduplication with noise-reduction stats." },
];

export default function LandingPage() {
  const [active, setActive] = useState<(typeof STRESS_STATES)[number]["id"]>("stressed");
  const [split, setSplit] = useState(50);
  const state = STRESS_STATES.find((s) => s.id === active)!;
  const top = [...MOCK_DTRS].sort((a, b) => b.failure_probability - a.failure_probability)[0];

  function onSplitPointer(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplit(Math.min(90, Math.max(10, pct)));
  }

  return (
    <main className="min-h-screen bg-[#101713] text-[#F5F2E9] overflow-x-hidden">
      <AtmosphericBg />
      {/* Hero */}
      <section className="relative h-screen w-full overflow-hidden">
        <HeroSceneDynamic />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#101713]/30 to-[#101713] pointer-events-none" />
        <div className="relative z-10 flex h-full flex-col items-center justify-center text-center px-6">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="font-display text-5xl md:text-7xl font-bold tracking-tight"
          >
            <span className="gradient-text">Predict.</span>{" "}
            <span className="gradient-text">Prioritise.</span>{" "}
            <span className="gradient-text">Prevent.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.7 }}
            className="mt-6 max-w-2xl text-lg text-[#A6B1AA]"
          >
            30-day distribution-transformer failure-risk scoring, SHAP explainability and constrained crew dispatch for Odisha DISCOMs. Sample-data prototype.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.7 }}
            className="mt-8 flex flex-wrap gap-3 justify-center"
          >
            <Link href="/dashboard" className="rounded-full bg-emerald-500 px-6 py-3 font-semibold text-[#101713] shadow-glow hover:bg-emerald-400 transition">
              Launch O&M Dashboard
            </Link>
            <Link href="/dashboard/simulator" className="rounded-full border border-champagne/40 px-6 py-3 font-semibold text-champagne hover:bg-champagne/10 transition">
              What-If Simulator
            </Link>
            <Link href="/dashboard/twin" className="rounded-full border border-copper/40 px-6 py-3 font-semibold text-copper hover:bg-copper/10 transition">
              Digital Twin Studio
            </Link>
          </motion.div>
        </div>
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[#A6B1AA] text-sm animate-bounce">Scroll ↓</div>
      </section>

      <ScrollStory />

      {/* Three scenarios */}
      <section className="container py-20">
        <h2 className="font-display text-3xl font-bold mb-8 gradient-text">Three operating scenarios</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <TransformerScenario variant="healthy" label="Healthy · Routine Watch" />
          <TransformerScenario variant="overloaded" label="Overloaded · Load Balancing" />
          <TransformerScenario variant="critical" label="High-risk · Priority Swap" />
        </div>
      </section>

      {/* Reactive vs Predictive slider */}
      <section className="container py-20">
        <h2 className="font-display text-3xl font-bold mb-6">Reactive vs Predictive</h2>
        <div
          onPointerDown={onSplitPointer}
          onPointerMove={(e) => { if (e.buttons) onSplitPointer(e); }}
          className="relative h-64 rounded-2xl overflow-hidden border border-[#2A2A26] cursor-ew-resize select-none"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#DC2626]/20 to-[#D97706]/20" />
          <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#16A34A]/30 to-[#20A879]/30" style={{ width: `${split}%` }} />
          <div className="absolute inset-y-0" style={{ left: `${split}%` }}>
            <div className="h-full w-1 bg-champagne shadow-glow" />
          </div>
          <div className="absolute top-4 left-4 text-sm font-semibold text-[#16A34A]">Predictive (left)</div>
          <div className="absolute top-4 right-4 text-sm font-semibold text-[#DC2626]">Reactive (right)</div>
        </div>
        <p className="mt-4 text-sm text-[#A6B1AA]">Drag the divider to compare. Split: {split.toFixed(0)}%</p>
      </section>

      {/* Stress-state toggle */}
      <section className="container py-20">
        <h2 className="font-display text-3xl font-bold mb-6">Feeder stress states</h2>
        <div className="flex gap-2 mb-6">
          {STRESS_STATES.map((s) => (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${active === s.id ? "bg-emerald-500 text-[#101713]" : "border border-[#2A2A26] text-[#A6B1AA] hover:text-[#F5F2E9]"}`}
              style={active === s.id ? { boxShadow: `0 0 20px ${s.color}55` } : {}}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card p-6">
            <div className="text-sm text-[#A6B1AA]">Risk %</div>
            <div className="font-display text-4xl font-bold mt-2" style={{ color: state.color }}>{(state.risk * 100).toFixed(0)}%</div>
          </div>
          <div className="card p-6">
            <div className="text-sm text-[#A6B1AA]">Health Index</div>
            <div className="font-display text-4xl font-bold mt-2 text-champagne">{state.health}</div>
          </div>
          <div className="card p-6">
            <div className="text-sm text-[#A6B1AA]">Priority</div>
            <div className="font-display text-2xl font-bold mt-2 text-copper">{state.priority}</div>
          </div>
        </div>
      </section>

      {/* Highest-risk DTR */}
      {top && (
        <section className="container py-20">
          <h2 className="font-display text-3xl font-bold mb-6">Highest-risk DTR</h2>
          <div className="card p-6 md:p-8 tilt">
            <div className="flex items-center gap-6">
              <div className="relative h-28 w-28">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r="42" stroke="#2A2A26" strokeWidth="8" fill="none" />
                  <circle cx="50" cy="50" r="42" stroke="#DC2626" strokeWidth="8" fill="none"
                    strokeDasharray={`${top.failure_probability * 264} 264`} strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center font-display text-xl font-bold text-[#DC2626]">
                  {(top.failure_probability * 100).toFixed(0)}%
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold">{top.dtr_id}</div>
                <div className="text-sm text-[#A6B1AA] mt-1">{top.division} · {top.feeder} · {top.capacity_kva} kVA</div>
                <div className="mt-3 text-sm">{top.recommendation ?? top.recommended_actions[0]}</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Feature cards */}
      <section className="container py-20">
        <h2 className="font-display text-3xl font-bold mb-6">Capabilities</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="card p-6 hover:-translate-y-1 transition"
            >
              <div className="font-display text-lg font-semibold text-champagne">{f.title}</div>
              <p className="mt-2 text-sm text-[#A6B1AA]">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#2A2A26] py-10">
        <div className="container text-sm text-[#A6B1AA]">
          <div className="gradient-text font-display text-xl font-bold">VidyutVigil</div>
          <p className="mt-2">Sample-data prototype for the Odisha Energy Innovation Challenge 2027. Not for production use.</p>
          <p className="mt-1">Responsible AI: human-in-the-loop approvals, TreeSHAP explainability, confidence labels.</p>
        </div>
      </footer>
    </main>
  );
}
