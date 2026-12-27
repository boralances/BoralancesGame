'use client';

import type { CapstoneWork } from '@/engines/capstone/work';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { detectClientOs, type OsMode } from '@/lib/keymap';
import type { KeyboardLayoutId } from '@/lib/keyboardLayouts';
import type { UiLanguage } from '@/lib/i18n';
import type { BlitzMode, BlitzRun } from '@/lib/blitz';
import { DAILY_QUESTS, questStatus, type DailySnapshot } from '@/data/dailyQuests';
import { MAX_SNAPSHOTS, MAX_SNAPSHOT_CHARS, STORE_VERSION, inspectProfile, migrateProfile, profileData, sanitizeProfile } from './persistence';

export type TrackId = 'blender' | 'blueprints' | 'coding' | 'writing';
export type ThemeId = 'aurora' | 'cyberpunk' | 'matrix' | 'ember' | 'arctic';
export type KeyboardThemeId = 'midnight' | 'vaporwave' | 'carbon' | 'mint';
export type SwitchProfile = 'thock' | 'clicky' | 'linear';
export type SkillLevel = 'beginner' | 'intermediate' | 'advanced';
export type CodingLanguage = 'python' | 'go' | 'web' | 'cpp';
export type World3DMode = 'blocks' | 'python' | 'js' | 'blueprints';

export interface LessonBestScore {
  accuracy: number;
  avgMs: number;
  xpEarned: number;
}

export interface PortfolioSnapshot {
  id: string;
  title: string;
  dataUrl: string;
  createdAt: string;
}

export const CAPSTONE_STAGE_COUNT = 4;
const HISTORY_DAYS = 120;

const DEFAULT_ORDER: TrackId[] = ['blender', 'blueprints', 'coding', 'writing'];
export const HEART_REGEN_MS = 5 * 60 * 1000;

export interface GameState {
  xp: number;
  todayXp: number;
  dailyXpGoal: number;
  hearts: number;
  maxHearts: number;
  streak: number;
  lastPracticeDate: string | null;
  combo: number;
  maxCombo: number;
  totalAttempts: number;
  correctAttempts: number;
  reactionTimesMs: number[];
  /** Guided steps are stored under 'legacy:<id>', studio builds under the plain lesson id. */
  codingProgress: Record<string,{step:number;times:number[];xp:number;helped?:boolean;helpedStep?:number}>;
  saveCodingStep:(key:string,times:number[],xp:number,helped?:boolean)=>void;
  /** Records that the step in progress was solved with help. */
  markCodingHelp:(key:string)=>void;
  /** Lessons whose studio build bonus has been paid. It is paid once per lesson. */
  studioBonusIds: string[];
  claimStudioBonus:(lessonId:string,bonusXp:number)=>number;
  completedLessonIds: string[];
  lessonBestScores: Record<string, LessonBestScore>;
  activeTrack: TrackId;
  learningOrder: TrackId[];
  enabledTracks: TrackId[];
  osMode: OsMode;
  osInitialized: boolean;
  soundEnabled: boolean;
  keyboardCollapsed: boolean;
  themeId: ThemeId;
  keyboardTheme: KeyboardThemeId;
  switchProfile: SwitchProfile;
  avatarName: string;
  avatarIcon: string;
  zenMode: boolean;
  writingPageStars: Record<string, number>;
  writingBackspaceAllowed: boolean;
  writingStopOnError: boolean;
  onboardingCompleted: boolean;
  skillLevel: SkillLevel;
  startWithWriting: boolean;
  codingLanguage: CodingLanguage;
  accentColor: string;
  glassBlurPx: number;
  glassOpacity: number;
  editorFontSize: number;
  audioVolume: number;
  skipLearnBriefing: boolean;
  autoShowHints: boolean;
  reducedMotion: boolean;
  blenderDefaultShading: 'solid' | 'wireframe' | 'material';
  defeatedBossIds: string[];
  gems: number;
  streakFreezes: number;
  xpBoostUntil: number;
  secretVaultUnlocked: boolean;
  mascotSkin: string;
  unlockedSkins: string[];
  claimedAchievementIds: string[];
  blitzHighScore: number;
  ambientSynthEnabled: boolean;
  nextHeartAt: number;
  lastFreezeSavedDate: string | null;
  world3dStars: Record<number, number>;
  world3dMode: World3DMode;
  savedMaps:Record<string,string>;verifiedMaps:Record<string,true>;saveMap:(name:string,map:string,verified?:boolean)=>void;accuracyRecords:Record<string,number>;completedJobs:string[]; speedRecords:Record<string,number>; claimJob:(id:string,tier:number,clean?:boolean)=>{xp:number;gems:number;bonus:number}|null; saveSpeed:(key:string,value:number,accuracy?:number)=>void;
  computeItCompleted: number[];
  /** XP earned per local calendar day, keyed YYYY-MM-DD. */
  dailyXpHistory: Record<string, number>;
  dailyActivityDate: string | null;
  dailyLessonsCount: number;
  dailyJobsCount: number;
  dailyCpuCount: number;
  dailyBestCombo: number;
  claimedDailyQuestIds: string[];
  portfolioSnapshots: PortfolioSnapshot[];
  capstoneStages: Record<string, number[]>;
  capstoneWork: Record<string, CapstoneWork>;
  cpuSymbols: boolean;
  keyboardLayout: KeyboardLayoutId;
  uiLanguage: UiLanguage;
  /** Best Blitz run per mode, with its score second by second for the ghost bar. */
  blitzRuns: Partial<Record<BlitzMode, BlitzRun>>;
  /** Best results of small drills, such as aim hits per second. Higher is better. */
  practiceRecords: Record<string, number>;
  /** Total misses per character over all typing pages. */
  typingMisses: Record<string, number>;
  typingHits: Record<string, number>;

