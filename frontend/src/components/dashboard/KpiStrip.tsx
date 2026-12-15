import type { DTRResponse } from "@/types/vidyut";
import { formatINR } from "@/lib/format";

export default function KpiStrip({ dtrs, crewUtilisationPct }: { dtrs: DTRResponse[]; crewUtilisationPct?: number }) {
  const total = dtrs.length;
  const highRisk = dtrs.filter((d) => d.failure_probability >= 0.7).length;
  const highConf = dtrs.filter((d) => d.data_confidence_badge === "High").length;
  const confPct = total ? Math.round((highConf / total) * 100) : 0;
  const avoided = dtrs
    .filter((d) => d.failure_probability >= 0.45)
    .reduce((s, d) => s + Math.max(0, d.expected_net_value ?? 0), 0);

  const cards = [
    { label: "Monitored DTRs", value: String(total), sub: "sample fleet" },
    { label: "High 30-day risk (≥70%)", value: String(highRisk), sub: "needs action this week" },
    { label: "High data-confidence coverage", value: `${confPct}%`, sub: "well-metered DTRs" },
    { label: "Est. avoided failure value", value: formatINR(avoided), sub: "illustrative · sample data" },
    {
      label: "Scheduled crew utilisation",
      value: crewUtilisationPct != null ? `${Math.round(crewUtilisationPct)}%` : "—",
      sub: "of weekly crew-days",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-white/10 bg-[#0D1424] p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{c.label}</p>
          <p className="tnum mt-1 text-2xl font-bold text-[#F8FAFC]">{c.value}</p>
          <p className="mt-0.5 text-[12px] text-slate-400">{c.sub}</p>
        </div>
      ))}
    </div>
  );
}
