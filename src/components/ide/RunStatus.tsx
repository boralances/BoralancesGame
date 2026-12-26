import React from 'react';

export type RunState =
  | { phase: 'idle' }
  | { phase: 'input' }
  | { phase: 'running'; wasm: boolean }
  | { phase: 'finished'; ms: number }
  | { phase: 'stopped' }
  | { phase: 'failed' };

export const IDLE: RunState = { phase: 'idle' };

const TONES: Record<RunState['phase'], string> = {
  input: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
  idle: 'bg-white/5 border-white/10 text-slate-300',
  running: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
  finished: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
  stopped: 'bg-white/5 border-white/10 text-amber-200',
  failed: 'bg-rose-500/15 border-rose-400/40 text-rose-300',
};

function label(state: RunState) {
  switch (state.phase) {
    case 'input':
      return 'Waiting for input';
    case 'running':
      return state.wasm ? 'Running WASM…' : 'Running…';
    case 'finished':
      return `Finished in ${state.ms} ms`;
    case 'stopped':
      return 'Stopped';
    case 'failed':
      return 'Failed';
    default:
      return 'Idle';
  }
}

export function RunStatusPill({ state }: { state: RunState }) {
  return (
    <span
      role="status"
      data-run-state={state.phase}
      className={`inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-mono font-semibold ${TONES[state.phase]}`}
    >
      <span
        aria-hidden="true"
        className={`rounded-full ${state.phase === 'running' ? 'animate-pulse' : ''}`}
        style={{ width: 6, height: 6, background: 'currentColor' }}
      />
      {label(state)}
    </span>
  );
}
