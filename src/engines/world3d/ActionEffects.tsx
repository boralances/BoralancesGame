'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';
import { AIR_SECONDS, FAST_AIR_SECONDS } from './airTime';
import { useDisposable } from './kit';
import { useCalm } from './useCalm';

const SPARKS = 120;
const RINGS = 8;

const JET_COLORS: Record<string, string> = { '🤖': '#67e8f9', '🐉': '#ff9d3c', '🐱‍🚀': '#f9a8d4', '🧙‍♂️': '#c4b5fd' };

interface Spark {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  wait: number;
  age: number;
  span: number;
  size: number;
  pull: number;
}
interface Ring {
  wait: number;
  age: number;
  span: number;
  reach: number;
  /** Units climbed over its life. */
  climb: number;
  y: number;
}

interface ActionEffectsProps {
  level: World3DLevel;
  heroX: number;
  heroZ: number;
  jumping: boolean;
  bridgeActive: boolean;
  collectedSig: string;
  heroSkin: string;
  gemColor: string;
  won: boolean;
  /** The tile that ended the run, as "x,z". */
  faultSig: string;
  fast: boolean;
}

/**
 * Take-off jets, landing dust, gem bursts, warps and the wave that wakes the bridges. All sparks share one
 * draw call, and nothing is drawn or updated while no effect is running.
 */
