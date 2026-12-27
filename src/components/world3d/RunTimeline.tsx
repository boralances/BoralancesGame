'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { History, Pause, Play, RotateCcw, StepBack, StepForward, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useGameStore, useHydrated } from '@/store/useGameStore';

interface RunTimelineProps {
  /** Last frame number of the compiled run; 0 before the first run. */
  last: number;
  index: number;
  state: 'ready' | 'running' | 'paused' | 'replaying';
  fast: boolean;
  /** What the main button says while nothing runs. */
  runLabel: string;
  canRun: boolean;
  canStep: boolean;
  stepLabel?: string;
  onRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onSeek: (frame: number) => void;
  onSpeed: () => void;
  /** Present when a finished run can be watched again. */
  onReplay?: () => void;
  /** Present once the level is won. */
  onResults?: () => void;
}

/** The only run controls of the arena and the level builder. Seeking never costs hearts or pays rewards. */
export function RunTimeline({ last, index, state, fast, runLabel, canRun, canStep, stepLabel = 'Step', onRun, onStep, onReset, onSeek, onSpeed, onReplay, onResults }: RunTimelineProps) {
  const hydrated = useHydrated();
  const osMode = useGameStore((s) => s.osMode);
  const mac = hydrated && osMode === 'mac';
  const idle = last === 0;
  const playing = state === 'running' || state === 'replaying';
  return (
    <div role="group" aria-label="Run timeline" className="quest-dock">
      <div className="quest-dock-bar">
        <span className="quest-dock-main">
          <Button
            variant="primary"
            data-guide="quest-run"
            disabled={!playing && !canRun}
            title={mac ? '⌘ Enter' : 'Ctrl+Enter'}
            className="min-w-32 flex-1"
            icon={playing ? <Pause className="fill-current" aria-hidden="true" /> : <Play className="fill-current" aria-hidden="true" />}
            onClick={onRun}
          >
            {playing ? 'Pause' : state === 'paused' ? 'Resume' : runLabel}
          </Button>
          <Button disabled={!canStep} title="Run one action" icon={<StepForward aria-hidden="true" />} onClick={onStep}>{stepLabel}</Button>
          <Button variant="ghost" title={mac ? '⌥ R' : 'Alt+R'} icon={<RotateCcw aria-hidden="true" />} onClick={onReset}>Reset</Button>
        </span>
        <span className="quest-dock-scrub">
          <IconButton side="top" label="Step back one frame" disabled={idle || index === 0} onClick={() => onSeek(index - 1)}>
            <StepBack aria-hidden="true" />
          </IconButton>
          <input
            type="range"
            className="quest-range"
            min={0}
            max={Math.max(1, last)}
            value={index}
            disabled={idle}
            aria-label="Run timeline position"
            aria-valuetext={idle ? 'No run yet' : `Frame ${index} of ${last}`}
            style={{ '--at': `${idle ? 0 : (index / last) * 100}%` } as CSSProperties}
            onChange={(e) => onSeek(e.target.valueAsNumber)}
          />
          <span className="ui-micro min-w-11 text-right">{index}/{last}</span>
          <button type="button" className="ui-btn ui-btn-ghost ui-num min-w-11 px-2" aria-label={`Speed ${fast ? '2x' : '1x'}`} aria-pressed={fast} title="Playback speed" onClick={onSpeed}>
            {fast ? '2x' : '1x'}
          </button>
          {onReplay && (
            <IconButton side="top" label="Watch the last run again" onClick={onReplay}>
              <History aria-hidden="true" />
            </IconButton>
          )}
          {onResults && (
            <IconButton side="end" className="quest-tip-up" label="Show results" onClick={onResults}>
              <Trophy aria-hidden="true" />
            </IconButton>
          )}
        </span>
      </div>
    </div>
  );
}

/** Ctrl or Cmd+Enter runs or pauses, Alt+R resets. A held key counts once. */
export function useTransportKeys(onRun: () => void, onReset: () => void) {
  const latest = useRef({ onRun, onReset });
  latest.current = { onRun, onReset };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const run = (e.ctrlKey || e.metaKey) && e.key === 'Enter';
      if (!run && !(e.altKey && !e.ctrlKey && e.code === 'KeyR')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (run) latest.current.onRun();
      else latest.current.onReset();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
