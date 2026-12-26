'use client';

import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { PlayerModel } from '../PlayerModel';
import { GameFrame, Message, Stats, useFormulaTable, type GameProps } from '../GameFrame';

const SUN_ANGLES = [40, -75, 130, -160, 95, -20];
const HOLD_MS = 1200;
const RAD = Math.PI / 180;
/** Smallest angle between two headings, 0–180. */
const between = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export default function RelayGame({ parts, effects, call, reducedMotion, onWin }: GameProps) {
  const panels = parts.find((p) => p.name === 'Wing')?.arrayCount ?? 1;
  const packets = effects.loops;
  const table = useFormulaTable(call, () => Array.from({ length: 181 }, (_, angle) => [panels, angle]));
  const [heading, setHeading] = useState(0);
  const [sent, setSent] = useState(0);
  const [message, setMessage] = useState(`Your model has ${panels} panels and your loop sends ${packets} packets.`);
  const done = sent >= packets;
  const sun = SUN_ANGLES[Math.min(sent, packets - 1) % SUN_ANGLES.length];
  const signal = table ? table[Math.round(between(heading, sun))] : 0;
  const locked = signal >= 100 && !done;

  useEffect(() => {
    if (!locked) return;
    const timer = setTimeout(() => {
      const next = sent + 1;
      setSent(next);
      if (next >= packets) {
        setMessage(`${effects.prints.at(-1)}.`);
        onWin();
      } else setMessage(`${effects.prints[0]} ${next} sent. The sun has moved.`);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [locked, sent, packets, effects, onWin]);

  const turn = (by: number) => setHeading((h) => Math.max(-180, Math.min(180, h + by)));

  return (
    <GameFrame
      camera={[0, 7, 9.5]}
      lookAtY={0.6}
      label={`Satellite at ${heading} degrees, signal ${signal} percent`}
      scene={
        <>
          <Satellite parts={parts} heading={heading} instant={reducedMotion} locked={locked} />
          <group rotation-y={sun * RAD}>
            <mesh position={[0, 1.2, 5]}>
              <sphereGeometry args={[0.65, 32, 24]} />
              <meshBasicMaterial color="#fde047" />
            </mesh>
            <pointLight position={[0, 1.2, 4]} color="#fef08a" intensity={30} />
          </group>
          {Array.from({ length: 36 }, (_, i) => (
            <mesh key={i} rotation-y={i * 10 * RAD}>
              <mesh position={[0, 0, 5]}>
                <boxGeometry args={[0.05, 0.02, i % 9 ? 0.2 : 0.5]} />
                <meshBasicMaterial color="#64748b" />
              </mesh>
            </mesh>
          ))}
        </>
      }
    >
      <Stats items={[['Packets sent', `${sent} of ${packets}`], ['Signal', table ? `${signal}%` : 'Running…'], ['Heading', `${heading}°`]]} />
      <Message>{locked ? 'Signal locked. Hold this heading.' : message}</Message>
      {done ? (
        <button type="button" className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm" onClick={() => { setSent(0); setHeading(0); setMessage('New orbit. Find the sun again.'); }}>
          Play again
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="studio-tool min-h-10" onClick={() => turn(-5)}>Turn left 5°</button>
          <label className="flex items-center gap-3 text-sm text-slate-200">
            Heading
            <input type="range" min={-180} max={180} value={heading} onChange={(e) => setHeading(Number(e.target.value))} className="w-56 accent-teal-300" />
          </label>
          <button type="button" className="studio-tool min-h-10" onClick={() => turn(5)}>Turn right 5°</button>
        </div>
      )}
    </GameFrame>
  );
}

function Satellite({ parts, heading, instant, locked }: { parts: GameProps['parts']; heading: number; instant: boolean; locked: boolean }) {
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!group.current) return;
    const now = group.current.rotation.y;
    group.current.rotation.y = instant ? heading * RAD : now + (heading * RAD - now) * Math.min(1, delta * 9);
  });
  return (
    <group ref={group}>
      <PlayerModel parts={parts} />
      <mesh position={[0, 1.2, 2.4]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.03, 0.03, 3.4, 8]} />
        <meshBasicMaterial color={locked ? '#4ade80' : '#475569'} />
      </mesh>
    </group>
  );
}
