"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import TransformerTwinCanvas, { type CameraPreset, type TwinZone } from "@/components/three/TransformerTwinCanvas";
import ShapDriverChart from "@/components/dashboard/ShapDriverChart";
import { agingAcceleration, healthFromStress, hotSpotTemp, thermalStressIndex } from "@/lib/physics";
import { formatINR } from "@/lib/format";
import type { ShapDriver } from "@/types/vidyut";

interface Scenario {
  id: string;
  name: string;
  capacityKva: number;
  loadFactor: number;
  ambientC: number;
  baseRiskPct: number;
  anomaly: number;
  confidence: "High" | "Moderate" | "Sparse";
  notes: string;
  tags: string[];
}

const SCENARIOS: Scenario[] = [
  {
    id: "urban-overload",
    name: "DTR-01 · Coastal Urban Feeder (Bhubaneswar/Cuttack) · 250 kVA",
    capacityKva: 250, loadFactor: 1.22, ambientC: 38, baseRiskPct: 78, anomaly: 0.75,
    confidence: "High",
    notes: "Oil seepage at lid gasket, winding hot spot smell reported, phase unbalance on LT side.",
    tags: ["oil_seepage", "overheating", "phase_unbalance"],
  },
  {
    id: "aging-rural",
    name: "Aging Rural DTR with Repeat Faults",
    capacityKva: 100, loadFactor: 0.94, ambientC: 34, baseRiskPct: 64, anomaly: 0.55,
    confidence: "Moderate",
    notes: "Repeated LT fuse blow, frequent tripping in peak season, loose jumper on HV bushing.",
    tags: ["lt_fuse_blow", "frequent_tripping", "loose_jumper_bushing"],
  },
  {
    id: "healthy",
    name: "Low-Risk Healthy DTR",
    capacityKva: 200, loadFactor: 0.68, ambientC: 29, baseRiskPct: 22, anomaly: 0.15,
    confidence: "High",
    notes: "No issues detected, routine service completed, oil level normal.",
    tags: ["no issues"],
  },
  {
    id: "industrial",
    name: "DTR-02 · Industrial Pocket (Rourkela/Jharsuguda) · 500 kVA",
    capacityKva: 500, loadFactor: 1.18, ambientC: 40, baseRiskPct: 71, anomaly: 0.68,
    confidence: "High",
    notes: "Heavy cyclic loading, phase unbalance on HV side, tap changer wear reported; high outage cost exposure.",
    tags: ["phase_unbalance", "loose_jumper_bushing", "overheating"],
  },
  {
    id: "aging-rural",
    name: "DTR-03 · Rural Feeder (Koraput/Mayurbhanj) · 100 kVA",
    capacityKva: 100, loadFactor: 0.94, ambientC: 34, baseRiskPct: 64, anomaly: 0.55,
    confidence: "Sparse",
    notes: "Repeated LT fuse blow, frequent tripping in peak season, loose jumper on HV bushing; metering pending.",
    tags: ["lt_fuse_blow", "frequent_tripping", "loose_jumper_bushing", "earthing_defect"],
  },
  {
    id: "healthy",
    name: "DTR-04 · Healthy Balanced Feeder (Berhampur/Puri) · 200 kVA",
    capacityKva: 200, loadFactor: 0.68, ambientC: 29, baseRiskPct: 22, anomaly: 0.15,
    confidence: "High",
    notes: "No issues detected, routine service completed, oil level normal, clean maintenance history.",
    tags: ["no issues"],
  },
];

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: "overview", label: "Full Overview" },
  { id: "thermal-core", label: "Thermal Core" },
  { id: "oil-bushing", label: "Oil & Cooling" },
  { id: "risk-flow", label: "Bushings & Load" },
];

type MitigationId = "none" | "balancing" | "overhaul" | "swap";

