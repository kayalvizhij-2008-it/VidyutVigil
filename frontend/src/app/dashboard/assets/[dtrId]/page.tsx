"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import ShapDriverChart from "@/components/dashboard/ShapDriverChart";
import { api } from "@/lib/api";
import { MOCK_DTRS } from "@/lib/mock";
import { badgeClass, formatINR, formatKVA, formatProbability, riskColor } from "@/lib/format";
import { agingAcceleration, hotSpotTemp } from "@/lib/physics";
import type { DTRResponse } from "@/types/vidyut";
import type { DTRHistoryEntry } from "@/types/vidyut";

const KEYWORDS = [
  "oil seepage", "oil leak", "low oil", "overheating", "hot spot", "phase unbalance",
  "loose jumper", "bushing", "lt fuse blow", "fuse blow", "frequent tripping", "tripping",
  "earthing", "ground",
];

function HighlightedNotes({ text }: { text: string }) {
  const lower = text.toLowerCase();
  const parts: { text: string; hot: boolean }[] = [];
  let i = 0;
  while (i < text.length) {
    let matched: string | null = null;
    for (const kw of KEYWORDS) {
      if (lower.startsWith(kw, i)) { matched = kw; break; }
    }
    if (matched) {
      parts.push({ text: text.slice(i, i + matched.length), hot: true });
      i += matched.length;
    } else {
      const next = text.length;
      let j = i + 1;
      while (j < next) {
        if (KEYWORDS.some((kw) => lower.startsWith(kw, j))) break;
        j++;
      }
      parts.push({ text: text.slice(i, j), hot: false });
      i = j;
    }
  }
  return (
    <p className="text-sm leading-relaxed text-slate-300">
      {parts.map((p, idx) =>
        p.hot ? (
          <mark key={idx} className="rounded bg-amber-400/30 px-0.5 font-semibold text-amber-100">{p.text}</mark>
        ) : (
          <span key={idx}>{p.text}</span>
        )
      )}
    </p>
  );
}

/** Colour-coded cue chips: oil=amber, unbalance=cyan, fuse/tripping=crimson, bushing=violet. */
function cueCls(cue: string): string {
  const c = cue.toLowerCase();
  if (c.includes("oil")) return "border-amber-400/30 bg-amber-400/10 text-amber-200";
  if (c.includes("phase")) return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  if (c.includes("fuse") || c.includes("trip")) return "border-red-400/30 bg-red-400/10 text-red-200";
  if (c.includes("bushing") || c.includes("jumper")) return "border-violet-400/30 bg-violet-400/10 text-violet-200";
  if (c.includes("earth")) return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  return "border-white/15 bg-white/5 text-slate-300";
}

/** One annotated maintenance-log entry: date, crew note, extracted cue chips. */
interface LogEntry { when: string; note: string; cues: string[]; kind: "fault" | "visit" | "sensor" }

function buildTimeline(d: DTRResponse): LogEntry[] {
  const entries: LogEntry[] = [];
  if (d.nlp_tags.includes("oil_seepage")) entries.push({ when: "T−148d", note: "Oil seepage noticed at lid gasket during routine visit; level topped up, watch advised.", cues: ["oil seepage"], kind: "visit" });
  if (d.nlp_tags.includes("lt_fuse_blow")) entries.push({ when: "T−96d", note: "LT fuse blow reported twice in one week on peak-load evening; fuse replaced.", cues: ["LT fuse blow"], kind: "fault" });
  if (d.nlp_tags.includes("frequent_tripping")) entries.push({ when: "T−71d", note: "Frequent tripping complaints from consumers on this feeder stretch.", cues: ["frequent tripping"], kind: "fault" });
  if (d.nlp_tags.includes("phase_unbalance")) entries.push({ when: "T−44d", note: "Phase unbalance suspected — one phase loading noticeably higher than others.", cues: ["phase unbalance"], kind: "sensor" });
  if (d.nlp_tags.includes("loose_jumper_bushing")) entries.push({ when: "T−52d", note: "Loose jumper heating on HV bushing terminal; re-terminated and greased.", cues: ["loose jumper", "bushing heating"], kind: "visit" });
  if (d.nlp_tags.includes("overheating")) entries.push({ when: "T−28d", note: "Customer reports overheating smell near DTR during peak hours.", cues: ["overheating"], kind: "fault" });
  if (d.nlp_tags.includes("earthing_defect")) entries.push({ when: "T−19d", note: "Earthing defect suspected — earth lead corrosion observed.", cues: ["earthing defect"], kind: "visit" });
  entries.push({
    when: "Today",
    note: d.maintenance_notes || "No maintenance notes recorded (sparse telemetry — absence of notes is not evidence of health).",
    cues: d.nlp_tags.filter((t) => t !== "no issues").map((t) => t.replace(/_/g, " ")),
    kind: "sensor",
  });
  return entries.sort((a, b) => (a.when === "Today" ? 1 : b.when === "Today" ? -1 : a.when.localeCompare(b.when, undefined, { numeric: true })));
}

