"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function GovernancePage() {
  const [cards, setCards] = useState<{ model_card: Record<string, unknown>; data_card: Record<string, unknown> } | null>(null);
  useEffect(() => { api.governanceCards().then(setCards).catch(() => setCards(null)); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#171715]">Model & Data Card</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <pre className="rounded-xl border border-white/10 bg-[#FFFFFF] p-4 text-xs text-slate-300 overflow-auto">{JSON.stringify(cards?.model_card ?? {}, null, 2)}</pre>
        <pre className="rounded-xl border border-white/10 bg-[#FFFFFF] p-4 text-xs text-slate-300 overflow-auto">{JSON.stringify(cards?.data_card ?? {}, null, 2)}</pre>
      </div>
    </div>
  );
}
