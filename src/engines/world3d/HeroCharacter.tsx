'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Direction } from '@/data/world3dLevels';
import { AIR_SECONDS, FAST_AIR_SECONDS } from './airTime';
import { buildHero, scoutShapes } from './heroModels';
import { CALM_RATE, mergeParts, useDisposable } from './kit';
import { LiveShader } from './LiveShader';
import { FOOT_FRAGMENT, GLASS_FRAGMENT, GLASS_VERTEX, HALO_VERTEX, HOLO_FRAGMENT, HOLO_VERTEX } from './shaders';
import { useCalm } from './useCalm';

/** How far a full-speed turn leans the hero into the corner, in radians. */
const MAX_BANK = 0.3;
/** The group's height above the floor marks it draws on. */
const FLOOR = -0.206;
const FLAT = -Math.PI / 2;
/** Seconds of spinning after a win, before the hero turns to face the camera. */
const VICTORY_SPIN = 1.3;

/** A bright chevron on a dark edge, so it reads on pale stone and on dark metal alike. */
function chevronShape(): THREE.BufferGeometry {
  const arrow = (grow: number) => {
    const w = 0.17 + grow, t = 0.075 + grow * 1.5, rise = 0.13;
    return new THREE.ShapeGeometry(new THREE.Shape([[0, -t / 2 - rise / 2 - grow * 0.4], [w, rise / 2 - t / 2], [w, rise / 2 + t / 2], [0, t / 2 - rise / 2], [-w, rise / 2 + t / 2], [-w, rise / 2 - t / 2]].map(([x, y]) => new THREE.Vector2(x, y))));
  };
  return mergeParts([
    { shape: arrow(0.014), color: '#1b2740' },
    { shape: arrow(0), color: '#ffc21a', at: [0, 0, 0.003] },
  ]);
}

