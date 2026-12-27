'use client';

import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, PointLight } from 'three';
import { PlayerModel } from '../PlayerModel';
import { Button } from '@/components/ui/Button';
import { Floor, GameFrame, Message, Stats, type GameProps, type Phase } from '../GameFrame';

const GOAL = 20;
const COLD = 300;
const START = 500;
const LOADS = [40, 42, 48, 55, 60, 66, 70, 72, 66, 58, 48, 40, 34, 30, 34, 42, 52, 62, 70, 74, 68, 58, 46, 36];

export default function ReactorGame({ parts, effects, call, reducedMotion, onWin }: GameProps) {
  const critical = effects.compare[1];
  const [phase, setPhase] = useState<Phase>('ready');
  const [coolant, setCoolant] = useState(50);
  const [temp, setTemp] = useState(START);
  const [tick, setTick] = useState(0);
  const [stable, setStable] = useState(0);
  const [emergencies, setEmergencies] = useState(1);
  const [message, setMessage] = useState('Load heats the core. Coolant brings it down. Both change once a second.');
  const coolantNow = useRef(coolant);
  coolantNow.current = coolant;
  const load = LOADS[tick % LOADS.length];

  useEffect(() => {
    if (phase !== 'playing') return;
    let live = true;
    const timer = setTimeout(async () => {
      let next: number;
      try {
        [next] = await call([[temp, coolantNow.current, load]]);
      } catch {
        return;
      }
      if (!live) return;
      setTick(tick + 1);
      if (next >= critical) {
        if (!emergencies) {
          setTemp(next);
          setPhase('lost');
          return setMessage(`The core reached ${next}°. Raise the coolant before the load peaks.`);
        }
        // The player's overheat graph buys one recovery.
        setEmergencies(0);
        setTemp(critical - 150);
        return setMessage(`${effects.prints.join('. ')}. That was your only emergency flush.`);
      }
      setTemp(next);
      if (next < COLD) return setMessage(`Too cold at ${next}°. The core needs at least ${COLD}°.`);
      setStable(stable + 1);
      if (stable + 1 >= GOAL) {
        setPhase('won');
        setMessage('The reactor is stable.');
        onWin();
      } else setMessage(next > critical - 100 ? 'Close to critical. Add coolant.' : 'Stable.');
    }, 1000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [phase, tick, temp, stable, emergencies, load, critical, call, effects, onWin]);

  const start = () => {
    setTemp(START);
    setTick(0);
    setStable(0);
    setEmergencies(1);
    setCoolant(50);
    setMessage('Reactor online.');
    setPhase('playing');
  };
  const heat = Math.max(0, Math.min(1, (temp - COLD) / (critical - COLD)));

  return (
    <GameFrame
      camera={[4.2, 3.6, 5.6]}
      lookAtY={1.1}
      label={`Reactor core at ${temp} degrees`}
      scene={
        <>
          <Floor />
          <PlayerModel parts={parts.filter((p) => p.name !== 'Core')} />
          <Core parts={parts.filter((p) => p.name === 'Core')} heat={heat} still={reducedMotion || phase !== 'playing'} />
        </>
      }
    >
      <Stats
        items={[
          ['Temperature', `${temp}°`],
          ['Load', load],
          ['Stable for', `${stable} of ${GOAL} s`],
          ['Emergency flush', emergencies ? 'Ready' : 'Used'],
        ]}
      />
      <div className="relative h-3 max-w-md rounded-full overflow-hidden border border-line bg-well" role="meter" aria-label="Core temperature" aria-valuemin={0} aria-valuemax={critical} aria-valuenow={Math.min(critical, temp)}>
        <div className="h-full transition-[width] duration-300" style={{ width: `${Math.min(100, (100 * temp) / critical)}%`, background: temp < COLD ? 'var(--info)' : heat > 0.78 ? 'var(--bad)' : 'var(--ok)' }} />
      </div>
      <Message>{message}</Message>
      {phase === 'playing' ? (
        <label className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
          Coolant {coolant}
          <input type="range" min={0} max={100} value={coolant} onChange={(e) => setCoolant(Number(e.target.value))} className="w-64 accent-accent" />
        </label>
      ) : (
        <Button variant="primary" className="min-h-10" onClick={start}>{phase === 'ready' ? 'Start reactor' : 'Play again'}</Button>
      )}
    </GameFrame>
  );
}

function Core({ parts, heat, still }: { parts: GameProps['parts']; heat: number; still: boolean }) {
  const group = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  useFrame(({ clock }, delta) => {
    if (group.current && !still) group.current.rotation.y += delta * (0.4 + heat * 2);
    if (light.current) {
      light.current.color.setHSL(0.42 - heat * 0.42, 0.9, 0.55);
      light.current.intensity = 12 + heat * 40 + (still ? 0 : Math.sin(clock.elapsedTime * 5) * 3);
    }
  });
  return (
    <>
      <group ref={group}><PlayerModel parts={parts} /></group>
      <pointLight ref={light} position={[0, 2.4, 0.9]} />
    </>
  );
}
