"use client";

import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Float } from "@react-three/drei";
import * as THREE from "three";

function Transformer() {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y = state.clock.elapsedTime * 0.25;
    group.current.position.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.15;
  });
  return (
    <group ref={group}>
      {/* tank */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1.6, 1.2, 1.0]} />
        <meshStandardMaterial color="#E3DFD5" metalness={0.6} roughness={0.4} emissive="#20A879" emissiveIntensity={0.08} />
      </mesh>
      {/* radiator fins */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} position={[-0.95, -0.3 + i * 0.12, 0]}>
          <boxGeometry args={[0.15, 0.08, 0.9]} />
          <meshStandardMaterial color="#FFFFFF" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* bushings */}
      {[-0.5, 0, 0.5].map((x, i) => (
        <mesh key={i} position={[x, 0.95, 0.2]}>
          <cylinderGeometry args={[0.08, 0.12, 0.5, 12]} />
          <meshStandardMaterial color="#D8BB83" metalness={0.7} roughness={0.3} emissive="#D8BB83" emissiveIntensity={0.15} />
        </mesh>
      ))}
      {/* base */}
      <mesh position={[0, -0.75, 0]}>
        <boxGeometry args={[1.9, 0.15, 1.1]} />
        <meshStandardMaterial color="#F8F7F4" metalness={0.4} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Particles() {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 8;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 6;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    return arr;
  }, []);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.05;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.03} color="#20A879" transparent opacity={0.7} sizeAttenuation />
    </points>
  );
}

export default function HeroScene() {
  return (
    <div className="absolute inset-0">
      <Canvas camera={{ position: [3, 2, 4], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.4} />
        <pointLight position={[5, 5, 5]} intensity={1.2} color="#D8BB83" />
        <pointLight position={[-5, -3, -2]} intensity={0.6} color="#20A879" />
        <Float speed={1.2} rotationIntensity={0.3} floatIntensity={0.4}>
          <Transformer />
        </Float>
        <Particles />
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.6} />
      </Canvas>
    </div>
  );
}
