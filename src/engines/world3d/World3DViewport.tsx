'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { Direction, World3DLevel } from '@/data/world3dLevels';
import { HeroCharacter } from './HeroCharacter';
import { Landscape } from './QuestArt';
import { SpinningGem, TilePieces } from './QuestPieces';
import {
  BiomeParticles,
  DriftingClouds,
  FaultMarker,
  HoverFrame,
  TilePicker,
  Trail,
  type TileSpot,
} from './QuestEffects';
import { ActionEffects } from './ActionEffects';
import { StudioEnvironment } from '@/engines/blender/StudioEnvironment';
import { placeInstances } from './kit';
import { describeTile, isGateLocked } from './questInfo';
import { useCalm } from './useCalm';

// The Blueprint course stage builds its scene from these three.
export { HeroCharacter } from './HeroCharacter';
export { GoalBeacon, SpinningGem } from './QuestPieces';

export type AtmosphereMood = 'sunny' | 'sunset' | 'mystic' | 'neon';
export type CameraMode = 'iso' | 'follow' | 'top';

interface World3DViewportProps {
  level: World3DLevel;
  heroX: number;
  heroZ: number;
  heroDir: Direction;
  jumping: boolean;
  bridgeActive?: boolean;
  won?: boolean;
  /** Collected gems as "x,z" keys joined by "|". Strings keep this component's memo cheap. */
  collectedSig: string;
  /** Visited tiles, in the same form. */
  trailSig?: string;
  /** The tile that ended the run, as "x,z". */
  faultSig?: string;
  fast?: boolean;
  bump?: boolean;
  scanning?: boolean;
  cameraMode?: CameraMode;
  heroSkin?: string;
  atmosphereMood?: AtmosphereMood;
}

const Hero = memo(HeroCharacter);
/** Worlds that look right against a dark sky even in daylight. */
const DUSK_WORLDS = [5, 8, 10, 11, 12, 16, 17, 19, 20];

const MOODS: Record<Exclude<AtmosphereMood, 'sunny'>, { sky: string; cloud: string; sun: string }> = {
  sunset: { sky: 'linear-gradient(180deg, #1e1b4b 0%, #701a75 45%, #fb7185 82%, #fdba74 100%)', cloud: '#fda4af', sun: '#fdba74' },
  neon: { sky: 'linear-gradient(180deg, #050510 0%, #170b2e 60%, #4c1d95 100%)', cloud: '#22d3ee', sun: '#38bdf8' },
  mystic: { sky: 'linear-gradient(180deg, #090d1f 0%, #1e1b4b 55%, #312e81 100%)', cloud: '#c4b5fd', sun: '#e0f2fe' },
};

function moodFor(mood: AtmosphereMood, level: World3DLevel) {
  if (mood !== 'sunny') return MOODS[mood];
  return {
    sky: DUSK_WORLDS.includes(level.worldNumber)
      ? `radial-gradient(ellipse at 35% 5%, ${level.world.sideColor}, ${level.world.skyBg} 74%)`
      : 'radial-gradient(ellipse at 26% 12%, #fff5cf 0%, transparent 34%),linear-gradient(165deg,#80d8ec,#528dc7 56%,#244786)',
    cloud: '#ffffff',
    sun: '#fffbeb',
  };
}

const CliffShelf = memo(function CliffShelf({ level }: { level: World3DLevel }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const blocks = useMemo(() => {
    const offset = (level.gridSize - 1) / 2;
    return level.tiles.flatMap((row, z) =>
      row.flatMap((tile, x) => {
        if (['gap', 'void', 'water', 'bridge'].includes(tile)) return [];
        const depth = 0.42 + ((x * 13 + z * 7) % 5) * 0.12;
        const block = (y: number, height: number, width: number) =>
          ({ x: x - offset, y, z: z - offset, scale: [width, height, width] as [number, number, number] });
        return [block(-0.7, 0.42, 0.93), block(-0.9 - depth / 2, depth, 0.65)];
      })
    );
  }, [level]);
  const color = useMemo(() => new THREE.Color(level.world.sideColor).multiplyScalar(0.64), [level]);
  React.useLayoutEffect(() => placeInstances(ref.current, blocks), [blocks]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, blocks.length]}>
      <boxGeometry />
      <meshLambertMaterial color={color} />
    </instancedMesh>
  );
});

function CameraController({ cameraMode, camDist, heroX, heroZ, offset }: {
  cameraMode: CameraMode;
  camDist: number;
  heroX: number;
  heroZ: number;
  offset: number;
}) {
  const camera = useThree((s) => s.camera);
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());

  // Leaving Follow or Top returns to the opening view, which orbiting then starts from.
  useEffect(() => {
    if (cameraMode !== 'iso') return;
    camera.position.set(camDist * 0.95, camDist * 0.9, camDist * 1.05);
    camera.lookAt(0, 0, 0);
  }, [camera, cameraMode, camDist]);

  useFrame((_, delta) => {
    if (cameraMode === 'iso') return;
    if (cameraMode === 'top') {
      desiredPos.current.set(0, camDist * 1.48, 0.05);
      desiredLook.current.set(0, 0, 0);
    } else {
      const wx = heroX - offset;
      const wz = heroZ - offset;
      desiredPos.current.set(wx + 2.8, 3.6, wz + 3.2);
      desiredLook.current.set(wx, 0.35, wz);
    }
    camera.position.lerp(desiredPos.current, Math.min(1, delta * 5.5));
    camera.lookAt(desiredLook.current);
  });

  return (
    <OrbitControls
      enabled={cameraMode === 'iso'}
      enablePan={false}
      minDistance={4}
      maxDistance={Math.max(22, camDist * 2.4)}
      maxPolarAngle={Math.PI / 2.25}
    />
  );
}

