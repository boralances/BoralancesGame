import { LEVELS_PER_WORLD, WORLD3D_TOTAL_LEVELS } from '@/data/world3dLevels';

export type QuestFilter = 'all' | 'unfinished' | 'improve' | 'bosses';
export type StarMap = Record<number, number>;

export const QUEST_FILTERS: Array<{ id: QuestFilter; label: string; hint: string }> = [
  { id: 'all', label: 'All', hint: 'Every level in this world' },
  { id: 'unfinished', label: 'Unfinished', hint: 'Levels you have not cleared' },
  { id: 'improve', label: 'Under 3 stars', hint: 'Cleared with 1 or 2 stars' },
  { id: 'bosses', label: 'Bosses', hint: 'Boss levels only' },
];

/** Same rule as getWorld3DLevel, without building the level. */
export function isBossLevel(level: number): boolean {
  return level % 10 === 0 || level % 25 === 0;
}

export function matchesFilter(filter: QuestFilter, level: number, stars: StarMap): boolean {
  const earned = stars[level] ?? 0;
  if (filter === 'unfinished') return earned <= 0;
  if (filter === 'improve') return earned > 0 && earned < 3;
  if (filter === 'bosses') return isBossLevel(level);
  return true;
}

export function parseFilter(text: string | null): QuestFilter {
  return QUEST_FILTERS.find((f) => f.id === text)?.id ?? 'all';
}

export function parseWorld(text: string | null): number | null {
  const world = Number(text);
  return Number.isInteger(world) && world >= 1 && world <= WORLD3D_TOTAL_LEVELS / LEVELS_PER_WORLD ? world : null;
}

export function levelsInWorld(world: number, filter: QuestFilter, stars: StarMap): number[] {
  const first = (world - 1) * LEVELS_PER_WORLD + 1;
  return Array.from({ length: LEVELS_PER_WORLD }, (_, i) => first + i).filter((n) => matchesFilter(filter, n, stars));
}

/** Per world, in one pass over all levels: how many are cleared and how many match the filter. */
export function summarizeWorlds(filter: QuestFilter, stars: StarMap): Array<{ done: number; matches: number }> {
  const worlds = Array.from({ length: WORLD3D_TOTAL_LEVELS / LEVELS_PER_WORLD }, () => ({ done: 0, matches: 0 }));
  for (let n = 1; n <= WORLD3D_TOTAL_LEVELS; n++) {
    const world = worlds[Math.floor((n - 1) / LEVELS_PER_WORLD)];
    if ((stars[n] ?? 0) > 0) world.done++;
    if (matchesFilter(filter, n, stars)) world.matches++;
  }
  return worlds;
}
