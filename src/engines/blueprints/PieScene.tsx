'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { StudioEnvironment } from '../blender/StudioEnvironment';
import {
  BURST_SECONDS,
  DRONE_RADIUS,
  onTarget,
  PULSE_LIMIT,
  TARGETS,
  type ArenaPreset,
  type Burst,
  type PieArena,
  type PlatformSpec,
} from './pieArena';
import { SCENE_SCALE, toScene, type PieWorld } from './pieWorld';

const TRAIL_LENGTH = 28;
const EYE_HEIGHT = 0.95;
const SHARDS = 10;
const BURSTS_SHOWN = 8;
const BURST_COLORS: Record<Burst['kind'], string> = { crystal: '#9ff3ff', target: '#ffc14d', hit: '#ff5d74' };
/** Where the camera starts, from the actor. Arenas run along X, so they are seen from behind. */
const FREE_VIEW = [2.9, 1.55, 5.4] as const;
const ARENA_VIEW = [-6.4, 2.9, 1.5] as const;

const AXES = [
  { label: 'X', color: '#ff5d6c', direction: [1, 0, 0], rotation: [0, 0, -Math.PI / 2] },
  { label: 'Y', color: '#5fe08a', direction: [0, 0, 1], rotation: [Math.PI / 2, 0, 0] },
  { label: 'Z', color: '#5aa9ff', direction: [0, 1, 0], rotation: [0, 0, 0] },
] as const;

function letterTexture(letter: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '800 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#080c16';
    ctx.strokeText(letter, 32, 34);
    ctx.fillStyle = color;
    ctx.fillText(letter, 32, 34);
  }
  return new THREE.CanvasTexture(canvas);
}

