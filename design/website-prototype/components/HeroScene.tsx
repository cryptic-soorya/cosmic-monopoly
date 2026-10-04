"use client";
/**
 * THE 3D HERO — a floating Cosmopoly board with:
 *   • 40 tiles laid out around the edge (real Monopoly positions + group colors)
 *   • 3 glowing player orbs hopping tile-to-tile, each carrying a PointLight
 *     so they cast colored light onto the board (same idea as your game)
 *   • 2 tumbling dice floating above
 *   • Bloom post-processing so emissive things actually glow
 *   • The whole board tilts toward your mouse
 *
 * React Three Fiber (R3F) lets us write three.js as React components:
 *   <mesh> = a 3D object, <boxGeometry> = its shape, <meshStandardMaterial> = its look.
 * useFrame(fn) runs fn every frame (~60x/sec) — that's where animation happens.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { RoundedBox, Sparkles, Float } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";

// ---------- Board geometry math ----------
const SIZE = 10;     // board is 10×10 world units
const CORNER = 1.3;  // corner tiles are square & bigger
const TILE = (SIZE - CORNER * 2) / 9; // 9 regular tiles per side ≈ 0.82

// Which board index belongs to which color group (classic Monopoly layout)
const GROUP_AT: Record<number, string> = {
  1: "#B07A52", 3: "#B07A52",
  6: "#7FD6FF", 8: "#7FD6FF", 9: "#7FD6FF",
  11: "#FF4FD8", 13: "#FF4FD8", 14: "#FF4FD8",
  16: "#FF8A3D", 18: "#FF8A3D", 19: "#FF8A3D",
  21: "#FF4B5C", 23: "#FF4B5C", 24: "#FF4B5C",
  26: "#FFC56B", 27: "#FFC56B", 29: "#FFC56B",
  31: "#3DDC97", 32: "#3DDC97", 34: "#3DDC97",
  37: "#6C63FF", 39: "#6C63FF",
  5: "#ffffff", 15: "#ffffff", 25: "#ffffff", 35: "#ffffff", // Warp Gates
};

/**
 * Returns where tile i (0–39) sits. We compute the bottom row (side 0)
 * going right→left, then ROTATE that same layout 90° for each other side.
 * Rotation by 90° around Y maps (x, z) → (-z, x).
 */
function tileTransform(i: number) {
  const side = Math.floor(i / 10);
  const k = i % 10;
  const half = SIZE / 2;
  let x: number, w: number;
  if (k === 0) { x = half - CORNER / 2; w = CORNER; }
  else { x = half - CORNER - (k - 0.5) * TILE; w = TILE; }
  let z = half - CORNER / 2;
  for (let s = 0; s < side; s++) [x, z] = [-z, x];
  return { x, z, w: side % 2 ? CORNER : w, d: side % 2 ? w : CORNER, side, corner: k === 0 };
}

