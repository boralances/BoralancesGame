import type { GameState } from '@/store/useGameStore';
import { byContract } from '@/data/jobs';
import { getLessonById } from '@/data/lessons';

export const SKILLS = ['Coding', '3D design', 'Blueprints', 'Algorithms', 'Typing'];
const DAY_MS = 86_400_000;

export const starredCount = (stars: Record<string, number>) => Object.values(stars).filter((n) => n > 0).length;

/** One point per lesson, contract, CPU level or typing page. Order follows SKILLS. */
export function skillScores(s: GameState): number[] {
  const tracks = [
    ...s.completedLessonIds.map((id) => getLessonById(id)?.track),
    ...s.completedJobs.map((id) => byContract.get(id)?.track),
  ];
  const count = (track: string) => tracks.filter((t) => t === track).length;
  return [
    count('coding'),
    count('blender'),
    count('blueprints'),
    s.computeItCompleted.length,
    starredCount(s.writingPageStars) + count('writing'),
  ];
}

export function heatTier(xp: number): 0 | 1 | 2 | 3 | 4 {
  if (xp >= 500) return 4;
  if (xp >= 250) return 3;
  if (xp >= 100) return 2;
  return xp > 0 ? 1 : 0;
}

export interface HeatDay {
  iso: string;
  xp: number;
  tier: 0 | 1 | 2 | 3 | 4;
}

/** The last 13 weeks (91 days) ending on `todayIso`, oldest first. */
export function heatmapDays(history: Record<string, number>, todayIso: string): HeatDay[] {
  const end = Date.parse(`${todayIso}T00:00:00Z`);
  return Array.from({ length: 91 }, (_, i) => {
    const iso = new Date(end - (90 - i) * DAY_MS).toISOString().slice(0, 10);
    const xp = history[iso] ?? 0;
    return { iso, xp, tier: heatTier(xp) };
  });
}
