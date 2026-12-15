"use client";

/**
 * Command Palette (Cmd/Ctrl+K) — jump to any dashboard view, division or DTR
 * during a live jury demo. Keyboard: ↑/↓ navigate, Enter open, Esc close.
 * DTRs come from the API when available, labelled sample fallback otherwise.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, FlaskConical, LayoutDashboard, MonitorDot, Search, Zap } from "lucide-react";
import { api } from "@/lib/api";
import { MOCK_DTRS } from "@/lib/mock";
import { formatProbability } from "@/lib/format";
import type { DTRResponse } from "@/types/vidyut";

const VIEWS = [
  { label: "Command Overview", href: "/dashboard", icon: LayoutDashboard, hint: "KPIs · feeder risk · calibration" },
  { label: "Digital Twin Studio", href: "/dashboard/twin", icon: MonitorDot, hint: "3D cutaway · what-if sliders" },
  { label: "Dispatch Optimiser", href: "/dashboard/dispatch", icon: ClipboardList, hint: "crew & spare knapsack · CSV" },
  { label: "Model & ROI Lab", href: "/dashboard/simulator", icon: FlaskConical, hint: "unseen-test metrics · PSI · ROI" },
];

interface Item {
  key: string;
  title: string;
  sub: string;
  href: string;
  icon: typeof Zap;
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [dtrs, setDtrs] = useState<DTRResponse[]>(MOCK_DTRS);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ac = new AbortController();
    api.listDTRs(ac.signal).then((rows) => { if (rows.length) setDtrs(rows); }).catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); ac.abort(); };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const viewItems: Item[] = VIEWS.map((v) => ({
      key: `view:${v.href}`, title: v.label, sub: v.hint, href: v.href, icon: v.icon,
    }));
    const dtrItems: Item[] = dtrs.map((d) => ({
      key: `dtr:${d.dtr_id}`,
      title: d.dtr_id,
      sub: `${d.division} · ${d.feeder} · ${formatProbability(d.failure_probability)} risk`,
      href: `/dashboard/assets/${d.dtr_id}`,
      icon: Zap,
    }));
    const all = [...viewItems, ...dtrItems];
    if (!q) return all;
    return all.filter((i) => `${i.title} ${i.sub}`.toLowerCase().includes(q));
  }, [query, dtrs]);

  useEffect(() => { setCursor(0); }, [query]);

  if (!open) return null;

  const go = (item: Item) => {
    setOpen(false);
    router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(items.length - 1, c + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === "Enter" && items[cursor]) { e.preventDefault(); go(items[cursor]); }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#FFFFFF] shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <label className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 text-emerald-400" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a view, division, feeder or DTR ID…  (e.g. DTR-001, TPCODL)"
            aria-label="Search views and distribution transformers"
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">ESC</kbd>
        </label>
        <div ref={listRef} className="max-h-[46vh] overflow-y-auto p-2" role="listbox" aria-label="Jump targets">
          {items.map((item, i) => {
            const Icon = item.icon;
            const active = i === cursor;
            return (
              <button
                key={item.key}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setCursor(i)}
                onClick={() => go(item)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${active ? "bg-emerald-400/10 text-slate-50" : "text-slate-300"}`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-champagne" : "text-slate-500"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[13px] font-bold">{item.title}</span>
                  <span className="tnum block truncate text-[12px] text-slate-500">{item.sub}</span>
                </span>
                {active && <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">↵</kbd>}
              </button>
            );
          })}
          {items.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-slate-500">No view or DTR matches “{query}”.</p>
          )}
        </div>
        <p className="border-t border-white/10 px-4 py-2 text-[11px] text-slate-500">
          ↑↓ navigate · ↵ open · esc close · data: live API when reachable, labelled sample fallback otherwise
        </p>
      </div>
    </div>
  );
}
