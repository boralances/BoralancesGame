import { BLITZ_POOL, type BlitzPrompt, type BlitzTrack } from '@/data/blitzPrompts';
import { isPrimaryMod, type OsMode } from './keymap';

export type BlitzMode = 'all' | 'blender' | 'blueprints' | 'coding' | 'survival';

export interface BlitzRun {
  score: number;
  avgMs: number;
  /** Score at the end of each second. */
  pace: number[];
}

export const BLITZ_MODES: { id: BlitzMode; label: string; track?: BlitzTrack }[] = [
  { id: 'all', label: 'All Studio' },
  { id: 'blender', label: 'Blender', track: 'Blender' },
  { id: 'blueprints', label: 'UE5 Blueprints', track: 'UE5 Blueprints' },
  { id: 'coding', label: 'VS Code', track: 'VS Code' },
  { id: 'survival', label: 'Endless Survival' },
];
export const BLITZ_SECONDS = 60;
export const SURVIVAL_LIVES = 3;
export const MAX_PACE_SECONDS = 600;

export function promptPool(mode: BlitzMode): BlitzPrompt[] {
  const track = BLITZ_MODES.find((m) => m.id === mode)?.track;
  return track ? BLITZ_POOL.filter((p) => p.track === track) : BLITZ_POOL;
}

/** Every prompt once in random order, never opening with the one just answered. */
export function shuffledPrompts(mode: BlitzMode, last?: string, random = Math.random): BlitzPrompt[] {
  const deck = [...promptPool(mode)];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  if (deck[0].id === last) deck.push(deck.shift()!);
  return deck;
}

export const promptKeys = (prompt: BlitzPrompt, osMode: OsMode): string[] => (osMode === 'mac' && prompt.macKeys) || prompt.keys;

export function blitzMultiplier(combo: number): 1 | 2 | 3 | 5 {
  return combo >= 12 ? 5 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1;
}

/** Survival gives 7 seconds for the first prompts and tightens to 2. */
export const survivalLimitMs = (answered: number): number => Math.max(2000, 7000 - answered * 125);

/** Writes the score into every second up to now, so a second without an answer keeps the old score. */
export function recordPace(pace: number[], elapsedMs: number, score: number): void {
  const second = Math.min(MAX_PACE_SECONDS, Math.floor(elapsedMs / 1000));
  while (pace.length < second) pace.push(score);
}

/** The best run's score at this moment, moving evenly within each second. */
export function ghostScore(pace: number[], elapsedMs: number): number {
  if (!pace.length) return 0;
  const at = elapsedMs / 1000;
  const second = Math.floor(at);
  if (second >= pace.length) return pace[pace.length - 1];
  const before = second === 0 ? 0 : pace[second - 1];
  return before + (pace[second] - before) * (at - second);
}

const NAMED: Record<string, string[]> = {
  Up: ['ArrowUp'], Down: ['ArrowDown'], Tab: ['Tab'], Enter: ['Enter', 'NumpadEnter'], Space: ['Space'], Delete: ['Delete'],
  Numpad1: ['Numpad1', 'Digit1'], Numpad3: ['Numpad3', 'Digit3'], Numpad7: ['Numpad7', 'Digit7'],
};

type ChordEvent = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>;

/**
 * Compares a key press with shortcut tokens. All modifiers must match.
 * Letters follow the typed letter. When that is not A to Z (Alt on a Mac, ı on a Turkish keyboard) the key's position decides.
 */
export function matchesChord(e: ChordEvent, tokens: string[], osMode: OsMode): boolean {
  const key = tokens[tokens.length - 1];
  if (tokens.includes('Mod') !== isPrimaryMod(e, osMode) || tokens.includes('Alt') !== e.altKey) return false;
  // A Turkish keyboard types the slash with Shift+7.
  if (key === '/' && e.key === '/') return true;
  if (tokens.includes('Shift') !== e.shiftKey) return false;
  if (key === '/') return e.code === 'Slash';
  if (/^F\d+$/.test(key)) return e.key === key;
  if (NAMED[key]) return NAMED[key].includes(e.code) || NAMED[key].includes(e.key);
  if (/^\d$/.test(key)) return e.code === 'Digit' + key || e.code === 'Numpad' + key;
  const typed = e.key === 'İ' ? 'i' : e.key.toLowerCase();
  return /^[a-z]$/.test(typed) ? typed === key.toLowerCase() : e.code === 'Key' + key;
}

export const isModifierKey = (key: string): boolean => /^(Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn|Unidentified)$/.test(key);
