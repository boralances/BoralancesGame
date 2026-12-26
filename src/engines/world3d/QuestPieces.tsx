'use client';

import React, { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { TileKind, World3DLevel } from '@/data/world3dLevels';
import { mergeParts, placeInstances, useDisposable, type Part } from './kit';
import { LIQUID_FRAGMENT, LIQUID_VERTEX, VORTEX_FRAGMENT, VORTEX_VERTEX } from './shaders';
import { useCalm } from './useCalm';

const LAVA_WORLDS = [6, 10, 18];
/** Shader clock speed when the player asked for less movement. */
const CALM_RATE = 0.12;

type Cell = { x: number; z: number };

function cellsOf(level: World3DLevel, kind: TileKind): Cell[] {
  return level.tiles.flatMap((row, z) => row.flatMap((tile, x) => (tile === kind ? [{ x, z }] : [])));
}

/** Eases `ref` toward `target`; jumps there when movement is reduced. */
function ease(value: { current: number }, target: number, delta: number, speed: number, calm: boolean): number {
  value.current = calm || Math.abs(target - value.current) < 0.001
    ? target
    : THREE.MathUtils.damp(value.current, target, speed, delta);
  return value.current;
}

/* ---------- Gems ---------- */

function gemBody() {
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.095, 0.185, 0.105, 8), color: '#ffffff', faceted: true },
    { shape: new THREE.CylinderGeometry(0.185, 0, 0.231, 8), color: '#d5dcec', at: [0, -0.168, 0], faceted: true },
  ]);
}

function gemShine() {
  return mergeParts([
    { shape: new THREE.CircleGeometry(0.095, 8), color: '#ecfeff', at: [0, 0.054, 0], turn: [-Math.PI / 2, 0, 0] },
    { shape: new THREE.TorusGeometry(0.184, 0.01, 5, 8), color: '#e6fdff', at: [0, -0.052, 0], turn: [Math.PI / 2, 0, 0] },
    { shape: new THREE.TorusGeometry(0.235, 0.009, 5, 32), color: '#fff6bb', turn: [0.5, 0, 0.26] },
    { shape: new THREE.OctahedronGeometry(0.035), color: '#fff6bb', at: [0.235, 0, 0] },
  ]);
}

export function SpinningGem({ x, z, offset, color }: { x: number; z: number; offset: number; color: string }) {
  const ref = useRef<THREE.Group>(null);
  const calm = useCalm();
  const body = useDisposable(gemBody, []);
  const shine = useDisposable(gemShine, []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.rotation.y = t * (calm ? 0.3 : 2.4);
    ref.current.position.y = 0.72 + (calm ? 0 : Math.sin(t * 3.4 + x + z) * 0.12);
  });
  return (
    <group ref={ref} position={[x - offset, 0.72, z - offset]}>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors color={color} emissive={color} emissiveIntensity={0.35} roughness={0.12} />
      </mesh>
      <mesh geometry={shine}>
        <meshBasicMaterial vertexColors />
      </mesh>
      {!calm && <Sparkles count={7} size={2.5} scale={0.53} color="#fff9da" />}
    </group>
  );
}

/* ---------- Exit gate ---------- */

function gateFrame(isBoss: boolean) {
  const gold = '#f6b73c';
  const pillar = isBoss ? '#8f2440' : gold;
  const steel = '#33425f';
  const parts: Part[] = [
    { shape: new THREE.CylinderGeometry(0.45, 0.5, 0.07, 12), color: '#22334c', at: [0, 0.035, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.34, 0.34, 0.012, 24), color: '#5f7698', at: [0, 0.076, 0] },
    { shape: new THREE.BoxGeometry(0.96, 0.14, 0.24), color: isBoss ? gold : '#ffd45e', at: [0, 1.0, 0] },
    { shape: new THREE.BoxGeometry(0.7, 0.04, 0.18), color: steel, at: [0, 0.915, 0] },
    { shape: new THREE.BoxGeometry(0.2, 0.2, 0.25), color: steel, at: [0, 1.08, 0], turn: [0, 0, Math.PI / 4] },
  ];
  for (const side of [-1, 1]) {
    parts.push(
      { shape: new THREE.BoxGeometry(0.15, 0.82, 0.2), color: pillar, at: [side * 0.37, 0.52, 0] },
      { shape: new THREE.BoxGeometry(0.22, 0.13, 0.27), color: steel, at: [side * 0.37, 0.135, 0] },
      { shape: new THREE.BoxGeometry(0.19, 0.06, 0.24), color: steel, at: [side * 0.37, 0.9, 0] }
    );
    if (isBoss)
      parts.push({ shape: new THREE.ConeGeometry(0.07, 0.3, 6), color: '#fff1d0', at: [side * 0.42, 1.19, 0], turn: [0, 0, -side * 0.4], faceted: true });
  }
  return mergeParts(parts);
}

