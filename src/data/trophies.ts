import type { GameState } from '@/store/useGameStore';
import { CAPSTONE_STAGE_COUNT } from '@/store/useGameStore';

export type TrophyProgressSource = Pick<
  GameState,
  | 'xp' | 'streak' | 'secretVaultUnlocked' | 'completedLessonIds' | 'writingPageStars' | 'defeatedBossIds'
  | 'blitzHighScore' | 'world3dStars' | 'savedMaps' | 'verifiedMaps' | 'completedJobs' | 'capstoneStages'
  | 'computeItCompleted' | 'speedRecords'
>;

export interface Trophy {
  id: string;
  title: string;
  detail: string;
  target: number;
  reward: number;
  measure: (s: TrophyProgressSource) => number;
}

const starred = (map: Record<string, number>) => Object.values(map).filter((stars) => stars > 0).length;
export const finishedCapstones = (stages: Record<string, number[]>) =>
  Object.values(stages).filter((done) => done.length >= CAPSTONE_STAGE_COUNT).length;
/** Finished daily races. Endless runs share the same record map under their own key. */
const dailyRaces = (records: Record<string, number>) =>
  Object.keys(records).filter((key) => key.startsWith('daily-')).length;

export const TROPHY_GROUPS: { name: string; trophies: Trophy[] }[] = [
  {
    name: 'Core Mastery',
    trophies: [
      { id: 'first-steps', title: 'First Spark', detail: 'Earn 50 XP', target: 50, reward: 20, measure: (s) => s.xp },
      { id: 'xp-hunter', title: 'XP Hunter', detail: 'Earn 500 XP', target: 500, reward: 50, measure: (s) => s.xp },
      { id: 'lesson-1', title: 'Sandbox Explorer', detail: 'Complete a lesson', target: 1, reward: 25, measure: (s) => s.completedLessonIds.length },
      { id: 'lesson-10', title: 'Studio Veteran', detail: 'Complete 10 lessons', target: 10, reward: 80, measure: (s) => s.completedLessonIds.length },
      { id: 'writer-1', title: 'Touch Typist', detail: 'Finish a typing page', target: 1, reward: 20, measure: (s) => Object.keys(s.writingPageStars).length },
      { id: 'writer-25', title: 'Keyboard Sprinter', detail: 'Finish 25 typing pages', target: 25, reward: 75, measure: (s) => Object.keys(s.writingPageStars).length },
      { id: 'boss-1', title: 'Boss Slayer', detail: 'Defeat a boss', target: 1, reward: 60, measure: (s) => s.defeatedBossIds.length },
      { id: 'streak-3', title: 'On Fire', detail: 'Reach a 3-day streak', target: 3, reward: 40, measure: (s) => s.streak },
      { id: 'secret-vault', title: 'Vault Seeker', detail: 'Unlock the Secret Shadow Vault', target: 1, reward: 75, measure: (s) => Number(s.secretVaultUnlocked) },
    ],
  },
  {
    name: '3D & Engines',
    trophies: [
      { id: 'quest-1', title: 'First Exit', detail: 'Clear a 3D Quest level', target: 1, reward: 20, measure: (s) => starred(s.world3dStars) },
      { id: 'quest-25', title: 'Pathfinder', detail: 'Clear 25 3D Quest levels', target: 25, reward: 80, measure: (s) => starred(s.world3dStars) },
      { id: 'builder-1', title: 'Level Architect', detail: 'Save a level you designed', target: 1, reward: 25, measure: (s) => Object.keys(s.savedMaps).length },
      { id: 'builder-proven-3', title: 'Proven Designer', detail: 'Save 3 levels you beat in Test play', target: 3, reward: 60, measure: (s) => Object.keys(s.verifiedMaps).length },
    ],
  },
  {
    name: 'Career & Contracts',
    trophies: [
      { id: 'job-1', title: 'First Invoice', detail: 'Deliver a contract', target: 1, reward: 25, measure: (s) => s.completedJobs.length },
      { id: 'job-10', title: 'Trusted Freelancer', detail: 'Deliver 10 contracts', target: 10, reward: 80, measure: (s) => s.completedJobs.length },
      { id: 'job-30', title: 'Studio Partner', detail: 'Deliver 30 contracts', target: 30, reward: 150, measure: (s) => s.completedJobs.length },
      { id: 'capstone-1', title: 'Game Shipped', detail: 'Finish a capstone project', target: 1, reward: 100, measure: (s) => finishedCapstones(s.capstoneStages) },
      { id: 'capstone-6', title: 'Full Portfolio', detail: 'Finish all 6 capstone projects', target: 6, reward: 300, measure: (s) => finishedCapstones(s.capstoneStages) },
    ],
  },
  {
    name: 'Algorithms & Speed',
    trophies: [
      { id: 'cpu-1', title: 'Boot Sequence', detail: 'Clear a Compute It! level', target: 1, reward: 20, measure: (s) => s.computeItCompleted.length },
      { id: 'cpu-25', title: 'Human Compiler', detail: 'Clear 25 Compute It! levels', target: 25, reward: 80, measure: (s) => s.computeItCompleted.length },
      { id: 'cpu-100', title: 'Overclocked', detail: 'Clear 100 Compute It! levels', target: 100, reward: 200, measure: (s) => s.computeItCompleted.length },
      { id: 'race-1', title: 'On the Clock', detail: 'Finish a daily CPU race', target: 1, reward: 40, measure: (s) => dailyRaces(s.speedRecords) },
      { id: 'endless-5', title: 'Uptime', detail: 'Clear 5 levels in one endless run', target: 5, reward: 60, measure: (s) => -(s.speedRecords.endless ?? 0) },
      { id: 'blitz-500', title: 'Reflex Ace', detail: 'Score 500 in Blitz 60s', target: 500, reward: 50, measure: (s) => s.blitzHighScore },
    ],
  },
];

export const TROPHIES = TROPHY_GROUPS.flatMap((group) => group.trophies);

export function trophyStatus(trophy: Trophy, s: TrophyProgressSource) {
  const progress = Math.max(0, Math.min(trophy.target, trophy.measure(s)));
  return { progress, done: progress >= trophy.target };
}
