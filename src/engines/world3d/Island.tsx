'use client';

import React, { memo, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';
import { LAVA_WORLDS, noise } from './biome';
import { CALM_RATE, cellsOf, useDisposable } from './kit';
import { sculptIsland } from './islandShape';
import { LiveShader } from './LiveShader';
import { FALL_FRAGMENT, FALL_VERTEX, LIQUID_FRAGMENT, LIQUID_VERTEX, MOTE_FRAGMENT, MOTE_VERTEX } from './shaders';
import { useCalm } from './useCalm';

/** Caps, collar, hull, basins and pits: one lit mesh and one glowing mesh for the whole level. */
export const Island = memo(function Island({ level }: { level: World3DLevel }) {
  const shape = useMemo(() => sculptIsland(level), [level]);
  useEffect(() => () => { shape.solid.dispose(); shape.glow.dispose(); }, [shape]);
  return (
    <>
      <mesh geometry={shape.solid} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      {shape.glow.getAttribute('position').count > 0 && (
        <mesh geometry={shape.glow}>
          <meshBasicMaterial vertexColors />
        </mesh>
      )}
    </>
  );
});

const WATER_LEVEL = -0.035;
/** Rows of a waterfall, from the lip down. */
const FALL_ROWS = 7;

/** A sheet that rolls over every open edge of the liquid and fades out below. */
function fallShape(level: World3DLevel): THREE.BufferGeometry {
  const offset = (level.gridSize - 1) / 2;
  const position: number[] = [], flow: number[] = [], index: number[] = [];
  for (const { x, z } of cellsOf(level, 'water'))
    for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      if ((level.tiles[z + nz]?.[x + nx] ?? 'void') !== 'void') continue;
      const first = position.length / 3;
      for (let r = 0; r < FALL_ROWS; r++)
        for (const side of [-0.5, 0, 0.5]) {
          const t = r / (FALL_ROWS - 1);
          const out = 0.5 + 0.1 * Math.sqrt(t);
          position.push(x - offset + nx * out - nz * side, WATER_LEVEL - 1.25 * t ** 1.5, z - offset + nz * out + nx * side);
          flow.push(side + (x + z) * 1.7, t);
        }
      for (let r = 0; r < FALL_ROWS - 1; r++)
        for (let k = 0; k < 2; k++) {
          const a = first + r * 3 + k;
          index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Every liquid tile in two draw calls: a surface that foams along its channel, and the falls at open edges. */
export function LiquidField({ level }: { level: World3DLevel }) {
  const calm = useCalm();
  const lava = LAVA_WORLDS.includes(level.worldNumber);
  const surface = useDisposable(() => {
    const offset = (level.gridSize - 1) / 2;
    const cells = cellsOf(level, 'water');
    const plane = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    const bank = (x: number, z: number) => (['water', 'void'].includes(level.tiles[z]?.[x] ?? 'void') ? 0 : 1);
    geometry.setAttribute('shore', new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap(({ x, z }) => [bank(x + 1, z), bank(x - 1, z), bank(x, z + 1), bank(x, z - 1)])), 4));
    geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap(({ x, z }) => [x - offset, WATER_LEVEL, z - offset])), 3));
    geometry.instanceCount = cells.length;
    return geometry;
  }, [level]);
  const falls = useDisposable(() => fallShape(level), [level]);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      swell: { value: 0.03 },
      deep: { value: new THREE.Color(lava ? '#7a1406' : '#0a5da0') },
      bright: { value: new THREE.Color(lava ? '#ffb52e' : '#6fe0ff') },
    }),
    [lava]
  );
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1) * (lava ? 0.55 : 1);
    uniforms.swell.value = calm ? 0.006 : 0.03;
  });
  if (!surface.instanceCount) return null;
  const defines = lava ? { LAVA: 1 } : {};
  return (
    <>
      <mesh geometry={surface} frustumCulled={false}>
        <LiveShader key={String(lava)} uniforms={uniforms} vertexShader={LIQUID_VERTEX} fragmentShader={LIQUID_FRAGMENT} defines={defines} />
      </mesh>
      {falls.getAttribute('position').count > 0 && (
        <mesh geometry={falls}>
          <LiveShader key={String(lava)} uniforms={uniforms} vertexShader={FALL_VERTEX} fragmentShader={FALL_FRAGMENT} defines={defines} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  );
}

const MOTES_PER_GAP = 7;

/** Slow sparks climbing out of the gaps: a quiet "do not step here". */
export function GapMotes({ level }: { level: World3DLevel }) {
  const calm = useCalm();
  const geometry = useDisposable(() => {
    const offset = (level.gridSize - 1) / 2;
    const seeds = cellsOf(level, 'gap').flatMap(({ x, z }) =>
      Array.from({ length: MOTES_PER_GAP }, (_, i) => [
        x - offset + (noise(x + i, z, 21) - 0.5) * 0.62, z - offset + (noise(x, z + i, 22) - 0.5) * 0.62, i / MOTES_PER_GAP + noise(x, z, 23), noise(x + i, z - i, 24),
      ]).flat()
    );
    const plane = new THREE.PlaneGeometry(1, 1);
    const instanced = new THREE.InstancedBufferGeometry();
    instanced.index = plane.index;
    instanced.setAttribute('position', plane.getAttribute('position'));
    instanced.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    instanced.instanceCount = seeds.length / 4;
    return instanced;
  }, [level]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, ink: { value: new THREE.Color('#ffb547') } }), []);
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
  });
  if (!geometry.instanceCount) return null;
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <LiveShader uniforms={uniforms} vertexShader={MOTE_VERTEX} fragmentShader={MOTE_FRAGMENT} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}
