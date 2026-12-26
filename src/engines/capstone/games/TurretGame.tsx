'use client';

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Group } from 'three';
import { PlayerModel } from '../PlayerModel';
import { Floor, GameFrame, Message, Stats, useFormulaTable, type GameProps, type Phase } from '../GameFrame';

const DRONES = 6;
const SHIELDS = 3;
const METRES = 4; // One world unit is four metres.
const SPAWN_SECONDS = 2.4;
const SPEED = 0.85;
const MAX_METRES = 60;

interface Drone {
  id: number;
  angle: number;
  radius: number;
  hp: number;
}
const wave = (): Drone[] =>
  Array.from({ length: DRONES }, (_, id) => ({ id, angle: ((id * 77) % 150) - 75, radius: 11 + id * SPAWN_SECONDS * SPEED, hp: 100 }));
const place = ({ angle, radius, id }: Drone): [number, number, number] => {
  const a = (angle * Math.PI) / 180;
  return [Math.sin(a) * radius, 1.4 + (id % 3) * 0.35, Math.cos(a) * radius];
};

export default function TurretGame({ parts, effects, call, onWin }: GameProps) {
  const range = effects.compare[0];
  const damage = useFormulaTable(call, () => Array.from({ length: MAX_METRES + 1 }, (_, dist) => [100, dist, range]));
  const [phase, setPhase] = useState<Phase>('ready');
  const [drones, setDrones] = useState<Drone[]>(wave);
  const [shields, setShields] = useState(SHIELDS);
  const [message, setMessage] = useState(`Your graph sets the range to ${range} m and the reload to ${effects.delay} s.`);
  const [beam, setBeam] = useState<[number, number, number] | null>(null);
  const head = useRef<Group>(null);
  const reloadUntil = useRef(0);
  const live = useRef({ drones, shields });

  const start = () => {
    live.current = { drones: wave(), shields: SHIELDS };
    reloadUntil.current = 0;
    setDrones(live.current.drones);
    setShields(SHIELDS);
    setMessage('Drones incoming. Click one to fire.');
    setPhase('playing');
  };

  const fire = (target: Drone | undefined) => {
    if (phase !== 'playing' || !damage || !target) return;
    const now = performance.now();
    if (now < reloadUntil.current) return setMessage('Still reloading.');
    reloadUntil.current = now + effects.delay * 1000;
    const current = live.current.drones.find((d) => d.id === target.id);
    if (!current) return;
    const metres = Math.round(current.radius * METRES);
    const hit = metres > range ? 0 : damage[Math.min(MAX_METRES, metres)];
    const [x, y, z] = place(current);
    if (head.current) head.current.rotation.y = Math.atan2(x, z);
    setBeam([x, y, z]);
    setTimeout(() => setBeam(null), 120);
    const next = live.current.drones.map((d) => (d.id === current.id ? { ...d, hp: d.hp - hit } : d)).filter((d) => d.hp > 0);
    const downed = next.length < live.current.drones.length;
    live.current.drones = next;
    setDrones(next);
    setMessage(hit ? `${effects.prints[0]}: ${hit} damage at ${metres} m.${downed ? ' Drone down.' : ''}` : `No damage at ${metres} m. Your range is ${range} m.`);
    if (!next.length) {
      setPhase('won');
      onWin();
    }
  };

  const nearest = () => live.current.drones.reduce<Drone | undefined>((best, d) => (!best || d.radius < best.radius ? d : best), undefined);

  const onBreach = (id: number) => {
    const left = live.current.shields - 1;
    live.current = { drones: live.current.drones.filter((d) => d.id !== id), shields: left };
    setDrones(live.current.drones);
    setShields(left);
    if (left <= 0) {
      setPhase('lost');
      setMessage('Three drones got through. Fire when they are closer, where your falloff does more damage.');
    } else if (!live.current.drones.length) {
      setPhase('won');
      onWin();
    } else setMessage('A drone hit your shield.');
  };

  const fixed = parts.filter((p) => p.name === 'Base' || p.name === 'Neck');
  const moving = parts.filter((p) => !fixed.includes(p));

  return (
    <GameFrame
      camera={[0, 7.5, -8.5]}
      label={`Turret with ${drones.length} drones left`}
      scene={
        <>
          <Floor />
          <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
            <ringGeometry args={[range / METRES - 0.06, range / METRES, 64]} />
            <meshBasicMaterial color="#5eead4" />
          </mesh>
          <PlayerModel parts={fixed} />
          <group ref={head}><PlayerModel parts={moving} /></group>
          {beam && <Line points={[[0, 1.1, 0], beam]} color="#7dd3fc" lineWidth={5} />}
          <Fleet drones={drones} running={phase === 'playing'} live={live} onFire={fire} onBreach={onBreach} />
        </>
      }
    >
      <Stats items={[['Drones left', drones.length], ['Shields', `${shields} of ${SHIELDS}`]]} />
      <Message>{damage ? message : 'Running your damage function…'}</Message>
      {phase === 'playing' ? (
        <button type="button" className="duo-btn duo-btn-orange px-5 py-2.5 text-sm" onClick={() => fire(nearest())}>Fire at nearest drone</button>
      ) : (
        <button type="button" disabled={!damage} className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm" onClick={start}>
          {phase === 'ready' ? 'Start defense' : 'Play again'}
        </button>
      )}
    </GameFrame>
  );
}

interface FleetProps {
  drones: Drone[];
  running: boolean;
  live: React.RefObject<{ drones: Drone[]; shields: number }>;
  onFire: (drone: Drone) => void;
  onBreach: (id: number) => void;
}

function Fleet({ drones, running, live, onFire, onBreach }: FleetProps) {
  const groups = useRef(new Map<number, Group>());
  useFrame((_, delta) => {
    if (!running) return;
    const step = Math.min(delta, 0.1) * SPEED;
    const breached: number[] = [];
    for (const drone of live.current.drones) {
      drone.radius -= step;
      groups.current.get(drone.id)?.position.set(...place(drone));
      if (drone.radius < 1.7) breached.push(drone.id);
    }
    breached.forEach(onBreach);
  });
  return drones.map((drone) => (
    <group
      key={drone.id}
      position={place(drone)}
      ref={(node) => {
        if (node) groups.current.set(drone.id, node);
        else groups.current.delete(drone.id);
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onFire(drone);
      }}
    >
      <mesh castShadow>
        <octahedronGeometry args={[0.4]} />
        <meshStandardMaterial color={drone.hp < 60 ? '#fbbf24' : '#fb7185'} emissive="#7f1d1d" />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.62, 0.05, 8, 28]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      {/* A larger invisible target makes moving drones easier to click and tap. */}
      <mesh>
        <sphereGeometry args={[0.95, 10, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  ));
}
