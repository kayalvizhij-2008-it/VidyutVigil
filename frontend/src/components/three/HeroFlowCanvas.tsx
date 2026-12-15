"use client";

/**
 * HeroFlowCanvas — flowing laminar energy-load streamlines + harmonic thermal-contour
 * waves behind the landing hero. Scroll-linked speed/opacity, telemetry-responsive hue,
 * respects prefers-reduced-motion, degrades to a CSS gradient if WebGL is unavailable.
 * No rotating 3D models.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface Props {
  /** Simulated feeder load stress 0..1 — shifts hue toward amber/red and speeds flow. */
  stress?: number;
  className?: string;
}

const FALLBACK_GRADIENT =
  "linear-gradient(120deg, #0f172a 0%, #134e4a 45%, #92400e 100%)";

export default function HeroFlowCanvas({ stress = 0.35, className = "" }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stressRef = useRef(stress);
  stressRef.current = stress;
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setWebglFailed(true);
      return;
    }
    if (!renderer.getContext()) {
      setWebglFailed(true);
      return;
    }

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 100);
    camera.position.set(0, 1.6, 9);
    camera.lookAt(0, 0, 0);

    // Laminar streamlines: layered sine-wave contour lines flowing left -> right.
    const LINES = 26;
    const POINTS = 140;
    const lineGroup = new THREE.Group();
    const lineMaterials: THREE.LineBasicMaterial[] = [];
    const geometries: THREE.BufferGeometry[] = [];

    const cool = new THREE.Color("#2dd4bf");
    const hot = new THREE.Color("#f59e0b");

    for (let i = 0; i < LINES; i++) {
      const yBase = -3.2 + (i / (LINES - 1)) * 6.4;
      const positions = new Float32Array(POINTS * 3);
      for (let j = 0; j < POINTS; j++) {
        positions[j * 3] = -8 + (j / (POINTS - 1)) * 16;
        positions[j * 3 + 1] = yBase;
        positions[j * 3 + 2] = 0;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometries.push(geo);
      const mat = new THREE.LineBasicMaterial({
        color: cool.clone(),
        transparent: true,
        opacity: 0.16 + (i % 5) * 0.03,
      });
      lineMaterials.push(mat);
      lineGroup.add(new THREE.Line(geo, mat));
    }
    scene.add(lineGroup);

    // Glowing energy packets riding the laminar ribbons (load-flow pulses).
    const PACKETS = 110;
    const packetPos = new Float32Array(PACKETS * 3);
    const packetGeo = new THREE.BufferGeometry();
    packetGeo.setAttribute("position", new THREE.BufferAttribute(packetPos, 3));
    const packetMat = new THREE.PointsMaterial({
      color: new THREE.Color("#67e8f9"),
      size: 0.11,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const packets = new THREE.Points(packetGeo, packetMat);
    scene.add(packets);

    // Soft ambient glow plane (additive, very low opacity) for depth — not a model.
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 8),
      new THREE.MeshBasicMaterial({ color: 0x0f766e, transparent: true, opacity: 0.08 })
    );
    glow.position.z = -2;
    scene.add(glow);

    let raf = 0;
    let t = 0;
    let scrollBoost = 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    const onScroll = () => {
      scrollBoost = Math.min(1, window.scrollY / maxScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Mouse parallax: target camera offset eased in the render loop.
    let parX = 0, parY = 0, parTX = 0, parTY = 0;
    const onPointer = (e: PointerEvent) => {
      parTX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 1.4;
      parTY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.8;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const onResize = () => {
      const w = mount.clientWidth || width;
      const h = mount.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const s = stressRef.current;
      const speed = 0.006 + s * 0.02 + scrollBoost * 0.015;
      t += reduced ? 0 : speed;

      const mixColor = cool.clone().lerp(hot, Math.min(1, s * 0.9 + scrollBoost * 0.25));
      for (let i = 0; i < LINES; i++) {
        const geo = geometries[i];
        const pos = geo.getAttribute("position") as THREE.BufferAttribute;
        const phase = i * 0.55;
        const amp = 0.18 + s * 0.35;
        for (let j = 0; j < POINTS; j++) {
          const x = pos.getX(j);
          const yBase = -3.2 + (i / (LINES - 1)) * 6.4;
          pos.setY(
            j,
            yBase +
              Math.sin(x * 0.7 + t * 6 + phase) * amp +
              Math.sin(x * 1.7 + t * 10 + phase * 2) * amp * 0.35
          );
          pos.setZ(j, Math.cos(x * 0.5 + t * 4 + phase) * 0.25);
        }
        pos.needsUpdate = true;
        lineMaterials[i].color.copy(mixColor);
        lineMaterials[i].opacity = 0.12 + (i % 5) * 0.03 + s * 0.08;
      }
      lineGroup.position.y = Math.sin(t * 0.7) * 0.08;

      // Energy packets: ride their ribbon lane left→right, wrapping at the edge.
      const packetCol = cool.clone().lerp(new THREE.Color("#f59e0b"), Math.min(1, s));
      packetMat.color.copy(packetCol);
      for (let k = 0; k < PACKETS; k++) {
        const lane = k % LINES;
        const laneY = -3.2 + (lane / (LINES - 1)) * 6.4;
        const u = ((k * 0.618 + t * (0.05 + s * 0.09)) % 1 + 1) % 1;
        const x = -8 + u * 16;
        packetPos[k * 3] = x;
        packetPos[k * 3 + 1] =
          laneY + Math.sin(x * 0.7 + t * 6 + lane * 0.55) * (0.18 + s * 0.35);
        packetPos[k * 3 + 2] = 0.15;
      }
      (packetGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;

      // Smooth parallax (disabled implicitly when reduced-motion freezes t).
      parX += (parTX - parX) * 0.05;
      parY += (parTY - parY) * 0.05;
      camera.position.x = parX;
      camera.position.y = 1.6 - parY * 0.6;
      camera.lookAt(parX * 0.4, -parY * 0.3, 0);
      renderer.render(scene, camera);
      if (reduced) cancelAnimationFrame(raf);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      packetGeo.dispose();
      packetMat.dispose();
      geometries.forEach((g) => g.dispose());
      lineMaterials.forEach((m) => m.dispose());
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className={className}
        style={{ background: FALLBACK_GRADIENT, width: "100%", height: "100%" }}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={className}
      style={{
        width: "100%",
        height: "100%",
        background: reducedMotion ? FALLBACK_GRADIENT : undefined,
        pointerEvents: "none",
      }}
    />
  );
}
