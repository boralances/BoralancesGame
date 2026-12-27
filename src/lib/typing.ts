import { keyForChar, type KeyboardLayoutId } from './keyboardLayouts';

export type KeyCounts = Record<string, number>;

/** Adds one typed character. After a line break the next line's indentation is filled in, as an editor does. */
export function typeChar(target: string, typed: string, char: string): string {
  const next = typed + char;
  if (target[typed.length] !== '\n') return next;
  return next + (/^ */.exec(target.slice(next.length))?.[0] ?? '');
}

/** Removes one typed character, together with indentation that was filled in. */
export function eraseChar(target: string, typed: string): string {
  const line = typed.slice(target.lastIndexOf('\n', typed.length - 1) + 1);
  return /^ +$/.test(line) && line.length < typed.length ? typed.slice(0, typed.length - line.length - 1) : typed.slice(0, -1);
}

export interface PaceSample {
  second: number;
  wpm: number;
  accuracy: number;
}

/** Running totals at the end of each second. */
export interface PaceTotals {
  correct: number;
  errors: number;
}

const WPM_WINDOW_SECONDS = 3;

/** Speed over the last three seconds and accuracy so far, for every second. The last one ends at `finishedAt`, often mid-second. */
export function paceSamples(totals: PaceTotals[], finishedAt = totals.length): PaceSample[] {
  return totals.map(({ correct, errors }, i) => {
    const time = i === totals.length - 1 ? finishedAt : i + 1;
    const start = Math.max(0, i + 1 - WPM_WINDOW_SECONDS);
    const seconds = Math.max(0.5, time - start);
    const before = totals[start - 1]?.correct ?? 0;
    return {
      second: i + 1,
      wpm: Math.round(((correct - before) / 5) * (60 / seconds)),
      accuracy: correct + errors ? Math.round((correct / (correct + errors)) * 100) : 100,
    };
  });
}

export interface KeyHeat {
  hits: number;
  misses: number;
  /** Share of presses that went wrong, 0 to 1. */
  rate: number;
}

/** Hits and misses per physical key. Upper and lower case share a key. */
export function keyHeat(hits: KeyCounts, misses: KeyCounts, layout: KeyboardLayoutId): Map<string, KeyHeat> {
  const heat = new Map<string, KeyHeat>();
  for (const [counts, field] of [[hits, 'hits'], [misses, 'misses']] as const)
    for (const [char, count] of Object.entries(counts)) {
      const code = keyForChar(char, layout)?.code;
      if (!code) continue;
      const entry = heat.get(code) ?? { hits: 0, misses: 0, rate: 0 };
      entry[field] += count;
      entry.rate = entry.misses / (entry.hits + entry.misses);
      heat.set(code, entry);
    }
  return heat;
}

/** Characters to work on, worst first. A character missed once in two tries ranks above one missed twice in fifty. */
export function weakestChars(hits: KeyCounts, misses: KeyCounts, limit = 6): string[] {
  const score = (char: string) => (misses[char] / (misses[char] + (hits[char] ?? 0) + 3)) * Math.sqrt(misses[char]);
  return Object.keys(misses)
    .filter((char) => char !== '\n' && misses[char] > 0)
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

export const DRILL_LENGTH = 150;
const DRILL_WORDS =
  'about after again build camera change check class close code color craft debug design draft engine event every extra field final focus frame game graph group habit image index input jump key kernel layer level light logic loop major mesh model move native node object online open orbit paint panel phase pixel play power press print proxy queue quick quiet range ready render reset right rotate scale scene shape shift skill sound space speed stack start state style switch table timer track type unit value vector view voxel wave width wire world write yield zone zoom'.split(' ');

/** A drill of exactly 150 characters: short patterns of the weak characters mixed with words that contain them. */
export function buildDrill(weak: string[], random: () => number = Math.random): string {
  const chars = weak.filter((c) => c !== ' ' && c !== '\n');
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  // The first character comes up most often.
  const weighted = chars.flatMap((c, i) => Array<string>(Math.max(1, chars.length - i)).fill(c));
  let text = '';
  while (text.length < DRILL_LENGTH) {
    let chunk: string;
    if (!chars.length) chunk = pick(DRILL_WORDS);
    else {
      const char = pick(weighted);
      const words = DRILL_WORDS.filter((w) => w.includes(char.toLowerCase()));
      if (words.length && random() < 0.55) {
        const word = pick(words);
        chunk = char === char.toLowerCase() ? word : word.replaceAll(char.toLowerCase(), char);
      } else {
        const other = pick(chars);
        chunk = pick([char + char + other, char + other + char, char + other]);
      }
    }
    text += (text ? ' ' : '') + chunk;
  }
  // Never end on a space: the last character finishes the drill.
  return text.slice(0, DRILL_LENGTH).replace(/ $/, chars[0] ?? 'e');
}
