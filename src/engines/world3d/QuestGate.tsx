'use client';

import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CALM_RATE, ease, mergeParts, useDisposable, type Part } from './kit';
import { LiveShader } from './LiveShader';
import { HOLO_FRAGMENT, HOLO_VERTEX, VORTEX_FRAGMENT, VORTEX_VERTEX } from './shaders';
import { useCalm } from './useCalm';

function gateFrame(isBoss: boolean) {
  const gold = '#f6b73c';
  const pillar = isBoss ? '#8f2440' : gold;
  const steel = '#33425f';
  const parts: Part[] = [
    { shape: new THREE.CylinderGeometry(0.43, 0.46, 0.05, 32), color: '#22334c', at: [0, 0.025, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.36, 0.38, 0.03, 32), color: '#5f7698', at: [0, 0.065, 0], faceted: true },
    { shape: new THREE.TorusGeometry(0.4, 0.012, 6, 40), color: gold, at: [0, 0.052, 0], turn: [Math.PI / 2, 0, 0] },
    { shape: new RoundedBoxGeometry(0.96, 0.14, 0.24, 2, 0.028), color: isBoss ? gold : '#ffd45e', at: [0, 1.0, 0] },
    { shape: new THREE.BoxGeometry(0.7, 0.04, 0.18), color: steel, at: [0, 0.915, 0] },
    // Sloped trays on both faces carry the gem locks.
    ...[-1, 1].map((face): Part => ({ shape: new RoundedBoxGeometry(0.88, 0.13, 0.05, 2, 0.02), color: '#1b2438', at: [0, 1.085, face * 0.105], turn: [-face * 0.7, 0, 0] })),
    { shape: new THREE.CylinderGeometry(0.05, 0.1, 0.16, 6), color: steel, at: [0, 1.15, 0], faceted: true },
  ];
  for (const side of [-1, 1]) {
    parts.push(
      { shape: new RoundedBoxGeometry(0.15, 0.82, 0.2, 2, 0.03), color: pillar, at: [side * 0.37, 0.52, 0] },
      { shape: new RoundedBoxGeometry(0.22, 0.13, 0.27, 2, 0.025), color: steel, at: [side * 0.37, 0.135, 0] },
      { shape: new THREE.BoxGeometry(0.19, 0.06, 0.24), color: steel, at: [side * 0.37, 0.9, 0] }
    );
    if (isBoss)
      parts.push({ shape: new THREE.ConeGeometry(0.07, 0.3, 6), color: '#fff1d0', at: [side * 0.45, 1.17, 0], turn: [0, 0, -side * 0.55], faceted: true });
  }
  return mergeParts(parts);
}

/** One leaf, with its hinge at the origin so scaling x slides it into the pillar. */
function gateLeaf() {
  return mergeParts([
    { shape: new THREE.BoxGeometry(0.295, 0.8, 0.05), color: '#52637f', at: [0.1475, 0, 0] },
    { shape: new THREE.BoxGeometry(0.295, 0.05, 0.07), color: '#a9b9d3', at: [0.1475, 0.2, 0] },
    { shape: new THREE.BoxGeometry(0.295, 0.05, 0.07), color: '#a9b9d3', at: [0.1475, -0.2, 0] },
    { shape: new THREE.BoxGeometry(0.03, 0.8, 0.075), color: '#ffcf6b', at: [0.283, 0, 0] },
  ]);
}

const LOCKED_LAMP = new THREE.Color('#ffa51f');
const holo = (color: string, density: number, power = 0) => ({
  time: { value: 0 },
  power: { value: power },
  density: { value: density },
  ink: { value: new THREE.Color(color) },
});

const MAX_LOCKS = 10;
const EMPTY_LOCK = new THREE.Color('#7787a8');

/** One lamp per gem on the lintel. A lamp lights when its gem is collected, so the dark ones are what is left. */
function GemLocks({ total, collected, color }: { total: number; collected: number; color: string }) {
  const calm = useCalm();
  const count = Math.min(total, MAX_LOCKS);
  const lit = Math.min(count, collected);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const pop = useRef(0);
  const shown = useRef(lit);
  const shape = useDisposable(() => mergeParts([
    { shape: new THREE.CylinderGeometry(0.03, 0.06, 0.034, 6), color: '#ffffff', at: [0, 0.017, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.06, 0.02, 0.03, 6), color: '#b4bdd2', at: [0, -0.015, 0], faceted: true },
  ]), []);
  const scratch = useMemo(() => ({ dummy: new THREE.Object3D(), ink: new THREE.Color() }), []);
  const place = useCallback((bounce: number) => {
    const locks = mesh.current;
    if (!locks) return;
    const step = Math.min(0.17, 0.74 / Math.max(1, count));
    const fit = Math.min(1, step / 0.13);
    for (let i = 0; i < count * 2; i++) {
      const face = i < count ? 1 : -1, k = i % count, on = k < lit;
      scratch.dummy.position.set((k - (count - 1) / 2) * step * face, 1.108, face * 0.128);
      scratch.dummy.rotation.set(face * 0.87, 0, 0);
      scratch.dummy.scale.setScalar(fit * (on ? 1.2 + (k === lit - 1 ? bounce : 0) : 0.78));
      scratch.dummy.updateMatrix();
      locks.setMatrixAt(i, scratch.dummy.matrix);
      locks.setColorAt(i, on ? scratch.ink.set(color) : EMPTY_LOCK);
    }
    locks.instanceMatrix.needsUpdate = true;
    if (locks.instanceColor) locks.instanceColor.needsUpdate = true;
  }, [count, lit, color, scratch]);
  useLayoutEffect(() => {
    pop.current = lit > shown.current && !calm ? 1 : 0;
    shown.current = lit;
    place(0);
  }, [lit, calm, place]);
  useFrame((_, delta) => {
    if (pop.current <= 0) return;
    pop.current = Math.max(0, pop.current - delta * 2);
    place(Math.sin(pop.current * Math.PI) * 0.6);
  });
  return (
    <instancedMesh ref={mesh} args={[shape, undefined, count * 2]} frustumCulled={false}>
      <meshBasicMaterial vertexColors toneMapped={false} />
    </instancedMesh>
  );
}