/** One leaf, with its hinge at the origin so scaling x slides it into the pillar. */
function gateLeaf() {
  return mergeParts([
    { shape: new THREE.BoxGeometry(0.295, 0.8, 0.05), color: '#52637f', at: [0.1475, 0, 0] },
    { shape: new THREE.BoxGeometry(0.295, 0.05, 0.07), color: '#a9b9d3', at: [0.1475, 0.2, 0] },
    { shape: new THREE.BoxGeometry(0.295, 0.05, 0.07), color: '#a9b9d3', at: [0.1475, -0.2, 0] },
    { shape: new THREE.BoxGeometry(0.03, 0.8, 0.075), color: '#ffcf6b', at: [0.28, 0, 0] },
  ]);
}

const LOCKED_LAMP = new THREE.Color('#ff5a4d');

/** The exit: one gate whose doors stay shut while `locked`, then slide open onto the portal. */
export function GoalBeacon({ x, z, offset, isBoss, locked = false }: {
  x: number;
  z: number;
  offset: number;
  isBoss: boolean;
  locked?: boolean;
}) {
  const calm = useCalm();
  const glow = isBoss ? '#ff5c7c' : '#2ce5a7';
  const frame = useDisposable(() => gateFrame(isBoss), [isBoss]);
  const leaf = useDisposable(gateLeaf, []);
  const open = useRef(locked ? 0 : 1);
  const leaves = useRef<(THREE.Mesh | null)[]>([]);
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, ink: { value: new THREE.Color(glow) }, spin: { value: 1 }, power: { value: 0 } }),
    [glow]
  );
  useFrame(({ clock }, delta) => {
    const amount = ease(open, locked ? 0 : 1, delta, 5, calm);
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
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
        <shaderMaterial uniforms={uniforms} vertexShader={VORTEX_VERTEX} fragmentShader={VORTEX_FRAGMENT} defines={{ DOORWAY: 1 }} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.3, 0]}>
        <octahedronGeometry args={[0.115]} />
        <meshStandardMaterial ref={lamp} roughness={0.2} emissiveIntensity={1.1} />
      </mesh>
    </group>
  );
}

/* ---------- Warp pads ---------- */

function warpRim() {
  return mergeParts([
    { shape: new THREE.TorusGeometry(0.34, 0.04, 8, 32), color: '#ffffff', turn: [Math.PI / 2, 0, 0] },
    ...[0, 1, 2].map((i): Part => {
      const a = (i * Math.PI * 2) / 3;
      return { shape: new THREE.OctahedronGeometry(0.075), color: '#f8fafc', at: [Math.cos(a) * 0.34, 0.06, Math.sin(a) * 0.34], faceted: true };
    }),
  ]);
}

/** `arrive` spins the other way: things come out of it instead of falling in. */
function WarpPad({ position, color, arrive }: { position: [number, number, number]; color: string; arrive: boolean }) {
  const calm = useCalm();
  const rim = useRef<THREE.Mesh>(null);
  const geometry = useDisposable(warpRim, []);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, ink: { value: new THREE.Color(color) }, spin: { value: arrive ? -1 : 1 }, power: { value: 1 } }),
    [color, arrive]
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (calm ? CALM_RATE : 1);
    uniforms.time.value = t;
    if (rim.current) rim.current.rotation.y = t * (arrive ? -1.2 : 1.2);
  });
  return (
    <group position={position}>
      <mesh ref={rim} geometry={geometry} position={[0, 0.03, 0]}>
        <meshStandardMaterial vertexColors color={color} emissive={color} emissiveIntensity={0.7} roughness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.33, 40]} />
        <shaderMaterial uniforms={uniforms} vertexShader={VORTEX_VERTEX} fragmentShader={VORTEX_FRAGMENT} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ---------- Switches and bridges ---------- */

