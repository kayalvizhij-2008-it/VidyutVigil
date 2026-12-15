"use client";

/**
 * TransformerTwinCanvas — stylised precision-engineered cutaway schematic twin of an
 * oil-immersed distribution transformer (tank, core, HV/LV windings, oil volume,
 * cooling fins, bushings) with flowing thermal/flux streamlines. Colour + speed map
 * to load factor / hot-spot stress. Camera presets, reduced-motion + WebGL fallbacks
 * (clean 2D SVG schematic). No spinning models.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type CameraPreset = "overview" | "thermal-core" | "oil-bushing" | "risk-flow";
export type TwinZone = "core" | "oil" | "bushings" | "lv";

interface Props {
  loadFactor: number; // p.u. K
  ambientC: number;
  hotSpotC: number;
  anomalyScore?: number; // IsolationForest-ish 0..1 (higher = more anomalous)
  preset: CameraPreset;
  observabilityOverlay?: boolean;
  /** Zone to pulse with diagnostic emissive highlight (null = none). */
  highlightZone?: TwinZone | null;
  className?: string;
  /**
   * Called every frame with each zone's 3D anchor projected to viewport % —
   * lets the parent pin HTML callouts to the actual 3D assembly as the camera
   * moves (true 3D-anchored pins, not fixed overlays).
   */
  onAnchors?: (anchors: Record<TwinZone, { x: number; y: number; visible: boolean }>) => void;
}

/** 3D anchor points on the transformer assemblies (core, oil/fins, bushings, LV). */
const ANCHOR_VEC: Record<TwinZone, [number, number, number]> = {
  core: [-0.85, 1.55, 0.55],
  oil: [1.15, 1.5, 1.25],
  bushings: [0.9, 3.7, 0.5],
  lv: [-0.9, 0.62, 1.45],
};

const PRESET_POS: Record<CameraPreset, { pos: [number, number, number]; look: [number, number, number] }> = {
  overview: { pos: [5.2, 3.2, 7.5], look: [0, 0.8, 0] },
  "thermal-core": { pos: [1.8, 1.4, 4.6], look: [0, 0.9, 0] },
  "oil-bushing": { pos: [3.4, 3.4, 4.2], look: [0.4, 2.0, 0] },
  "risk-flow": { pos: [0, 1.2, 8.5], look: [0, 0.6, 0] },
};

function stressColor(hotSpotC: number, anomaly: number): THREE.Color {
  // teal (cool) -> emerald -> amber -> crimson as hot-spot / anomaly rise
  const t = Math.max(0, Math.min(1, (hotSpotC - 70) / 70 + anomaly * 0.25));
  const c = new THREE.Color("#0ea5e9");
  if (t < 0.5) c.lerp(new THREE.Color("#10b981"), t * 2);
  else if (t < 0.8) c.lerp(new THREE.Color("#f59e0b"), (t - 0.5) * 2);
  else c.lerp(new THREE.Color("#ef4444"), Math.min(1, (t - 0.8) * 3));
  return c;
}

function SvgFallback({ loadFactor, hotSpotC }: { loadFactor: number; hotSpotC: number }) {
  const hot = hotSpotC >= 110;
  return (
    <svg viewBox="0 0 640 420" className="h-full w-full" role="img" aria-label="Transformer schematic (2D fallback)">
      <rect x="150" y="90" width="340" height="240" rx="14" fill="#131C31" fillOpacity="0.55" stroke="#94A3B8" strokeWidth="3" />
      <rect x="250" y="130" width="140" height="170" fill="#475569" />
      <rect x="278" y="150" width="30" height="130" fill="#f59e0b" opacity="0.85" />
      <rect x="332" y="150" width="30" height="130" fill="#f97316" opacity="0.85" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={500 + i * 4} y={115 + i * 8} width="10" height="190" fill="#94a3b8" />
      ))}
      {[210, 250, 290].map((x) => (
        <g key={x}>
          <rect x={x - 8} y="48" width="16" height="46" fill="#78350f" />
          <circle cx={x} cy="48" r="9" fill="#b45309" />
        </g>
      ))}
      <text x="320" y="395" textAnchor="middle" fontSize="15" fill={hot ? "#f87171" : "#CBD5E1"}>
        Cutaway schematic (2D fallback) · K={loadFactor.toFixed(2)} p.u. · θh≈{hotSpotC.toFixed(0)}°C
      </text>
    </svg>
  );
}

