'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';
import { bridgeSpan, traceCircuits } from './circuit';
import { CALM_RATE, cellsOf, ease, mergeParts, useDisposable, type Part } from './kit';
import { LiveShader } from './LiveShader';
import { BRIDGE_FRAGMENT, BRIDGE_VERTEX, TRACE_FRAGMENT, TRACE_VERTEX, VORTEX_FRAGMENT, VORTEX_VERTEX } from './shaders';
import { useCalm } from './useCalm';

type Triple = [number, number, number];
const FLAT = -Math.PI / 2;

/* ---------- Switches ---------- */

const ARMED = new THREE.Color('#ffa51f');
const PRESSED = new THREE.Color('#1fd9e8');

function switchBase() {
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.4, 0.43, 0.05, 32), color: '#27334b', at: [0, 0.02, 0], faceted: true },
    { shape: new THREE.TorusGeometry(0.31, 0.028, 8, 36), color: '#8fa3c4', at: [0, 0.05, 0], turn: [Math.PI / 2, 0, 0] },
    { shape: new THREE.CylinderGeometry(0.29, 0.29, 0.02, 32), color: '#141b2b', at: [0, 0.045, 0] },
  ]);
}

/** A ring of light with four circuit traces that step out to the tile's corners. */
function switchTrim() {
  const bar = (x: number, z: number, w: number, d: number, yaw: number): Part => ({ shape: new THREE.PlaneGeometry(w, d).rotateX(FLAT), color: '#ffffff', at: [x, 0, z], turn: [0, yaw, 0] });
  const parts: Part[] = [{ shape: new THREE.RingGeometry(0.352, 0.378, 48).rotateX(FLAT), color: '#ffffff', at: [0, 0.047, 0] }];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a);
    parts.push(bar(cos * 0.5, sin * 0.5, 0.12, 0.028, -a), { shape: new THREE.CircleGeometry(0.034, 16).rotateX(FLAT), color: '#ffffff', at: [cos * 0.575, 0, sin * 0.575] });
    for (const k of [-1, 0, 1]) {
      const b = (i * Math.PI) / 2 + k * 0.2;
      parts.push({ ...bar(Math.cos(b) * 0.395, Math.sin(b) * 0.395, 0.022, 0.03, -b), at: [Math.cos(b) * 0.395, 0.047, Math.sin(b) * 0.395] });
    }
  }
  return mergeParts(parts);
}

/** The plate, stamped with a power mark. */
function switchCap() {
  const mark = '#2b3247';
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.235, 0.27, 0.09, 32), color: '#ffffff' },
    { shape: new THREE.RingGeometry(0.085, 0.118, 28, 1, Math.PI / 2 + 0.6, Math.PI * 2 - 1.2).rotateX(FLAT), color: mark, at: [0, 0.0475, 0] },
    { shape: new THREE.PlaneGeometry(0.034, 0.13).rotateX(FLAT), color: mark, at: [0, 0.047, -0.075] },
  ]);
}

export function SwitchPad({ position, pressed }: { position: Triple; pressed: boolean }) {
  const calm = useCalm();
  const amount = useRef(pressed ? 1 : 0);
  const cap = useRef<THREE.Mesh>(null);
  const paint = useRef<THREE.MeshStandardMaterial>(null);
  const trim = useRef<THREE.MeshBasicMaterial>(null);
  const base = useDisposable(switchBase, []);
  const lines = useDisposable(switchTrim, []);
  const plate = useDisposable(switchCap, []);
  useFrame(({ clock }, delta) => {
    const down = ease(amount, pressed ? 1 : 0, delta, 9, calm);
    if (cap.current) cap.current.position.y = 0.105 - 0.062 * down;
    if (!paint.current || !trim.current) return;
    paint.current.color.copy(ARMED).lerpHSL(PRESSED, down);
    paint.current.emissive.copy(paint.current.color);
    // An armed switch breathes; a pressed one burns steadily.
    const breath = calm ? 0.85 : 0.75 + 0.25 * Math.sin(clock.elapsedTime * 2.6);
    trim.current.color.copy(paint.current.color).multiplyScalar(down + (1 - down) * breath);
  });
  return (
    <group position={position}>
      <mesh geometry={base} receiveShadow>
        <meshStandardMaterial vertexColors metalness={0.45} roughness={0.4} />
      </mesh>
      <mesh geometry={lines} position={[0, 0.004, 0]}>
        <meshBasicMaterial ref={trim} vertexColors />
      </mesh>
      <mesh ref={cap} geometry={plate}>
        <meshStandardMaterial ref={paint} vertexColors emissiveIntensity={0.16} roughness={0.4} />
      </mesh>
    </group>
  );
}

