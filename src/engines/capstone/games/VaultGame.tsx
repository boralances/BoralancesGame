'use client';

import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { PlayerModel } from '../PlayerModel';
import { Floor, GameFrame, Message, Stats, type GameProps } from '../GameFrame';

const LOCKS = [7, 2, 9];

export default function VaultGame({ parts, effects, call, reducedMotion, onWin }: GameProps) {
  const [solved, setSolved] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Each lock shows a checksum. Enter a 4-digit code that your function accepts.');
  const input = useRef<HTMLInputElement>(null);
  const open = solved === LOCKS.length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || open) return;
    if (!/^[1-9]\d{3}$/.test(code)) return setMessage('Enter four digits. The first one cannot be 0.');
    if (used.includes(code)) return setMessage('That code already opened a lock. Find another one.');
    setBusy(true);
    try {
      const [accepted] = await call([[Number(code), LOCKS[solved]]]);
      if (accepted !== 1) setMessage(`Rejected. verifyAccessToken(${code}, ${LOCKS[solved]}) returned ${accepted}.`);
      else {
        setUsed([...used, code]);
        setSolved(solved + 1);
        setCode('');
        if (solved + 1 === LOCKS.length) {
          setMessage(`${effects.prints[0]}.`);
          onWin();
        } else setMessage(`Lock ${solved + 1} released.`);
      }
    } catch {
      setMessage('Your function did not finish.');
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };

  return (
    <GameFrame
      camera={[0, 2.4, 8]}
      lookAtY={1.3}
      label={open ? 'The airlock is open' : `Airlock with ${solved} of ${LOCKS.length} locks released`}
      scene={
        <>
          <Floor />
          <Door parts={parts} shift={((effects.moveX / 100) * solved) / LOCKS.length} instant={reducedMotion} />
          <pointLight position={[0, 1.3, -1.6]} color="#5eead4" intensity={open ? 40 : 8} />
          <mesh position={[0, 1.2, -2.4]}>
            <icosahedronGeometry args={[0.6, 0]} />
            <meshStandardMaterial color="#5eead4" emissive="#0d9488" emissiveIntensity={1.2} flatShading />
          </mesh>
          {LOCKS.map((lock, i) => (
            <mesh key={lock} position={[-0.6 + i * 0.6, 2.6, 0.42]}>
              <sphereGeometry args={[0.1, 16, 12]} />
              <meshStandardMaterial color={i < solved ? '#4ade80' : '#fb7185'} emissive={i < solved ? '#16a34a' : '#9f1239'} />
            </mesh>
          ))}
        </>
      }
    >
      <Stats items={[['Locks released', `${solved} of ${LOCKS.length}`], ['Checksum', open ? 'All clear' : LOCKS[solved]]]} />
      <Message>{message}</Message>
      {open ? (
        <button
          type="button"
          className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm"
          onClick={() => {
            setSolved(0);
            setUsed([]);
            setMessage('The airlock is sealed again.');
          }}
        >
          Play again
        </button>
      ) : (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-200">
            Access code
            <input
              ref={input}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="block mt-1 w-32 rounded-lg border border-slate-500 bg-slate-950 px-3 py-2 font-mono text-lg text-white"
            />
          </label>
          <button type="submit" disabled={busy} className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm">{busy ? 'Checking…' : 'Try code'}</button>
        </form>
      )}
    </GameFrame>
  );
}

function Door({ parts, shift, instant }: { parts: GameProps['parts']; shift: number; instant: boolean }) {
  const [current, setCurrent] = useState(0);
  useFrame((_, delta) => {
    if (current === shift) return;
    const next = instant ? shift : current + (shift - current) * Math.min(1, delta * 4);
    setCurrent(Math.abs(next - shift) < 0.004 ? shift : next);
  });
  return (
    <>
      <PlayerModel parts={parts.filter((p) => p.name !== 'Slab')} />
      {/* Both halves share one mirrored part, so one shift slides them apart. */}
      <PlayerModel parts={parts.filter((p) => p.name === 'Slab')} shiftX={current} />
    </>
  );
}
