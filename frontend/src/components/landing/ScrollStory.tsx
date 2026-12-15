"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";

const SceneCanvas = dynamic(() => import("@/components/three/ScrollSceneCanvas"), { ssr: false });

const SCENES = [
  { id: "flow", title: "Division Risk Flow", body: "Fifteen DTRs wired on a grid. Risk travels as glowing pulses; nodes turn green, amber or red and grow with risk." },
  { id: "shap", title: "SHAP Explainability", body: "One transformer opens up. Labelled parts light up with animated bars for top drivers: load factor, oil seepage, loose jumper." },
  { id: "dispatch", title: "Crew Dispatch Optimisation", body: "Crew trucks animate along routes to highest Expected-Net-Value DTRs; spare DTR icons drop in." },
] as const;

export default function ScrollStory() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = refs.current.indexOf(e.target as HTMLDivElement);
            if (idx >= 0) setActive(idx);
          }
        });
      },
      { threshold: 0.5 }
    );
    refs.current.forEach((r) => r && obs.observe(r));
    return () => obs.disconnect();
  }, []);

  return (
    <section className="container py-20">
      <h2 className="font-display text-3xl font-bold mb-8 gradient-text">Scroll-driven story</h2>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="sticky top-24 h-[420px] rounded-2xl overflow-hidden border border-[#2A2A26]">
          <SceneCanvas scene={SCENES[active].id} />
        </div>
        <div className="space-y-24">
          {SCENES.map((s, i) => (
            <div key={s.id} ref={(el) => { refs.current[i] = el; }} className="min-h-[300px] flex flex-col justify-center">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="card p-6"
              >
                <div className="text-xs font-semibold uppercase tracking-wide text-champagne">{s.title}</div>
                <p className="mt-3 text-[#A6B1AA]">{s.body}</p>
              </motion.div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 flex gap-2 justify-center">
        {SCENES.map((s, i) => (
          <span key={s.id} className={`h-2 w-2 rounded-full ${i === active ? "bg-emerald-500" : "bg-[#2A2A26]"}`} />
        ))}
      </div>
    </section>
  );
}