export function ActionEffects({ level, heroX, heroZ, jumping, bridgeActive, collectedSig, heroSkin, gemColor, won, faultSig, fast }: ActionEffectsProps) {
  const calm = useCalm();
  const offset = (level.gridSize - 1) / 2;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const hoops = useRef<(THREE.Mesh | null)[]>([]);
  const spark = useDisposable(() => new THREE.OctahedronGeometry(1), []);
  const hoop = useDisposable(() => new THREE.RingGeometry(0.47, 0.53, 56).rotateX(-Math.PI / 2), []);
  const pool = useMemo(
    () => ({
      next: 0,
      nextRing: 0,
      awake: false,
      sparks: Array.from({ length: SPARKS }, (): Spark => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), wait: 0, age: 1, span: 1, size: 0, pull: 0 })),
      rings: Array.from({ length: RINGS }, (): Ring => ({ wait: 0, age: 1, span: 1, reach: 1, climb: 0, y: 0 })),
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
    }),
    []
  );

  const actions = useRef({
    sparks(count: number, x: number, y: number, z: number, color: string, wait: number, shape: (i: number, turn: number) => [number, number, number], pull: number, size = 0.05, span = 0.55) {
      if (!mesh.current) return;
      pool.awake = true;
      for (let i = 0; i < count; i++) {
        const index = pool.next;
        pool.next = (index + 1) % SPARKS;
        const s = pool.sparks[index];
        s.at.set(x, y, z);
        s.speed.set(...shape(i, (i / count) * Math.PI * 2 + Math.random() * 0.4));
        Object.assign(s, { wait, age: 0, span: span * (0.7 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), pull });
        mesh.current.setColorAt(index, pool.color.set(color));
      }
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    },
    ring(x: number, y: number, z: number, color: string, wait: number, reach: number, span: number, climb = 0) {
      const index = pool.nextRing;
      pool.nextRing = (index + 1) % RINGS;
      const hoopMesh = hoops.current[index];
      if (!hoopMesh) return;
      pool.awake = true;
      hoopMesh.position.set(x, y, z);
      (hoopMesh.material as THREE.MeshBasicMaterial).color.set(color);
      Object.assign(pool.rings[index], { wait, age: 0, span, reach, climb, y });
    },
  });

  const before = useRef({ x: heroX, z: heroZ, bridgeActive, collectedSig, won, faultSig });
  useEffect(() => {
    const from = before.current;
    before.current = { x: heroX, z: heroZ, bridgeActive, collectedSig, won, faultSig };
    const { sparks, ring } = actions.current;
    const [x, z] = [heroX - offset, heroZ - offset];
    const [fromX, fromZ] = [from.x - offset, from.z - offset];
    const travelled = Math.abs(heroX - from.x) + Math.abs(heroZ - from.z);
    const landsIn = jumping && travelled ? (fast ? FAST_AIR_SECONDS : AIR_SECONDS) : 0;
    const spread = (speed: number, up: number) => (_: number, turn: number): [number, number, number] =>
      [Math.cos(turn) * speed, up * (0.5 + Math.random()), Math.sin(turn) * speed];

    if (landsIn) {
      const jet = JET_COLORS[heroSkin];
      if (!calm) {
        if (jet) sparks(16, fromX, 0.42, fromZ, jet, 0, () => [(Math.random() - 0.5) * 0.7, -1.1 - Math.random(), (Math.random() - 0.5) * 0.7], 0, 0.055, 0.32);
        sparks(12, x, 0.26, z, jet ?? '#e8dcc0', landsIn, spread(1.3, 0.5), 2.2, 0.06, 0.45);
      }
      ring(x, 0.24, z, jet ?? '#fff3cf', landsIn, 1.5, 0.4);
    } else if (travelled > 1 && level.tiles[heroZ]?.[heroX]?.startsWith('portal')) {
      if (!calm) sparks(22, x, 0.3, z, '#f0abfc', 0, (_, turn) => [Math.cos(turn) * 0.8, 1.2 + Math.random(), Math.sin(turn) * 0.8], -0.6, 0.05, 0.6);
      ring(x, 0.26, z, '#e879f9', 0, 2, 0.5);
    }

    const known = from.collectedSig.split('|');
    const gem = collectedSig.split('|').filter((key) => key && !known.includes(key)).at(-1);
    if (gem) {
      const [gx, gz] = gem.split(',').map((n) => Number(n) - offset);
      if (!calm) {
        sparks(16, gx, 0.72, gz, gemColor, landsIn, spread(1.6, 1.5), 3.4, 0.055, 0.65);
        sparks(8, gx, 0.72, gz, '#fff6cf', landsIn, spread(0.7, 2.3), 3.0, 0.04, 0.75);
      }
      ring(gx, 0.26, gz, gemColor, landsIn, 1.5, 0.5);
      ring(gx, 0.4, gz, '#fff6cf', landsIn + 0.06, 1.1, 0.55, 0.9);
    }

    if (faultSig && faultSig !== from.faultSig && !calm) {
      const [fx, fz] = faultSig.split(',').map((n) => Number(n) - offset);
      // Where the hero met the obstacle, not the middle of it.
      const step = Math.max(1, Math.hypot(fx - x, fz - z));
      sparks(14, x + ((fx - x) / step) * 0.45, 0.45, z + ((fz - z) / step) * 0.45, '#ff8a8a', 0, spread(1.2, 0.9), 3, 0.05, 0.45);
    }

    if (won && !from.won) {
      const [gx, gz] = [level.goal.x - offset, level.goal.z - offset];
      ring(gx, 0.27, gz, '#2ce5a7', 0.1, 1.3, 0.7);
      ring(gx, 0.27, gz, '#fff6cf', 0.28, 1.8, 0.8);
      if (!calm)
        ['#ffd347', '#2ce5a7', '#5fd0ff', '#ff7ab8'].forEach((color, i) =>
          sparks(16, gx, 1.35, gz, color, 0.08 + i * 0.13, spread(0.9 + i * 0.14, 2.6), 4.4, 0.06, 1.15));
    }

    if (bridgeActive && !from.bridgeActive) {
      let shown = 0;
      level.tiles.forEach((row, j) => row.forEach((kind, i) => {
        if (kind !== 'bridge' || shown >= RINGS - 2) return;
        const wait = shown++ * 0.07;
        ring(i - offset, 0.2, j - offset, '#54f0ff', wait + 0.45, 1.0, 0.6);
        if (!calm) sparks(8, i - offset, 0.1, j - offset, '#a5f3fc', wait, spread(0.35, 1.7), 0.8, 0.045, 0.8);
      }));
    }
  }, [heroX, heroZ, jumping, bridgeActive, collectedSig, heroSkin, gemColor, won, faultSig, fast, calm, level, offset]);

  useFrame((_, delta) => {
    if (!pool.awake || !mesh.current) return;
    // A slow frame, such as the first use of a material, must not skip the whole effect.
    const dt = Math.min(delta, 0.05);
    let awake = false;
    pool.sparks.forEach((s, i) => {
      const running = s.age < s.span;
      awake ||= running;
      let size = 0;
      if (running && s.wait > 0) s.wait -= dt;
      else if (running) {
        s.age += dt;
        s.speed.y -= s.pull * dt;
        s.at.addScaledVector(s.speed, dt);
        size = s.size * Math.max(0, 1 - s.age / s.span);
      }
      pool.dummy.position.copy(s.at);
      pool.dummy.rotation.set(s.age * 9, s.age * 7, 0);
      pool.dummy.scale.setScalar(size);
      pool.dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, pool.dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    pool.rings.forEach((r, i) => {
      const hoopMesh = hoops.current[i];
      if (!hoopMesh) return;
      const running = r.age < r.span;
      awake ||= running;
      if (running && r.wait > 0) r.wait -= dt;
      else if (running) r.age += dt;
      const t = Math.min(1, r.age / r.span);
      hoopMesh.visible = running && r.wait <= 0;
      hoopMesh.scale.setScalar(calm ? 1 : 0.4 + r.reach * (1 - (1 - t) ** 3));
      hoopMesh.position.y = r.y + (calm ? 0 : r.climb * t);
      (hoopMesh.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - t);
    });
    mesh.current.visible = awake;
    pool.awake = awake;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[spark, undefined, SPARKS]} visible={false} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {pool.rings.map((_, i) => (
        <mesh key={i} ref={(node) => { hoops.current[i] = node; }} geometry={hoop} visible={false}>
          <meshBasicMaterial transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </>
  );
}
