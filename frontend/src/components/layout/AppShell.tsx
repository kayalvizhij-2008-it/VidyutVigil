"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Activity, AlertTriangle, BarChart3, ClipboardList, FlaskConical, Home, LayoutDashboard, MonitorDot, Search, Shield, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { getLang, setLang, type Lang, LANG_LABELS } from "@/lib/i18n";
import CommandPalette from "@/components/layout/CommandPalette";
import { ToastProvider } from "@/components/layout/Toasts";

const NAV = [
  { href: "/", label: "Landing", icon: Home },
  { href: "/dashboard", label: "Command Overview", icon: LayoutDashboard },
  { href: "/dashboard/dispatch", label: "Dispatch Optimiser", icon: ClipboardList },
  { href: "/dashboard/twin", label: "Digital Twin Studio", icon: MonitorDot },
  { href: "/dashboard/simulator", label: "Model & ROI Lab", icon: FlaskConical },
  { href: "/dashboard/outages", label: "Outage Correlation", icon: AlertTriangle },
  { href: "/dashboard/sla", label: "Division SLA", icon: BarChart3 },
  { href: "/governance", label: "Governance", icon: Shield },
  { href: "/field", label: "Field Check-in", icon: Smartphone },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => { setLangState(getLang()); }, []);
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname?.startsWith(href);

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col bg-transparent text-[#171715]">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#F8F7F4]/85 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5" aria-label="VidyutVigil home">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-[#F8F7F4] shadow-[0_0_18px_rgba(6,182,212,0.45)]">
                <Activity className="h-5 w-5" aria-hidden />
              </span>
              <span className="leading-tight">
                <span className="block text-[15px] font-bold tracking-tight">VidyutVigil</span>
                <span className="block text-[11px] font-medium text-champagne">
                  Predict. Prioritise. Prevent.
                </span>
              </span>
            </Link>
            <nav aria-label="Primary" className="ml-auto flex flex-wrap items-center gap-1">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                    isActive(href)
                      ? "bg-emerald-500 text-[#F8F7F4]"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  <span className="hidden md:inline">{label}</span>
                </Link>
              ))}
              <span
                className="ml-1 hidden items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[12px] text-slate-500 lg:inline-flex"
                aria-hidden
              >
                <Search className="h-3.5 w-3.5 text-emerald-400" />
                Jump to…
                <kbd className="rounded border border-white/15 bg-white/5 px-1 text-[10px] font-semibold text-slate-300">⌘K</kbd>
              </span>
            </nav>
            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => { const l = e.target.value as Lang; setLang(l); setLangState(l); }}
              className="ml-2 rounded border border-white/15 bg-[#FFFFFF] px-2 py-1 text-[12px] text-slate-200"
            >
              {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
                <option key={l} value={l}>{LANG_LABELS[l]}</option>
              ))}
            </select>
          </div>
        </header>

        <main className="flex-1">{children}</main>
        <CommandPalette />

        <footer className="border-t border-white/10 bg-[#F8F7F4]/60">
          <div className="mx-auto max-w-7xl px-4 py-5 text-[12px] leading-relaxed text-slate-500 sm:px-6">
            <p>
              <strong className="text-slate-300">VidyutVigil</strong> — Odisha Energy Innovation
              Challenge &amp; Hackathon 2027 · Problem 4: Predictive Maintenance of Distribution
              Transformers (TPCODL · TPWODL · TPNODL · TPSODL). All figures on this prototype are{" "}
              <em>sample / illustrative data</em> until a real DISCOM CSV is connected via the
              schema adapter. No deployment claims are made.
            </p>
            <p className="mt-1">
              Responsible-AI notes: human-in-the-loop approval for every work order; data-confidence
              badges separate well-metered DTRs from sparse telemetry; technician identities are
              never needed for scoring.
            </p>
          </div>
        </footer>
      </div>
    </ToastProvider>
  );
}