/** The light cone in front of the hero while a sensor command runs. */
function ScanCone() {
  const calm = useCalm();
  const uniforms = useMemo(() => ({ time: { value: 0 }, power: { value: 0.85 }, density: { value: 4 }, ink: { value: new THREE.Color('#22d3ee') } }), []);
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? CALM_RATE : 1);
  });
  return (
    <mesh position={[0, 0.12, 0.92]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.42, 0.05, 1.3, 28, 1, true]} />
      <LiveShader uniforms={uniforms} vertexShader={HOLO_VERTEX} fragmentShader={HOLO_FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

/** The small drone that flies ahead while a sensor command runs. */
function Scout() {
  const calm = useCalm();
  const drone = useRef<THREE.Group>(null);
  const shapes = useDisposable(scoutShapes, []);
  useFrame(({ clock }) => {
    const g = drone.current;
    if (!g) return;
    const t = calm ? 0 : clock.elapsedTime;
    g.position.set(0.48, 0.78 + 0.05 * Math.sin(t * 5), 0.14);
    g.rotation.set(0.28, 0.64 * Math.sin(t * 5), 0.1 * Math.cos(t * 4));
  });
  return (
    <group ref={drone}>
      <mesh geometry={shapes.shell} castShadow>
        <meshStandardMaterial vertexColors metalness={0.3} roughness={0.3} />
      </mesh>
      <mesh geometry={shapes.lights}>
        <meshBasicMaterial vertexColors />
      </mesh>
    </group>
  );
}

const GLASS = { ink: { value: new THREE.Color('#bfe9ff') } };

export function HeroCharacter({
  fast = false,
  bump,
  targetX,
  targetZ,
  dir,
  jumping,
  won = false,
  scanning = false,
  clearAhead = false,
  offset,
  heroSkin = '🦉',
}: {
  targetX: number;
  targetZ: number;
  dir: Direction;
  jumping: boolean;
  won?: boolean;
  fast?: boolean;
  bump?: boolean;
  scanning?: boolean;
  /** False when the next tile is off the island, which hides the direction chevron. */
  clearAhead?: boolean;
  offset: number;
  heroSkin?: string;
}) {
  const calm = useCalm();
  const rig = useDisposable(() => buildHero(heroSkin), [heroSkin]);
  const chevron = useDisposable(chevronShape, []);
  const spawn = useRef<[number, number, number]>([targetX - offset, 0.45, targetZ - offset]);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const pointer = useRef<THREE.Mesh>(null);
  const feet = useRef<(THREE.Mesh | null)[]>([]);
  const wings = useRef<(THREE.Mesh | null)[]>([]);
  const cape = useRef<THREE.Mesh>(null);
  const tail = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Mesh>(null);
  const eyes = useRef<THREE.Mesh>(null);
  const jet = useRef<THREE.Mesh>(null);
  const orbiters = useRef<(THREE.Mesh | null)[]>([]);
  const recoil = useRef(0);
  const cheer = useRef(0);
  const marker = useRef(1);
  const motion = useRef({ x: spawn.current[0], z: spawn.current[2], dx: 0, dz: 0, p: 1, air: false });
  const ground = useMemo(() => ({ ink: { value: new THREE.Color(rig.aura) }, height: { value: 0 } }), [rig]);

  useEffect(() => {
    if (bump) recoil.current = 1;
  }, [bump]);

  const facing = dir === 0 ? Math.PI : dir === 1 ? Math.PI / 2 : dir === 2 ? 0 : -Math.PI / 2;

  useFrame(({ clock }, delta) => {
    const g = group.current, b = body.current;
    if (!g || !b) return;
    const t = clock.elapsedTime;
    const life = calm ? 0 : 1, slow = calm ? 0.15 : 1;
    const speed = Math.min(1, delta * 14);

    recoil.current = Math.max(0, recoil.current - delta * 2.2);
    g.rotation.x = -life * recoil.current * Math.sin((1 - recoil.current) * 9) * 0.42 * recoil.current;

    const wx = targetX - offset, wz = targetZ - offset, m = motion.current;
    if (wx !== m.x || wz !== m.z) {
      m.dx = wx - g.position.x;
      m.dz = wz - g.position.z;
      m.x = wx;
      m.z = wz;
      m.air = jumping;
      m.p = Math.hypot(m.dx, m.dz) > 2.4 ? 1 : 0;
    }
    m.p = Math.min(1, m.p + delta / (fast ? FAST_AIR_SECONDS : AIR_SECONDS));
    const p = m.p, eased = p * p * (3 - 2 * p);
    g.position.x = m.x - m.dx * (1 - eased);
    g.position.z = m.z - m.dz * (1 - eased);

    const arc = 4 * p * (1 - p);
    const stride = Math.sin(p * Math.PI * 2) * arc;
    const land = m.air && p > 0.8 ? Math.sin((p - 0.8) * 5 * Math.PI) : 0;
    const crouch = m.air && p < 0.2 ? Math.sin(p * 5 * Math.PI) : 0;

    cheer.current = won ? cheer.current + delta : 0;
    let turn = facing - g.rotation.y;
    if (won) turn = Math.PI / 4 - g.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (won && !calm && cheer.current < VICTORY_SPIN) g.rotation.y += delta * 9 * (1 - cheer.current / VICTORY_SPIN);
    else g.rotation.y += turn * (won ? Math.min(1, delta * 6) : speed);

    const at = rig.foot?.at;
    for (let i = 0; i < 2 && at; i++) {
      const foot = feet.current[i];
      if (!foot) continue;
      const side = i ? 1 : -1, swing = side * stride;
      foot.position.y = at[1] + 0.09 * (m.air ? arc : Math.max(0, swing));
      foot.position.z = at[2] + (m.air ? 0.08 * side * arc : 0.13 * swing);
      foot.rotation.x = m.air ? side * 0.45 * arc : -swing * 0.62;
    }

    const hop = won ? Math.abs(Math.sin(t * 5)) * 0.24 : 0.018 * Math.sin(t * 2.6);
    b.position.y = (m.air ? 0.98 * arc : 0.085 * life * Math.abs(stride)) + life * hop;
    const bank = won ? 0 : THREE.MathUtils.clamp(-turn * 0.32, -MAX_BANK, MAX_BANK);
    b.rotation.z = life * (-0.12 * stride + bank);
    b.rotation.x = THREE.MathUtils.lerp(b.rotation.x, scanning ? 0.22 : life * (m.air ? 0.44 * stride : 0.18 * arc), speed);
    const settle = won ? 0.1 * (hop / 0.24 - 0.45) : 0.013 * Math.sin(t * 2.6);
    const stretch = life * ((m.air ? 0.2 : 0.05) * arc - 0.28 * land - 0.2 * crouch - 0.12 * recoil.current - (won ? 0 : 0.1 * Math.min(1, Math.abs(turn))) + settle);
    b.scale.set(1.09 - stretch * 0.5, 1.09 + stretch, 1.09 - stretch * 0.5);
    ground.height.value = THREE.MathUtils.clamp(b.position.y, 0, 1);

    if (pointer.current) {
      const show = clearAhead && !won && !(m.air && p < 1) ? 1 : 0;
      marker.current = calm ? show : THREE.MathUtils.damp(marker.current, show, show ? 14 : 30, delta);
      pointer.current.visible = marker.current > 0.02;
      pointer.current.scale.setScalar(marker.current);
      pointer.current.position.z = 0.75 + life * 0.025 * Math.sin(t * 3.2);
    }

    if (rig.wing) {
      const flap = life * (Math.sin(t * 4) * 0.1 + stride * (m.air ? 0.83 : 0.32) + (m.air ? arc * 0.7 : 0) + (won ? 0.5 * Math.abs(Math.sin(t * 10)) : 0));
      for (let i = 0; i < 2; i++) {
        const wing = wings.current[i];
        if (wing) wing.rotation.z = rig.wing.rest + flap;
      }
    }
    // The cape lifts with speed. Eyes blink, and narrow to a smile on a win.
    if (cape.current) cape.current.rotation.x = 0.1 + life * (arc * 0.55 + 0.03 * Math.sin(t * 2.3));
    if (eyes.current) eyes.current.scale.y = won ? 0.5 : life && t % 3.7 < 0.13 ? 0.12 : 1;
    if (tail.current) tail.current.rotation.y = life * Math.sin(t * (arc > 0.05 ? 9 : 2.6)) * 0.35;
    if (flame.current) flame.current.scale.y = 1 + life * 0.14 * Math.sin(t * 13);
    if (jet.current) {
      jet.current.visible = m.air && p < 0.85;
      jet.current.scale.set(1, 0.6 + arc * 0.7 + life * 0.15 * Math.sin(t * 60), 1);
    }
    for (let i = 0; i < rig.orbiters.length; i++) {
      const crystal = orbiters.current[i];
      if (!crystal) continue;
      const a = t * slow * (i ? -1.7 : 2) + i * Math.PI, r = i ? 0.38 : 0.43;
      crystal.position.set(Math.cos(a) * r, (i ? 0.36 : 0.58) + Math.sin(t * slow * 3 + i) * 0.06, Math.sin(a) * r);
      crystal.rotation.y = a * 1.6;
    }
  });

  const { matte, metal, glow, foot, wing, thrust, visor } = rig;
  return (
    <group ref={group} position={spawn.current}>
      <mesh position={[0, FLOOR, 0]} rotation={[FLAT, 0, 0]} renderOrder={2}>
        <planeGeometry args={[0.9, 0.9]} />
        <LiveShader uniforms={ground} vertexShader={HALO_VERTEX} fragmentShader={FOOT_FRAGMENT} transparent depthWrite={false} />
      </mesh>
      {/* Lies on the floor of the next tile: this way is "forward". */}
      <mesh ref={pointer} geometry={chevron} position={[0, FLOOR, 0.75]} rotation={[FLAT, 0, 0]} renderOrder={2}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      {scanning && (
        <>
          <Scout />
          <ScanCone />
          <mesh position={[0, FLOOR + 0.004, 1]} rotation={[FLAT, 0, 0]} renderOrder={3}>
            <ringGeometry args={[0.35, 0.4, 40]} />
            <meshBasicMaterial color="#38d3ff" transparent opacity={0.85} depthWrite={false} />
          </mesh>
        </>
      )}

      <group ref={body}>
        <mesh geometry={matte} castShadow>
          <meshStandardMaterial vertexColors roughness={0.52} />
        </mesh>
        {metal && (
          <mesh geometry={metal} castShadow>
            <meshStandardMaterial vertexColors roughness={0.26} metalness={0.42} />
          </mesh>
        )}
        {glow && (
          <mesh geometry={glow}>
            <meshBasicMaterial vertexColors />
          </mesh>
        )}
        {foot && [-1, 1].map((side, i) => (
          <mesh key={side} ref={(mesh) => { feet.current[i] = mesh; }} geometry={foot.shape} position={[side * foot.at[0], foot.at[1], foot.at[2]]} castShadow>
            <meshStandardMaterial vertexColors roughness={0.5} />
          </mesh>
        ))}
        {wing && [-1, 1].map((side, i) => (
          <group key={side} position={[side * wing.at[0], wing.at[1], wing.at[2]]} scale={[side, 1, 1]}>
            <mesh ref={(mesh) => { wings.current[i] = mesh; }} geometry={wing.shape} castShadow>
              <meshStandardMaterial vertexColors roughness={0.5} />
            </mesh>
          </group>
        ))}
        {rig.cape && (
          <mesh ref={cape} geometry={rig.cape.shape} position={rig.cape.at} castShadow>
            <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
        )}
        {rig.tail && (
          <group ref={tail} position={rig.tail.at}>
            <mesh geometry={rig.tail.shape} castShadow>
              <meshStandardMaterial vertexColors roughness={0.5} />
            </mesh>
            {rig.tail.flame && (
              <mesh ref={flame} geometry={rig.tail.flame}>
                <meshBasicMaterial vertexColors />
              </mesh>
            )}
          </group>
        )}
        <mesh ref={eyes} geometry={rig.eyes.shape} position={rig.eyes.at}>
          {rig.eyes.glow ? <meshBasicMaterial vertexColors /> : <meshStandardMaterial vertexColors roughness={0.2} />}
        </mesh>
        {visor && (
          <mesh position={visor.at}>
            <sphereGeometry args={[visor.radius, 32, 24]} />
            <LiveShader uniforms={GLASS} vertexShader={GLASS_VERTEX} fragmentShader={GLASS_FRAGMENT} transparent depthWrite={false} />
          </mesh>
        )}
        {thrust && (
          <mesh ref={jet} position={thrust.at} rotation={[Math.PI, 0, 0]} visible={false}>
            <coneGeometry args={[0.11, 0.34, 14]} />
            <meshBasicMaterial color={thrust.color} transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        )}
        {rig.orbiters.map((shape, i) => (
          <mesh key={i} ref={(mesh) => { orbiters.current[i] = mesh; }} geometry={shape}>
            <meshBasicMaterial vertexColors />
          </mesh>
        ))}
      </group>
    </group>
  );
}