const SWITCH_UP = new THREE.Color('#f7a520');
const SWITCH_DOWN = new THREE.Color('#12b981');

function SwitchPad({ position, pressed }: { position: [number, number, number]; pressed: boolean }) {
  const calm = useCalm();
  const amount = useRef(pressed ? 1 : 0);
  const cap = useRef<THREE.Mesh>(null);
  const paint = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((_, delta) => {
    const down = ease(amount, pressed ? 1 : 0, delta, 9, calm);
    if (cap.current) cap.current.position.y = 0.09 - 0.075 * down;
    if (paint.current) {
      paint.current.color.copy(SWITCH_UP).lerp(SWITCH_DOWN, down);
      paint.current.emissive.copy(paint.current.color);
    }
  });
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <torusGeometry args={[0.33, 0.035, 8, 28]} />
        <meshStandardMaterial color="#33425f" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh ref={cap}>
        <cylinderGeometry args={[0.26, 0.3, 0.1, 24]} />
        <meshStandardMaterial ref={paint} emissiveIntensity={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
}

function bridgeDeck() {
  const plank = (z: number): Part => ({ shape: new THREE.BoxGeometry(0.9, 0.1, 0.27), color: '#ffffff', at: [0, 0, z] });
  const rail = (x: number): Part => ({ shape: new THREE.BoxGeometry(0.07, 0.15, 0.94), color: '#8df3ff', at: [x, 0.01, 0] });
  return mergeParts([plank(-0.31), plank(0), plank(0.31), rail(-0.43), rail(0.43)]);
}

const BRIDGE_DOWN = -0.42;
const BRIDGE_UP = 0.13;

function Bridge({ x, z, active }: { x: number; z: number; active: boolean }) {
  const calm = useCalm();
  const amount = useRef(active ? 1 : 0);
  const deck = useRef<THREE.Mesh>(null);
  const paint = useRef<THREE.MeshStandardMaterial>(null);
  const geometry = useDisposable(bridgeDeck, []);
  useFrame((_, delta) => {
    const up = ease(amount, active ? 1 : 0, delta, 4.5, calm);
    if (deck.current) deck.current.position.y = THREE.MathUtils.lerp(BRIDGE_DOWN, BRIDGE_UP, up);
    if (paint.current) {
      paint.current.opacity = 0.24 + 0.72 * up;
      paint.current.emissiveIntensity = 0.15 + 0.75 * up;
    }
  });
  return (
    <mesh ref={deck} geometry={geometry} position={[x, active ? BRIDGE_UP : BRIDGE_DOWN, z]}>
      <meshStandardMaterial ref={paint} vertexColors color="#3fdcf5" emissive="#0891b2" transparent roughness={0.3} />
    </mesh>
  );
}

/* ---------- Water and lava ---------- */

/** Every liquid tile in two draw calls: the body, and a surface that foams along the shore. */
function LiquidField({ level }: { level: World3DLevel }) {
  const calm = useCalm();
  const lava = LAVA_WORLDS.includes(level.worldNumber);
  const offset = (level.gridSize - 1) / 2;
  const cells = useMemo(() => cellsOf(level, 'water'), [level]);
  const body = useRef<THREE.InstancedMesh>(null);
  const surface = useRef<THREE.InstancedMesh>(null);
  const plane = useDisposable(() => {
    const geometry = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2);
    const wet = (x: number, z: number) => (level.tiles[z]?.[x] === 'water' ? 0 : 1);
    const shore = new Float32Array(cells.flatMap(({ x, z }) => [wet(x + 1, z), wet(x - 1, z), wet(x, z + 1), wet(x, z - 1)]));
    geometry.setAttribute('shore', new THREE.InstancedBufferAttribute(shore, 4));
    return geometry;
  }, [cells, level]);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      swell: { value: 0.03 },
      deep: { value: new THREE.Color(lava ? '#7a1406' : '#0a5da0') },
      bright: { value: new THREE.Color(lava ? '#ffb52e' : '#6fe0ff') },
    }),
    [lava]
  );
  useLayoutEffect(() => {
    placeInstances(body.current, cells.map(({ x, z }) => ({ x: x - offset, y: -0.24, z: z - offset, scale: [0.97, 0.36, 0.97] as [number, number, number] })));
    placeInstances(surface.current, cells.map(({ x, z }) => ({ x: x - offset, y: -0.02, z: z - offset })));
  }, [cells, offset]);
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1) * (lava ? 0.55 : 1);
    uniforms.swell.value = calm ? 0.006 : 0.03;
  });
  if (!cells.length) return null;
  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, cells.length]}>
        <boxGeometry />
        <meshLambertMaterial color={lava ? '#5b1a0c' : '#075489'} />
      </instancedMesh>
      <instancedMesh ref={surface} args={[plane, undefined, cells.length]}>
        <shaderMaterial key={String(lava)} uniforms={uniforms} vertexShader={LIQUID_VERTEX} fragmentShader={LIQUID_FRAGMENT} defines={lava ? { LAVA: 1 } : {}} />
      </instancedMesh>
    </>
  );
}