export const World3DViewport = memo(function World3DViewport({
  fast = false,
  bump,
  level,
  heroX,
  heroZ,
  heroDir,
  jumping,
  bridgeActive = false,
  won = false,
  collectedSig,
  trailSig = '',
  faultSig = '',
  scanning = false,
  cameraMode = 'iso',
  heroSkin = '🦉',
  atmosphereMood = 'sunny',
}: World3DViewportProps) {
  const calm = useCalm();
  const offset = (level.gridSize - 1) / 2;
  const collected = useMemo(() => new Set(collectedSig.split('|').filter(Boolean)), [collectedSig]);
  const visited = useMemo(() => new Set(trailSig.split('|').filter(Boolean)), [trailSig]);
  const pressedSig = useMemo(
    () => [...visited].filter((key) => { const [x, z] = key.split(',').map(Number); return level.tiles[z]?.[x] === 'switch'; }).join('|'),
    [visited, level]
  );
  const locked = !won && isGateLocked(level, collected.size, bridgeActive);
  const camDist = level.gridSize * 1.15;
  const sunny = atmosphereMood === 'sunny';
  const mood = moodFor(atmosphereMood, level);
  const fault = faultSig ? faultSig.split(',').map(Number) : null;

  const [spot, setSpot] = useState<TileSpot | null>(null);
  const pick = useCallback(
    (next: TileSpot | null) => setSpot((old) => (old?.x === next?.x && old?.z === next?.z ? old : next)),
    []
  );
  const note = spot && describeTile(level, spot.x, spot.z, { bridgeActive, collected, visited });

  return (
    <div className="w-full h-full relative" style={{ background: mood.sky }}>
      <Canvas
        camera={{ position: [camDist * 0.95, camDist * 0.9, camDist * 1.05], fov: 42 }}
        shadows="soft"
        dpr={[1, 1.6]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <fog attach="fog" args={[sunny ? '#aedfee' : level.world.skyBg, camDist * 2.3, camDist * 4.7]} />
        {/* Matches the soft daylight of the hemisphere light without washing out the biome colours. */}
        <StudioEnvironment intensity={0.3} />
        <directionalLight position={[-4, 3, -6]} color={level.world.accentColor} intensity={1.35} />
        <hemisphereLight args={[sunny ? '#e0f2fe' : '#c4b5fd', sunny ? '#86efac' : '#1e293b', sunny ? 1.15 : 0.85]} />
        <directionalLight
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
          shadow-normalBias={0.019}
          shadow-bias={-0.00035}
          position={[6, 12, 4]}
          intensity={sunny ? 1.5 : 1.3}
          color={mood.sun}
        />
        <pointLight
          position={[-7, 7, -7]}
          intensity={0.75}
          color={atmosphereMood === 'neon' ? '#ec4899' : level.world.accentColor}
        />

        <Landscape level={level} />
        <CliffShelf level={level} />
        <TilePieces level={level} bridgeActive={bridgeActive} pressedSig={pressedSig} locked={locked} />
        {level.gems
          .filter((g) => !collected.has(`${g.x},${g.z}`))
          .map((g) => <SpinningGem key={`${g.x},${g.z}`} x={g.x} z={g.z} offset={offset} color={level.world.accentColor} />)}

        <BiomeParticles level={level} />
        <DriftingClouds color={mood.cloud} />
        {!sunny && <Stars radius={36} depth={20} count={450} factor={2.4} fade speed={calm ? 0 : 0.6} />}

        <Trail sig={trailSig} offset={offset} capacity={level.gridSize ** 2} />
        <ActionEffects
          key={`effects-${level.levelNumber}`}
          level={level}
          heroX={heroX}
          heroZ={heroZ}
          jumping={jumping}
          bridgeActive={bridgeActive}
          collectedSig={collectedSig}
          heroSkin={heroSkin}
          fast={fast}
        />
        {fault && <FaultMarker x={fault[0] - offset} z={fault[1] - offset} />}
        <TilePicker level={level} onPick={pick} />
        {spot && note && (
          <HoverFrame x={spot.x - offset} z={spot.z - offset} low={['water', 'gap', 'void'].includes(level.tiles[spot.z][spot.x])} />
        )}

        <Hero
          key={level.levelNumber}
          fast={fast}
          bump={bump}
          targetX={heroX}
          targetZ={heroZ}
          dir={heroDir}
          jumping={jumping}
          won={won}
          scanning={scanning}
          offset={offset}
          heroSkin={heroSkin}
        />
        <CameraController cameraMode={cameraMode} camDist={camDist} heroX={heroX} heroZ={heroZ} offset={offset} />
      </Canvas>
      {spot && note && (
        <div
          data-tile-note
          className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-xl border border-white/15 bg-slate-950/90 px-3 py-2 text-xs text-slate-200 shadow-xl pointer-events-none"
        >
          <strong className="text-white">{note.title}</strong>
          <span className="ml-2 font-mono text-slate-300">{spot.x}, {spot.z}</span>
          <div>{note.hint}</div>
        </div>
      )}
    </div>
  );
});