const MITIGATIONS: Record<MitigationId, { label: string; kMul: number; riskMul: number; thetaOffset: number; blurb: string }> = {
  none: { label: "None (do nothing)", kMul: 1, riskMul: 1, thetaOffset: 0, blurb: "Run-to-failure: thermal stress keeps compounding at current load." },
  balancing: { label: "Phase Load Balancing", kMul: 0.8, riskMul: 0.62, thetaOffset: 0, blurb: "Redistribute LT load off the hot phase → K drops ~20%, hot-spot cools immediately." },
  overhaul: { label: "Oil & Bushing Overhaul", kMul: 0.92, riskMul: 0.7, thetaOffset: -9, blurb: "Oil filtration/replacement + bushing/jumper work → θh −9 °C at the same load." },
  swap: { label: "Proactive Swap", kMul: 0.55, riskMul: 0.35, thetaOffset: -4, blurb: "Replace with a right-sized standby unit → load share and risk fall sharply." },
};

interface PhysicsState { k: number; ambient: number; riskPct: number; theta: number; aging: number; stress: number; health: number }

function computePhysics(k: number, ambient: number, riskPct: number, thetaOffset = 0): PhysicsState {
  const theta = Math.max(20, hotSpotTemp(k, ambient) + thetaOffset);
  const aging = agingAcceleration(theta);
  const stress = thermalStressIndex(k, ambient + thetaOffset);
  const health = healthFromStress(stress, riskPct);
  return { k, ambient, riskPct, theta, aging, stress, health };
}

const ZONE_PRESET: Record<TwinZone, CameraPreset> = {
  core: "thermal-core",
  oil: "oil-bushing",
  bushings: "oil-bushing",
  lv: "risk-flow",
};

const ZONE_LABEL: Record<TwinZone, string> = {
  core: "Core & Windings",
  oil: "Mineral Oil & Cooling Fins",
  bushings: "HV/LV Bushings & Tap Changer",
  lv: "LV Feeder Load",
};

function zoneForTag(tag: string): TwinZone {
  switch (tag) {
    case "oil_seepage": return "oil";
    case "overheating": return "core";
    case "phase_unbalance": return "lv";
    case "lt_fuse_blow": return "lv";
    case "frequent_tripping": return "core";
    case "loose_jumper_bushing": return "bushings";
    case "earthing_defect": return "bushings";
    default: return "oil";
  }
}

function zoneForDriver(feature: string): TwinZone {
  const f = feature.toLowerCase();
  if (f.includes("phase") || f.includes("lt")) return "lv";
  if (f.includes("anomaly")) return "oil";
  if (f.includes("technician") || f.includes("note") || f.includes("bushing")) return "bushings";
  return "core";
}

