'use client';

import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';
import { LAVA_WORLDS, blend, tint } from './biome';
import { CALM_RATE, cellsOf, mergeParts, placeInstances, useDisposable, type Part } from './kit';
import { useCalm } from './useCalm';

type Triple = [number, number, number];
type Look = { matte: Part[]; glow: Part[] };

const around = (count: number, radius: number, start = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = start + (i * Math.PI * 2) / count;
    return { a, x: Math.cos(a) * radius, z: Math.sin(a) * radius };
  });

function tree(leaves: [string, string, string], trunk: string): Look {
  return {
    matte: [
      { shape: new THREE.CylinderGeometry(0.085, 0.14, 0.5, 7), color: trunk, at: [0, 0.25, 0], faceted: true },
      ...around(5, 0.15).map(({ a, x, z }): Part => ({ shape: new THREE.ConeGeometry(0.05, 0.24, 5), color: tint(trunk, 0.8), at: [x, 0.045, z], turn: [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15] })),
      { shape: new THREE.DodecahedronGeometry(0.075), color: '#6b7688', at: [0.21, 0.04, 0.17], size: [1.2, 0.7, 1], faceted: true },
      // Three shelves of foliage: a wide skirt, a middle and a rounded crown.
      ...around(5, 0.2, 0.4).map(({ a, x, z }, i): Part => ({ shape: new THREE.DodecahedronGeometry(0.235), color: tint(leaves[0], i % 2 ? 1 : 0.88), at: [x, 0.55 + (i % 2) * 0.03, z], turn: [a, a * 2, 0], size: [1, 0.8, 1], faceted: true })),
      ...around(4, 0.125, 1).map(({ a, x, z }, i): Part => ({ shape: new THREE.DodecahedronGeometry(0.215), color: tint(leaves[1], i % 2 ? 1 : 0.92), at: [x, 0.79, z], turn: [a * 2, a, 0], size: [1, 0.85, 1], faceted: true })),
      { shape: new THREE.DodecahedronGeometry(0.2), color: leaves[2], at: [0.01, 1.0, 0], turn: [0.4, 0.3, 0], faceted: true },
    ],
    glow: [],
  };
}

function palm(): Look {
  const crown: Triple = [0.09, 0.9, 0];
  return {
    matte: [
      ...Array.from({ length: 5 }, (_, i): Part => ({ shape: new THREE.CylinderGeometry(0.062 - i * 0.004, 0.09 - i * 0.006, 0.2, 7), color: i % 2 ? '#8a5a2b' : '#74461d', at: [i * i * 0.0055, 0.09 + i * 0.18, 0], turn: [0, i, -0.05 * i], faceted: true })),
      ...around(7, 0.24).map(({ a, x, z }, i): Part => ({ shape: new THREE.ConeGeometry(0.105, 0.44, 4), color: i % 2 ? '#1f9a4a' : '#137a3a', at: [crown[0] + x, crown[1] + 0.03, crown[2] + z], turn: [0, -a, -1.86], size: [1, 1, 0.32], faceted: true })),
      ...around(4, 0.11, 0.7).map(({ a, x, z }): Part => ({ shape: new THREE.ConeGeometry(0.08, 0.3, 4), color: '#5fc75e', at: [crown[0] + x, crown[1] + 0.13, crown[2] + z], turn: [0, -a, -0.85], size: [1, 1, 0.35], faceted: true })),
      ...around(3, 0.075, 0.3).map(({ x, z }): Part => ({ shape: new THREE.IcosahedronGeometry(0.052), color: '#a86a2c', at: [crown[0] + x, crown[1] - 0.05, crown[2] + z], faceted: true })),
      ...around(6, 0.24, 0.2).map(({ a, x, z }, i): Part => ({ shape: new THREE.ConeGeometry(0.05, 0.24, 4), color: i % 2 ? '#2fae57' : '#1c8443', at: [x, 0.08, z], turn: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7], faceted: true })),
    ],
    glow: [],
  };
}

function crystals(wall: string, accent: string): Look {
  const rock = blend(wall, accent, 0.18);
  return {
    matte: [
      { shape: new THREE.DodecahedronGeometry(0.36), color: rock, at: [0, 0.03, 0], size: [1, 0.36, 1], faceted: true },
      { shape: new THREE.DodecahedronGeometry(0.15), color: tint(rock, 0.8), at: [0.27, 0.05, 0.16], size: [1, 0.7, 1], faceted: true },
      { shape: new THREE.DodecahedronGeometry(0.12), color: tint(rock, 1.2), at: [-0.26, 0.04, -0.18], size: [1, 0.7, 1], faceted: true },
    ],
    glow: ([[0, 0, 0, 0.17, 0.98, 0], [0.2, 0.1, 0.5, 0.115, 0.64, -0.34], [-0.19, 0.12, 1.1, 0.1, 0.56, 0.36], [0.05, -0.21, 0.8, 0.09, 0.46, 0.12]] as const).flatMap(([x, z, yaw, r, h, lean]): Part[] => {
      const at = (y: number): Triple => [x - Math.sin(lean) * y, y * Math.cos(lean) + 0.05, z];
      return [
        { shape: new THREE.CylinderGeometry(r, r * 0.72, h * 0.68, 6), color: accent, at: at(h * 0.34), turn: [0, yaw, lean], faceted: true },
        { shape: new THREE.ConeGeometry(r, h * 0.32, 6), color: blend(accent, '#ffffff', 0.62), at: at(h * 0.84), turn: [0, yaw, lean], faceted: true },
      ];
    }),
  };
}

