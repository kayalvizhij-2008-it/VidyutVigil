"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/layout/Toasts";

export default function SyntheticGenerator() {
  const [n, setN] = useState(50);
  const [seed, setSeed] = useState(42);
  const [result, setResult] = useState<{ count: number; banner: string } | null>(null);
  const toast = useToast();
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input type="number" value={n} onChange={(e) => setN(Number(e.target.value))} className="w-20 rounded border border-white/15 bg-[#FFFFFF] px-2 py-1 text-xs" />
        <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} className="w-20 rounded border border-white/15 bg-[#FFFFFF] px-2 py-1 text-xs" />
        <button onClick={async () => { const r = await api.generateSynthetic(n, 0.15, 0.2, seed); setResult({ count: r.count, banner: r.banner }); toast(`Generated ${r.count} synthetic DTRs`); }} className="rounded bg-emerald-500/20 px-2 py-1 text-xs text-champagne">Generate Fresh Odisha Demo Dataset</button>
      </div>
      {result && <p className="text-xs text-amber-300">{result.banner} — {result.count} records</p>}
    </div>
  );
}