/** Floating diagnostic pins anchored over the twin viewport (camera-zone callouts). */
const PINS: { zone: TwinZone; label: string; left: string; top: string }[] = [
  { zone: "core", label: "Core & Windings", left: "34%", top: "38%" },
  { zone: "oil", label: "Oil & Cooling Fins", left: "67%", top: "50%" },
  { zone: "bushings", label: "Bushings & Tap", left: "50%", top: "10%" },
  { zone: "lv", label: "LV Feeder Load", left: "22%", top: "74%" },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export default function TwinPage() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const [loadPct, setLoadPct] = useState(Math.round(SCENARIOS[0].loadFactor * 100));
  const [ambient, setAmbient] = useState(SCENARIOS[0].ambientC);
  const [riskPct, setRiskPct] = useState(SCENARIOS[0].baseRiskPct);
  const [preset, setPreset] = useState<CameraPreset>("overview");
  const [observability, setObservability] = useState(false);
  const [highlightZone, setHighlightZone] = useState<TwinZone | null>(null);
  const [daysAgo, setDaysAgo] = useState(0); // 6-month replay: 180 = T−180d … 0 = Today
  const [playing, setPlaying] = useState(false);
  const [mitigation, setMitigation] = useState<MitigationId>("balancing");
  const [mitigationApplied, setMitigationApplied] = useState(false);

  function applyScenario(s: Scenario) {
    setScenarioId(s.id);
    setLoadPct(Math.round(s.loadFactor * 100));
    setAmbient(s.ambientC);
    setRiskPct(s.baseRiskPct);
    setDaysAgo(0);
    setPlaying(false);
    setMitigationApplied(false);
    setHighlightZone(null);
  }

  function focusZone(zone: TwinZone) {
    setHighlightZone(zone);
    setPreset(ZONE_PRESET[zone]);
  }

  // True 3D-anchored pins: the canvas projects each zone's 3D anchor to
  // viewport % every frame; we write styles directly (no re-render churn).
  const pinRefs = useRef<Partial<Record<TwinZone, HTMLButtonElement | null>>>({});
  const handleAnchors = useCallback(
    (anchors: Record<TwinZone, { x: number; y: number; visible: boolean }>) => {
      (Object.keys(anchors) as TwinZone[]).forEach((zone) => {
        const el = pinRefs.current[zone];
        if (!el) return;
        const a = anchors[zone];
        el.style.left = `${a.x.toFixed(1)}%`;
        el.style.top = `${a.y.toFixed(1)}%`;
        el.style.opacity = a.visible ? "1" : "0";
        el.style.pointerEvents = a.visible ? "auto" : "none";
      });
    },
    []
  );

  // Replay playback: T−180d → Today at a demo-friendly pace (user-initiated only).
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setDaysAgo((d) => {
        if (d <= 2) { setPlaying(false); return 0; }
        return d - 2;
      });
    }, 40);
    return () => clearInterval(id);
  }, [playing]);

  const loadFactor = loadPct / 100;

  // --- Replay interpolation: healthy baseline 180 days ago → today's slider state.
  const replayP = 1 - daysAgo / 180; // 0 at T−180d, 1 today
  const replayCurve = Math.pow(replayP, 1.25); // degradation accelerates as faults accumulate
  const effK = lerp(Math.min(loadFactor, 0.6), loadFactor, replayCurve);
  const effAmbient = lerp(ambient - 7, ambient, replayCurve);
  const effRisk = lerp(Math.max(4, riskPct * 0.22), riskPct, replayCurve);
  const effAnomalyBase = lerp(Math.min(scenario.anomaly, 0.2), scenario.anomaly, replayCurve);

  // --- Counterfactual mitigation physics.
  const current = useMemo(
    () => computePhysics(effK, effAmbient, effRisk),
    [effK, effAmbient, effRisk]
  );
  const m = MITIGATIONS[mitigation];
  const mitigated = useMemo(
    () => computePhysics(effK * m.kMul, effAmbient, effRisk * m.riskMul, m.thetaOffset),
    [effK, effAmbient, effRisk, m]
  );
  const displayed = mitigationApplied ? mitigated : current;
  const anomaly = Math.min(1, effAnomalyBase + Math.max(0, (displayed.k - 0.9)) * 0.5);

  const drivers: ShapDriver[] = useMemo(() => {
    const list: ShapDriver[] = [
      { feature: `load factor ${displayed.k.toFixed(2)} p.u.`, value: Math.round((displayed.k - 0.7) * 70) / 100, magnitude: displayed.k > 1 ? "high" : displayed.k > 0.85 ? "medium" : "low" },
      { feature: `hot-spot ${displayed.theta.toFixed(0)}°C (aging ×${displayed.aging.toFixed(1)})`, value: Math.round(((displayed.theta - 92) / 30) * 60) / 100, magnitude: displayed.theta > 108 ? "high" : displayed.theta > 98 ? "medium" : "low" },
      { feature: "IsolationForest anomaly", value: Math.round((anomaly - 0.3) * 50) / 100, magnitude: anomaly > 0.6 ? "high" : anomaly > 0.4 ? "medium" : "low" },
      { feature: "technician notes signal", value: scenario.tags.includes("no issues") ? -0.2 : 0.3, magnitude: "medium" },
    ];
    return list;
  }, [displayed, anomaly, scenario]);

  const FAILURE_PLUS_OUTAGE = 580000; // ₹5.0L burnout + ₹0.8L outage (labelled sample economics)
  const avoidedCost = Math.max(0, ((current.riskPct - mitigated.riskPct) / 100) * FAILURE_PLUS_OUTAGE);
  const stressWord = displayed.theta >= 118 ? "critical" : displayed.theta >= 104 ? "stressed" : displayed.theta >= 92 ? "warm" : "cool";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">Digital Twin &amp; Research Studio</h1>
        <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-300">
          Sample scenarios
        </span>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-slate-400">
        A cutaway thermal twin: laminar electro-thermal streamlines accelerate and shift
        teal → emerald → amber → crimson as load factor, hot-spot temperature and anomaly score rise.
        Drag to orbit, scroll to zoom — or click a diagnostic pin, a SHAP driver, or an NLP tag to fly there.
      </p>

      {/* Scenario presets */}
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Scenario presets">
        <button
          type="button"
          onClick={() => {
            const rows = [
              ["metric", "current_unmitigated", "after_mitigation"],
              ["hot_spot_theta_c", current.theta.toFixed(1), mitigated.theta.toFixed(1)],
              ["aging_rate_V", current.aging.toFixed(2), mitigated.aging.toFixed(2)],
              ["thermal_stress", current.stress.toFixed(0), mitigated.stress.toFixed(0)],
              ["health_index", String(current.health), String(mitigated.health)],
              ["risk_30d_pct", current.riskPct.toFixed(0), mitigated.riskPct.toFixed(0)],
              ["avoided_cost_inr", "0", avoidedCost.toFixed(0)],
            ];
            const csv = rows.map((r) => r.join(",")).join("\n");
            const blob = new Blob([csv], { type: "text/csv" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = `twin_comparison_${scenario.id}.csv`; a.click();
            URL.revokeObjectURL(url);
          }}
          className="ml-auto rounded-md border border-white/15 px-2.5 py-1.5 text-[12px] font-semibold text-slate-300 hover:bg-white/[0.03]"
        >
          Export comparison CSV
        </button>
        {SCENARIOS.map((s) => (
          <button
            key={s.id} type="button" onClick={() => applyScenario(s)}
            className={`rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors ${
              scenarioId === s.id ? "border-champagne bg-emerald-400 text-[#070B14]" : "border-white/15 bg-[#0D1424] text-slate-300 hover:border-white/25"
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        {/* Twin viewport */}
        <section className="overflow-hidden rounded-xl border border-white/10 shadow-sm lg:col-span-3" aria-label="Transformer twin viewport" style={{ background: "radial-gradient(720px 420px at 50% 0%, rgba(14,116,144,0.20), transparent 65%), #0D1424" }}>
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2.5">
            <span className="tnum font-mono text-[12px] font-bold text-slate-200">DTR-TWIN · {scenario.capacityKva} kVA · ONAN</span>
            <span className="tnum rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
              θ<sub>h</sub> {displayed.theta.toFixed(0)}°C · {stressWord}
            </span>
            <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${scenario.confidence === "High" ? "bg-emerald-400/10 text-emerald-300" : scenario.confidence === "Moderate" ? "bg-amber-400/10 text-amber-300" : "bg-red-400/10 text-red-300"}`}>
              {scenario.confidence} confidence
            </span>
            <label className="flex items-center gap-1.5 text-[12px] font-medium text-slate-300">
              <input type="checkbox" checked={observability} onChange={(e) => setObservability(e.target.checked)} className="h-4 w-4 accent-emerald-400" />
              Observability / Data Confidence Lens
            </label>
          </div>

          <div className="relative h-[420px]">
            <TransformerTwinCanvas
              loadFactor={displayed.k} ambientC={displayed.ambient} hotSpotC={displayed.theta}
              anomalyScore={anomaly} preset={preset} observabilityOverlay={observability}
              highlightZone={highlightZone}
              onAnchors={handleAnchors}
            />
            {/* Floating diagnostic pins — glide the camera to a zone and pulse it. */}
            {PINS.map((pin) => {
              const active = highlightZone === pin.zone;
              return (
                <button
                  key={pin.zone}
                  ref={(el) => { pinRefs.current[pin.zone] = el; }}
                  type="button"
                  onClick={() => focusZone(pin.zone)}
                  aria-pressed={active}
                  aria-label={`Show ${pin.label} zone`}
                  className={`pin-ping group absolute -translate-x-1/2 -translate-y-1/2 ${active ? "severity-pulse" : ""}`}
                  style={{ left: pin.left, top: pin.top }}
                >
                  <span className={`relative flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-lg backdrop-blur transition-colors ${
                    active
                      ? "border-amber-300 bg-amber-400 text-[#070B14]"
                      : "border-champagne/50 bg-[#0D1424]/85 text-emerald-200 hover:border-emerald-200 hover:bg-[#131C31]"
                  }`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-[#070B14]" : "bg-champagne"}`} aria-hidden />
                    {pin.label}
                  </span>
                </button>
              );
            })}
            {highlightZone && (
              <div className="tnum absolute bottom-3 left-3 rounded-lg border border-amber-400/40 bg-[#0D1424]/90 px-3 py-2 text-[12px] text-amber-200 backdrop-blur" role="status">
                Zone: <strong>{ZONE_LABEL[highlightZone]}</strong>
                <button type="button" onClick={() => setHighlightZone(null)} className="ml-2 text-slate-400 underline-offset-2 hover:text-slate-100 hover:underline">
                  clear
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-white/10 px-4 py-2.5">
            {PRESETS.map((p) => (
              <button
                key={p.id} type="button" onClick={() => setPreset(p.id)}
                className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${preset === p.id ? "bg-emerald-400 text-[#070B14]" : "bg-white/[0.06] text-slate-300 hover:bg-white/10"}`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setPreset("overview"); setHighlightZone(null); }}
              className="ml-auto rounded-md border border-white/15 px-2.5 py-1.5 text-[12px] font-semibold text-slate-300 hover:bg-white/[0.03]"
            >
              Reset View
            </button>
          </div>

          {/* 6-month degradation replay scrubber */}
          <div className="border-t border-white/10 px-4 py-3" aria-label="Degradation replay">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => { if (daysAgo === 0) setDaysAgo(180); setPlaying((p) => !p); }}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 px-3 py-1.5 text-[12px] font-bold text-[#070B14] hover:bg-champagne"
                aria-label={playing ? "Pause replay" : "Play 6-month degradation replay"}
              >
                {playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
                {playing ? "Pause" : "Replay 6 months"}
              </button>
              <label htmlFor="replay" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Historical replay</label>
              <input
                id="replay" type="range" min={0} max={180} step={1} value={180 - daysAgo}
                onChange={(e) => { setPlaying(false); setDaysAgo(180 - Number(e.target.value)); }}
                className="min-w-[160px] flex-1 accent-emerald-400"
                aria-valuetext={daysAgo === 0 ? "Today" : `T minus ${daysAgo} days`}
              />
              <span className="tnum text-[12px] font-bold text-slate-200">
                {daysAgo === 0 ? "Today" : `T−${daysAgo}d`}
              </span>
            </div>
            <div className="tnum mt-1 flex justify-between text-[10px] text-slate-500" aria-hidden>
              <span>T−180d commissioned</span><span>T−90d repeat faults</span><span>Today</span>
            </div>
            <p className="mt-1 text-[12px] text-slate-400">
              Drag to T−180d for the healthy baseline state, then scrub forward — load, ambient and risk
              degrade along the fault-accumulation curve into today&apos;s slider state.
            </p>
          </div>

          {observability && (
            <p className="border-t border-white/10 bg-emerald-400/10 px-4 py-2 text-[12px] text-emerald-200">
              Observability lens on: bright streamlines = observed load/thermal fields; dimmed zones = imputed/sparse fields (priors, not sensors). Missing telemetry ≠ healthy.
            </p>
          )}
        </section>

        {/* Controls + readouts */}
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm" aria-label="What-if sliders">
            <h2 className="font-bold text-[#F8FAFC]">Live research sliders</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="load" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Load factor K (p.u.)</label>
                <input id="load" type="range" min={30} max={150} step={1} value={loadPct} onChange={(e) => setLoadPct(Number(e.target.value))} className="mt-1 block w-full accent-emerald-400" />
                <span className="tnum text-sm font-bold">{(loadPct / 100).toFixed(2)} p.u. · {loadPct}% · {(loadPct / 100 * scenario.capacityKva).toFixed(0)} kW on {scenario.capacityKva} kVA</span>
              </div>
              <div>
                <label htmlFor="amb" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Ambient temperature θa</label>
                <input id="amb" type="range" min={18} max={48} step={1} value={ambient} onChange={(e) => setAmbient(Number(e.target.value))} className="mt-1 block w-full accent-emerald-400" />
                <span className="tnum text-sm font-bold">{ambient}°C</span>
              </div>
              <div>
                <label htmlFor="risk" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">30-day failure probability (model)</label>
                <input id="risk" type="range" min={0} max={98} step={1} value={riskPct} onChange={(e) => setRiskPct(Number(e.target.value))} className="mt-1 block w-full accent-red-500" />
                <span className="tnum text-sm font-bold text-red-400">{riskPct}%</span>
              </div>
              <div>
                <label htmlFor="act" className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Mitigation action</label>
                <select id="act" value={mitigation} onChange={(e) => setMitigation(e.target.value as MitigationId)} className="mt-1 block w-full rounded-lg border border-white/15 bg-[#0D1424] px-3 py-2 text-sm text-slate-200">
                  {(Object.keys(MITIGATIONS) as MitigationId[]).map((id) => (
                    <option key={id} value={id}>{MITIGATIONS[id].label}</option>
                  ))}
                </select>
                <p className="mt-1 text-[12px] text-slate-400">{m.blurb}</p>
                <button
                  type="button"
                  role="switch" aria-checked={mitigationApplied}
                  onClick={() => setMitigationApplied((v) => !v)}
                  className={`mt-2 w-full rounded-lg px-4 py-2.5 text-sm font-bold transition-colors ${mitigationApplied ? "bg-emerald-400 text-[#070B14]" : "border border-emerald-400/40 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20"}`}
                >
                  {mitigationApplied ? "✓ Mitigation applied — twin cooled" : "Apply Mitigation (counterfactual)"}
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm" aria-label="Thermal readouts">
            <h2 className="font-bold text-[#F8FAFC]">
              Electro-thermal readouts
              <span className="tnum ml-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {mitigationApplied ? "after mitigation" : "current unmitigated"}{daysAgo > 0 ? ` · T−${daysAgo}d` : ""}
              </span>
            </h2>
            <dl className="tnum mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-white/[0.03] p-3"><dt className="text-[11px] font-semibold uppercase text-slate-400">Hot-spot θh</dt><dd className="text-lg font-bold">{displayed.theta.toFixed(1)}°C</dd></div>
              <div className="rounded-lg bg-white/[0.03] p-3"><dt className="text-[11px] font-semibold uppercase text-slate-400">Aging rate V</dt><dd className="text-lg font-bold">×{displayed.aging.toFixed(2)}</dd></div>
              <div className="rounded-lg bg-white/[0.03] p-3"><dt className="text-[11px] font-semibold uppercase text-slate-400">Thermal stress</dt><dd className="text-lg font-bold">{displayed.stress.toFixed(0)}/100</dd></div>
              <div className="rounded-lg bg-white/[0.03] p-3"><dt className="text-[11px] font-semibold uppercase text-slate-400">Health Index</dt><dd className={`text-lg font-bold ${displayed.health < 40 ? "text-red-400" : displayed.health < 70 ? "text-amber-400" : "text-emerald-400"}`}>{displayed.health}/100</dd></div>
            </dl>
            <p className="mt-2 text-[12px] text-slate-400">
              θ<sub>h</sub> = θ<sub>a</sub> + 23·K<sup>0.9</sup> + 23·K<sup>0.8</sup>; V = 2<sup>(θh−98)/6</sup> (IEC 60076-7). Exact hot-spot values depend on available load/thermal columns — otherwise physics priors are used and flagged.
            </p>

            {/* Counterfactual comparison */}
            <div className="tnum mt-3 grid grid-cols-2 gap-3 text-[13px]" aria-label="Counterfactual comparison">
              <div className="rounded-lg border border-red-400/25 bg-red-400/[0.05] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-red-300">Current unmitigated</p>
                <p className="mt-1">θh <strong>{current.theta.toFixed(1)}°C</strong> · V ×{current.aging.toFixed(2)}</p>
                <p>Risk <strong>{current.riskPct.toFixed(0)}%</strong> · Health {current.health}/100</p>
              </div>
              <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/[0.05] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-300">After {MITIGATIONS[mitigation].label}</p>
                <p className="mt-1">θh <strong>{mitigated.theta.toFixed(1)}°C</strong> · V ×{mitigated.aging.toFixed(2)}</p>
                <p>Risk <strong>{mitigated.riskPct.toFixed(0)}%</strong> · Health {mitigated.health}/100</p>
              </div>
            </div>
            <p className="tnum mt-2 rounded-lg bg-emerald-400/10 px-3 py-2 text-[13px] text-emerald-100" role="status">
              Mitigation effect: θh <strong>−{Math.max(0, current.theta - mitigated.theta).toFixed(1)}°C</strong> ·
              aging <strong>×{(current.aging / Math.max(mitigated.aging, 1e-6)).toFixed(2)} slower</strong> ·
              30-day risk <strong>−{Math.max(0, current.riskPct - mitigated.riskPct).toFixed(0)} pts</strong> ·
              expected avoided cost <strong>{formatINR(avoidedCost)}</strong>
              <span className="block text-[11px] text-champagne/70">Illustrative ₹5.0L failure + ₹0.8L outage economics; exact drop recomputes live from the sliders.</span>
            </p>
          </section>
        </div>
      </div>

      {/* SHAP + NLP coupling — clicking flies the camera to the stressed zone. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm" aria-label="SHAP drivers">
          <h2 className="font-bold text-[#F8FAFC]">TreeSHAP drivers — live with sliders</h2>
          <p className="mt-1 text-[12px] text-slate-400">Click a driver (below the chart) to fly the twin camera to the stressed assembly.</p>
          <div className="mt-3">
            <ShapDriverChart drivers={drivers} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {drivers.map((d) => {
              const zone = zoneForDriver(d.feature);
              const active = highlightZone === zone;
              return (
                <button
                  key={d.feature} type="button" onClick={() => focusZone(zone)} aria-pressed={active}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${active ? "border-amber-300 bg-amber-400 text-[#070B14]" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20"}`}
                >
                  {d.feature} → {ZONE_LABEL[zone]}
                </button>
              );
            })}
          </div>
        </section>
        <section className="rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm" aria-label="Technician note NLP">
          <h2 className="font-bold text-[#F8FAFC]">Technician note NLP evidence</h2>
          <p className="mt-2 rounded-lg bg-white/[0.03] p-3 text-sm italic text-slate-300">“{scenario.notes}”</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {scenario.tags.map((t) => {
              const zone = zoneForTag(t);
              const active = highlightZone === zone;
              return (
                <button
                  key={t} type="button" onClick={() => focusZone(zone)} aria-pressed={active}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${active ? "border-amber-300 bg-amber-400 text-[#070B14]" : "border-amber-400/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20"}`}
                >
                  {t.replace(/_/g, " ")} → {ZONE_LABEL[zone]}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12px] text-slate-400">
            Tags couple to zones: oil_seepage → oil/bushing zone; overheating → winding core; phase_unbalance → LV terminals. IsolationForest anomaly {anomaly.toFixed(2)} (higher = more unusual vs healthy fleet).
          </p>
        </section>
      </div>

      {/* Methodology drawer */}
      <section className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Methodology">
        {[
          { t: "IEC 60076-7 thermal aging", b: "Hot-spot proxy θh = θa + 23·K^0.9 + 23·K^0.8 °C; relative aging V = 2^((θh−98)/6) for kraft/mineral-oil. Higher K compresses insulation life exponentially — the twin's colour/speed encode V, not decoration." },
          { t: "IsolationForest anomalies", b: "Fit strictly on healthy training records. A low decision score flags DTRs whose load/thermal/fault profile is unlike the healthy fleet — a second signal beside calibrated probability." },
          { t: "TreeSHAP explanations", b: "Per-DTR attributions from the LightGBM model, shown as top risk drivers in plain engineering language and linked to the affected twin zone (winding, oil, bushings, LT terminals). Click one to fly there." },
          { t: "Temporal validation", b: "Train → validation → unseen test by inspection date (no post-event leakage). Calibration (isotonic, on validation) + PR-AUC / Brier / PSI drift are reported in the Model Lab. Unconfirmed columns stay flagged as priors." },
        ].map((c) => (
          <article key={c.t} className="lift rounded-xl border border-white/10 bg-[#0D1424] p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[#F8FAFC]">{c.t}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-400">{c.b}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