function Axis({ label, color, direction, rotation }: (typeof AXES)[number]) {
  const texture = useMemo(() => letterTexture(label, color), [label, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  const at = (distance: number) => direction.map((v) => v * distance) as [number, number, number];
  return (
    <group position={[0, 0.02, 0]}>
      <mesh position={at(0.6)} rotation={[...rotation]}>
        <cylinderGeometry args={[0.018, 0.018, 1.2, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={at(1.28)} rotation={[...rotation]}>
        <coneGeometry args={[0.06, 0.18, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <sprite position={at(1.56)} scale={0.34}>
        <spriteMaterial map={texture} depthTest={false} transparent />
      </sprite>
    </group>
  );
}

/** A checkerboard that slides under the actor in whole tiles, so the arena never runs out. */
function Floor({ world, pit }: { world: React.RefObject<PieWorld>; pit: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => {
    const [dark, light] = [
      [17, 23, 37, 255],
      [31, 41, 62, 255],
    ];
    const map = new THREE.DataTexture(new Uint8Array([...dark, ...light, ...light, ...dark]), 2, 2);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.repeat.set(40, 40);
    map.needsUpdate = true;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    const [x, , z] = toScene(world.current.position);
    mesh.current?.position.set(Math.round(x / 2) * 2, 0, Math.round(z / 2) * 2);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[80, 80]} />
      <meshStandardMaterial map={texture} color={pit ? '#ff6f86' : '#ffffff'} roughness={0.85} />
    </mesh>
  );
}

function Limb({ innerRef, position, length, radius, color }: {
  innerRef: React.RefObject<THREE.Group | null>;
  position: [number, number, number];
  length: number;
  radius: number;
  color: string;
}) {
  return (
    <group ref={innerRef} position={position}>
      <mesh position={[0, -length / 2, 0]}>
        <capsuleGeometry args={[radius, length - radius, 4, 10]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      <mesh position={[0, -length, 0.02]}>
        <sphereGeometry args={[radius * 1.25, 12, 10]} />
        <meshStandardMaterial color="#27a7d8" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** The mannequin, 180 units tall, facing +X. */
function Mannequin({ world, arena }: { world: React.RefObject<PieWorld>; arena: React.RefObject<PieArena> }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const [leftArm, rightArm, leftLeg, rightLeg] = [
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
  ];
  const motion = useRef({ squash: 0, stride: 0, heading: Math.PI / 2, shots: 0 });

  useFrame((_, delta) => {
    if (!root.current || !body.current || !shadow.current) return;
    const dt = Math.min(delta, 0.05);
    const state = motion.current;
    const actor = world.current;
    const [x, y, z] = toScene(actor.position);
    root.current.position.set(x, y, z);

    if (actor.impact) {
      state.squash = Math.min(0.32, actor.impact / 2200);
      actor.impact = 0;
    }
    state.squash *= Math.exp(-9 * dt);
    const [vx, vy] = actor.velocity;
    const speed = Math.hypot(vx, vy);
    if (speed > 20) state.heading = Math.atan2(vx, vy);
    // Pulses always fly along X, so the actor turns to fire.
    if (arena.current.shots !== state.shots) {
      state.shots = arena.current.shots;
      if (state.shots) state.heading = Math.PI / 2;
    }
    let turn = state.heading - root.current.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.current.rotation.y += turn * (1 - Math.exp(-10 * dt));

    const air = !actor.grounded || actor.gliding;
    const lift = air ? 1 : 0;
    state.stride += dt * Math.min(16, speed / 22);
    const swing = air ? 0 : Math.sin(state.stride) * Math.min(0.9, speed / 250);
    const settle = 1 - Math.exp(-12 * dt);
    const pose = (limb: THREE.Group | null, rx: number, rz: number) => {
      if (!limb) return;
      limb.rotation.x += (rx - limb.rotation.x) * settle;
      limb.rotation.z += (rz - limb.rotation.z) * settle;
    };
    pose(leftArm.current, -swing - lift * 0.5, 0.14 + lift * 0.95);
    pose(rightArm.current, swing - lift * 0.5, -0.14 - lift * 0.95);
    pose(leftLeg.current, swing - lift * 0.55, 0);
    pose(rightLeg.current, -swing + lift * 0.3, 0);
    body.current.scale.set(1 + state.squash * 0.5, 1 - state.squash, 1 + state.squash * 0.5);

    const ground = actor.floor * SCENE_SCALE;
    shadow.current.position.y = ground + 0.012 - y;
    const fade = Math.max(0, 1 - Math.max(0, y - ground) / 6);
    shadow.current.scale.setScalar(0.6 + fade * 0.4);
    (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * fade;
  });

  return (
    <group ref={root} rotation={[0, Math.PI / 2, 0]}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 28]} />
        <meshBasicMaterial color="#000000" transparent depthWrite={false} />
      </mesh>
      <group ref={body}>
        <mesh position={[0, 1.16, 0]} scale={[1, 1, 0.72]}>
          <capsuleGeometry args={[0.23, 0.3, 6, 16]} />
          <meshStandardMaterial color="#e3e9f4" roughness={0.42} />
        </mesh>
        <mesh position={[0, 1.22, 0.165]}>
          <torusGeometry args={[0.07, 0.018, 8, 24]} />
          <meshStandardMaterial color="#6fe7ff" emissive="#2cc3f0" emissiveIntensity={1.4} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.26, 1.38, 0]} scale={[1, 0.8, 1]}>
            <sphereGeometry args={[0.105, 16, 12]} />
            <meshStandardMaterial color="#27a7d8" roughness={0.3} metalness={0.5} />
          </mesh>
        ))}
        <mesh position={[0, 0.88, 0]}>
          <sphereGeometry args={[0.18, 16, 12]} />
          <meshStandardMaterial color="#27a7d8" roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.64, 0]} scale={[0.92, 1.12, 1]}>
          <sphereGeometry args={[0.15, 20, 16]} />
          <meshStandardMaterial color="#e3e9f4" roughness={0.36} />
        </mesh>
        <mesh position={[0, 1.66, 0.105]} scale={[1, 0.42, 0.5]}>
          <sphereGeometry args={[0.115, 16, 10]} />
          <meshStandardMaterial color="#0d1626" roughness={0.12} metalness={0.5} />
        </mesh>
        <Limb innerRef={leftArm} position={[0.27, 1.36, 0]} length={0.58} radius={0.062} color="#cfd8e8" />
        <Limb innerRef={rightArm} position={[-0.27, 1.36, 0]} length={0.58} radius={0.062} color="#cfd8e8" />
        <Limb innerRef={leftLeg} position={[0.11, 0.84, 0]} length={0.76} radius={0.078} color="#cfd8e8" />
        <Limb innerRef={rightLeg} position={[-0.11, 0.84, 0]} length={0.76} radius={0.078} color="#cfd8e8" />
      </group>
    </group>
  );
}

interface ArenaView {
  arena: React.RefObject<PieArena>;
  moving: boolean;
}

function Crystals({ arena, moving, count }: ArenaView & { count: number }) {
  const crystals = useRef<THREE.InstancedMesh>(null);
  const helper = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = moving ? clock.elapsedTime : 0;
    arena.current.crystals.forEach((crystal, i) => {
      const [x, y, z] = toScene(crystal.position);
      helper.position.set(x, y + 0.06 * Math.sin(t * 2.6 + i), z);
      helper.rotation.set(0, t * 1.8 + i, 0);
      const size = crystal.gone ? 0 : 0.17;
      helper.scale.set(size, size * 1.45, size);
      helper.updateMatrix();
      crystals.current?.setMatrixAt(i, helper.matrix);
    });
    if (crystals.current) crystals.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={crystals} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[1]} />
      <meshStandardMaterial color="#67e8f9" emissive="#0ea5e9" emissiveIntensity={0.7} roughness={0.1} metalness={0.2} flatShading />
    </instancedMesh>
  );
}

