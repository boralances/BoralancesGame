import React from 'react';
import { ArrowUp, ChevronsUp, CornerUpLeft, CornerUpRight, Gem, type LucideIcon } from 'lucide-react';
import type { WorldAction } from '@/data/world3dLevels';
import { skills } from './skills';

export interface Command {
  type: WorldAction;
  label: string;
  help: string;
}

/** The five moves every level can be solved with. */
export const CORE_COMMANDS: Array<Command & { icon: LucideIcon }> = [
  { type: 'move', label: 'Move forward', help: 'Walk one tile forward.', icon: ArrowUp },
  { type: 'turnLeft', label: 'Turn left', help: 'Turn left on the spot.', icon: CornerUpLeft },
  { type: 'turnRight', label: 'Turn right', help: 'Turn right on the spot.', icon: CornerUpRight },
  { type: 'jump', label: 'Jump gap', help: 'Leap over one tile and land two ahead.', icon: ChevronsUp },
  { type: 'collect', label: 'Collect gem', help: 'Pick up the gem on this tile.', icon: Gem },
];

export const HELPER_COMMANDS: Command[] = [
  { type: 'turnAround', label: 'Turn around', help: 'Face the other way in one action.' },
  { type: 'safeMove', label: 'Safe move', help: 'Walk only if the next tile is open.' },
  { type: 'jumpGap', label: 'Jump if gap', help: 'Leap only if there is a hazard ahead.' },
  { type: 'scan', label: 'Scan ahead', help: 'Read the next tile without moving.' },
  ...skills.map(([type, , label, help]) => ({ type, label, help })),
];

const COMMANDS = new Map<WorldAction, Command>([...CORE_COMMANDS, ...HELPER_COMMANDS].map((c) => [c.type, c]));

export const commandLabel = (type: WorldAction) => COMMANDS.get(type)?.label ?? type;

export function findHelpers(search: string): Command[] {
  const text = search.trim().toLowerCase();
  return HELPER_COMMANDS.filter((c) => `${c.label} ${c.type} ${c.help}`.toLowerCase().includes(text));
}

const TONES: Partial<Record<WorldAction, string>> = {
  move: 'bg-sky-500/20 border-sky-400/60 text-sky-100',
  turnLeft: 'bg-violet-500/20 border-violet-400/60 text-violet-100',
  turnRight: 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-100',
  jump: 'bg-amber-500/20 border-amber-400/60 text-amber-100',
  collect: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100',
};
export const commandTone = (type: WorldAction) => TONES[type] ?? 'bg-teal-500/15 border-teal-400/40 text-teal-100';