  ensureToday: () => void;
  claimDailyQuest: (id: string) => boolean;
  addSnapshot: (title: string, dataUrl: string) => boolean;
  removeSnapshot: (id: string) => void;
  completeCapstoneStage: (projectId: string, stage: number) => { xp: number; gems: number } | null;
  /** Keep what the player built in a stage, merged over earlier stages. */
  saveCapstoneWork: (projectId: string, work: CapstoneWork) => void;
  toggleCpuSymbols: () => void;
  setKeyboardLayout: (layout: KeyboardLayoutId) => void;
  setUiLanguage: (language: UiLanguage) => void;
  recordPractice: (xp: number, gems: number, record?: { key: string; value: number }) => void;
  recordTypingKeys: (hits: Record<string, number>, misses: Record<string, number>) => void;

  detectOsOnce: () => void;
  setOsMode: (os: OsMode) => void;
  toggleSound: () => void;
  toggleKeyboard: () => void;
  setActiveTrack: (track: TrackId) => void;
  moveTrackOrder: (track: TrackId, direction: 'up' | 'down') => void;
  toggleTrackEnabled: (track: TrackId) => void;
  applyRoadmapPreset: (order: TrackId[], enabled: TrackId[]) => void;
  setThemeId: (theme: ThemeId) => void;
  setKeyboardTheme: (theme: KeyboardThemeId) => void;
  setSwitchProfile: (profile: SwitchProfile) => void;
  setProfile: (name: string, icon: string) => void;
  setDailyXpGoal: (goal: number) => void;
  toggleZenMode: () => void;
  recordCorrect: (reactionMs: number, baseXp: number) => { earnedXp: number; multiplier: number };
  recordMistake: () => void;
  refillHearts: () => void;
  resetCombo: () => void;
  /** Clears the lesson's saved steps, or only those under `progressKey` when it is given. */
  completeLesson: (lessonId: string, score: LessonBestScore, progressKey?: string) => void;
  recordWritingPageResult: (
    pageKey: string,
    stars: 1 | 2 | 3,
    baseXp: number
  ) => void;
  toggleWritingBackspace: () => void;
  toggleWritingStopOnError: () => void;
  completeOnboarding: (config: {
    skillLevel: SkillLevel;
    startWithWriting: boolean;
    primaryFocus: 'game' | 'design' | 'code';
    codingLanguage?: CodingLanguage;
  }) => void;
  reopenOnboarding: () => void;
  setCodingLanguage: (lang: CodingLanguage) => void;
  setAccentColor: (hex: string) => void;
  setGlassBlurPx: (px: number) => void;
  setGlassOpacity: (pct: number) => void;
  setEditorFontSize: (px: number) => void;
  setAudioVolume: (pct: number) => void;
  toggleSkipLearnBriefing: () => void;
  toggleAutoShowHints: () => void;
  toggleReducedMotion: () => void;
  setBlenderDefaultShading: (mode: 'solid' | 'wireframe' | 'material') => void;
  exportProfileJson: () => string;
  importProfileJson: (json: string) => boolean;
  recordBossDefeat: (bossId: string, bonusXp: number) => void;
  unlockSecretVault: () => void;
  buyShopItem: (
    item: 'streak_freeze' | 'xp_boost' | 'refill_hearts' | 'skeleton_key'
  ) => { ok: boolean; message: string };
  buyOrEquipSkin: (skin: string, cost: number) => { ok: boolean; message: string };
  claimAchievement: (id: string, gemReward: number) => boolean;
  recordBlitzScore: (score: number, gemsEarned: number, mode?: BlitzMode, run?: BlitzRun) => void;
  toggleAmbientSynth: () => void;
  tickHeartRegen: () => void;
  earnPracticeHeart: () => void;
  spendGems: (cost: number) => boolean;
  setWorld3dMode: (mode: World3DMode) => void;
  recordWorld3dWin: (
    levelNum: number,
    stars: 1 | 2 | 3,
    isBoss: boolean
  ) => { earnedXp: number; earnedGems: number };
  recordComputeItWin: (levelNum: number) => { earnedXp: number; earnedGems: number };
  resetProgress: () => void;
}

