/** Indian ₹ Lakh/Crore formatter, kVA, %, probability, badges. */

export function formatINR(value: number, showLakh = true): string {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)} L`;
  if (value >= 1e3) return `₹${(value / 1e3).toFixed(1)}k`;
  return `₹${value}`;
}

export function formatKVA(kva: number | null | undefined): string {
  if (kva == null) return "—";
  return `${kva} kVA`;
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatProbability(p: number): string {
  return formatPercent(p, 0);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function badgeClass(conf: string): string {
  switch (conf) {
    case "High":
      return "bg-emerald-400/10 text-emerald-300 border-emerald-400/30";
    case "Moderate":
      return "bg-amber-400/10 text-amber-300 border-amber-400/30";
    case "Sparse":
      return "bg-red-400/10 text-red-300 border-red-400/30";
    default:
      return "bg-white/5 text-slate-300 border-white/15";
  }
}

export function healthLabel(score: number): "Healthy" | "Watch" | "Critical" {
  if (score >= 70) return "Healthy";
  if (score >= 40) return "Watch";
  return "Critical";
}

export function riskLabel(p: number): "Low" | "Medium" | "High" {
  if (p >= 0.7) return "High";
  if (p >= 0.45) return "Medium";
  return "Low";
}

export function riskColor(p: number): string {
  if (p >= 0.7) return "text-red-300 bg-red-400/10 border-red-400/30";
  if (p >= 0.45) return "text-amber-300 bg-amber-400/10 border-amber-400/30";
  return "text-emerald-300 bg-emerald-400/10 border-emerald-400/30";
}

/** DISCOM code (TPCODL/TPWODL/TPNODL/TPSODL) inferred from a division label. */
export function discomOf(division: string): string {
  const d = (division ?? "").toUpperCase();
  for (const code of ["TPCODL", "TPWODL", "TPNODL", "TPSODL"]) {
    if (d.includes(code)) return code;
  }
  return "Other";
}

export const DISCOMS = ["All Odisha", "TPCODL", "TPWODL", "TPNODL", "TPSODL"] as const;
