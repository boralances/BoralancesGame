'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { capstoneById, type CapstoneId } from '@/data/capstones';
import { useGameStore } from '@/store/useGameStore';
import type { GameProps } from './GameFrame';
import { callFormula, graphEffects, modelFor, type CapstoneWork, type GraphEffects } from './work';
import ChestGame from './games/ChestGame';
import HoverGame from './games/HoverGame';
import ReactorGame from './games/ReactorGame';
import RelayGame from './games/RelayGame';
import TurretGame from './games/TurretGame';
import VaultGame from './games/VaultGame';

const GAMES: Record<CapstoneId, ComponentType<GameProps>> = {
  'turret-defense': TurretGame,
  'cyber-vault': VaultGame,
  'hover-pad': HoverGame,
  'loot-chest': ChestGame,
  'solar-relay': RelayGame,
  'reactor-boss': ReactorGame,
};

interface CapstoneGameProps {
  projectId: CapstoneId;
  work: CapstoneWork;
  onWin: () => void;
  onEditCode: () => void;
}

export default function CapstoneGame({ projectId, work, onWin, onEditCode }: CapstoneGameProps) {
  const project = capstoneById.get(projectId)!;
  const reducedMotion = useGameStore((s) => s.reducedMotion);
  const parts = useMemo(() => modelFor(project, work), [project, work]);
  const [effects, setEffects] = useState<GraphEffects | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    graphEffects(project, work).then(
      (result) => live && setEffects(result),
      (e) => live && setError(String(e instanceof Error ? e.message : e))
    );
    return () => {
      live = false;
    };
  }, [project, work]);

  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const code = work.code ?? '';
  const call = useCallback(
    async (calls: (number | string)[][]) => {
      const current = new AbortController();
      controller.current = current;
      try {
        return await callFormula(project, code, calls, current.signal);
      } catch (e) {
        if (!current.signal.aborted) setError(e instanceof Error ? e.message : String(e));
        throw e;
      }
    },
    [project, code]
  );

  if (error)
    return (
      <div role="alert" className="h-full p-6 flex flex-col items-center justify-center gap-4 text-center">
        <h2 className="text-lg font-bold">Your function could not run</h2>
        <p className="max-w-md text-sm text-slate-300 break-words">{error}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className="duo-btn duo-btn-cyan px-4 py-2.5 text-sm" onClick={() => { setError(null); setAttempt(attempt + 1); }}>Try again</button>
          <button type="button" className="duo-btn duo-btn-slate px-4 py-2.5 text-sm" onClick={onEditCode}>Edit the code</button>
        </div>
      </div>
    );
  if (!effects) return <p role="status" className="p-6 text-sm text-slate-300">Running your graph…</p>;
  const Game = GAMES[projectId];
  return <Game key={attempt} parts={parts} effects={effects} call={call} reducedMotion={reducedMotion} onWin={onWin} />;
}
