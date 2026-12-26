'use client';

import React, { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { seeded } from '@/data/seed';
import type { World3DLevel } from '@/data/world3dLevels';
import { placeInstances, useDisposable } from './kit';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './shaders';
import { useCalm } from './useCalm';

/** Matches the soft daylight of the hemisphere light without washing out the biome colours. */
const REFLECTION_STRENGTH = 0.3;

/** Reflections built in memory from three's RoomEnvironment: no .hdr file, so they work offline. */
export function Reflections() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    let target: THREE.WebGLRenderTarget | null = null;
    const build = () => {
      target?.dispose();
      const generator = new THREE.PMREMGenerator(gl);
      const room = new RoomEnvironment();
      target = generator.fromScene(room, 0.04);
      room.dispose();
      generator.dispose();
      scene.environment = target.texture;
      scene.environmentIntensity = REFLECTION_STRENGTH;
    };
    build();
    // A restored context comes back with empty render targets.
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextrestored', build);
    return () => {
      canvas.removeEventListener('webglcontextrestored', build);
      scene.environment = null;
      target?.dispose();
    };
  }, [gl, scene]);
  return null;
}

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

const PARTICLES = 110;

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
      <shaderMaterial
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

/** Footprints on every visited tile, in one draw call. */
export const Trail = memo(function Trail({ sig, offset, capacity }: { sig: string; offset: number; capacity: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useDisposable(() => new THREE.RingGeometry(0.14, 0.22, 20).rotateX(-Math.PI / 2), []);
  useLayoutEffect(() => {
    const spots = sig.split('|').filter(Boolean).slice(0, capacity).map((key) => {
      const [x, z] = key.split(',').map(Number);
      return { x: x - offset, y: 0.24, z: z - offset };
    });
    placeInstances(ref.current, spots);
  }, [sig, offset, capacity]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, capacity]} visible={sig !== ''}>
      <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} depthWrite={false} />
    </instancedMesh>
  );
});

const WAVE_SECONDS = 0.65;

/** A ring that spreads from a gem at the moment it is picked up. */
export function Shockwave({ collectedSig, offset, color }: { collectedSig: string; offset: number; color: string }) {
  const calm = useCalm();
  const ref = useRef<THREE.Mesh>(null);
  const paint = useRef<THREE.MeshBasicMaterial>(null);
  const age = useRef(WAVE_SECONDS);
  const seen = useRef(collectedSig);
  useEffect(() => {
    const before = seen.current.split('|');
    const fresh = collectedSig.split('|').filter((key) => key && !before.includes(key)).at(-1);
    seen.current = collectedSig;
    if (!fresh || !ref.current) return;
    const [x, z] = fresh.split(',').map(Number);
    ref.current.position.set(x - offset, 0.32, z - offset);
    age.current = 0;
  }, [collectedSig, offset]);
  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh || !paint.current) return;
    const running = age.current < WAVE_SECONDS;
    mesh.visible = running;
    if (!running) return;
    // A slow frame, such as the first use of this material, must not skip the whole effect.
    age.current += Math.min(delta, 0.05);
    const t = Math.min(1, age.current / WAVE_SECONDS);
    mesh.scale.setScalar(calm ? 1 : 0.4 + 2.4 * (1 - (1 - t) ** 3));
    paint.current.opacity = 0.95 * (1 - t);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.42, 0.54, 48]} />
      <meshBasicMaterial ref={paint} color={color} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Pulses the tile that ended the run. It may lie one step outside the island. */
export function FaultMarker({ x, z }: { x: number; z: number }) {
  const calm = useCalm();
  const column = useRef<THREE.MeshBasicMaterial>(null);
  const frame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const beat = calm ? 0.6 : 0.5 + 0.5 * Math.sin(clock.elapsedTime * 6);
    if (column.current) column.current.opacity = 0.14 + 0.24 * beat;
    if (frame.current) frame.current.scale.setScalar(1 + 0.08 * beat);
  });
  return (
    <group position={[x, 0.25, z]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.98, 0.95, 0.98]} />
        <meshBasicMaterial ref={column} color="#ff4d5e" transparent depthWrite={false} />
      </mesh>
      <TileFrame innerRef={frame} color="#ff5c6c" />
    </group>
  );
}

function TileFrame({ color, innerRef }: { color: string; innerRef?: React.Ref<THREE.Mesh> }) {
  const geometry = useDisposable(() => new THREE.RingGeometry(0.63, 0.71, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), []);
  return (
    <mesh ref={innerRef} geometry={geometry}>
      <meshBasicMaterial color={color} transparent opacity={0.95} depthWrite={false} />
    </mesh>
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
  return (
    <group position={[x, low ? 0.05 : 0.225, z]}>
      <TileFrame color="#ffffff" />
    </group>
  );
}