/* ---------- The wire from a switch to its bridge ---------- */

const MAX_LANES = 8;
const WIRE = 0.05;

function wireShape(level: World3DLevel): THREE.BufferGeometry {
  const half = level.gridSize / 2;
  const position: number[] = [], run: number[] = [], index: number[] = [];
  const strip = (ax: number, az: number, bx: number, bz: number, start: number, lane: number) => {
    const length = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / length, uz = (bz - az) / length;
    const first = position.length / 3;
    for (const [x, z, at] of [[ax, az, start], [bx, bz, start + length]])
      for (const s of [-1, 1]) {
        position.push(x - uz * s * WIRE * 0.5, 0.204 + lane * 0.0015, z + ux * s * WIRE * 0.5);
        run.push(at, s, lane);
      }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    return start + length;
  };
  for (const { lane, route } of traceCircuits(level)) {
    const slot = lane % MAX_LANES, shift = slot * 0.055;
    let walked = 0;
    // Straight stretches become one strip each, extended by half a width so bends close.
    for (let i = 0; i < route.length - 1; ) {
      let j = i + 1;
      const dx = route[j].x - route[i].x, dz = route[j].z - route[i].z;
      while (j + 1 < route.length && route[j + 1].x - route[j].x === dx && route[j + 1].z - route[j].z === dz) j++;
      const head = i ? WIRE / 2 : 0, tail = WIRE / 2;
      walked = strip(route[i].x - half + dx * head + shift, route[i].z - half + dz * head + shift, route[j].x - half + dx * tail + shift, route[j].z - half + dz * tail + shift, walked, slot);
      i = j;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('run', new THREE.Float32BufferAttribute(run, 3));
  geometry.setIndex(index);
  return geometry;
}

/** `lit` holds one flag per switch, in reading order. */
export function CircuitWires({ level, lit }: { level: World3DLevel; lit: string }) {
  const calm = useCalm();
  const geometry = useDisposable(() => wireShape(level), [level]);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      power: { value: new Array<number>(MAX_LANES).fill(0) },
      idle: { value: new THREE.Color('#ffb347') },
      live: { value: new THREE.Color('#54f0ff') },
    }),
    []
  );
  useFrame(({ clock }, delta) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
    const { value } = uniforms.power;
    for (let i = 0; i < MAX_LANES; i++) {
      const target = lit[i] === '1' ? 1 : 0;
      value[i] = calm ? target : THREE.MathUtils.damp(value[i], target, 6, delta);
    }
  });
  if (!geometry.index?.count) return null;
  return (
    <mesh geometry={geometry} renderOrder={1}>
      <LiveShader uniforms={uniforms} vertexShader={TRACE_VERTEX} fragmentShader={TRACE_FRAGMENT} defines={{ LANES: MAX_LANES }} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ---------- Bridges ---------- */

const PANELS = 4;
const REACH = 0.96 / PANELS;
/** Seconds for a whole bridge to unfold. */
const UNFOLD = 0.75;

/** Four hinged panels, plus the same four again as the flat outline that marks where they will lie. */
function bridgeShape(level: World3DLevel): THREE.InstancedBufferGeometry {
  const panels = mergeParts(
    [0, 1].flatMap((ghost) =>
      Array.from({ length: PANELS }, (): Part => ({
        shape: new THREE.BoxGeometry(REACH - 0.014, ghost ? 0.001 : 0.05, 0.86).translate(REACH / 2, 0, 0),
        color: '#ffffff',
      }))
    )
  );
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', panels.getAttribute('position'));
  geometry.setAttribute('normal', panels.getAttribute('normal'));
  const count = panels.getAttribute('position').count, perPanel = count / (PANELS * 2);
  geometry.setAttribute('leaf', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, i) => {
    const n = Math.floor(i / perPanel);
    return [n % PANELS, n < PANELS ? 0 : 1];
  }).flat(), 2));
  const offset = (level.gridSize - 1) / 2;
  const cells = cellsOf(level, 'bridge');
  geometry.setAttribute('span', new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap((cell) => {
    const { dx, dz } = bridgeSpan(level, cell);
    return [cell.x - offset, cell.z - offset, dx, dz];
  })), 4));
  geometry.instanceCount = cells.length;
  return geometry;
}

export function Bridges({ level, active }: { level: World3DLevel; active: boolean }) {
  const calm = useCalm();
  const geometry = useDisposable(() => bridgeShape(level), [level]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, open: { value: 0 }, ink: { value: new THREE.Color('#18c3e6') } }), []);
  useFrame(({ clock }, delta) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
    const { open } = uniforms;
    if (calm) open.value = active ? 1 : 0;
    else open.value = THREE.MathUtils.clamp(open.value + (active ? 1 : -1.6) * Math.min(delta, 0.05) / UNFOLD, 0, 1);
  });
  if (!geometry.instanceCount) return null;
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <LiveShader uniforms={uniforms} vertexShader={BRIDGE_VERTEX} fragmentShader={BRIDGE_FRAGMENT} defines={{ REACH: REACH.toFixed(4), PANELS: PANELS.toFixed(1) }} transparent />
    </mesh>
  );
}