/** Landing rings of the Free Stage, which light up under the actor. */
function LandingRings({ world }: { world: React.RefObject<PieWorld> }) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    TARGETS.forEach((spot, i) => {
      const paint = rings.current[i]?.material as THREE.MeshBasicMaterial | undefined;
      if (paint) paint.opacity = onTarget(world.current.position, spot) ? 1 : 0.35;
    });
  });
  return (
    <>
      {TARGETS.map((spot, i) => {
        const [x, , z] = toScene(spot);
        return (
          <mesh key={i} ref={(node) => { rings.current[i] = node; }} position={[x, 0.015, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.46, 0.55, 40]} />
            <meshBasicMaterial color="#ffd347" transparent depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
}

function Drones({ arena, moving, count }: ArenaView & { count: number }) {
  const drones = useRef<(THREE.Group | null)[]>([]);
  const rotors = useRef<(THREE.Mesh | null)[]>([]);
  const radius = DRONE_RADIUS * SCENE_SCALE;
  useFrame(({ clock }) => {
    arena.current.drones.forEach((drone, i) => {
      const group = drones.current[i];
      if (!group) return;
      group.visible = !drone.gone;
      group.position.set(...toScene(drone.position));
      const rotor = rotors.current[i];
      if (rotor && moving) rotor.rotation.z = clock.elapsedTime * 5 + i;
    });
  });
  return Array.from({ length: count }, (_, i) => (
    <group key={i} ref={(node) => { drones.current[i] = node; }}>
      <mesh scale={[1, 0.8, 1]}>
        <icosahedronGeometry args={[radius * 0.8, 1]} />
        <meshStandardMaterial color="#59263a" metalness={0.7} roughness={0.3} flatShading />
      </mesh>
      <mesh position={[-radius * 0.55, 0, 0]}>
        <sphereGeometry args={[radius * 0.36, 16, 12]} />
        <meshStandardMaterial color="#ff5470" emissive="#ff2447" emissiveIntensity={2.2} />
      </mesh>
      <mesh ref={(node) => { rotors.current[i] = node; }} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.035, 6, 6]} />
        <meshStandardMaterial color="#ff9aa9" emissive="#c21f3f" emissiveIntensity={0.7} metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  ));
}

/** Vertex colours of the beam: dark at the top ring, so additive blending fades it out. */
const BEAM_SIDES = 40;
const BEAM_FADE = new Float32Array((BEAM_SIDES + 1) * 6).fill(1, (BEAM_SIDES + 1) * 3);

function GoalPad({ arena, moving, at }: ArenaView & { at: [number, number, number] }) {
  const beam = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const { crystals, goal } = arena.current;
    const open = crystals.every((crystal) => crystal.gone);
    const color = open ? '#5cf2a0' : '#ffd347';
    ring.current?.color.set(color);
    if (!beam.current) return;
    beam.current.color.set(color);
    beam.current.opacity = (goal?.touching ? 0.4 : open ? 0.22 : 0.1) + (moving ? 0.04 * Math.sin(clock.elapsedTime * 3) : 0);
  });
  return (
    <group position={at}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.7, 0.76, 0.06, 40]} />
        <meshStandardMaterial color="#22304b" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.068, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.5, 0.64, 40]} />
        <meshBasicMaterial ref={ring} color="#ffd347" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.6, 0.6, 2.4, BEAM_SIDES, 1, true]}>
          <bufferAttribute attach="attributes-color" args={[BEAM_FADE, 3]} />
        </cylinderGeometry>
        <meshBasicMaterial ref={beam} vertexColors transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

