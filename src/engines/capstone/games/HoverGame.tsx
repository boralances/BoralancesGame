'use client';

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { PlayerModel } from '../PlayerModel';
import { Floor, GameFrame, Message, Stats, useFormulaTable, type GameProps } from '../GameFrame';

/** Each ring sits at the height a pod with this load reaches at `speed`. */
const RINGS = [
  { mass: 2, drag: 0.1, speed: 284 },
  { mass: 3, drag: 0.2, speed: 216 },
  { mass: 2, drag: 0.4, speed: 162 },
  { mass: 4, drag: 0, speed: 203 },
];
const MIN_POWER = 30;
const POWERS = 100 - MIN_POWER + 1;
const TOLERANCE = 0.06;
const GRAVITY = 6;
const PAD_TOP = 0.75;
const RING_X = 3;
const height = (speed: number) => (speed / 40) ** 2 / (2 * GRAVITY);

export default function HoverGame({ parts, effects, call, onWin }: GameProps) {
  const speeds = useFormulaTable(call, () =>
    RINGS.flatMap(({ mass, drag }) =>
      Array.from({ length: POWERS }, (_, i) => [mass, (effects.impulse * (MIN_POWER + i)) / 100, drag])
    )
  );
  const [ring, setRing] = useState(0);
  const [power, setPower] = useState(50);
  const [flight, setFlight] = useState<number | null>(null);
  const [message, setMessage] = useState('Set the power so the launch speed matches the ring.');
  const done = ring === RINGS.length;
  const target = RINGS[Math.min(ring, RINGS.length - 1)];
  const speed = speeds && !done ? speeds[ring * POWERS + power - MIN_POWER] : 0;

  const land = () => {
    const off = (flight ?? 0) - target.speed;
    setFlight(null);
    if (Math.abs(off) > target.speed * TOLERANCE)
      return setMessage(`${off > 0 ? 'Too high' : 'Too low'}. You launched at ${flight}, and this ring needs about ${target.speed}.`);
    setRing(ring + 1);
    if (ring + 1 === RINGS.length) {
      setMessage('All four rings cleared.');
      onWin();
    } else setMessage(`Through the ring. ${effects.prints[0]}.`);
  };

  return (
    <GameFrame
      camera={[2.6, 3.6, 10]}
      lookAtY={2.4}
      label={done ? 'All rings cleared' : `Launch pad and ring ${ring + 1} of ${RINGS.length}`}
      scene={
        <>
          <Floor />
          <PlayerModel parts={parts} />
          {RINGS.map((r, i) =>
            i === ring || i === ring + 1 ? (
              <mesh key={i} position={[RING_X, PAD_TOP + height(r.speed), 0]} rotation-y={Math.PI / 2}>
                <torusGeometry args={[0.6, 0.07, 12, 40]} />
                <meshStandardMaterial color={i === ring ? '#facc15' : '#475569'} emissive={i === ring ? '#a16207' : '#000'} />
              </mesh>
            ) : null
          )}
          <Pod key={ring} speed={flight} onLand={land} />
        </>
      }
    >
      <Stats
        items={
          done
            ? [['Rings cleared', `${RINGS.length} of ${RINGS.length}`]]
            : [
                ['Ring', `${ring + 1} of ${RINGS.length}`],
                ['Mass', target.mass],
                ['Drag', target.drag],
                ['Ring needs speed', target.speed],
                ['Your function returns', speeds ? speed : 'Running…'],
              ]
        }
      />
      <Message>{message}</Message>
      {done ? (
        <button type="button" className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm" onClick={() => { setRing(0); setMessage('Back to the first ring.'); }}>
          Play again
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-3 text-sm text-slate-200">
            Power {power}%
            <input type="range" min={MIN_POWER} max={100} value={power} disabled={flight !== null} onChange={(e) => setPower(Number(e.target.value))} className="w-48 accent-teal-300" />
          </label>
          <button
            type="button"
            disabled={!speeds || flight !== null}
            className="duo-btn duo-btn-orange px-5 py-2.5 text-sm"
            onClick={() => {
              setMessage('Pod away.');
              setFlight(speed);
            }}
          >
            Launch pod
          </button>
        </div>
      )}
    </GameFrame>
  );
}

function Pod({ speed, onLand }: { speed: number | null; onLand: () => void }) {
  const group = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_, delta) => {
    const pod = group.current;
    if (!pod) return;
    if (speed === null) {
      time.current = 0;
      pod.position.set(0, PAD_TOP + 0.3, 0);
      return;
    }
    time.current += Math.min(delta, 0.05);
    const up = Math.max(1, speed / 40);
    const total = (2 * up) / GRAVITY;
    const t = Math.min(time.current, total);
    // The top of the arc always lines up with the ring, so only the height can miss.
    pod.position.set((t / total) * RING_X * 2, PAD_TOP + 0.3 + up * t - (GRAVITY * t * t) / 2, 0);
    if (t === total) onLand();
  });
  return (
    <group ref={group} position={[0, PAD_TOP + 0.3, 0]}>
      <mesh castShadow scale={[1, 0.5, 1]}>
        <sphereGeometry args={[0.42, 28, 18]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh position-y={0.16}>
        <sphereGeometry args={[0.2, 20, 14]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0369a1" />
      </mesh>
    </group>
  );
}