function coral(wall: string, accent: string): Look {
  const branch = (x: number, z: number, h: number, r: number, lean: number, yaw: number, color: string): Part[] => {
    const tip = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(0, yaw, lean));
    const middle = new THREE.Vector3(0, h / 2, 0).applyEuler(new THREE.Euler(0, yaw, lean));
    return [
      { shape: new THREE.CylinderGeometry(r * 0.72, r, h, 7), color, at: [x + middle.x, middle.y, z + middle.z], turn: [0, yaw, lean], faceted: true },
      { shape: new THREE.IcosahedronGeometry(r * 0.95, 1), color: blend(color, '#ffffff', 0.4), at: [x + tip.x, tip.y, z + tip.z] },
    ];
  };
  const deep = tint(wall, 0.72);
  return {
    matte: [
      { shape: new THREE.DodecahedronGeometry(0.34), color: '#8f7f86', at: [0, 0.03, 0], size: [1, 0.34, 1], faceted: true },
      ...branch(0, 0, 0.78, 0.095, 0.05, 0, wall),
      ...around(3, 0.06, 0.5).flatMap(({ a, x, z }, i) => branch(x, z, 0.56 - i * 0.05, 0.075, 0.62, a, i % 2 ? wall : deep)),
      ...around(3, 0.2, 1.4).flatMap(({ a, x, z }) => branch(x, z, 0.3, 0.055, 0.5, a, deep)),
      ...around(3, 0.27, 0.1).map(({ x, z }): Part => ({ shape: new THREE.SphereGeometry(0.085, 10, 6), color: accent, at: [x, 0.06, z], size: [1, 0.65, 1] })),
    ],
    glow: [],
  };
}

/** A fluted column. Broken ones stop short, with a fallen drum beside them. */
function column(wall: string, accent: string, broken: boolean): Look {
  const stone = blend(wall, '#ffffff', 0.22), height = broken ? 0.42 : 0.62, middle = 0.14 + height / 2;
  const top: Part[] = broken
    ? [
        { shape: new THREE.CylinderGeometry(0.2, 0.21, 0.13, 10), color: stone, at: [0.03, 0.62, 0], turn: [0.1, 0.4, 0.24], faceted: true },
        { shape: new THREE.CylinderGeometry(0.13, 0.13, 0.22, 9), color: tint(stone, 0.82), at: [0.27, 0.12, 0.27], turn: [Math.PI / 2, 0, 0.7], faceted: true },
        { shape: new THREE.DodecahedronGeometry(0.075), color: tint(stone, 0.7), at: [-0.3, 0.05, 0.26], faceted: true },
      ]
    : [
        { shape: new THREE.CylinderGeometry(0.31, 0.22, 0.08, 16), color: stone, at: [0, 0.79, 0] },
        { shape: new THREE.BoxGeometry(0.62, 0.075, 0.62), color: tint(stone, 1.1), at: [0, 0.865, 0] },
      ];
  return {
    matte: [
      { shape: new THREE.BoxGeometry(0.72, 0.09, 0.72), color: tint(stone, 0.72), at: [0, 0.045, 0] },
      { shape: new THREE.BoxGeometry(0.6, 0.07, 0.6), color: stone, at: [0, 0.12, 0] },
      { shape: new THREE.CylinderGeometry(0.19, 0.22, height, 12), color: tint(stone, 0.7), at: [0, middle, 0] },
      // Rounded ribs around the shaft leave shadowed flutes between them.
      ...around(10, 0.2).map(({ x, z }): Part => ({ shape: new THREE.CylinderGeometry(0.038, 0.044, height, 6), color: stone, at: [x, middle, z] })),
      ...top,
    ],
    glow: [{ shape: new THREE.CylinderGeometry(0.258, 0.268, 0.05, 20), color: accent, at: [0, 0.18, 0] }, ...(broken ? [] : [{ shape: new THREE.OctahedronGeometry(0.13), color: accent, at: [0, 1.0, 0] as Triple, size: [1, 0.8, 1] as Triple, faceted: true }])],
  };
}