function Platforms({ arena, specs }: { arena: React.RefObject<PieArena>; specs: PlatformSpec[] }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    arena.current.platforms.forEach(({ position }, i) => groups.current[i]?.position.set(...toScene(position)));
  });
  return specs.map(({ size, range }, i) => {
    const [long, wide] = size.map((side) => side * SCENE_SCALE);
    return (
      <group key={i} ref={(node) => { groups.current[i] = node; }}>
        <mesh position={[0, -0.12, 0]}>
          <boxGeometry args={[long, 0.24, wide]} />
          <meshStandardMaterial color={range ? '#3c7fae' : '#4a5876'} metalness={0.35} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.05, 0]}>
          <boxGeometry args={[long + 0.03, 0.045, wide + 0.03]} />
          <meshBasicMaterial color={range ? '#7fe6ff' : '#aebbd6'} />
        </mesh>
      </group>
    );
  });
}

/** Glowing bolts: a white core inside a wide, soft shell. */
function Pulses({ arena }: { arena: React.RefObject<PieArena> }) {
  const core = useRef<THREE.InstancedMesh>(null);
  const shell = useRef<THREE.InstancedMesh>(null);
  const helper = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const { pulses } = arena.current;
    for (let i = 0; i < PULSE_LIMIT; i++) {
      const pulse = pulses[i];
      if (pulse) helper.position.set(...toScene(pulse.position));
      const size = pulse ? 1 : 0;
      helper.scale.set(size * 0.42, size * 0.06, size * 0.06);
      helper.updateMatrix();
      core.current?.setMatrixAt(i, helper.matrix);
      helper.scale.set(size * 0.62, size * 0.17, size * 0.17);
      helper.updateMatrix();
      shell.current?.setMatrixAt(i, helper.matrix);
    }
    for (const mesh of [core.current, shell.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={core} args={[undefined, undefined, PULSE_LIMIT]} frustumCulled={false}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshBasicMaterial color="#f2feff" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={shell} args={[undefined, undefined, PULSE_LIMIT]} frustumCulled={false}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshBasicMaterial color="#28c8ff" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

/** Shards that fly apart when something is hit or collected. Without motion a glow fades in place. */
function Bursts({ arena, moving }: ArenaView) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const helper = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const count = BURSTS_SHOWN * SHARDS;
  useFrame(() => {
    if (!mesh.current) return;
    const bursts = arena.current.bursts.slice(-BURSTS_SHOWN);
    for (let i = 0; i < count; i++) {
      const burst = bursts[Math.floor(i / SHARDS)];
      const shard = i % SHARDS;
      helper.scale.setScalar(0);
      if (burst && (moving || !shard)) {
        const life = 1 - burst.age / BURST_SECONDS;
        const [x, y, z] = toScene(burst.at);
        // Directions spread evenly over a sphere.
        const height = 1 - (2 * shard + 1) / SHARDS;
        const flat = Math.sqrt(1 - height * height);
        const far = moving ? (1 - life * life) * 1.1 : 0;
        helper.position.set(x + Math.cos(shard * 2.4) * flat * far, y + height * far, z + Math.sin(shard * 2.4) * flat * far);
        helper.rotation.set(shard + burst.age * 9, shard * 2, 0);
        helper.scale.setScalar(life * (moving ? 0.11 : 0.4));
        mesh.current.setColorAt(i, color.set(BURST_COLORS[burst.kind]));
      }
      helper.updateMatrix();
      mesh.current.setMatrixAt(i, helper.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  // The colour buffer has to exist when the shader is first built.
  useLayoutEffect(() => {
    if (!mesh.current) return;
    for (let i = 0; i < count; i++) mesh.current.setColorAt(i, color.set('#ffffff'));
  }, [color, count]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[1]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.95} />
    </instancedMesh>
  );
}

/** Fading beads left behind by Set Actor Location. */
function Trail({ world }: { world: React.RefObject<PieWorld> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const beads = useRef(Array.from({ length: TRAIL_LENGTH }, () => ({ at: new THREE.Vector3(), life: 0 })));
  const next = useRef(0);
  const last = useRef(new THREE.Vector3(0, EYE_HEIGHT, 0));
  const trailing = useRef(false);
  const helper = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, delta) => {
    if (!mesh.current) return;
    const [x, y, z] = toScene(world.current.position);
    helper.position.set(x, y + EYE_HEIGHT, z);
    const gap = helper.position.distanceTo(last.current);
    if (world.current.gliding || trailing.current) {
      // Fill the whole stretch covered since the last frame, so slow frames leave no holes.
      const count = Math.min(TRAIL_LENGTH, Math.ceil(gap / 0.14));
      for (let i = 1; i <= count; i++) {
        const bead = beads.current[next.current];
        next.current = (next.current + 1) % TRAIL_LENGTH;
        bead.at.lerpVectors(last.current, helper.position, i / count);
        bead.life = 1;
      }
    }
    trailing.current = world.current.gliding;
    last.current.copy(helper.position);
    beads.current.forEach((bead, i) => {
      bead.life = Math.max(0, bead.life - delta * 1.6);
      helper.position.copy(bead.at);
      helper.scale.setScalar(bead.life * 0.13);
      helper.updateMatrix();
      mesh.current!.setMatrixAt(i, helper.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, TRAIL_LENGTH]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#6fe7ff" transparent opacity={0.7} depthWrite={false} />
    </instancedMesh>
  );
}

function FollowCamera({ world, snapKey, free }: { world: React.RefObject<PieWorld>; snapKey: number; free: boolean }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const invalidate = useThree((s) => s.invalidate);
  const snap = useRef(true);
  const reframe = useRef(true);
  const move = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    snap.current = true;
    invalidate();
  }, [snapKey, invalidate]);
  useEffect(() => {
    reframe.current = true;
    invalidate();
  }, [free, invalidate]);
  useFrame(({ camera }, delta) => {
    const orbit = controls.current;
    if (!orbit) return;
    if (reframe.current) {
      reframe.current = false;
      camera.position.copy(orbit.target).add(move.fromArray(free ? FREE_VIEW : ARENA_VIEW));
    }
    const [x, y, z] = toScene(world.current.position);
    move.set(x, y + EYE_HEIGHT, z).sub(orbit.target);
    if (!snap.current) move.multiplyScalar(1 - Math.exp(-7 * Math.min(delta, 0.05)));
    snap.current = false;
    orbit.target.add(move);
    camera.position.add(move);
    orbit.update();
    if (move.lengthSq() > 1e-6) invalidate();
  });
  return (
    <OrbitControls ref={controls} enablePan={false} minDistance={2.5} maxDistance={14} maxPolarAngle={1.52} target={[0, EYE_HEIGHT, 0]} />
  );
}

/** Advances the game. Mounted first so every other useFrame sees this frame's positions. */
function Clock({ onFrame }: { onFrame: React.RefObject<(delta: number) => void> }) {
  useFrame((_, delta) => onFrame.current(delta));
  return null;
}

export function PieScene({ world, arena, preset, onFrame, snapKey, moving }: {
  world: React.RefObject<PieWorld>;
  arena: React.RefObject<PieArena>;
  preset: ArenaPreset;
  onFrame: React.RefObject<(delta: number) => void>;
  snapKey: number;
  /** False when the player asked for less motion. */
  moving: boolean;
}) {
  const free = preset.id === 'free';
  return (
    <>
      <Clock onFrame={onFrame} />
      <color attach="background" args={['#0a0f1c']} />
      <fog attach="fog" args={['#0a0f1c', free ? 12 : 16, free ? 34 : 40]} />
      <StudioEnvironment intensity={0.45} />
      <hemisphereLight intensity={1.2} color="#dbe9ff" groundColor="#1b2438" />
      <directionalLight position={[4, 8, 5]} intensity={2.2} />
      <Floor world={world} pit={preset.pit} />
      {free && AXES.map((axis) => <Axis key={axis.label} {...axis} />)}
      {moving && <Trail world={world} />}
      {free && <LandingRings world={world} />}
      <group key={preset.id}>
        {preset.crystals.length > 0 && <Crystals arena={arena} moving={moving} count={preset.crystals.length} />}
        <Drones arena={arena} moving={moving} count={preset.drones.length} />
        {preset.goal && <GoalPad arena={arena} moving={moving} at={toScene(preset.goal)} />}
        <Platforms arena={arena} specs={preset.platforms} />
      </group>
      <Pulses arena={arena} />
      <Bursts arena={arena} moving={moving} />
      <Mannequin world={world} arena={arena} />
      <FollowCamera world={world} snapKey={snapKey} free={free} />
    </>
  );
}