/* ---------- Warp pads ---------- */

function warpRim() {
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.42, 0.45, 0.045, 32, 1, true), color: '#2a3450', at: [0, -0.01, 0] },
    { shape: new THREE.RingGeometry(0.34, 0.42, 40).rotateX(FLAT), color: '#3b4870', at: [0, 0.0125, 0] },
    { shape: new THREE.TorusGeometry(0.345, 0.03, 8, 40), color: '#ffffff', at: [0, 0.02, 0], turn: [Math.PI / 2, 0, 0] },
    ...[0, 1, 2, 3].map((i): Part => {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      return { shape: new THREE.OctahedronGeometry(0.06), color: '#ffffff', at: [Math.cos(a) * 0.385, 0.05, Math.sin(a) * 0.385], size: [1, 0.7, 1], faceted: true };
    }),
  ]);
}

function letter(name: 'A' | 'B'): THREE.Shape {
  const shape = new THREE.Shape();
  const hole = (points: [number, number][]) => shape.holes.push(new THREE.Path(points.map(([x, y]) => new THREE.Vector2(x, y))));
  if (name === 'A') {
    shape.setFromPoints([[-0.5, -0.5], [-0.27, -0.5], [-0.17, -0.22], [0.17, -0.22], [0.27, -0.5], [0.5, -0.5], [0.13, 0.5], [-0.13, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    hole([[-0.105, -0.03], [0, 0.27], [0.105, -0.03]]);
    return shape;
  }
  shape.moveTo(-0.38, -0.5).lineTo(-0.38, 0.5).lineTo(0.1, 0.5);
  shape.absarc(0.1, 0.25, 0.25, Math.PI / 2, -0.75, true);
  shape.absarc(0.12, -0.215, 0.285, 0.9, -Math.PI / 2, true);
  shape.lineTo(-0.38, -0.5);
  hole([[-0.16, 0.11], [0.07, 0.11], [0.15, 0.15], [0.17, 0.21], [0.15, 0.27], [0.07, 0.31], [-0.16, 0.31]]);
  hole([[-0.16, -0.31], [0.1, -0.31], [0.18, -0.27], [0.21, -0.2], [0.18, -0.13], [0.1, -0.09], [-0.16, -0.09]]);
  return shape;
}

/** A dark token with the letter cut in the pad's colour, so it reads on any biome. */
function badgeShape(name: 'A' | 'B') {
  return mergeParts([
    { shape: new THREE.CircleGeometry(0.215, 40), color: '#ffffff' },
    { shape: new THREE.CircleGeometry(0.185, 40), color: '#0a1020', at: [0, 0, 0.002] },
    { shape: new THREE.ShapeGeometry(letter(name), 10), color: '#ffffff', at: [0, 0, 0.004], size: [0.23, 0.23, 1] },
  ]);
}

/** `arrive` spins the other way: things come out of it instead of falling in. */
export function WarpPad({ position, color, arrive }: { position: Triple; color: string; arrive: boolean }) {
  const calm = useCalm();
  const badge = useRef<THREE.Mesh>(null);
  const geometry = useDisposable(warpRim, []);
  const token = useDisposable(() => badgeShape(arrive ? 'B' : 'A'), [arrive]);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, ink: { value: new THREE.Color(color) }, spin: { value: arrive ? -1 : 1 }, power: { value: 1 } }),
    [color, arrive]
  );
  useFrame(({ clock, camera }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
    if (!badge.current) return;
    badge.current.quaternion.copy(camera.quaternion);
    badge.current.position.y = 1.12 + (calm ? 0 : 0.035 * Math.sin(clock.elapsedTime * 1.8 + (arrive ? 1.5 : 0)));
  });
  return (
    <group position={position}>
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors color={color} emissive={color} emissiveIntensity={0.3} roughness={0.35} />
      </mesh>
      <mesh rotation={[FLAT, 0, 0]} position={[0, 0.018, 0]}>
        <circleGeometry args={[0.34, 40]} />
        <LiveShader uniforms={uniforms} vertexShader={VORTEX_VERTEX} fragmentShader={VORTEX_FRAGMENT} transparent depthWrite={false} />
      </mesh>
      <mesh ref={badge} geometry={token} position={[0, 1.12, 0]}>
        <meshBasicMaterial vertexColors color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}