function pyramid(wall: string, accent: string): Look {
  const stone = blend(wall, '#f3d38a', 0.45);
  return {
    matte: [0, 1, 2, 3].map((i): Part => ({ shape: new THREE.CylinderGeometry(0.5 - i * 0.105, 0.54 - i * 0.105, 0.17, 4), color: tint(stone, i % 2 ? 0.84 : 1), at: [0, 0.085 + i * 0.165, 0], turn: [0, Math.PI / 4, 0], faceted: true })),
    glow: [{ shape: new THREE.ConeGeometry(0.15, 0.2, 4), color: accent, at: [0, 0.775, 0], turn: [0, Math.PI / 4, 0], faceted: true }],
  };
}

/** Hexagonal basalt pillars standing in a molten seam. */
function basalt(wall: string, warm: string): Look {
  const stone = blend(wall, warm, 0.4);
  const pillars = [{ x: 0, z: 0, h: 0.86 }, ...around(6, 0.243, 0.26).map(({ x, z }, i) => ({ x, z, h: [0.6, 0.38, 0.68, 0.3, 0.5, 0.22][i] }))];
  return {
    matte: pillars.flatMap(({ x, z, h }, i): Part[] => [
      { shape: new THREE.CylinderGeometry(0.125, 0.132, h, 6), color: tint(stone, 0.72 + (i % 3) * 0.12), at: [x, h / 2, z], turn: [0, 0.26, 0], faceted: true },
      { shape: new THREE.CylinderGeometry(0.1, 0.125, 0.035, 6), color: tint(stone, 1.4), at: [x, h + 0.0175, z], turn: [0, 0.26, 0], faceted: true },
    ]),
    glow: [
      { shape: new THREE.CylinderGeometry(0.375, 0.39, 0.022, 12), color: '#d9551a', at: [0, 0.011, 0] },
      ...around(6, 0.27, 0.785).map(({ x, z }, i): Part => ({ shape: new THREE.CylinderGeometry(0.02, 0.05, 0.16 + (i % 3) * 0.07, 5), color: i % 2 ? '#ffc34d' : '#ff7a1f', at: [x, 0.08, z] })),
    ],
  };
}

function spire(wall: string, accent: string): Look {
  const stone = blend(wall, '#f0a868', 0.35);
  return {
    matte: [
      { shape: new THREE.CylinderGeometry(0.42, 0.46, 0.1, 8), color: tint(stone, 0.7), at: [0, 0.05, 0], faceted: true },
      { shape: new THREE.CylinderGeometry(0.3, 0.36, 0.12, 8), color: stone, at: [0, 0.16, 0], faceted: true },
      { shape: new THREE.CylinderGeometry(0.1, 0.22, 0.66, 4), color: stone, at: [0, 0.54, 0], turn: [0, Math.PI / 4, 0], faceted: true },
    ],
    glow: [
      { shape: new THREE.TorusGeometry(0.2, 0.024, 6, 28), color: accent, at: [0, 0.98, 0], turn: [0, Math.PI / 4, 0] },
      { shape: new THREE.OctahedronGeometry(0.095), color: blend(accent, '#ffffff', 0.4), at: [0, 0.98, 0], faceted: true },
      ...around(4, 0.33, Math.PI / 4).map(({ x, z }): Part => ({ shape: new THREE.OctahedronGeometry(0.045), color: accent, at: [x, 0.13, z] })),
    ],
  };
}

function pylon(wall: string, accent: string): Look {
  const turn: Triple = [0, Math.PI / 8, 0], steel = blend(wall, '#7f93b8', 0.24);
  return {
    matte: [
      { shape: new THREE.CylinderGeometry(0.37, 0.42, 0.13, 8), color: '#36435e', at: [0, 0.065, 0], turn, faceted: true },
      { shape: new THREE.CylinderGeometry(0.31, 0.34, 0.2, 8), color: steel, at: [0, 0.23, 0], turn, faceted: true },
      { shape: new THREE.CylinderGeometry(0.22, 0.31, 0.14, 8), color: tint(steel, 1.25), at: [0, 0.455, 0], turn, faceted: true },
      ...around(4, 0.33).map(({ a, x, z }): Part => ({ shape: new THREE.BoxGeometry(0.07, 0.3, 0.11), color: '#4b5b7c', at: [x, 0.19, z], turn: [0, -a, 0.12] })),
    ],
    glow: [
      { shape: new THREE.CylinderGeometry(0.305, 0.31, 0.055, 8), color: accent, at: [0, 0.357, 0], turn, faceted: true },
      { shape: new THREE.BoxGeometry(0.18, 0.035, 0.18), color: accent, at: [0, 0.54, 0], turn: [0, Math.PI / 4, 0] },
    ],
  };
}