/* ---------- Walls ---------- */

/** The matte and glowing parts of this world's obstacle. Meadow foliage is added by Landscape. */
function obstacleParts(level: World3DLevel): { matte: Part[]; glow: Part[] } {
  const { worldNumber, world } = level;
  const { wallColor, accentColor } = world;
  if ([1, 7, 13].includes(worldNumber)) {
    const [low, mid, top] = worldNumber === 7 ? ['#db2777', '#f472b6', '#fbcfe8'] : ['#15803d', '#22c55e', '#4ade80'];
    const cone = (r: number, h: number, y: number, color: string): Part => ({ shape: new THREE.ConeGeometry(r, h, 7), color, at: [0, y, 0], faceted: true });
    return {
      matte: [
        { shape: new THREE.CylinderGeometry(0.11, 0.15, 0.4, 7), color: '#92400e', at: [0, 0.2, 0] },
        cone(0.41, 0.44, 0.48, low),
        cone(0.32, 0.4, 0.74, mid),
        cone(0.21, 0.32, 0.96, top),
        { shape: new THREE.DodecahedronGeometry(0.08), color: '#64748b', at: [0.2, 0.05, 0.16], size: [1.2, 0.7, 1] },
        { shape: new THREE.DodecahedronGeometry(0.07), color: '#475569', at: [-0.18, 0.04, -0.14], size: [1, 0.65, 1.1] },
      ],
      glow: [],
    };
  }
  if ([4, 8, 11, 17, 19].includes(worldNumber))
    return {
      matte: [
        { shape: new THREE.CylinderGeometry(0.025, 0.14, 0.59, 5), color: wallColor, at: [0.16, 0.29, -0.08], turn: [0.15, 0, -0.33], faceted: true },
        { shape: new THREE.ConeGeometry(0.12, 0.46, 6), color: wallColor, at: [-0.2, 0.25, 0.14], turn: [0.2, 0.2, 0.25], faceted: true },
      ],
      glow: [{ shape: new THREE.OctahedronGeometry(0.27), color: accentColor, at: [0, 0.46, 0], turn: [0.08, 0.4, 0] }],
    };
  if ([2, 3, 9, 14, 15].includes(worldNumber))
    return {
      matte: [
        { shape: new THREE.BoxGeometry(0.7, 0.16, 0.7), color: wallColor, at: [0, 0.08, 0] },
        { shape: new THREE.CylinderGeometry(0.24, 0.27, 0.62, 8), color: wallColor, at: [0, 0.45, 0] },
        { shape: new THREE.CylinderGeometry(0.28, 0.29, 0.055, 8), color: accentColor, at: [0, 0.26, 0] },
      ],
      glow: [{ shape: new THREE.BoxGeometry(0.56, 0.12, 0.56), color: accentColor, at: [0, 0.79, 0] }],
    };
  const turn: [number, number, number] = [0, Math.PI / 8, 0];
  return {
    matte: [
      { shape: new THREE.CylinderGeometry(0.35, 0.407, 0.14, 8), color: '#394660', at: [0, 0.07, 0], turn, faceted: true },
      { shape: new THREE.CylinderGeometry(0.32, 0.34, 0.24, 8), color: wallColor, at: [0, 0.24, 0], turn, faceted: true },
      { shape: new THREE.CylinderGeometry(0.23, 0.33, 0.12, 8), color: '#465579', at: [0, 0.445, 0], turn, faceted: true },
    ],
    glow: [
      { shape: new THREE.CylinderGeometry(0.31, 0.32, 0.055, 8), color: accentColor, at: [0, 0.365, 0], turn, faceted: true },
      { shape: new THREE.BoxGeometry(0.196, 0.035, 0.196), color: accentColor, at: [0, 0.526, 0], turn: [0, Math.PI / 4, 0] },
    ],
  };
}