function Board() {
  const tiles = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ i, ...tileTransform(i) })), []);
  return (
    <group>
      {/* the slab */}
      <RoundedBox args={[SIZE + 0.4, 0.4, SIZE + 0.4]} radius={0.18} position={[0, -0.25, 0]}>
        <meshStandardMaterial color="#0d0a24" metalness={0.6} roughness={0.35} />
      </RoundedBox>
      {/* glowing rim */}
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[SIZE * 0.72, SIZE * 0.725, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color="#8b5cff" toneMapped={false} />
      </mesh>
      {/* center plate */}
      <mesh position={[0, 0.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SIZE - CORNER * 2 - 0.2, SIZE - CORNER * 2 - 0.2]} />
        <meshStandardMaterial color="#120e30" metalness={0.3} roughness={0.6} />
      </mesh>
      {/* center emblem: a slowly spinning glowing octahedron (the "Singularity") */}
      <Float speed={2} floatIntensity={0.6}>
        <Core />
      </Float>
      {/* the 40 tiles */}
      {tiles.map((t) => {
        const color = GROUP_AT[t.i];
        // color strip sits on the inner edge of the tile
        const inward = 0.5 * (t.side % 2 ? t.w : t.d) - 0.14;
        const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]][t.side];
        return (
          <group key={t.i} position={[t.x, 0, t.z]}>
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[t.w - 0.06, 0.06, t.d - 0.06]} />
              <meshStandardMaterial color={t.corner ? "#1d1850" : "#16123a"} metalness={0.4} roughness={0.5} />
            </mesh>
            {color && (
              <mesh position={[dirs[0] * inward, 0.075, dirs[1] * inward]}>
                <boxGeometry args={[t.side % 2 ? 0.22 : t.w - 0.1, 0.04, t.side % 2 ? t.d - 0.1 : 0.22]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} toneMapped={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function Core() {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.6; ref.current.rotation.x += dt * 0.2; });
  return (
    <mesh ref={ref} position={[0, 1.4, 0]}>
      <octahedronGeometry args={[0.9, 0]} />
      <meshStandardMaterial color="#8b5cff" emissive="#5b3bd6" emissiveIntensity={2} metalness={0.9} roughness={0.15} wireframe />
    </mesh>
  );
}

/**
 * A player token. Every `interval` seconds it hops to the next tile.
 * Hop = linear move between tiles + a sine-wave arc on Y.
 */
function Orb({ color, start, interval }: { color: string; start: number; interval: number }) {
  const ref = useRef<THREE.Group>(null!);
  const state = useRef({ from: start, to: start + 1, t0: 0 });

  useFrame(({ clock }) => {
    const s = state.current;
    const elapsed = clock.elapsedTime - s.t0;
    let p = Math.min(1, elapsed / 0.55); // hop lasts 0.55s
    if (elapsed > interval) { s.from = s.to; s.to = (s.to + 1) % 40; s.t0 = clock.elapsedTime; p = 0; }
    const a = tileTransform(s.from), b = tileTransform(s.to);
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // easeInOutQuad
    ref.current.position.set(a.x + (b.x - a.x) * e, 0.45 + Math.sin(p * Math.PI) * 0.8, a.z + (b.z - a.z) * e);
  });

  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.28, 32, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={3} toneMapped={false} />
      </mesh>
      {/* the light it carries — tints nearby tiles */}
      <pointLight color={color} intensity={6} distance={4} decay={2} />
    </group>
  );
}

/** A die = rounded cube + small dark spheres for pips. */
function Die({ position, speed }: { position: [number, number, number]; speed: number }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { ref.current.rotation.x += dt * speed; ref.current.rotation.y += dt * speed * 0.7; });
  const s = 0.36; // pip offset from center
  // pip layouts for faces 1..6, as [u,v] offsets on that face
  const faces: { n: [number, number, number]; pips: [number, number][] }[] = [
    { n: [0, 0, 1], pips: [[0, 0]] },
    { n: [0, 0, -1], pips: [[-s, -s], [s, s], [-s, s], [s, -s], [-s, 0], [s, 0]] },
    { n: [1, 0, 0], pips: [[-s, -s], [s, s]] },
    { n: [-1, 0, 0], pips: [[-s, -s], [s, s], [-s, s], [s, -s], [0, 0]] },
    { n: [0, 1, 0], pips: [[-s, -s], [0, 0], [s, s]] },
    { n: [0, -1, 0], pips: [[-s, -s], [s, s], [-s, s], [s, -s]] },
  ];
  return (
    <Float speed={3} floatIntensity={1.2} rotationIntensity={0.4}>
      <group ref={ref} position={position} scale={0.8}>
        <RoundedBox args={[1.2, 1.2, 1.2]} radius={0.18} smoothness={4}>
          <meshPhysicalMaterial color="#f4f1ff" roughness={0.15} clearcoat={1} />
        </RoundedBox>
        {faces.map((f, fi) =>
          f.pips.map(([u, v], pi) => {
            const [nx, ny, nz] = f.n;
            // place pip on the face: normal * 0.6 + tangent offsets
            const pos: [number, number, number] =
              nz !== 0 ? [u, v, nz * 0.6] : nx !== 0 ? [nx * 0.6, v, u] : [u, ny * 0.6, v];
            return (
              <mesh key={`${fi}-${pi}`} position={pos}>
                <sphereGeometry args={[0.1, 16, 16]} />
                <meshStandardMaterial color="#6c3cff" emissive="#6c3cff" emissiveIntensity={0.8} />
              </mesh>
            );
          })
        )}
      </group>
    </Float>
  );
}

/** Tilts the scene toward the mouse. state.pointer is -1..1 on both axes. */
function Rig({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame((state, dt) => {
    const targetX = 0.08 + state.pointer.y * 0.12;
    const targetY = 0.6 + state.clock.elapsedTime * 0.05 + state.pointer.x * 0.25;
    // damp = smooth "lerp toward target" that's frame-rate independent
    ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, targetX, 3, dt);
    ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, targetY, 3, dt);
  });
  return <group ref={ref} rotation={[0.08, 0.6, 0]} scale={0.8}>{children}</group>;
}

export default function HeroScene() {
  return (
    <Canvas
      dpr={[1, 1.75]}                       // resolution: up to 1.75x on Retina (perf vs crispness)
      camera={{ position: [0, 10, 14], fov: 40 }}
      // aim the camera at the board (by default it just looks straight ahead along -z)
      onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}
      gl={{ antialias: true, alpha: true }} // alpha = transparent bg, so CSS nebula shows through
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 10, 5]} intensity={1.6} color="#c7b8ff" />
      <pointLight position={[-8, 4, -6]} intensity={40} color="#3ee6ff" />

      {/* shift everything right so the board never sits under the headline */}
      <group position={[1.6, 0, 0]}>
      <Rig>
        <Board />
        <Orb color="#3ee6ff" start={0} interval={1.3} />
        <Orb color="#ff4fd8" start={14} interval={1.7} />
        <Orb color="#ffc56b" start={27} interval={1.5} />
        <Die position={[-3.2, 4.6, 2.6]} speed={0.9} />
        <Die position={[3.0, 5.2, -2.4]} speed={1.2} />
      </Rig>
      </group>

      <Sparkles count={120} scale={[22, 12, 22]} size={2.2} speed={0.3} color="#bfa8ff" />

      <EffectComposer>
        {/* Bloom = bright pixels bleed light. luminanceThreshold: only things brighter than this glow */}
        <Bloom intensity={1.2} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
