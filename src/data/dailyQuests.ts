/** Pure daily-quest rules. Shared by the store (claiming) and the UI (progress). */
export interface DailySnapshot {
  todayXp: number;
  dailyXpGoal: number;
  lessons: number;
  jobs: number;
  cpu: number;
  bestCombo: number;
  claimed: string[];
}

export interface DailyQuest {
  id: string;
  title: string;
  detail: string;
  gems: number;
  xp: number;
  target: (day: DailySnapshot) => number;
  progress: (day: DailySnapshot) => number;
}

export const DAILY_QUESTS: DailyQuest[] = [
  {
    id: 'daily-xp',
    title: 'Daily XP target',
    detail: 'Earn XP anywhere in the studio',
    gems: 25,
    xp: 0,
    target: (day) => Math.max(1, day.dailyXpGoal),
    progress: (day) => day.todayXp,
  },
  {
    id: 'builder-trio',
    title: 'Builder trio',
    detail: 'Finish 3 lessons, pages or contracts',
    gems: 35,
    xp: 75,
    target: () => 3,
    progress: (day) => day.lessons + day.jobs,
  },
  {
    id: 'precision-streak',
    title: 'Precision streak',
    detail: 'Reach a 5x combo or clear 2 CPU levels',
    gems: 30,
    xp: 0,
    target: () => 1,
    progress: (day) => (day.bestCombo >= 5 || day.cpu >= 2 ? 1 : 0),
  },
];

export function questStatus(quest: DailyQuest, day: DailySnapshot) {
  const target = quest.target(day);
  const progress = Math.min(target, quest.progress(day));
  const claimed = day.claimed.includes(quest.id);
  return { target, progress, claimed, ready: progress >= target && !claimed };
}
