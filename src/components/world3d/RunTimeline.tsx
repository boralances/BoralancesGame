'use client';

import React from 'react';
import { Pause, Play, SkipBack, StepBack, StepForward, Trophy } from 'lucide-react';

interface RunTimelineProps {
  /** Last frame number of the compiled run; 0 before the first run. */
  last: number;
  index: number;
  playing: boolean;
  fast: boolean;
  onSeek: (frame: number) => void;
  onPlay: () => void;
  onSpeed: () => void;
  /** Present once the level is won. */
  onResults?: () => void;
}

/** Scrubs through a finished or paused run. Seeking never costs hearts or pays rewards. */
export function RunTimeline({ last, index, playing, fast, onSeek, onPlay, onSpeed, onResults }: RunTimelineProps) {
  const idle = last === 0;
  const button = 'grid place-items-center shrink-0 w-8 h-8 rounded-lg border border-white/15 bg-white/5 text-cyan-100 hover:bg-white/15 disabled:opacity-40';
  const icon = 'w-3.5 h-3.5';
  return (
    <div role="group" aria-label="Run timeline" className="shrink-0 px-3 py-1.5 bg-[#090e1b] border-t border-white/10 flex items-center gap-1.5 text-xs text-cyan-100">
      <button type="button" className={button} disabled={idle || index === 0} aria-label="First frame" title="First frame" onClick={() => onSeek(0)}>
        <SkipBack className={icon} aria-hidden="true" />
      </button>
      <button type="button" className={button} disabled={idle || index === 0} aria-label="Step back one frame" title="Step back" onClick={() => onSeek(index - 1)}>
        <StepBack className={icon} aria-hidden="true" />
      </button>
      <button type="button" className={button} disabled={idle} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'} onClick={onPlay}>
        {playing ? <Pause className={icon} aria-hidden="true" /> : <Play className={icon} aria-hidden="true" />}
      </button>
      <button type="button" className={button} disabled={idle || index >= last} aria-label="Step forward one frame" title="Step forward" onClick={() => onSeek(index + 1)}>
        <StepForward className={icon} aria-hidden="true" />
      </button>
      <input
        type="range"
        className="flex-1 min-w-0 accent-cyan-300 disabled:opacity-40"
        min={0}
        max={Math.max(1, last)}
        value={index}
        disabled={idle}
        aria-label="Run timeline position"
        aria-valuetext={idle ? 'No run yet' : `Frame ${index} of ${last}`}
        onChange={(e) => onSeek(e.target.valueAsNumber)}
      />
      <span className="shrink-0 min-w-10 text-right font-mono tabular-nums">{index}/{last}</span>
      <button type="button" className={`${button} font-mono font-bold ${fast ? 'border-amber-300/60 text-amber-200' : ''}`} aria-label={`Speed ${fast ? '2x' : '1x'}`} title="Playback speed" onClick={onSpeed}>
        {fast ? '2x' : '1x'}
      </button>
      {onResults && (
        <button type="button" className={button} aria-label="Show results" title="Show results" onClick={onResults}>
          <Trophy className={icon} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
