"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

function FlowScene() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current) ref.current.rotation.y = s.clock.elapsedTime * 0.2; });
  const nodes = Array.from({ length: 15 });
  return (
    <group ref={ref}>
      {nodes.map((_, i) => {
        const x = (i % 5) - 2;
        const y = Math.floor(i / 5) - 1;
        const c = i % 3 === 0 ? "#DC2626" : i % 3 === 1 ? "#D97706" : "#16A34A";
        return (
          <mesh key={i} position={[x * 0.7, y * 0.7, 0]}>
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.6} />
          </mesh>
        );
      })}
    </group>
  );
}

function ShapScene() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current) ref.current.rotation.y = Math.sin(s.clock.elapsedTime) * 0.3; });
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[1.2, 0.9, 0.8]} />
        <meshStandardMaterial color="#E3DFD5" wireframe />
      </mesh>
    </group>
  );
}

function DispatchScene() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current) ref.current.rotation.y = s.clock.elapsedTime * 0.15; });
  return (
    <group ref={ref}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[i - 1, 0, 0]}>
          <boxGeometry args={[0.4, 0.3, 0.3]} />
          <meshStandardMaterial color="#B97850" />
        </mesh>
      ))}
    </group>
  );
}

export default function ScrollSceneCanvas({ scene }: { scene: string }) {
  return (
    <Canvas camera={{ position: [0, 0, 4], fov: 50 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.5} />
      <pointLight position={[3, 3, 3]} intensity={1} color="#D8BB83" />
      {scene === "flow" && <FlowScene />}
      {scene === "shap" && <ShapScene />}
      {scene === "dispatch" && <DispatchScene />}
    </Canvas>
  );
}