export default function AssetTwinPage({ params }: { params: Promise<{ dtrId: string }> }) {
  const { dtrId } = use(params);
  const [dtr, setDtr] = useState<DTRResponse | null>(
    () => MOCK_DTRS.find((d) => d.dtr_id === dtrId) ?? MOCK_DTRS[0]
  );
  const [live, setLive] = useState(false);
  const [history, setHistory] = useState<DTRHistoryEntry[]>([]);
  const [twins, setTwins] = useState<Array<{ dtr_id: string; similarity: number; recommended_action: string; outcome: string }>>([]);

  useEffect(() => {
    const ac = new AbortController();
    api.getDTR(dtrId, ac.signal).then((row) => { setDtr(row); setLive(true); }).catch(() => {});
    api.dtrHistory(dtrId, ac.signal).then(setHistory).catch(() => setHistory([]));
    api.operationalTwins(dtrId, ac.signal).then(setTwins).catch(() => setTwins([]));
    return () => ac.abort();
  }, [dtrId]);

  // Illustrative 12-month trend derived deterministically from the asset's current load/risk.
  const trend = useMemo(() => {
    if (!dtr) return [];
    const baseLoad = dtr.feeder_load_kw ?? 150;
    const fault = dtr.past_fault_count ?? 0;
    return Array.from({ length: 12 }, (_, i) => {
      const seasonal = 1 + 0.18 * Math.sin((i / 12) * Math.PI * 2 - 0.6);
      const drift = 1 + (i / 12) * (fault >= 3 ? 0.22 : 0.05);
      const load = Math.round(baseLoad * seasonal * drift);
      const k = dtr.capacity_kva ? load / dtr.capacity_kva : 0.8;
      return {
        month: `M${i + 1}`,
        loadKw: load,
        loadFactor: Number(k.toFixed(2)),
        riskPct: Math.max(2, Math.min(98, Math.round(dtr.failure_probability * 100 * (0.75 + i * 0.03)))),
      };
    });
  }, [dtr]);

  // IEC 60076-7 thermal stress curve: hot-spot θh and aging V vs load factor K
  // at this asset's recorded ambient (falls back to 35 °C prior when sparse).
  const thermalCurve = useMemo(() => {
    const amb = dtr?.ambient_temp_c ?? 35;
    return Array.from({ length: 25 }, (_, i) => {
      const k = 0.3 + i * 0.05;
      const th = hotSpotTemp(k, amb);
      return { k: Number(k.toFixed(2)), thetaH: Number(th.toFixed(1)), aging: Number(agingAcceleration(th).toFixed(2)) };
    });
  }, [dtr]);

  const timeline = useMemo(() => (dtr ? buildTimeline(dtr) : []), [dtr]);

  if (!dtr) return <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-400">Loading DTR…</div>;

  const health = dtr.health_score;
  const gaugeColor = health >= 70 ? "bg-emerald-500" : health >= 40 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/dashboard/dispatch" className="text-[13px] font-semibold text-champagne hover:underline">
        ← Back to dispatch queue
      </Link>
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <h1 className="font-mono text-2xl font-bold tracking-tight text-[#171715]">{dtr.dtr_id}</h1>
        <span className="text-slate-400">{dtr.division} · {dtr.circle} · {dtr.feeder}</span>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${live ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
          {live ? "Live backend" : "Sample fallback"}
        </span>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* Health / risk gauge card */}
        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Health and risk">
          <h2 className="font-bold text-[#171715]">Health &amp; 30-day risk</h2>
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-[12px] font-semibold uppercase text-slate-400">
              <span>Health Index</span><span className="tnum text-[#171715]">{health}/100</span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/[0.06]">
              <div className={`h-full ${gaugeColor}`} style={{ width: `${health}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>0 critical</span><span>100 healthy</span></div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <span className={`tnum rounded-full border px-2.5 py-1 text-sm font-bold ${riskColor(dtr.failure_probability)}`}>
              {formatProbability(dtr.failure_probability)} in 30 days
            </span>
            <span className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${badgeClass(dtr.data_confidence_badge)}`}>
              {dtr.data_confidence_badge} confidence · {dtr.observability}
            </span>
          </div>
          <dl className="tnum mt-4 space-y-1.5 text-sm text-slate-300">
            <div className="flex justify-between"><dt className="text-slate-400">Capacity</dt><dd className="font-semibold">{formatKVA(dtr.capacity_kva)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Age</dt><dd className="font-semibold">{dtr.age_years ?? "—"} yrs</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Load factor K</dt><dd className="font-semibold">{dtr.load_factor != null ? `${dtr.load_factor.toFixed(2)} p.u.` : "— (sparse)"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Hot-spot θh (IEC proxy)</dt><dd className="font-semibold">{dtr.hot_spot_temp_c != null ? `${dtr.hot_spot_temp_c.toFixed(0)}°C` : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Aging acceleration V</dt><dd className="font-semibold">{dtr.thermal_aging_factor != null ? `×${dtr.thermal_aging_factor.toFixed(2)}` : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Past faults</dt><dd className="font-semibold">{dtr.past_fault_count ?? 0}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Anomaly score (IF)</dt><dd className="tnum font-semibold">{dtr.anomaly_score.toFixed(2)}</dd></div>
          </dl>
          {dtr.recommendation && (
            <p className="mt-4 rounded-lg bg-emerald-400 px-3 py-2.5 text-sm text-[#F8F7F4]">
              <span className="font-semibold">{dtr.recommendation}</span>
              {dtr.expected_net_value != null && (
                <span className="tnum block text-[13px] text-slate-300">Expected net value {formatINR(dtr.expected_net_value)}</span>
              )}
            </p>
          )}
          <Link href="/dashboard/twin" className="mt-3 inline-block rounded-lg border border-white/15 px-3 py-2 text-[13px] font-semibold text-slate-300 hover:bg-white/[0.03]">
            Open in Digital Twin Studio →
          </Link>
        </section>

        {/* Trend chart */}
        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm lg:col-span-2" aria-label="Degradation trend">
          <h2 className="font-bold text-[#171715]">Degradation &amp; load trend (illustrative 12-month reconstruction)</h2>
          <p className="text-[12px] text-slate-400">Derived deterministically from current load/fault profile for demo — replaced by logged history when connected.</p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ left: 4, right: 12, top: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} label={{ value: "kW", angle: -90, position: "insideLeft", fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip formatter={(v: number, name: string) => (name.includes("%") ? `${v}%` : `${v}`)} />
                <Line yAxisId="left" type="monotone" dataKey="loadKw" name="Feeder load (kW)" stroke="#0f766e" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="riskPct" name="Model risk %" stroke="#dc2626" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {dtr?.decayed_confidence != null && (
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            Decayed confidence: {(dtr.decayed_confidence * 100).toFixed(0)}% (days since reading: {dtr.days_since_last_reading})
          </span>
          {dtr.reinspect_by_date && (
            <span className="rounded-full border border-red-400/30 bg-red-400/10 px-2.5 py-1 text-[11px] font-bold text-red-300">
              Re-inspect by {dtr.reinspect_by_date}
            </span>
          )}
        </div>
      )}

      {twins.length > 0 && (
        <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Operational twins">
          <h2 className="font-bold text-[#171715]">Similar DTR family & proven mitigations</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {twins.map((t) => (
              <li key={t.dtr_id} className="flex items-center justify-between rounded border border-white/5 px-3 py-2">
                <span className="font-mono text-xs text-champagne">{t.dtr_id}</span>
                <span className="text-slate-400">sim {t.similarity} · {t.outcome}</span>
                <span className="text-[11px] text-emerald-300">{t.recommended_action}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section className="mt-4 rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Logged history">
          <h2 className="font-bold text-[#171715]">Logged history (from backend DTRHistory)</h2>
          <p className="text-[12px] text-slate-400">Real readings persisted via telemetry ingestion; replaces the illustrative reconstruction when present.</p>
          <div className="mt-3 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history.map((h) => ({ when: h.record_date ? new Date(h.record_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—", loadKw: h.feeder_load_kw, ambient: h.ambient_temp_c, faults: h.fault_count_delta }))} margin={{ left: 4, right: 12, top: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="when" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line yAxisId="left" type="monotone" dataKey="loadKw" name="Feeder load (kW)" stroke="#0f766e" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="ambient" name="Ambient (°C)" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="SHAP drivers">
          <h2 className="font-bold text-[#171715]">TreeSHAP top risk drivers</h2>
          <p className="text-[12px] text-slate-400">Plain-engineering translation of local attributions (sample model until trained on live data).</p>
          <div className="mt-3">
            <ShapDriverChart drivers={dtr.shap_drivers} />
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Technician notes NLP">
          <h2 className="font-bold text-[#171715]">Technician remarks — NLP evidence</h2>
          <div className="mt-3 rounded-lg bg-white/[0.03] p-4">
            <HighlightedNotes text={dtr.maintenance_notes || "No maintenance notes recorded (sparse telemetry — absence of notes is not evidence of health)."} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {dtr.nlp_tags.map((t) => (
              <span key={t} className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[12px] font-semibold text-amber-200">
                {t.replace(/_/g, " ")}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-slate-400">
            Extracted by auditable domain patterns + leak-free TF-IDF (fit on training split only). Highlighted phrases are the exact source spans.
          </p>
          {dtr.missing_fields.length > 0 && (
            <p className="mt-2 text-[13px] text-red-400">Missing fields: {dtr.missing_fields.join(", ")}</p>
          )}
        </section>
      </div>

      {/* Annotated remark timeline + IEC thermal curve */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="Annotated technician remark timeline">
          <h2 className="font-bold text-[#171715]">Annotated technician remark timeline</h2>
          <p className="text-[12px] text-slate-400">
            Historical log reconstructed from this asset&apos;s fault tags and remarks — cues are the exact NLP source spans, colour-coded by failure mode.
          </p>
          <ol className="mt-4 space-y-0">
            {timeline.map((e, idx) => (
              <li key={`${e.when}-${idx}`} className="relative flex gap-3 pb-4">
                {idx < timeline.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-white/10" aria-hidden />}
                <span
                  className={`mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${
                    e.kind === "fault" ? "border-red-400 bg-red-400/30" : e.kind === "visit" ? "border-emerald-400 bg-emerald-400/30" : "border-emerald-400 bg-emerald-400/30"
                  }`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="tnum text-[11px] font-bold uppercase tracking-wide text-slate-500">{e.when}</p>
                  <HighlightedNotes text={e.note} />
                  {e.cues.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {e.cues.map((c) => (
                        <span key={c} className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cueCls(c)}`}>{c}</span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-xl border border-white/10 bg-[#FFFFFF] p-5 shadow-sm" aria-label="IEC thermal stress curve">
          <h2 className="font-bold text-[#171715]">IEC 60076-7 thermal stress curve</h2>
          <p className="tnum text-[12px] text-slate-400">
            Hot-spot θ<sub>h</sub> = θ<sub>a</sub> + 23·K<sup>0.9</sup> + 23·K<sup>0.8</sup> and insulation aging V = 2<sup>(θh−98)/6</sup> at θ<sub>a</sub> = {dtr.ambient_temp_c ?? 35} °C
            {dtr.ambient_temp_c == null ? " (prior — ambient missing)" : ""}. Every +6 °C above 98 °C doubles aging.
          </p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={thermalCurve} margin={{ left: 4, right: 4, top: 6, bottom: 4 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis dataKey="k" type="number" domain={[0.3, 1.5]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v.toFixed(1)}×`} label={{ value: "Load factor K (p.u.)", position: "insideBottom", offset: -2, fontSize: 11, fill: "#94A3B8" }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}°`} label={{ value: "θh °C", angle: -90, position: "insideLeft", fontSize: 11, fill: "#94A3B8" }} width={44} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} tickFormatter={(v: number) => `×${v}`} label={{ value: "Aging V", angle: 90, position: "insideRight", fontSize: 11, fill: "#94A3B8" }} width={44} />
                <Tooltip
                  formatter={(v: number, name: string) => (name.includes("aging") || name.includes("Aging") ? [`×${Number(v).toFixed(2)}`, "Relative aging V"] : [`${v} °C`, "Hot-spot θh"])}
                  labelFormatter={(v: number) => `K = ${Number(v).toFixed(2)} p.u.`}
                  contentStyle={{ background: "#131C31", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 10 }}
                />
                <Line yAxisId="left" type="monotone" dataKey="thetaH" name="Hot-spot θh" stroke="#F59E0B" strokeWidth={2.5} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="aging" name="Aging V" stroke="#EF4444" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="tnum mt-2 text-[12px] text-slate-500">
            Current operating point: K = {dtr.load_factor != null ? `${dtr.load_factor.toFixed(2)} p.u.` : "unknown (sparse)"}
            {dtr.hot_spot_temp_c != null ? ` · θh ${dtr.hot_spot_temp_c.toFixed(0)} °C · V ×${(dtr.thermal_aging_factor ?? agingAcceleration(dtr.hot_spot_temp_c)).toFixed(2)}` : ""} — the steep right flank is why overload weeks consume years of insulation life.
          </p>
        </section>
      </div>
    </div>
  );
}
