'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { DIR_DELTAS, type Direction, type World3DLevel } from '@/data/world3dLevels';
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
import { DUSK_WORLDS, blend, gemColor } from './biome';
import { Island } from './Island';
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

const MOODS: Record<Exclude<AtmosphereMood, 'sunny'>, { sky: string; cloud: string; sun: string }> = {
  sunset: { sky: 'linear-gradient(180deg, #1e1b4b 0%, #701a75 45%, #fb7185 82%, #fdba74 100%)', cloud: '#fda4af', sun: '#fdba74' },
  neon: { sky: 'linear-gradient(180deg, #050510 0%, #170b2e 60%, #4c1d95 100%)', cloud: '#22d3ee', sun: '#38bdf8' },
  mystic: { sky: 'linear-gradient(180deg, #090d1f 0%, #1e1b4b 55%, #312e81 100%)', cloud: '#c4b5fd', sun: '#e0f2fe' },
};

function moodFor(mood: AtmosphereMood, level: World3DLevel) {
  if (mood !== 'sunny') return MOODS[mood];
  const dusk = DUSK_WORLDS.includes(level.worldNumber);
  return {
    sky: dusk
      ? `radial-gradient(ellipse at 35% 5%, ${level.world.sideColor}, ${level.world.skyBg} 74%)`
      : 'radial-gradient(ellipse at 26% 12%, #fff5cf 0%, transparent 34%),linear-gradient(165deg,#80d8ec,#528dc7 56%,#244786)',
    cloud: dusk ? blend(level.world.skyBg, level.world.accentColor, 0.1) : '#ffffff',
    sun: '#fffbeb',
  };
}

/** Clear space kept around the island inside the shadow map, for trees, gates and a jumping hero. */
const HEADROOM = 2.3;
const SUN_DIRECTION = new THREE.Vector3(6, 12, 4).normalize();

/** The sun. Its shadow camera is fitted to the island, so every texel of the map lands on something visible. */
function Sun({ gridSize, color, intensity }: { gridSize: number; color: string; intensity: number }) {
  const fit = useMemo(() => {
    const half = gridSize / 2 + 0.25;
    const position = SUN_DIRECTION.clone().multiplyScalar(gridSize + 6);
    const view = new THREE.Matrix4().lookAt(position, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(position).invert();
    const box = new THREE.Box3();
    for (const x of [-half, half]) for (const y of [-0.9, HEADROOM]) for (const z of [-half, half]) box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(view));
    const frustum: [number, number, number, number, number, number] = [box.min.x, box.max.x, box.max.y, box.min.y, -box.max.z - 0.5, -box.min.z + 0.5];
    return { position, frustum };
  }, [gridSize]);
  return (
    <directionalLight
      key={gridSize}
      castShadow
      position={fit.position}
      intensity={intensity}
      color={color}
      shadow-mapSize={[2048, 2048]}
      shadow-normalBias={0.014}
      shadow-bias={-0.0003}
    >
      <orthographicCamera attach="shadow-camera" args={fit.frustum} />
    </directionalLight>
  );
}

function CameraController({ cameraMode, camDist, heroX, heroZ, offset }: {
  cameraMode: CameraMode;
  camDist: number;
  heroX: number;
  heroZ: number;
  offset: number;
}) {
  const camera = useThree((s) => s.camera);
  // Narrow canvases step back until the whole island fits. Rounded, so small resizes never move the view.
  const reach = useThree((s) => camDist * (Math.round(Math.max(1, (1.12 * s.size.height) / s.size.width) * 10) / 10));
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());

  // Leaving Follow or Top returns to the opening view, which orbiting then starts from.
  useEffect(() => {
    if (cameraMode !== 'iso') return;
    camera.position.set(reach * 0.95, reach * 0.9, reach * 1.05);
    camera.lookAt(0, 0, 0);
  }, [camera, cameraMode, reach]);

  useFrame((_, delta) => {
    if (cameraMode === 'iso') return;
    if (cameraMode === 'top') {
      desiredPos.current.set(0, reach * 1.48, 0.05);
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
      maxDistance={Math.max(22, reach * 2.4)}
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
  // Light thrown back up from below keeps the hull readable against any sky.
  const bounce = useMemo(() => blend(level.world.sideColor, sunny ? '#d8d2c8' : '#6d6a9c', 0.6), [level, sunny]);
  const fault = faultSig ? faultSig.split(',').map(Number) : null;

  const [aheadX, aheadZ] = DIR_DELTAS[heroDir];
  const clearAhead = (level.tiles[heroZ + aheadZ]?.[heroX + aheadX] ?? 'void') !== 'void';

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
        <hemisphereLight args={[sunny ? '#e0f2fe' : '#c4b5fd', bounce, sunny ? 1.1 : 0.95]} />
        <Sun gridSize={level.gridSize} color={mood.sun} intensity={sunny ? 1.9 : 1.55} />
        <pointLight
          position={[-7, 7, -7]}
          intensity={0.75}
          color={atmosphereMood === 'neon' ? '#ec4899' : level.world.accentColor}
        />

        <Island level={level} />
        <Landscape level={level} />
        <TilePieces level={level} bridgeActive={bridgeActive} pressedSig={pressedSig} locked={locked} collected={collected.size} />
        {level.gems
          .filter((g) => !collected.has(`${g.x},${g.z}`))
          .map((g) => <SpinningGem key={`${g.x},${g.z}`} x={g.x} z={g.z} offset={offset} color={gemColor(level)} />)}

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
          gemColor={gemColor(level)}
          won={won}
          faultSig={faultSig}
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
          clearAhead={clearAhead}
          offset={offset}
          heroSkin={heroSkin}
        />
        <CameraController cameraMode={cameraMode} camDist={camDist} heroX={heroX} heroZ={heroZ} offset={offset} />
      </Canvas>
      {spot && note && (
        <div
          data-tile-note
          className="absolute bottom-11 left-3 z-10 max-w-[min(18rem,calc(100%-1.5rem))] rounded-control border border-line bg-surface-1 px-3 py-2 text-[13px] leading-snug text-ink-2 shadow-2 pointer-events-none"
        >
          <strong className="font-semibold text-ink">{note.title}</strong>
          <span className="ui-num ml-2 font-mono text-xs text-ink-3">{spot.x}, {spot.z}</span>
          <div>{note.hint}</div>
        </div>
      )}
    </div>
  );
});
