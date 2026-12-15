"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

type Variant = "healthy" | "overloaded" | "critical";

const PALETTE: Record<Variant, { tank: string; accent: string; light: string; env: string }> = {
  healthy: { tank: "#1F3B2F", accent: "#16A34A", light: "#20A879", env: "#F8F7F4" },
  overloaded: { tank: "#3B2F1F", accent: "#D97706", light: "#E7A84C", env: "#1A1410" },
  critical: { tank: "#3B1F1F", accent: "#DC2626", light: "#E66C54", env: "#1A1010" },
};

function Transformer({ variant }: { variant: Variant }) {
  const p = PALETTE[variant];
  const group = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (group.current) group.current.rotation.y = s.clock.elapsedTime * 0.3;
  });
  return (
    <group ref={group}>
      <mesh>
        <boxGeometry args={[1.4, 1.0, 0.9]} />
        <meshStandardMaterial color={p.tank} metalness={0.6} roughness={0.4} emissive={p.accent} emissiveIntensity={0.12} />
      </mesh>
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} position={[-0.85, -0.25 + i * 0.12, 0]}>
          <boxGeometry args={[0.12, 0.07, 0.8]} />
          <meshStandardMaterial color={p.tank} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {[-0.45, 0, 0.45].map((x, i) => (
        <mesh key={i} position={[x, 0.8, 0.15]}>
          <cylinderGeometry args={[0.07, 0.1, 0.4, 12]} />
          <meshStandardMaterial color={p.accent} metalness={0.7} roughness={0.3} emissive={p.accent} emissiveIntensity={0.3} />
        </mesh>
      ))}
      <mesh position={[0, -0.65, 0]}>
        <boxGeometry args={[1.6, 0.12, 1.0]} />
        <meshStandardMaterial color="#F1EFE9" metalness={0.4} roughness={0.6} />
      </mesh>
    </group>
  );
}

export default function TransformerScenario({ variant, label }: { variant: Variant; label: string }) {
  const p = PALETTE[variant];
  return (
    <div className="relative h-[320px] rounded-2xl overflow-hidden border border-[#E3DFD5] bg-[#F8F7F4]">
      <Canvas camera={{ position: [2.6, 1.6, 3.2], fov: 40 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <color attach="background" args={[p.env]} />
        <ambientLight intensity={0.35} />
        <pointLight position={[4, 4, 4]} intensity={1.4} color={p.light} />
        <pointLight position={[-3, -2, -2]} intensity={0.5} color={p.accent} />
        <Transformer variant={variant} />
      </Canvas>
      <div className="absolute bottom-3 left-4 text-sm font-semibold" style={{ color: p.light }}>{label}</div>
    </div>
  );
}
