'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Status';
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
      <div role="alert" className="h-full grid place-items-center">
        <EmptyState
          icon={<CircleAlert />}
          title="Your function could not run"
          action={
            <>
              <Button variant="primary" onClick={() => { setError(null); setAttempt(attempt + 1); }}>Try again</Button>
              <Button onClick={onEditCode}>Edit the code</Button>
            </>
          }
        >
          <span className="break-words">{error}</span>
        </EmptyState>
      </div>
    );
  if (!effects) return <p role="status" className="ui-body p-6">Running your graph…</p>;
  const Game = GAMES[projectId];
  return <Game key={attempt} parts={parts} effects={effects} call={call} reducedMotion={reducedMotion} onWin={onWin} />;
}
