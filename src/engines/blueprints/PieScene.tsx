'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { toScene, type PieWorld } from './pieWorld';

const TRAIL_LENGTH = 28;
const EYE_HEIGHT = 0.95;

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
function Floor({ world }: { world: React.RefObject<PieWorld> }) {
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
      <meshStandardMaterial map={texture} roughness={0.85} />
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
function Mannequin({ world }: { world: React.RefObject<PieWorld> }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const [leftArm, rightArm, leftLeg, rightLeg] = [
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
  ];
  const motion = useRef({ squash: 0, stride: 0, heading: Math.PI / 2 });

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

    shadow.current.position.y = 0.012 - y;
    const fade = Math.max(0, 1 - Math.max(0, y) / 6);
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

function FollowCamera({ world, snapKey }: { world: React.RefObject<PieWorld>; snapKey: number }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const invalidate = useThree((s) => s.invalidate);
  const snap = useRef(true);
  const move = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    snap.current = true;
    invalidate();
  }, [snapKey, invalidate]);
  useFrame(({ camera }, delta) => {
    const orbit = controls.current;
    if (!orbit) return;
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

export function PieScene({ world, onFrame, snapKey, trail }: {
  world: React.RefObject<PieWorld>;
  onFrame: React.RefObject<(delta: number) => void>;
  snapKey: number;
  trail: boolean;
}) {
  return (
    <>
      <Clock onFrame={onFrame} />
      <color attach="background" args={['#0a0f1c']} />
      <fog attach="fog" args={['#0a0f1c', 12, 34]} />
      <hemisphereLight intensity={1.5} color="#dbe9ff" groundColor="#1b2438" />
      <directionalLight position={[4, 8, 5]} intensity={2.2} />
      <Floor world={world} />
      {AXES.map((axis) => (
        <Axis key={axis.label} {...axis} />
      ))}
      {trail && <Trail world={world} />}
      <Mannequin world={world} />
      <FollowCamera world={world} snapKey={snapKey} />
    </>
  );
}