export default function TransformerTwinCanvas({
  loadFactor,
  ambientC,
  hotSpotC,
  anomalyScore = 0.2,
  preset,
  observabilityOverlay = false,
  highlightZone = null,
  className = "",
  onAnchors,
}: Props) {
  const onAnchorsRef = useRef(onAnchors);
  onAnchorsRef.current = onAnchors;
  const mountRef = useRef<HTMLDivElement>(null);
  const paramsRef = useRef({ loadFactor, ambientC, hotSpotC, anomalyScore, observabilityOverlay, highlightZone });
  paramsRef.current = { loadFactor, ambientC, hotSpotC, anomalyScore, observabilityOverlay, highlightZone };
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [failed, setFailed] = useState(false);

  // Smooth camera preset transitions
  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    const target = PRESET_POS[preset];
    const startPos = cam.position.clone();
    const startLook = new THREE.Vector3(0, 0.8, 0);
    void startLook;
    const endPos = new THREE.Vector3(...target.pos);
    const endLook = new THREE.Vector3(...target.look);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      cam.position.copy(endPos);
      cam.lookAt(endLook);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 650);
      const e = 1 - Math.pow(1 - p, 3);
      cam.position.lerpVectors(startPos, endPos, e);
      cam.lookAt(endLook);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [preset]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const width = mount.clientWidth || 760;
    const height = mount.clientHeight || 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    cameraRef.current = camera;
    const init = PRESET_POS[presetRef.current];
    camera.position.set(...init.pos);
    camera.lookAt(...init.look);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(5, 8, 6);
    scene.add(key);

    const group = new THREE.Group();
    scene.add(group);

    // Cutaway tank shell: translucent mineral-oil housing so core/windings stay
    // visible through the front face; crisp edge lines keep the tank readable.
    const steel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.55, roughness: 0.4, transparent: true, opacity: 0.16, depthWrite: false });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.6 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.35 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.7, roughness: 0.3, emissive: 0x451a03 });
    const oilMat = new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.14, roughness: 0.15 });
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.35, emissive: 0x000000 });
    const finMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.45, roughness: 0.55, emissive: 0x000000 });
    const lvMat = new THREE.MeshStandardMaterial({ color: 0x92400e, metalness: 0.65, roughness: 0.35, emissive: 0x000000 });

    // Oil tank (open-top schematic box built from panels so interior is visible)
    const tank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 2.4), steel);
    tank.position.y = 1.5;
    tank.renderOrder = 3;
    group.add(tank);
    const tankEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.4, 3.0, 2.4)),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65 })
    );
    tankEdges.position.y = 1.5;
    group.add(tankEdges);
    // Lid plate (solid) grounds the cutaway and carries the bushings.
    const lid = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 2.5), steelDark);
    lid.position.y = 3.05;
    group.add(lid);
    // Conservator drum on the lid — classic ONAN silhouette detail.
    const conservator = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.7, 18), steelDark);
    conservator.rotation.z = Math.PI / 2;
    conservator.position.set(-1.1, 3.55, -0.7);
    group.add(conservator);
    const oil = new THREE.Mesh(new THREE.BoxGeometry(4.1, 2.5, 2.1), oilMat);
    oil.position.y = 1.45;
    group.add(oil);

    // Laminated core (rectangular frame)
    const core = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.55, 2.0, 0.9);
    [-0.85, 0.85].forEach((x) => {
      const leg = new THREE.Mesh(legGeo, coreMat);
      leg.position.set(x, 1.55, 0);
      core.add(leg);
    });
    const yokeGeo = new THREE.BoxGeometry(2.25, 0.5, 0.9);
    [0.65, 2.45].forEach((y) => {
      const yoke = new THREE.Mesh(yokeGeo, coreMat);
      yoke.position.set(0, y, 0);
      core.add(yoke);
    });
    group.add(core);

    // LV + HV windings around legs (cylinders)
    const windingGeo = new THREE.CylinderGeometry(0.52, 0.52, 1.35, 24);
    [-0.85, 0.85].forEach((x) => {
      const w = new THREE.Mesh(windingGeo, copperMat);
      w.position.set(x, 1.55, 0);
      group.add(w);
    });

    // Cooling fins (radiator panels on both long sides)
    const finGeo = new THREE.BoxGeometry(0.12, 2.2, 0.55);
    for (let i = 0; i < 7; i++) {
      [1.25, -1.25].forEach((z) => {
        const fin = new THREE.Mesh(finGeo, finMat);
        fin.position.set(-1.8 + i * 0.6, 1.5, z);
        group.add(fin);
      });
    }

    // LV feeder terminals (front face) + off-circuit tap changer (side block)
    [-0.9, 0, 0.9].forEach((x) => {
      const lv = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.42, 12), lvMat);
      lv.rotation.x = Math.PI / 2;
      lv.position.set(x, 0.62, 1.32);
      group.add(lv);
      const lvCap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), copperMat);
      lvCap.position.set(x, 0.62, 1.54);
      group.add(lvCap);
    });
    const tapChanger = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.85, 0.7), steelDark);
    tapChanger.position.set(2.42, 1.25, 0);
    group.add(tapChanger);
    const tapWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 10, 20), lvMat);
    tapWheel.position.set(2.62, 1.25, 0);
    tapWheel.rotation.y = Math.PI / 2;
    group.add(tapWheel);

    // Bushings on lid + tap changer block
    const bushingGroup = new THREE.Group();
    [-0.9, 0, 0.9].forEach((x) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.85, 12), porcelainMat);
      stem.position.set(x, 3.4, 0.5);
      bushingGroup.add(stem);
      // Porcelain rain sheds (stacked discs) — the classic bushing silhouette.
      for (let s = 0; s < 4; s++) {
        const shed = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), porcelainMat);
        shed.position.set(x, 3.18 + s * 0.18, 0.5);
        bushingGroup.add(shed);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), copperMat);
      cap.position.set(x, 3.85, 0.5);
      bushingGroup.add(cap);
    });
    group.add(bushingGroup);

    const q = paramsRef.current;
    const flowColor = stressColor(q.hotSpotC, q.anomalyScore);

    // Flowing streamlines (particles along sinusoidal paths inside tank)
    const N_STREAM = 14;
    const N_PTS = 60;
    const streamGroup = new THREE.Group();
    const streamGeos: THREE.BufferGeometry[] = [];
    const streamMats: THREE.LineBasicMaterial[] = [];
    for (let i = 0; i < N_STREAM; i++) {
      const arr = new Float32Array(N_PTS * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      streamGeos.push(geo);
      const mat = new THREE.LineBasicMaterial({ color: flowColor.clone(), transparent: true, opacity: 0.75 });
      streamMats.push(mat);
      streamGroup.add(new THREE.Line(geo, mat));
    }
    group.add(streamGroup);

    // Moving pulse particles along streamlines
    const pulseGeo = new THREE.BufferGeometry();
    const PULSES = 90;
    const pulsePos = new Float32Array(PULSES * 3);
    pulseGeo.setAttribute("position", new THREE.BufferAttribute(pulsePos, 3));
    const pulseMat = new THREE.PointsMaterial({ color: flowColor.clone(), size: 0.09, transparent: true, opacity: 0.95 });
    const pulses = new THREE.Points(pulseGeo, pulseMat);
    group.add(pulses);

    // Subtle ground grid (2D engineering feel, very faint — not a cyberpunk grid)
    const grid = new THREE.GridHelper(14, 28, 0x94a3b8, 0xcbd5e1);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.18;
    grid.position.y = 0.01;
    scene.add(grid);

    // Orbit-lite: drag to orbit around target, wheel to zoom (no external controls dep)
    let azimuth = Math.atan2(camera.position.x, camera.position.z);
    let polar = 1.05;
    let dragging = false;
    let lastX = 0, lastY = 0;
    const dom = renderer.domElement;
    dom.style.touchAction = "none";
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; dom.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      azimuth -= (e.clientX - lastX) * 0.005;
      polar = Math.max(0.35, Math.min(1.45, polar - (e.clientY - lastY) * 0.004));
      lastX = e.clientX; lastY = e.clientY;
    };
    const onUp = () => { dragging = false; };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = camera.position.length();
      const nr = Math.max(4, Math.min(14, r + e.deltaY * 0.01));
      camera.position.setLength(nr);
    };
    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("pointermove", onMove);
    dom.addEventListener("pointerup", onUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const onResize = () => {
      const w = mount.clientWidth || width;
      const h = mount.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;
    const lookTarget = new THREE.Vector3(0, 1.4, 0);

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const p = paramsRef.current;
      const speed = reduced ? 0 : 0.015 + Math.max(0, p.loadFactor - 0.4) * 0.05 + p.anomalyScore * 0.02;
      t += speed;
      const col = stressColor(p.hotSpotC, p.anomalyScore);
      const amp = 0.10 + Math.min(0.35, Math.max(0, p.loadFactor - 0.5) * 0.3);

      for (let i = 0; i < N_STREAM; i++) {
        const geo = streamGeos[i];
        const pos = geo.getAttribute("position") as THREE.BufferAttribute;
        const yBase = 0.55 + (i / (N_STREAM - 1)) * 2.0;
        const zBase = -0.8 + (i % 4) * 0.5;
        for (let j = 0; j < N_PTS; j++) {
          const u = j / (N_PTS - 1);
          const x = -1.9 + u * 3.8;
          pos.setXYZ(
            j,
            x,
            yBase + Math.sin(u * Math.PI * 3 + t * 4 + i) * amp,
            zBase + Math.cos(u * Math.PI * 2 + t * 3 + i * 0.7) * 0.12
          );
        }
        pos.needsUpdate = true;
        streamMats[i].color.copy(col);
        streamMats[i].opacity = p.observabilityOverlay ? 0.35 : 0.8;
      }

      for (let k = 0; k < PULSES; k++) {
        const lane = k % N_STREAM;
        const u = ((k * 0.137 + t * 0.35) % 1 + 1) % 1;
        const x = -1.9 + u * 3.8;
        const yBase = 0.55 + (lane / (N_STREAM - 1)) * 2.0;
        const zBase = -0.8 + (lane % 4) * 0.5;
        pulsePos[k * 3] = x;
        pulsePos[k * 3 + 1] = yBase + Math.sin(u * Math.PI * 3 + t * 4 + lane) * amp;
        pulsePos[k * 3 + 2] = zBase;
      }
      (pulseGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      pulseMat.color.copy(col);

      // Observability overlay: dim unobserved zones, highlight observed ones
      oilMat.opacity = p.observabilityOverlay ? 0.05 : 0.14;
      steelDark.color.set(p.observabilityOverlay ? 0x94a3b8 : 0x334155);

      // Zone-coupled diagnostic highlight: pulse the selected assembly's emissive.
      const zone = p.highlightZone;
      const pulse = reduced ? 0.85 : 0.55 + 0.45 * Math.sin(t * 7);
      const glow = (on: boolean, base: number) => (on ? base + pulse * 0.55 : base);
      copperMat.emissive.copy(col);
      copperMat.emissiveIntensity = glow(zone === "core", 0.18);
      oilMat.emissive.copy(col);
      oilMat.emissiveIntensity = glow(zone === "oil", 0.03);
      finMat.emissive.copy(col);
      finMat.emissiveIntensity = glow(zone === "oil", 0.0);
      porcelainMat.emissive.set(zone === "bushings" ? "#f59e0b" : "#000000");
      porcelainMat.emissiveIntensity = zone === "bushings" ? 0.35 + pulse * 0.5 : 0;
      lvMat.emissive.copy(col);
      lvMat.emissiveIntensity = glow(zone === "lv" || zone === "bushings", 0.05);

      if (!dragging) {
        const r = 8.2;
        // Keep preset camera smoothly; only apply orbit offsets when user dragged recently via polar/azimuth defaults
        void r; void azimuth; void polar;
      } else {
        const r = camera.position.distanceTo(lookTarget);
        camera.position.set(
          lookTarget.x + r * Math.sin(polar) * Math.sin(azimuth),
          lookTarget.y + r * Math.cos(polar),
          lookTarget.z + r * Math.sin(polar) * Math.cos(azimuth)
        );
        camera.lookAt(lookTarget);
      }
      // Project 3D zone anchors → viewport % for HTML diagnostic pins.
      const anchorCb = onAnchorsRef.current;
      if (anchorCb) {
        camera.updateMatrixWorld();
        const w = mount.clientWidth || 1;
        const h = mount.clientHeight || 1;
        const out = {} as Record<TwinZone, { x: number; y: number; visible: boolean }>;
        (Object.keys(ANCHOR_VEC) as TwinZone[]).forEach((zone) => {
          const v = new THREE.Vector3(...ANCHOR_VEC[zone]).project(camera);
          out[zone] = {
            x: ((v.x + 1) / 2) * 100,
            y: ((1 - v.y) / 2) * 100,
            visible: v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15,
          };
          void w; void h;
        });
        anchorCb(out);
      }
      renderer.render(scene, camera);
      if (reduced) cancelAnimationFrame(raf);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("pointermove", onMove);
      dom.removeEventListener("pointerup", onUp);
      dom.removeEventListener("wheel", onWheel);
      streamGeos.forEach((g) => g.dispose());
      streamMats.forEach((m) => m.dispose());
      pulseGeo.dispose();
      pulseMat.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const m = obj.material as THREE.Material | THREE.Material[];
          Array.isArray(m) ? m.forEach((x) => x.dispose()) : m?.dispose();
        }
      });
      renderer.dispose();
      cameraRef.current = null;
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    return (
      <div className={className}>
        <SvgFallback loadFactor={loadFactor} hotSpotC={hotSpotC} />
      </div>
    );
  }

  return <div ref={mountRef} className={className} style={{ width: "100%", height: "100%", minHeight: 320 }} aria-label="Interactive transformer thermal twin" />;
}
