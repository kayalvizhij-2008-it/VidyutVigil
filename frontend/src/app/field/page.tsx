"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/layout/Toasts";

export default function FieldPage() {
  const [dtrId, setDtrId] = useState("");
  const [note, setNote] = useState("");
  const toast = useToast();
  const act = async (status: string) => {
    if (!dtrId) { toast("Enter DTR id"); return; }
    await api.checkin(dtrId, status, note);
    toast(`${dtrId}: ${status}`);
  };
  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-bold text-[#171715]">Field check-in</h1>
      <input value={dtrId} onChange={(e) => setDtrId(e.target.value)} placeholder="DTR id" className="w-full rounded border border-white/15 bg-[#FFFFFF] px-3 py-2" />
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notes" className="w-full rounded border border-white/15 bg-[#FFFFFF] px-3 py-2" />
      <div className="grid grid-cols-3 gap-2">
        <button onClick={() => act("arrived")} className="rounded bg-amber-500/20 py-3 text-amber-300">Arrived</button>
        <button onClick={() => act("started")} className="rounded bg-emerald-500/20 py-3 text-champagne">Started</button>
        <button onClick={() => act("done")} className="rounded bg-emerald-500/20 py-3 text-emerald-300">Done</button>
      </div>
    </div>
  );
}
