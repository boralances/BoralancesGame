import { CircleCheck, CircleDashed, CirclePause, CircleX, Keyboard, LoaderCircle } from 'lucide-react';
import { Badge, type Tone } from '@/components/ui/Badge';

export type RunState =
  | { phase: 'idle' }
  | { phase: 'input' }
  | { phase: 'running'; wasm: boolean }
  | { phase: 'finished'; ms: number }
  | { phase: 'stopped' }
  | { phase: 'failed' };

export const IDLE: RunState = { phase: 'idle' };

const LOOKS: Record<RunState['phase'], [Tone, typeof CircleCheck]> = {
  idle: ['neutral', CircleDashed],
  input: ['info', Keyboard],
  running: ['warn', LoaderCircle],
  finished: ['ok', CircleCheck],
  stopped: ['neutral', CirclePause],
  failed: ['bad', CircleX],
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

export function RunStatusPill({ state, className }: { state: RunState; className?: string }) {
  const [tone, Icon] = LOOKS[state.phase];
  return (
    <Badge role="status" data-run-state={state.phase} tone={tone} className={className} icon={<Icon aria-hidden="true" className={state.phase === 'running' ? 'animate-spin' : ''} />}>
      {label(state)}
    </Badge>
  );
}
