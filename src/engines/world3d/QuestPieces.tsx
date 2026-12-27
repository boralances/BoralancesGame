'use client';

import React, { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';
import { gemColor } from './biome';
import { GapMotes, LiquidField } from './Island';
import { cellsOf, mergeParts, useDisposable, type Cell, type Part } from './kit';
import { LiveShader } from './LiveShader';
import { GoalBeacon } from './QuestGate';
import { Bridges, CircuitWires, SwitchPad, WarpPad } from './QuestMechanics';
import { ObstacleField, PYLON_WORLDS, PylonBeacons } from './QuestObstacles';
import { HALO_FRAGMENT, HALO_VERTEX } from './shaders';
import { useCalm } from './useCalm';

export { GoalBeacon } from './QuestGate';

/** A brilliant cut: flat table, sloped crown and deep pavilion, with every ring of facets a shade apart. */
function gemBody() {
  return mergeParts([
    { shape: new THREE.CylinderGeometry(0.105, 0.17, 0.062, 8), color: '#ffffff', at: [0, 0.052, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.17, 0.198, 0.05, 8), color: '#cfd9ee', at: [0, -0.004, 0], turn: [0, Math.PI / 8, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.198, 0.1, 0.12, 8), color: '#a5b3d6', at: [0, -0.089, 0], turn: [0, Math.PI / 8, 0], faceted: true },
    { shape: new THREE.CylinderGeometry(0.1, 0, 0.105, 8), color: '#8593bd', at: [0, -0.2, 0], turn: [0, Math.PI / 8, 0], faceted: true },
  ]);
}

function gemShine() {
  return mergeParts([
    { shape: new THREE.TorusGeometry(0.262, 0.0075, 5, 48), color: '#fff6cf', turn: [Math.PI / 2 + 0.32, 0, 0] },
    ...[0, 1, 2].map((i): Part => {
      const spot = new THREE.Vector3(Math.cos(i * 2.094) * 0.262, Math.sin(i * 2.094) * 0.262, 0).applyEuler(new THREE.Euler(Math.PI / 2 + 0.32, 0, 0));
      return { shape: new THREE.OctahedronGeometry(i ? 0.022 : 0.034), color: '#fff6cf', at: [spot.x, spot.y, spot.z] };
    }),
  ]);
}

export function SpinningGem({ x, z, offset, color }: { x: number; z: number; offset: number; color: string }) {
  const ref = useRef<THREE.Group>(null);
  const calm = useCalm();
  const body = useDisposable(gemBody, []);
  const shine = useDisposable(gemShine, []);
  const halo = useMemo(() => ({ ink: { value: new THREE.Color(color) }, lift: { value: 0 } }), [color]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    const wave = calm ? 0 : Math.sin(t * 2.6 + x + z);
    ref.current.rotation.y = t * (calm ? 0.3 : 1.7);
    ref.current.position.y = 0.72 + wave * 0.075;
    halo.lift.value = wave;
  });
  return (
    <group position={[x - offset, 0, z - offset]}>
      <group ref={ref} position={[0, 0.72, 0]}>
        <mesh geometry={body} castShadow>
          <meshStandardMaterial vertexColors color={color} emissive={color} emissiveIntensity={0.28} roughness={0.22} />
        </mesh>
        <mesh geometry={shine}>
          <meshBasicMaterial vertexColors />
        </mesh>
      </group>
      <mesh position={[0, 0.243, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[0.78, 0.78]} />
        <LiveShader uniforms={halo} vertexShader={HALO_VERTEX} fragmentShader={HALO_FRAGMENT} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Everything that stands on the tiles. `pressedSig` lists switches already stepped on. */
export const TilePieces = memo(function TilePieces({ level, bridgeActive, pressedSig, locked, collected }: {
  level: World3DLevel;
  bridgeActive: boolean;
  pressedSig: string;
  locked: boolean;
  /** How many of the level's gems are in hand. */
  collected: number;
}) {
  const offset = (level.gridSize - 1) / 2;
  const pressed = pressedSig.split('|');
  const switches = cellsOf(level, 'switch').map((c) => ({ ...c, down: bridgeActive || pressed.includes(`${c.x},${c.z}`) }));
  const at = ({ x, z }: Cell, y: number): [number, number, number] => [x - offset, y, z - offset];
  return (
    <>
      <LiquidField level={level} />
      <GapMotes level={level} />
      <ObstacleField level={level} />
      {PYLON_WORLDS.includes(level.worldNumber) && <PylonBeacons level={level} />}
      <Bridges level={level} active={bridgeActive} />
      <CircuitWires level={level} lit={switches.map((s) => (s.down ? '1' : '0')).join('')} />
      {switches.map((s) => <SwitchPad key={`${s.x},${s.z}`} position={at(s, 0.198)} pressed={s.down} />)}
      {cellsOf(level, 'portalA').map((c) => <WarpPad key={`${c.x},${c.z}`} position={at(c, 0.215)} color="#22d3ee" arrive={false} />)}
      {cellsOf(level, 'portalB').map((c) => <WarpPad key={`${c.x},${c.z}`} position={at(c, 0.215)} color="#e879f9" arrive />)}
      <GoalBeacon
        x={level.goal.x}
        z={level.goal.z}
        offset={offset}
        isBoss={level.isBoss}
        locked={locked}
        gems={level.gems.length}
        collected={collected}
        gemColor={gemColor(level)}
      />
    </>
  );
});
