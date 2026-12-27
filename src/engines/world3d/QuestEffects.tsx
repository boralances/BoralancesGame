'use client';

import React, { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '@/data/seed';
import type { World3DLevel } from '@/data/world3dLevels';
import { bracketShape, mergeParts, placeInstances, useDisposable } from './kit';
import { LiveShader } from './LiveShader';
import { HOLO_FRAGMENT, HOLO_VERTEX, PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './shaders';
import { useCalm } from './useCalm';

interface Weather {
  leaf: boolean;
  size: number;
  /** Rooms travelled per second along each axis. */
  wind: [number, number, number];
  colors: [string, string];
}

function weatherFor(level: World3DLevel): Weather {
  const { accentColor, tileColor } = level.world;
  switch (level.worldNumber) {
    case 1:
    case 13:
      return { leaf: true, size: 0.13, wind: [0.016, -0.035, 0.008], colors: ['#d9f99d', '#4ade80'] };
    case 7:
      return { leaf: true, size: 0.15, wind: [0.02, -0.04, 0.01], colors: ['#ffe4ef', '#f472b6'] };
    case 4:
    case 9:
      return { leaf: false, size: 0.11, wind: [0.008, -0.05, 0.006], colors: ['#ffffff', '#dbeafe'] };
    case 6:
    case 10:
    case 18:
      return { leaf: false, size: 0.12, wind: [0.006, 0.055, 0.004], colors: ['#ffd166', '#ff5a1f'] };
    case 2:
    case 15:
      return { leaf: false, size: 0.13, wind: [0.004, 0.04, 0.003], colors: ['#e0fbff', '#7dd3fc'] };
    case 3:
    case 14:
      return { leaf: false, size: 0.09, wind: [0.05, -0.006, 0.02], colors: ['#fff3c4', '#fcd34d'] };
    default:
      return { leaf: false, size: 0.11, wind: [0.006, 0.014, 0.006], colors: [accentColor, tileColor] };
  }
}

const PARTICLES = 90;

/** Leaves, petals, snow, embers or bubbles: one draw call, animated in the vertex shader. */
export const BiomeParticles = memo(function BiomeParticles({ level }: { level: World3DLevel }) {
  const calm = useCalm();
  const weather = useMemo(() => weatherFor(level), [level]);
  const geometry = useDisposable(() => {
    const plane = new THREE.PlaneGeometry(1, 1);
    const random = seeded(level.worldNumber);
    const seeds = Float32Array.from({ length: PARTICLES * 4 }, () => random(10000) / 10000);
    plane.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    return plane;
  }, [level.worldNumber]);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      size: { value: weather.size },
      wind: { value: new THREE.Vector3(...weather.wind) },
      room: { value: new THREE.Vector3(14, 7, 14) },
      inkA: { value: new THREE.Color(weather.colors[0]) },
      inkB: { value: new THREE.Color(weather.colors[1]) },
    }),
    [weather]
  );
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? 0.1 : 1);
  });
  return (
    <instancedMesh args={[geometry, undefined, PARTICLES]} frustumCulled={false}>
      <LiveShader
        key={String(weather.leaf)}
        uniforms={uniforms}
        vertexShader={PARTICLE_VERTEX}
        fragmentShader={PARTICLE_FRAGMENT}
        defines={weather.leaf ? { LEAF: 1 } : {}}
        transparent
        depthWrite={false}
      />
    </instancedMesh>
  );
});

const CLOUD_CENTERS = [
  [-5.5, -1.4, -4.2, 1],
  [5.8, -1.9, -3.5, 1.15],
  [-4.8, -2.2, 4.5, 0.9],
  [4.6, -1.2, 5.2, 1.05],
];
const CLOUD_PUFFS = [
  [0, 0, 0, 0.55],
  [-0.45, -0.08, 0.1, 0.38],
  [0.45, -0.06, -0.08, 0.4],
];

export const DriftingClouds = memo(function DriftingClouds({ color }: { color: string }) {
  const calm = useCalm();
  const group = useRef<THREE.Group>(null);
  const puffs = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    placeInstances(
      puffs.current,
      CLOUD_CENTERS.flatMap(([x, y, z, s]) =>
        CLOUD_PUFFS.map(([dx, dy, dz, r]) => ({ x: x + dx * s, y: y + dy * s, z: z + dz * s, scale: r * s }))
      )
    );
  }, []);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = calm ? 0 : clock.elapsedTime * 0.02;
  });
  return (
    <group ref={group}>
      <instancedMesh ref={puffs} args={[undefined, undefined, CLOUD_CENTERS.length * CLOUD_PUFFS.length]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshLambertMaterial color={color} emissive={color} emissiveIntensity={0.18} />
      </instancedMesh>
    </group>
  );
});