/** The exit: shut doors behind an amber field while `locked`. Then the field drops, they open and a beam rises. */
export function GoalBeacon({ x, z, offset, isBoss, locked = false, gems = 0, collected = 0, gemColor = '#ffd347' }: {
  x: number;
  z: number;
  offset: number;
  isBoss: boolean;
  locked?: boolean;
  /** Gems in the level and how many are in hand. Without them the gate shows no locks. */
  gems?: number;
  collected?: number;
  gemColor?: string;
}) {
  const calm = useCalm();
  const glow = isBoss ? '#ff5c7c' : '#2ce5a7';
  const frame = useDisposable(() => gateFrame(isBoss), [isBoss]);
  const leaf = useDisposable(gateLeaf, []);
  // Stands on its base, so growing it raises the beam from the floor.
  const column = useDisposable(() => new THREE.CylinderGeometry(0.5, 0.42, 3.4, 28, 1, true).translate(0, 1.7, 0), []);
  const open = useRef(locked ? 0 : 1);
  const leaves = useRef<(THREE.Mesh | null)[]>([]);
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, ink: { value: new THREE.Color(glow) }, spin: { value: 1 }, power: { value: 0 } }),
    [glow]
  );
  const beam = useMemo(() => holo(glow, 3), [glow]);
  const barrier = useMemo(() => holo('#ffa51f', 5), []);
  const beamRef = useRef<THREE.Mesh>(null);
  const barrierRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, delta) => {
    const amount = ease(open, locked ? 0 : 1, delta, 5, calm);
    uniforms.time.value = beam.time.value = barrier.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
    beam.power.value = amount * 0.75;
    barrier.power.value = 1 - amount;
    if (beamRef.current) {
      beamRef.current.visible = amount > 0.02;
      beamRef.current.scale.y = Math.max(0.001, amount);
    }
    if (barrierRef.current) barrierRef.current.visible = amount < 0.98;
    uniforms.power.value = amount;
    for (const mesh of leaves.current) {
      if (!mesh) continue;
      mesh.scale.x = Math.max(0.001, 1 - amount);
      mesh.visible = amount < 0.97;
    }
    if (lamp.current) {
      lamp.current.color.copy(LOCKED_LAMP).lerp(uniforms.ink.value, amount);
      lamp.current.emissive.copy(lamp.current.color);
    }
  });
  return (
    <group position={[x - offset, 0.2, z - offset]}>
      <mesh geometry={frame} castShadow>
        <meshStandardMaterial vertexColors roughness={0.38} metalness={0.25} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(mesh) => { leaves.current[i] = mesh; }} geometry={leaf} position={[i ? 0.295 : -0.295, 0.5, 0]} rotation={[0, i ? Math.PI : 0, 0]}>
          <meshStandardMaterial vertexColors roughness={0.35} metalness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0.5, -0.03]}>
        <planeGeometry args={[0.6, 0.82]} />
        <LiveShader uniforms={uniforms} vertexShader={VORTEX_VERTEX} fragmentShader={VORTEX_FRAGMENT} defines={{ DOORWAY: 1 }} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={barrierRef} position={[0, 0.5, 0]}>
        <boxGeometry args={[0.6, 0.82, 0.13]} />
        <LiveShader uniforms={barrier} vertexShader={HOLO_VERTEX} fragmentShader={HOLO_FRAGMENT} defines={{ BARRIER: 1 }} transparent depthWrite={false} />
      </mesh>
      <mesh ref={beamRef} geometry={column} position={[0, 0.08, 0]}>
        <LiveShader uniforms={beam} vertexShader={HOLO_VERTEX} fragmentShader={HOLO_FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>
      {gems > 0 && <GemLocks key={gems} total={gems} collected={collected} color={gemColor} />}
      <mesh position={[0, 1.34, 0]}>
        <octahedronGeometry args={[0.105]} />
        <meshStandardMaterial ref={lamp} roughness={0.2} emissiveIntensity={1.1} />
      </mesh>
    </group>
  );
}