function obstacleParts({ worldNumber, world: { wallColor, accentColor } }: World3DLevel): Look {
  switch (worldNumber) {
    case 1: return tree(['#1a7f4b', '#2fa354', '#74cc60'], '#8a5230');
    case 7: return tree(['#d9508f', '#f284b5', '#ffc4db'], '#6d3b3f');
    case 13: return palm();
    case 2: return coral(wallColor, accentColor);
    case 3: return column(wallColor, accentColor, true);
    case 9: return column('#8c9cb8', accentColor, false);
    case 15: return column(wallColor, accentColor, false);
    case 14: return pyramid(wallColor, accentColor);
    case 6: return basalt(wallColor, '#8a5a50');
    case 10: return basalt(wallColor, '#6d7890');
    case 18: return spire(wallColor, accentColor);
    case 5: case 12: case 16: case 20: return pylon(wallColor, accentColor);
    default: return crystals(wallColor, accentColor);
  }
}

/** Worlds whose obstacle is a leafy tree, wide enough to hide the hero. */
const TREE_WORLDS = [1, 7];

/** True for a cell between the default camera and a tile the hero can stand on. */
function hidesHero({ tiles }: World3DLevel, x: number, z: number): boolean {
  return [tiles[z - 1]?.[x], tiles[z][x - 1], tiles[z - 1]?.[x - 1]].some((kind) => kind && !['wall', 'water', 'gap', 'void'].includes(kind));
}

export function ObstacleField({ level }: { level: World3DLevel }) {
  const offset = (level.gridSize - 1) / 2;
  const cells = useMemo(() => cellsOf(level, 'wall'), [level]);
  const matte = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.InstancedMesh>(null);
  const look = useMemo(() => obstacleParts(level), [level]);
  const matteShape = useDisposable(() => mergeParts(look.matte), [look]);
  const glows = look.glow.length > 0;
  const glowShape = useDisposable(() => (glows ? mergeParts(look.glow) : new THREE.BufferGeometry()), [look, glows]);
  useLayoutEffect(() => {
    // Quarter turns and a little height variety keep a row of obstacles from looking stamped.
    const trees = TREE_WORLDS.includes(level.worldNumber);
    const spots = cells.map(({ x, z }) => {
      const size = 0.94 + ((x * 7 + z * 11) % 5) * 0.03;
      return {
        x: x - offset,
        y: 0.195,
        z: z - offset,
        yaw: (((x * 5 + z * 3) % 4) * Math.PI) / 2,
        scale: trees && hidesHero(level, x, z) ? ([size * 0.8, size * 0.56, size * 0.8] as Triple) : size,
      };
    });
    placeInstances(matte.current, spots);
    placeInstances(glow.current, spots);
  }, [level, cells, offset, matteShape, glowShape]);
  if (!cells.length) return null;
  return (
    <>
      <instancedMesh ref={matte} args={[matteShape, undefined, cells.length]} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      {glows && (
        <instancedMesh ref={glow} args={[glowShape, undefined, cells.length]}>
          <meshStandardMaterial vertexColors emissive={LAVA_WORLDS.includes(level.worldNumber) ? '#ff8a2a' : level.world.accentColor} emissiveIntensity={0.42} roughness={0.25} />
        </instancedMesh>
      )}
    </>
  );
}

/** Worlds whose obstacle is the cyber pylon. */
export const PYLON_WORLDS = [5, 12, 16, 20];

function beaconShape() {
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), color: '#dbeafe', at: [0, 0.62, 0] },
    { shape: new THREE.OctahedronGeometry(0.07), color: '#ffffff', at: [0, 0.76, 0] },
    ...[0, 1, 2].map((i): Part => ({ shape: new THREE.BoxGeometry(0.16, 0.018, 0.05), color: '#ffffff', at: [Math.cos(i * 2.094) * 0.19, 0.76, Math.sin(i * 2.094) * 0.19], turn: [0, -i * 2.094, 0] })),
  ]);
}

/** Lights that turn on top of the pylons. */
export function PylonBeacons({ level }: { level: World3DLevel }) {
  const calm = useCalm();
  const offset = (level.gridSize - 1) / 2;
  const cells = useMemo(() => cellsOf(level, 'wall'), [level]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useDisposable(beaconShape, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    cells.forEach(({ x, z }, i) => {
      dummy.position.set(x - offset, 0.2, z - offset);
      dummy.rotation.y = clock.elapsedTime * (calm ? CALM_RATE : 1.4) + i;
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  if (!cells.length) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, cells.length]} frustumCulled={false}>
      <meshStandardMaterial vertexColors color={level.world.accentColor} emissive={level.world.accentColor} emissiveIntensity={0.9} />
    </instancedMesh>
  );
}