/** The player's local calendar day, so quests and streaks roll over at their midnight. */
export function getTodayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function computeStreakWithFreeze(
  state: Pick<GameState, 'streak' | 'lastPracticeDate' | 'streakFreezes' | 'lastFreezeSavedDate'>,
  today: string
): { streak: number; streakFreezes: number; lastFreezeSavedDate: string | null } {
  const freezes = state.streakFreezes ?? 1;
  if (state.lastPracticeDate === today) {
    return { streak: state.streak, streakFreezes: freezes, lastFreezeSavedDate: state.lastFreezeSavedDate };
  }
  if (!state.lastPracticeDate) {
    return {
      streak: Math.max(1, state.streak),
      streakFreezes: freezes,
      lastFreezeSavedDate: state.lastFreezeSavedDate,
    };
  }
  const prev = new Date(state.lastPracticeDate);
  const now = new Date(today);
  const diffDays = Math.round((now.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 1) {
    return {
      streak: diffDays === 1 ? state.streak + 1 : state.streak,
      streakFreezes: freezes,
      lastFreezeSavedDate: state.lastFreezeSavedDate,
    };
  }
  if (freezes > 0) {
    return {
      streak: state.streak + 1,
      streakFreezes: freezes - 1,
      lastFreezeSavedDate: today,
    };
  }
  return { streak: 1, streakFreezes: 0, lastFreezeSavedDate: state.lastFreezeSavedDate };
}

type DailyFields = Pick<
  GameState,
  | 'dailyActivityDate'
  | 'dailyLessonsCount'
  | 'dailyJobsCount'
  | 'dailyCpuCount'
  | 'dailyBestCombo'
  | 'claimedDailyQuestIds'
>;

/** Today's counters. Counters stored for another day read as zero. */
function dailyFields(s: GameState, today: string): DailyFields {
  const same = s.dailyActivityDate === today;
  return {
    dailyActivityDate: today,
    dailyLessonsCount: same ? s.dailyLessonsCount : 0,
    dailyJobsCount: same ? s.dailyJobsCount : 0,
    dailyCpuCount: same ? s.dailyCpuCount : 0,
    dailyBestCombo: same ? s.dailyBestCombo : 0,
    claimedDailyQuestIds: same ? s.claimedDailyQuestIds : [],
  };
}

export function getDailySnapshot(s: GameState, today = getTodayIso()): DailySnapshot {
  const day = dailyFields(s, today);
  return {
    todayXp: s.lastPracticeDate === today ? s.todayXp : 0,
    dailyXpGoal: s.dailyXpGoal,
    lessons: day.dailyLessonsCount,
    jobs: day.dailyJobsCount,
    cpu: day.dailyCpuCount,
    bestCombo: day.dailyBestCombo,
    claimed: day.claimedDailyQuestIds,
  };
}

/** Every XP award goes through here, so totals, streak, heatmap and quests always agree. */
function earn(
  s: GameState,
  xp: number,
  gems: number,
  activity: { lessons?: number; jobs?: number; cpu?: number; combo?: number } = {}
) {
  const today = getTodayIso();
  const day = dailyFields(s, today);
  const history: Record<string, number> = { ...s.dailyXpHistory, [today]: (s.dailyXpHistory[today] ?? 0) + xp };
  const days = Object.keys(history).sort();
  for (const old of days.slice(0, Math.max(0, days.length - HISTORY_DAYS))) delete history[old];
  return {
    ...computeStreakWithFreeze(s, today),
    ...day,
    lastPracticeDate: today,
    xp: s.xp + xp,
    todayXp: (s.lastPracticeDate === today ? s.todayXp : 0) + xp,
    gems: s.gems + gems,
    dailyXpHistory: history,
    dailyLessonsCount: day.dailyLessonsCount + (activity.lessons ?? 0),
    dailyJobsCount: day.dailyJobsCount + (activity.jobs ?? 0),
    dailyCpuCount: day.dailyCpuCount + (activity.cpu ?? 0),
    dailyBestCombo: Math.max(day.dailyBestCombo, activity.combo ?? 0),
  };
}

function addCounts(total: Record<string, number>, more: Record<string, number>): Record<string, number> {
  const next = { ...total };
  for (const [key, count] of Object.entries(more)) next[key] = (next[key] ?? 0) + count;
  return next;
}

export function getComboMultiplier(combo: number): 1 | 2 | 3 | 5 {
  if (combo >= 10) return 5;
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      xp: 0,
      todayXp: 0,
      dailyXpGoal: 250,
      hearts: 5,
      maxHearts: 5,
      streak: 1,
      lastPracticeDate: null,
      combo: 0,
      maxCombo: 0,
      totalAttempts: 0,
      correctAttempts: 0,
      reactionTimesMs: [],
      codingProgress: {},
      studioBonusIds: [],
          completedLessonIds: [],
      lessonBestScores: {},
      activeTrack: 'blender',
      learningOrder: DEFAULT_ORDER,
      enabledTracks: DEFAULT_ORDER,
      osMode: 'windows',
      osInitialized: false,
      soundEnabled: true,
      keyboardCollapsed: false,
      themeId: 'aurora',
      keyboardTheme: 'midnight',
      switchProfile: 'thock',
      avatarName: 'Creator',
      avatarIcon: 'bolt',
      zenMode: false,
      writingPageStars: {},
      writingBackspaceAllowed: false,
      writingStopOnError: false,
      onboardingCompleted: false,
      skillLevel: 'beginner',
      startWithWriting: false,
      codingLanguage: 'python',
      accentColor: '#38bdf8',
      glassBlurPx: 20,
      glassOpacity: 64,
      editorFontSize: 15,
      audioVolume: 100,
      skipLearnBriefing: false,
      autoShowHints: false,
      reducedMotion: false,
      blenderDefaultShading: 'solid',
      defeatedBossIds: [],
      gems: 150,
      streakFreezes: 1,
      xpBoostUntil: 0,
      secretVaultUnlocked: false,
      mascotSkin: '🦉',
      unlockedSkins: ['🦉'],
      claimedAchievementIds: [],
      blitzHighScore: 0,
      ambientSynthEnabled: false,
      nextHeartAt: 0,
      lastFreezeSavedDate: null,
      world3dStars: {},
      world3dMode: 'blocks',
      savedMaps:{},accuracyRecords:{},completedJobs:[],speedRecords:{},computeItCompleted: [],
      verifiedMaps: {},
      dailyXpHistory: {},
      dailyActivityDate: null,
      dailyLessonsCount: 0,
      dailyJobsCount: 0,
      dailyCpuCount: 0,
      dailyBestCombo: 0,
      claimedDailyQuestIds: [],
      portfolioSnapshots: [],
      capstoneStages: {},
      capstoneWork: {},
      cpuSymbols: true,
      keyboardLayout: 'ansi',
      uiLanguage: 'en',
      blitzRuns: {},
      practiceRecords: {},
      typingMisses: {},
      typingHits: {},

      ensureToday: () => {
        const s = get();
        const today = getTodayIso();
        if (s.dailyActivityDate === today) return;
        set({ ...dailyFields(s, today), todayXp: s.lastPracticeDate === today ? s.todayXp : 0 });
      },

      claimDailyQuest: (id) => {
        const s = get();
        const quest = DAILY_QUESTS.find((q) => q.id === id);
        if (!quest || !questStatus(quest, getDailySnapshot(s)).ready) return false;
        const next = quest.xp
          ? earn(s, quest.xp, quest.gems)
          : { ...dailyFields(s, getTodayIso()), gems: s.gems + quest.gems };
        set({ ...next, claimedDailyQuestIds: [...next.claimedDailyQuestIds, id] });
        return true;
      },

      addSnapshot: (title, dataUrl) => {
        if (!dataUrl.startsWith('data:image/') || dataUrl.length > MAX_SNAPSHOT_CHARS) return false;
        const createdAt = new Date().toISOString();
        const id = `render-${createdAt}-${Math.random().toString(36).slice(2, 7)}`;
        const snapshot = { id, title: title.trim().slice(0, 60) || 'Untitled render', dataUrl, createdAt };
        set((s) => ({ portfolioSnapshots: [...s.portfolioSnapshots, snapshot].slice(-MAX_SNAPSHOTS) }));
        return true;
      },

      removeSnapshot: (id) =>
        set((s) => ({ portfolioSnapshots: s.portfolioSnapshots.filter((shot) => shot.id !== id) })),

      saveCapstoneWork: (projectId, work) =>
        set((s) => ({
          // The JSON round trip drops the editor callbacks attached to Blueprint nodes.
          capstoneWork: {
            ...s.capstoneWork,
            [projectId]: { ...s.capstoneWork[projectId], ...JSON.parse(JSON.stringify(work)) },
          },
        })),
      completeCapstoneStage: (projectId, stage) => {
        const s = get();
        const done = s.capstoneStages[projectId] ?? [];
        if (done.includes(stage) || stage < 0 || stage >= CAPSTONE_STAGE_COUNT) return null;
        const final = stage === CAPSTONE_STAGE_COUNT - 1;
        if (final && done.length < CAPSTONE_STAGE_COUNT - 1) return null;
        const capstoneStages = { ...s.capstoneStages, [projectId]: [...done, stage].sort((a, b) => a - b) };
        if (!final) {
          set({ capstoneStages });
          return { xp: 0, gems: 0 };
        }
        set({ ...earn(s, 500, 100, { lessons: 1 }), capstoneStages });
        return { xp: 500, gems: 100 };
      },

      toggleCpuSymbols: () => set((s) => ({ cpuSymbols: !s.cpuSymbols })),

      setKeyboardLayout: (keyboardLayout) => set({ keyboardLayout }),
      setUiLanguage: (uiLanguage) => set({ uiLanguage }),

      recordPractice: (xp, gems, record) =>
        set((s) => ({
          ...earn(s, xp, gems),
          ...(record && {
            practiceRecords: { ...s.practiceRecords, [record.key]: Math.max(record.value, s.practiceRecords[record.key] ?? 0) },
          }),
        })),

      recordTypingKeys: (hits, misses) =>
        set((s) => ({ typingHits: addCounts(s.typingHits, hits), typingMisses: addCounts(s.typingMisses, misses) })),

      detectOsOnce: () => {
        if (get().osInitialized) return;
        set({ osMode: detectClientOs(), osInitialized: true });
      },

      setOsMode: (os) => set({ osMode: os, osInitialized: true }),

      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

      toggleKeyboard: () => set((s) => ({ keyboardCollapsed: !s.keyboardCollapsed })),

      setActiveTrack: (track) => set({ activeTrack: track }),

      moveTrackOrder: (track, direction) =>
        set((s) => {
          const order = [...(s.learningOrder?.length ? s.learningOrder : DEFAULT_ORDER)];
          const idx = order.indexOf(track);
          if (idx === -1) return s;
          const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= order.length) return s;
          [order[idx], order[swapIdx]] = [order[swapIdx], order[idx]];
          return { learningOrder: order };
        }),

      toggleTrackEnabled: (track) =>
        set((s) => {
          const current = s.enabledTracks?.length ? s.enabledTracks : DEFAULT_ORDER;
          const exists = current.includes(track);
          if (exists && current.length <= 1) return s; // keep at least 1 track active
          const next = exists ? current.filter((t) => t !== track) : [...current, track];
          const nextActive = next.includes(s.activeTrack) ? s.activeTrack : next[0];
          return { enabledTracks: next, activeTrack: nextActive };
        }),

      applyRoadmapPreset: (order, enabled) =>
        set({
          learningOrder: order,
          enabledTracks: enabled,
          activeTrack: enabled[0] ?? order[0] ?? 'blender',
        }),

      setThemeId: (themeId) => set({ themeId }),
      setKeyboardTheme: (keyboardTheme) => set({ keyboardTheme }),
      setSwitchProfile: (switchProfile) => set({ switchProfile }),
      setProfile: (avatarName, avatarIcon) =>
        set({ avatarName: avatarName.trim() || 'Creator', avatarIcon }),
      setDailyXpGoal: (dailyXpGoal) => set({ dailyXpGoal }),
      toggleZenMode: () => set((s) => ({ zenMode: !s.zenMode })),

      recordCorrect: (reactionMs, baseXp) => {
        const state = get();
        const nextCombo = state.combo + 1;
        const multiplier = getComboMultiplier(nextCombo);
        const boostFactor = state.xpBoostUntil > Date.now() ? 2 : 1;
        const earnedXp = baseXp * multiplier * boostFactor;
        const clampedMs = Math.max(120, Math.min(30000, Math.round(reactionMs)));
        const nextTimes = [...state.reactionTimesMs, clampedMs].slice(-50);

        set({
          ...earn(state, earnedXp, 2, { combo: nextCombo }),
          combo: nextCombo,
          maxCombo: Math.max(state.maxCombo, nextCombo),
          totalAttempts: state.totalAttempts + 1,
          correctAttempts: state.correctAttempts + 1,
          reactionTimesMs: nextTimes,
        });

        return { earnedXp, multiplier };
      },

      recordMistake: () =>
        set((s) => {
          if (s.zenMode) {
            return {
              combo: 0,
              totalAttempts: s.totalAttempts + 1,
            };
          }
          const nextHearts = Math.max(0, s.hearts - 1);
          const now = Date.now();
          const nextHeartAt =
            nextHearts < s.maxHearts
              ? s.nextHeartAt && s.nextHeartAt > now
                ? s.nextHeartAt
                : now + HEART_REGEN_MS
              : 0;
          return {
            hearts: nextHearts,
            nextHeartAt,
            combo: 0,
            totalAttempts: s.totalAttempts + 1,
          };
        }),

      refillHearts: () => set((s) => ({ hearts: s.maxHearts, nextHeartAt: 0 })),

      resetCombo: () => set({ combo: 0 }),

      claimStudioBonus: (lessonId, bonusXp) => {
        const s = get();
        if (s.studioBonusIds.includes(lessonId)) return 0;
        set({ ...earn(s, bonusXp, 0), studioBonusIds: [...s.studioBonusIds, lessonId] });
        return bonusXp;
      },
      saveCodingStep:(key,times,xp,helped)=>set(s=>{
        if((s.codingProgress[key]?.step??0)>=times.length)return s;
        return {codingProgress:{...s.codingProgress,[key]:{step:times.length,times:[...times],xp,...(helped?{helped}:{})}}};
      }),
      markCodingHelp:(key)=>set(s=>{
        const saved=s.codingProgress[key]??{step:0,times:[],xp:0};
        return {codingProgress:{...s.codingProgress,[key]:{...saved,helped:true,helpedStep:saved.step}}};
      }),
      completeLesson: (lessonId, score, progressKey) =>
        set((s) => {
          const today = getTodayIso();
          const codingProgress={...s.codingProgress};
          for(const key of progressKey?[progressKey]:[lessonId,'legacy:'+lessonId])delete codingProgress[key];
          const completedLessonIds = s.completedLessonIds.includes(lessonId)
            ? s.completedLessonIds
            : [...s.completedLessonIds, lessonId];
          const prev = s.lessonBestScores[lessonId];
          const best: LessonBestScore = prev
            ? {
                accuracy: Math.max(prev.accuracy, score.accuracy),
                avgMs: Math.min(prev.avgMs, score.avgMs),
                xpEarned: Math.max(prev.xpEarned, score.xpEarned),
              }
            : score;
          return {
            codingProgress,completedLessonIds,
            ...dailyFields(s, today),
            todayXp: s.lastPracticeDate === today ? s.todayXp : 0,
            dailyLessonsCount: dailyFields(s, today).dailyLessonsCount + 1,
            lessonBestScores: { ...s.lessonBestScores, [lessonId]: best },
          };
        }),

      recordWritingPageResult: (pageKey, stars, baseXp) =>
        set((s) => {
          const prev = s.writingPageStars?.[pageKey] ?? 0;
          const bestStars = Math.max(prev, stars);
          const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
          const earnedXp = baseXp * boostFactor;
          return {
            ...earn(s, earnedXp, 5, { lessons: 1 }),
            writingPageStars: {
              ...(s.writingPageStars ?? {}),
              [pageKey]: bestStars,
            },
          };
        }),

      toggleWritingBackspace: () =>
        set((s) => ({ writingBackspaceAllowed: !s.writingBackspaceAllowed })),

      toggleWritingStopOnError: () =>
        set((s) => ({ writingStopOnError: !s.writingStopOnError })),

      completeOnboarding: ({ skillLevel, startWithWriting, primaryFocus, codingLanguage }) =>
        set((s) => {
          const primaryTrack: TrackId =
            primaryFocus === 'game'
              ? 'blueprints'
              : primaryFocus === 'design'
              ? 'blender'
              : 'coding';
          const remaining = DEFAULT_ORDER.filter(
            (t) => t !== primaryTrack && (!startWithWriting || t !== 'writing')
          );
          const nextOrder: TrackId[] = startWithWriting
            ? ['writing', primaryTrack, ...remaining]
            : [primaryTrack, ...remaining];
          return {
            onboardingCompleted: true,
            skillLevel,
            startWithWriting,
            codingLanguage: codingLanguage ?? s.codingLanguage,
            learningOrder: nextOrder,
            enabledTracks: DEFAULT_ORDER,
            activeTrack: nextOrder[0],
          };
        }),

      reopenOnboarding: () => set({ onboardingCompleted: false }),

      setCodingLanguage: (codingLanguage) => set({ codingLanguage }),
      setAccentColor: (accentColor) => set({ accentColor }),
      setGlassBlurPx: (glassBlurPx) =>
        set({ glassBlurPx: Math.max(8, Math.min(32, Math.round(glassBlurPx))) }),
      setGlassOpacity: (glassOpacity) =>
        set({ glassOpacity: Math.max(35, Math.min(90, Math.round(glassOpacity))) }),
      setEditorFontSize: (editorFontSize) =>
        set({ editorFontSize: Math.max(12, Math.min(20, Math.round(editorFontSize))) }),
      setAudioVolume: (audioVolume) =>
        set({ audioVolume: Math.max(0, Math.min(100, Math.round(audioVolume))) }),
      toggleSkipLearnBriefing: () =>
        set((s) => ({ skipLearnBriefing: !s.skipLearnBriefing })),
      toggleAutoShowHints: () => set((s) => ({ autoShowHints: !s.autoShowHints })),
      toggleReducedMotion: () => set((s) => ({ reducedMotion: !s.reducedMotion })),
      setBlenderDefaultShading: (blenderDefaultShading) => set({ blenderDefaultShading }),
      exportProfileJson: () => JSON.stringify(profileData(get()), null, 2),
      importProfileJson: (raw) => {
        if (!inspectProfile(raw, get()).ok) return false;
        set((s) => ({ ...sanitizeProfile(JSON.parse(raw), s), onboardingCompleted: true }));
        return true;
      },

      recordBossDefeat: (bossId, bonusXp) =>
        set((s) => {
          const already = s.defeatedBossIds?.includes(bossId);
          const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
          const earnedXp = bonusXp * boostFactor;
          return {
            ...earn(s, earnedXp, 25),
            defeatedBossIds: already
              ? s.defeatedBossIds
              : [...(s.defeatedBossIds ?? []), bossId],
          };
        }),

      unlockSecretVault: () => set({ secretVaultUnlocked: true }),

      buyShopItem: (item) => {
        const s = get();
        const gems = s.gems ?? 150;
        const costs: Record<typeof item, number> = {
          streak_freeze: 50,
          xp_boost: 75,
          refill_hearts: 40,
          skeleton_key: 100,
        };
        const cost = costs[item];
        if (item === 'skeleton_key' && s.secretVaultUnlocked) {
          return { ok: false, message: 'Secret Shadow Vault is already unlocked!' };
        }
        if (gems < cost) {
          return { ok: false, message: `Need ${cost} gems (you have ${gems}).` };
        }
        if (item === 'streak_freeze') {
          set({ gems: gems - cost, streakFreezes: (s.streakFreezes ?? 0) + 1 });
          return { ok: true, message: 'Streak Freeze equipped! 🧊' };
        }
        if (item === 'xp_boost') {
          set({ gems: gems - cost, xpBoostUntil: Date.now() + 10 * 60 * 1000 });
          return { ok: true, message: '2x XP Boost active for 10 minutes! ⚡' };
        }
        if (item === 'refill_hearts') {
          set({ gems: gems - cost, hearts: s.maxHearts, nextHeartAt: 0 });
          return { ok: true, message: 'Hearts refilled to full! ❤️' };
        }
        set({ gems: gems - cost, secretVaultUnlocked: true });
        return { ok: true, message: 'Secret Shadow Vault unlocked! 🗝️✨' };
      },

      buyOrEquipSkin: (skin, cost) => {
        const s = get();
        const unlocked = s.unlockedSkins ?? ['🦉'];
        if (unlocked.includes(skin)) {
          set({ mascotSkin: skin });
          return { ok: true, message: `Equipped ${skin}!` };
        }
        const gems = s.gems ?? 150;
        if (gems < cost) {
          return { ok: false, message: `Need ${cost} gems (you have ${gems}).` };
        }
        set({
          gems: gems - cost,
          unlockedSkins: [...unlocked, skin],
          mascotSkin: skin,
        });
        return { ok: true, message: `Unlocked & equipped ${skin}!` };
      },

      claimAchievement: (id, gemReward) => {
        const s = get();
        const claimed = s.claimedAchievementIds ?? [];
        if (claimed.includes(id)) return false;
        set({
          claimedAchievementIds: [...claimed, id],
          gems: (s.gems ?? 150) + gemReward,
        });
        return true;
      },

      recordBlitzScore: (score, gemsEarned, mode = 'all', run) =>
        set((s) => ({
          ...earn(s, Math.round(score / 10), gemsEarned),
          // The high score and its trophy are for 60 second runs. Survival has no clock.
          blitzHighScore: mode === 'survival' ? s.blitzHighScore : Math.max(s.blitzHighScore ?? 0, score),
          ...(run && score > (s.blitzRuns[mode]?.score ?? 0) && { blitzRuns: { ...s.blitzRuns, [mode]: run } }),
        })),

      toggleAmbientSynth: () =>
        set((s) => ({ ambientSynthEnabled: !s.ambientSynthEnabled })),

      tickHeartRegen: () => {
        const s = get();
        if (s.hearts >= s.maxHearts) {
          if (s.nextHeartAt !== 0) set({ nextHeartAt: 0 });
          return;
        }
        const now = Date.now();
        if (!s.nextHeartAt) {
          set({ nextHeartAt: now + HEART_REGEN_MS });
          return;
        }
        if (now >= s.nextHeartAt) {
          const restored = 1 + Math.floor((now - s.nextHeartAt) / HEART_REGEN_MS);
          const nextHearts = Math.min(s.maxHearts, s.hearts + restored);
          const nextHeartAt =
            nextHearts >= s.maxHearts ? 0 : s.nextHeartAt + restored * HEART_REGEN_MS;
          set({ hearts: nextHearts, nextHeartAt });
        }
      },

      earnPracticeHeart: () =>
        set((s) => {
          const nextHearts = Math.min(s.maxHearts, s.hearts + 1);
          return {
            hearts: nextHearts,
            nextHeartAt: nextHearts >= s.maxHearts ? 0 : s.nextHeartAt,
          };
        }),

      spendGems: (cost) => {
        const s = get();
        const gems = s.gems ?? 150;
        if (gems < cost) return false;
        set({ gems: gems - cost });
        return true;
      },

      setWorld3dMode: (world3dMode) => set({ world3dMode }),

      recordWorld3dWin: (levelNum, stars, isBoss) => {
        const s = get();
        const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
        const earnedXp = (25 + stars * 10 + (isBoss ? 40 : 0)) * boostFactor;
        const earnedGems = isBoss ? 30 : 10;
        const prevStars = s.world3dStars?.[levelNum] ?? 0;
        const bossId = `world3d-boss-${levelNum}`;
        const nextBosses =
          isBoss && !(s.defeatedBossIds ?? []).includes(bossId)
            ? [...(s.defeatedBossIds ?? []), bossId]
            : s.defeatedBossIds ?? [];
        set({
          ...earn(s, earnedXp, earnedGems),
          world3dStars: {
            ...(s.world3dStars ?? {}),
            [levelNum]: Math.max(prevStars, stars),
          },
          defeatedBossIds: nextBosses,
        });
        return { earnedXp, earnedGems };
      },


      saveMap: (name, map, verified = false) =>
        set((s) => {
          const verifiedMaps = { ...s.verifiedMaps };
          if (verified) verifiedMaps[name] = true;
          else delete verifiedMaps[name];
          return { savedMaps: { ...s.savedMaps, [name]: map }, verifiedMaps };
        }),
      saveSpeed:(key,value,accuracy=0)=>set(s=>({accuracyRecords:{...s.accuracyRecords,[key]:Math.max(accuracy,s.accuracyRecords[key]??0)},speedRecords:{...s.speedRecords,[key]:Math.min(value,s.speedRecords[key]??Infinity)}})),
      claimJob: (id, tier, clean = false) => {
        const s = get();
        if (s.completedJobs.includes(id)) return null;
        const base = 125 * tier;
        const bonus = clean ? Math.round(base * 0.25) : 0;
        const gems = 25 * tier;
        set({ ...earn(s, base + bonus, gems, { jobs: 1 }), completedJobs: [...s.completedJobs, id] });
        return { xp: base + bonus, gems, bonus };
      },
      recordComputeItWin: (levelNum) => {
        const s = get();
        const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
        const earnedXp = (30 + Math.min(30, Math.floor(levelNum / 5) * 5)) * boostFactor;
        const earnedGems = 10;
        const prev = s.computeItCompleted ?? [];
        const nextCompleted = prev.includes(levelNum) ? prev : [...prev, levelNum];
        set({
          ...earn(s, earnedXp, earnedGems, { cpu: 1 }),
          computeItCompleted: nextCompleted,
        });
        return { earnedXp, earnedGems };
      },

      resetProgress: () =>
        set({
          xp: 0,
          todayXp: 0,
          hearts: 5,
          nextHeartAt: 0,
          streak: 1,
          lastPracticeDate: null,
          combo: 0,
          maxCombo: 0,
          totalAttempts: 0,
          correctAttempts: 0,
          reactionTimesMs: [],
          codingProgress: {},
          studioBonusIds: [],
          completedLessonIds: [],
          lessonBestScores: {},
          writingPageStars: {},
          defeatedBossIds: [],
          world3dStars: {},
          savedMaps:{},accuracyRecords:{},completedJobs:[],speedRecords:{},computeItCompleted: [],
          verifiedMaps: {},
          dailyXpHistory: {},
          dailyActivityDate: null,
          dailyLessonsCount: 0,
          dailyJobsCount: 0,
          dailyCpuCount: 0,
          dailyBestCombo: 0,
          claimedDailyQuestIds: [],
          portfolioSnapshots: [],
          capstoneStages: {},
          blitzHighScore: 0,
          blitzRuns: {},
          practiceRecords: {},
          typingMisses: {},
          typingHits: {},
        }),
    }),
    {
      name: 'keycraft-studio-v1',
      version: STORE_VERSION,
      // Upgrades old shapes; merge (below) then fills every missing field with its default.
      migrate: (persisted, version) => migrateProfile(persisted, version) as unknown as GameState,
      // Runs on every load, so a damaged field never reaches a component.
      merge: (persisted, current) => sanitizeProfile(persisted, current),
    }
  )
);

export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}

export function computeAccuracy(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.round((correct / total) * 100);
}

export function computeAvgReactionMs(times: number[]): number {
  if (times.length === 0) return 0;
  const sum = times.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / times.length);
}