function footprintShape() {
  return mergeParts([
    { shape: new THREE.CircleGeometry(0.052, 20).rotateX(-Math.PI / 2), color: '#ffffff' },
    { shape: new THREE.RingGeometry(0.115, 0.14, 32).rotateX(-Math.PI / 2), color: '#7ddcff' },
  ]);
}

/** A mark on every visited tile, in one draw call. */
export const Trail = memo(function Trail({ sig, offset, capacity }: { sig: string; offset: number; capacity: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useDisposable(footprintShape, []);
  useLayoutEffect(() => {
    const spots = sig.split('|').filter(Boolean).slice(0, capacity).map((key) => {
      const [x, z] = key.split(',').map(Number);
      return { x: x - offset, y: 0.241, z: z - offset };
    });
    placeInstances(ref.current, spots);
  }, [sig, offset, capacity]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, capacity]} visible={sig !== ''} renderOrder={2}>
      <meshBasicMaterial vertexColors transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
});

/** Marks the tile that ended the run: a red frame and a curtain of light. It may lie one step outside the island. */
export function FaultMarker({ x, z }: { x: number; z: number }) {
  const calm = useCalm();
  const frame = useRef<THREE.Mesh>(null);
  const brackets = useDisposable(() => bracketShape(0.5, 0.3, 0.065), []);
  // Open at the top and bottom, so the tile and whatever stands on it stay visible.
  const curtain = useDisposable(() => new THREE.CylinderGeometry(0.66, 0.66, 0.85, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.425, 0), []);
  const uniforms = useMemo(() => ({ time: { value: 0 }, power: { value: 0.7 }, density: { value: 0.7 }, ink: { value: new THREE.Color('#ff3b52') } }), []);
  useFrame(({ clock }) => {
    const beat = calm ? 0.6 : 0.5 + 0.5 * Math.sin(clock.elapsedTime * 5);
    uniforms.time.value = calm ? 0 : clock.elapsedTime * 0.5;
    uniforms.power.value = 0.75 + 0.35 * beat;
    if (frame.current) frame.current.scale.setScalar(1 + 0.05 * beat);
  });
  return (
    <group position={[x, 0.25, z]}>
      <mesh geometry={curtain}>
        <LiveShader uniforms={uniforms} vertexShader={HOLO_VERTEX} fragmentShader={HOLO_FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={frame} geometry={brackets} renderOrder={3}>
        <meshBasicMaterial color="#ff4a5f" toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

export interface TileSpot {
  x: number;
  z: number;
}

/**
 * Reports the tile under a mouse, or the tile that was tapped. The boxes are never drawn,
 * so they cost nothing per frame.
 */
export const TilePicker = memo(function TilePicker({ level, onPick }: {
  level: World3DLevel;
  onPick: (spot: TileSpot | null) => void;
}) {
  const size = level.gridSize;
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const offset = (size - 1) / 2;
    placeInstances(
      ref.current,
      level.tiles.flatMap((row, z) =>
        row.map((kind, x) => {
          const height = kind === 'wall' || kind === 'goal' ? 1.1 : 0.3;
          return { x: x - offset, y: kind === 'void' ? -0.2 : 0.2 + height / 2 - 0.3, z: z - offset, scale: [1, height, 1] as [number, number, number] };
        })
      )
    );
  }, [level, size]);
  const spotOf = (e: ThreeEvent<MouseEvent>): TileSpot | null =>
    e.instanceId === undefined ? null : { x: e.instanceId % size, z: Math.floor(e.instanceId / size) };
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, size * size]}
      visible={false}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && e.buttons === 0) onPick(spotOf(e));
      }}
      onPointerOut={(e) => {
        if (e.pointerType === 'mouse') onPick(null);
      }}
      onClick={(e) => {
        // A drag that orbits the camera also ends in a click.
        if (e.delta < 6) onPick(spotOf(e));
      }}
      onPointerMissed={() => onPick(null)}
    >
      <boxGeometry />
      <meshBasicMaterial />
    </instancedMesh>
  );
});

export function HoverFrame({ x, z, low }: { x: number; z: number; low: boolean }) {
  const geometry = useDisposable(() => bracketShape(0.485, 0.2, 0.038), []);
  return (
    <mesh geometry={geometry} position={[x, low ? 0.1 : 0.215, z]} renderOrder={3}>
      <meshBasicMaterial color="#ffffff" toneMapped={false} transparent depthWrite={false} />
    </mesh>
  );
}
