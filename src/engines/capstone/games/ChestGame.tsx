'use client';

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { PlayerModel } from '../PlayerModel';
import { Floor, GameFrame, Message, Stats, useFormulaTable, type GameProps, type Phase } from '../GameFrame';

const CHESTS = 5;
const GOAL = 18;
const HINGE: [number, number, number] = [0, 1.05, -0.65];

export default function ChestGame({ parts, effects, call, reducedMotion, onWin }: GameProps) {
  const table = useFormulaTable(call, () =>
    Array.from({ length: CHESTS * 101 }, (_, i) => [i % 101, Math.floor(i / 101)])
  );
  const [phase, setPhase] = useState<Phase>('playing');
  const [opened, setOpened] = useState(0);
  const [streak, setStreak] = useState(0);
  const [relics, setRelics] = useState(0);
  const [burst, setBurst] = useState(0);
  const [message, setMessage] = useState('Stop the meter as high as you can. Luck of 50 or more keeps your streak.');
  const needle = useRef<HTMLDivElement>(null);
  const luck = useRef(0);
  const isOpen = burst > 0;

  const stop = () => {
    if (!table || isOpen || phase !== 'playing') return;
    const rolled = Math.round(luck.current);
    const multiplier = table[streak * 101 + rolled];
    const total = relics + multiplier;
    const count = opened + 1;
    setBurst(Math.max(1, Math.min(8, multiplier)));
    setRelics(total);
    setOpened(count);
    setStreak(rolled >= 50 ? streak + 1 : 0);
    const roll = `${effects.prints[0]}. Luck ${rolled} and streak ${streak} gave ${multiplier} ${multiplier === 1 ? 'relic' : 'relics'}.`;
    if (total >= GOAL) {
      setPhase('won');
      setMessage(`${roll} You reached ${total}.`);
      onWin();
    } else if (count === CHESTS) {
      setPhase('lost');
      setMessage(`${roll} You collected ${total} of ${GOAL}.`);
    } else setMessage(roll);
  };
  const restart = () => {
    setOpened(0);
    setStreak(0);
    setRelics(0);
    setBurst(0);
    setPhase('playing');
    setMessage('Five new chests are ready.');
  };

  return (
    <GameFrame
      camera={[2.6, 3, 5.4]}
      label={isOpen ? `Open chest with ${burst} crystals` : 'Closed chest'}
      scene={
        <>
          <Floor />
          <PlayerModel parts={parts.filter((p) => p.name !== 'Lid')} />
          <Lid parts={parts.filter((p) => p.name === 'Lid')} open={isOpen} instant={reducedMotion} />
          {isOpen && <Crystals key={opened} count={burst} still={reducedMotion} />}
          <Meter running={!isOpen && phase === 'playing'} slow={reducedMotion} luck={luck} needle={needle} />
        </>
      }
    >
      <Stats items={[['Relics', `${relics} of ${GOAL}`], ['Chests opened', `${opened} of ${CHESTS}`], ['Streak', streak]]} />
      <div className="relative h-5 max-w-md rounded-full overflow-hidden bg-slate-700" aria-hidden="true">
        <div className="absolute inset-y-0 left-1/2 right-0 bg-teal-700" />
        <div className="absolute inset-y-0 left-3/4 right-0 bg-amber-500" />
        <div ref={needle} className="absolute inset-y-0 left-0 w-1 bg-white" />
      </div>
      <Message>{table ? message : 'Running your relic function…'}</Message>
      {phase !== 'playing' ? (
        <button type="button" className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm" onClick={restart}>Play again</button>
      ) : isOpen ? (
        <button type="button" className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm" onClick={() => setBurst(0)}>Next chest</button>
      ) : (
        <button type="button" disabled={!table} className="duo-btn duo-btn-gold px-5 py-2.5 text-sm" onClick={stop}>Open chest</button>
      )}
    </GameFrame>
  );
}

interface MeterProps {
  running: boolean;
  slow: boolean;
  luck: React.RefObject<number>;
  needle: React.RefObject<HTMLDivElement | null>;
}

/** Drives the needle from the render loop, so it moves without re-rendering the game. */
function Meter({ running, slow, luck, needle }: MeterProps) {
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!running) return;
    time.current += Math.min(delta, 0.05);
    luck.current = 50 - 50 * Math.cos(time.current * (slow ? 1.5 : 3));
    if (needle.current) needle.current.style.left = `calc(${luck.current}% - ${luck.current / 25}px)`;
  });
  return null;
}

function Lid({ parts, open, instant }: { parts: GameProps['parts']; open: boolean; instant: boolean }) {
  const hinge = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!hinge.current) return;
    const target = open ? -1.9 : 0;
    const now = hinge.current.rotation.x;
    hinge.current.rotation.x = instant ? target : now + (target - now) * Math.min(1, delta * 7);
  });
  return (
    <group ref={hinge} position={HINGE}>
      <group position={[-HINGE[0], -HINGE[1], -HINGE[2]]}><PlayerModel parts={parts} /></group>
    </group>
  );
}

function Crystals({ count, still }: { count: number; still: boolean }) {
  const orbit = useRef<Group>(null);
  const time = useRef(still ? 1 : 0);
  useFrame((_, delta) => {
    if (!orbit.current || still) return;
    time.current = Math.min(1, time.current + delta * 1.6);
    orbit.current.rotation.y += delta * 1.3;
    orbit.current.scale.setScalar(1 - (1 - time.current) ** 3);
  });
  return (
    <group ref={orbit} position={[0, 2, 0]}>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(angle) * 0.95, (i % 2) * 0.35, Math.sin(angle) * 0.95]} castShadow>
            <octahedronGeometry args={[0.24]} />
            <meshStandardMaterial color={['#5eead4', '#fcd34d', '#fb7185'][i % 3]} emissive={['#0f766e', '#b45309', '#9f1239'][i % 3]} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}