function ObstacleField({ level }: { level: World3DLevel }) {
  const offset = (level.gridSize - 1) / 2;
  const cells = useMemo(() => cellsOf(level, 'wall'), [level]);
  const matte = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.InstancedMesh>(null);
  const matteShape = useDisposable(() => mergeParts(obstacleParts(level).matte), [level]);
  const glowParts = useMemo(() => obstacleParts(level).glow.length > 0, [level]);
  const glowShape = useDisposable(
    () => (glowParts ? mergeParts(obstacleParts(level).glow) : new THREE.BufferGeometry()),
    [level, glowParts]
  );
  useLayoutEffect(() => {
    // Quarter turns and a little height variety keep a row of obstacles from looking stamped.
    const spots = cells.map(({ x, z }) => ({
      x: x - offset,
      y: 0.2,
      z: z - offset,
      yaw: (((x * 5 + z * 3) % 4) * Math.PI) / 2,
      scale: 0.96 + ((x * 7 + z * 11) % 5) * 0.02,
    }));
    placeInstances(matte.current, spots);
    placeInstances(glow.current, spots);
  }, [cells, offset, matteShape, glowShape]);
  if (!cells.length) return null;
  return (
    <>
      <instancedMesh ref={matte} args={[matteShape, undefined, cells.length]} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      {glowParts && (
        <instancedMesh ref={glow} args={[glowShape, undefined, cells.length]}>
          <meshStandardMaterial vertexColors emissive={level.world.accentColor} emissiveIntensity={0.5} roughness={0.2} />
        </instancedMesh>
      )}
    </>
  );
}

function GapField({ level }: { level: World3DLevel }) {
  const offset = (level.gridSize - 1) / 2;
  const cells = useMemo(() => cellsOf(level, 'gap'), [level]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    placeInstances(ref.current, cells.map(({ x, z }) => ({ x: x - offset, y: -0.32, z: z - offset, scale: [0.88, 0.08, 0.88] as [number, number, number] })));
  }, [cells, offset]);
  if (!cells.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, cells.length]}>
      <boxGeometry />
      <meshBasicMaterial color="#ff5147" transparent opacity={0.4} />
    </instancedMesh>
  );
}

/** Everything that stands on the tiles. `pressedSig` lists switches already stepped on. */
export const TilePieces = memo(function TilePieces({ level, bridgeActive, pressedSig, locked }: {
  level: World3DLevel;
  bridgeActive: boolean;
  pressedSig: string;
  locked: boolean;
}) {
  const offset = (level.gridSize - 1) / 2;
  const pressed = pressedSig.split('|');
  const at = ({ x, z }: Cell, y: number): [number, number, number] => [x - offset, y, z - offset];
  return (
    <>
      <LiquidField level={level} />
      <GapField level={level} />
      <ObstacleField level={level} />
      {cellsOf(level, 'bridge').map((c) => <Bridge key={`${c.x},${c.z}`} x={c.x - offset} z={c.z - offset} active={bridgeActive} />)}
      {cellsOf(level, 'switch').map((c) => (
        <SwitchPad key={`${c.x},${c.z}`} position={at(c, 0.2)} pressed={bridgeActive || pressed.includes(`${c.x},${c.z}`)} />
      ))}
      {cellsOf(level, 'portalA').map((c) => <WarpPad key="in" position={at(c, 0.225)} color="#22d3ee" arrive={false} />)}
      {cellsOf(level, 'portalB').map((c) => <WarpPad key="out" position={at(c, 0.225)} color="#e879f9" arrive />)}
      <GoalBeacon x={level.goal.x} z={level.goal.z} offset={offset} isBoss={level.isBoss} locked={locked} />
    </>
  );
});
