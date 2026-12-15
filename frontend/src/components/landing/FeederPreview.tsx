"use client";

/**
 * Live mini-preview strip for the landing page: toggle three Odisha feeder
 * stress states and watch the risk waveform, Health Index and dispatch
 * priority respond. Physics recomputed live with the IEC 60076-7 proxy.
 * Sample/illustrative — labelled as such.
 */
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { agingAcceleration, healthFromStress, hotSpotTemp, thermalStressIndex } from "@/lib/physics";
import { formatProbability } from "@/lib/format";

interface FeederState {
  id: string;
  label: string;
  blurb: string;
  loadFactor: number;
  ambientC: number;
  baseRisk: number; // 0..1 model probability before thermal coupling
  faults30d: number;
}

const STATES: FeederState[] = [
  {
    id: "monsoon",
    label: "Normal Monsoon Load",
    blurb: "K≈0.74 p.u., cool ambient — laminar flow, aging near ×1.",
    loadFactor: 0.74, ambientC: 29, baseRisk: 0.18, faults30d: 0,
  },
  {
    id: "summer",
    label: "Peak Summer Overload",
    blurb: "K≈1.28 p.u. at 41 °C — hot-spot aging multiplies, risk jumps.",
    loadFactor: 1.28, ambientC: 41, baseRisk: 0.62, faults30d: 3,
  },
  {
    id: "postfault",
    label: "Post-Fault Watch",
    blurb: "Repeat LT fuse blows + phase unbalance after a fault event.",
    loadFactor: 0.97, ambientC: 34, baseRisk: 0.48, faults30d: 2,
  },
];

function priorityFor(risk: number): { text: string; cls: string } {
  if (risk >= 0.7) return { text: "P1 — Priority Pre-Peak Swap / Oil & Bushing overhaul this week", cls: "border-red-400/30 bg-red-400/10 text-red-300" };
  if (risk >= 0.45) return { text: "P2 — Load Balancing & Jumper Inspection within 14 days", cls: "border-amber-400/30 bg-amber-400/10 text-amber-300" };
  return { text: "P4 — Routine watch, next scheduled inspection", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" };
}

export default function FeederPreview() {
  const [activeId, setActiveId] = useState(STATES[1].id);
  const state = STATES.find((s) => s.id === activeId) ?? STATES[1];

  const derived = useMemo(() => {
    const thetaH = hotSpotTemp(state.loadFactor, state.ambientC);
    const aging = agingAcceleration(thetaH);
    const stress = thermalStressIndex(state.loadFactor, state.ambientC);
    // Couple model risk to thermal stress so the waveform visibly reacts.
    const risk = Math.min(0.97, state.baseRisk + Math.max(0, stress - 45) / 100 * 0.35);
    const health = healthFromStress(stress, Math.round(risk * 100));
    const wave = Array.from({ length: 24 }, (_, i) => {
      const trend = 0.72 + (i / 23) * (state.loadFactor - 0.55);
      const ripple = 1 + 0.10 * Math.sin(i * 1.7 + state.loadFactor * 4);
      return { h: i, loadPct: Math.round(trend * ripple * 100) };
    });
    return { thetaH, aging, stress, risk, health, wave };
  }, [state]);

  const priority = priorityFor(derived.risk);
  const stroke = derived.risk >= 0.7 ? "#EF4444" : derived.risk >= 0.45 ? "#F59E0B" : "#20A879";

  return (
    <div aria-label="Interactive feeder stress preview">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Feeder stress states">
        {STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={activeId === s.id}
            onClick={() => setActiveId(s.id)}
            className={`rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
              activeId === s.id
                ? "border-champagne bg-emerald-400 text-[#070B14]"
                : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-white/30"
            }`}
          >
            {s.label}
          </button>
        ))}
        <span className="tnum self-center text-[11px] font-bold uppercase tracking-wide text-amber-300">
          Sample / illustrative
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 lg:col-span-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Feeder load waveform (% rated)</p>
            <p className="tnum text-[12px] text-slate-400">
              K = {state.loadFactor.toFixed(2)} p.u. · θh {derived.thetaH.toFixed(0)} °C · aging ×{derived.aging.toFixed(1)}
            </p>
          </div>
          <div className="mt-2 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={derived.wave} margin={{ left: 0, right: 10, top: 6, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis dataKey="h" tick={{ fontSize: 10 }} tickFormatter={(v: number) => `T+${v}h`} />
                <YAxis domain={[40, 140]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} width={42} />
                <Tooltip
                  formatter={(v: number) => [`${v}% of rated`, "Feeder load"]}
                  labelFormatter={(v: number) => `Hour ${v}`}
                  contentStyle={{ background: "#131C31", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 10 }}
                />
                <Line type="monotone" dataKey="loadPct" stroke={stroke} strokeWidth={2.5} dot={false} isAnimationActive />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-[12px] text-slate-500">{state.blurb}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <div className="lift rounded-xl border border-white/10 bg-[#0D1424] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">30-day failure risk</p>
            <p className={`tnum mt-1 text-2xl font-bold ${derived.risk >= 0.7 ? "text-red-400" : derived.risk >= 0.45 ? "text-amber-400" : "text-emerald-400"}`}>
              {formatProbability(derived.risk)}
            </p>
            <p className="text-[12px] text-slate-500">{state.faults30d} fault event(s) / 30 d</p>
          </div>
          <div className="lift rounded-xl border border-white/10 bg-[#0D1424] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Health Index</p>
            <p className="tnum mt-1 text-2xl font-bold text-slate-50">{derived.health}<span className="text-base text-slate-500">/100</span></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-500 ${derived.health >= 70 ? "bg-emerald-400" : derived.health >= 40 ? "bg-amber-400" : "bg-red-400"}`}
                style={{ width: `${derived.health}%` }}
              />
            </div>
          </div>
          <div className={`col-span-2 rounded-xl border p-4 ${priority.cls}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Crew dispatch priority</p>
            <p className="tnum mt-1 text-sm font-bold leading-snug">{priority.text}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
