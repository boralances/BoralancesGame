'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { detectClientOs, type OsMode } from '@/lib/keymap';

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

const DEFAULT_ORDER: TrackId[] = ['blender', 'blueprints', 'coding', 'writing'];
export const HEART_REGEN_MS = 5 * 60 * 1000;

interface GameState {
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
  codingProgress: Record<string,{step:number;times:number[];xp:number}>;
  saveCodingStep:(key:string,times:number[],xp:number)=>void;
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
  savedMaps:Record<string,string>;saveMap:(name:string,map:string)=>void;accuracyRecords:Record<string,number>;completedJobs:string[]; speedRecords:Record<string,number>; claimJob:(id:string,tier:number)=>void; saveSpeed:(key:string,value:number,accuracy?:number)=>void;
  computeItCompleted: number[];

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
  completeLesson: (lessonId: string, score: LessonBestScore) => void;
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
  recordBlitzScore: (score: number, gemsEarned: number) => void;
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

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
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
      avatarIcon: '⚡',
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

        const today = getTodayIso();
        const nextTodayXp = state.lastPracticeDate === today ? state.todayXp + earnedXp : earnedXp;
        const streakUpdate = computeStreakWithFreeze(state, today);

        set({
          xp: state.xp + earnedXp,
          todayXp: nextTodayXp,
          gems: (state.gems ?? 150) + 2,
          combo: nextCombo,
          maxCombo: Math.max(state.maxCombo, nextCombo),
          totalAttempts: state.totalAttempts + 1,
          correctAttempts: state.correctAttempts + 1,
          reactionTimesMs: nextTimes,
          streak: streakUpdate.streak,
          streakFreezes: streakUpdate.streakFreezes,
          lastFreezeSavedDate: streakUpdate.lastFreezeSavedDate,
          lastPracticeDate: today,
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

      saveCodingStep:(key,times,xp)=>set(s=>{
        if((s.codingProgress[key]?.step??0)>=times.length)return s;
        return {codingProgress:{...s.codingProgress,[key]:{step:times.length,times:[...times],xp}}};
      }),
      completeLesson: (lessonId, score) =>
        set((s) => {
          const codingProgress={...s.codingProgress};
          delete codingProgress[lessonId];
          delete codingProgress['legacy:'+lessonId];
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
            lessonBestScores: { ...s.lessonBestScores, [lessonId]: best },
          };
        }),

      recordWritingPageResult: (pageKey, stars, baseXp) =>
        set((s) => {
          const prev = s.writingPageStars?.[pageKey] ?? 0;
          const bestStars = Math.max(prev, stars);
          const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
          const earnedXp = baseXp * boostFactor;
          const today = getTodayIso();
          const nextTodayXp =
            s.lastPracticeDate === today ? s.todayXp + earnedXp : earnedXp;
          const streakUpdate = computeStreakWithFreeze(s, today);
          return {
            xp: s.xp + earnedXp,
            todayXp: nextTodayXp,
            gems: (s.gems ?? 150) + 5,
            streak: streakUpdate.streak,
            streakFreezes: streakUpdate.streakFreezes,
            lastFreezeSavedDate: streakUpdate.lastFreezeSavedDate,
            lastPracticeDate: today,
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
      exportProfileJson: () => {
        const s = get();
        return JSON.stringify(
          {
            xp: s.xp,
            todayXp: s.todayXp,
            dailyXpGoal: s.dailyXpGoal,
            streak: s.streak,
            codingProgress:s.codingProgress,
            completedLessonIds: s.completedLessonIds,
            lessonBestScores: s.lessonBestScores,
            writingPageStars: s.writingPageStars,
            learningOrder: s.learningOrder,
            enabledTracks: s.enabledTracks,
            codingLanguage: s.codingLanguage,
            themeId: s.themeId,
            keyboardTheme: s.keyboardTheme,
            switchProfile: s.switchProfile,
            avatarName: s.avatarName,
            avatarIcon: s.avatarIcon,
            accentColor: s.accentColor,
            glassBlurPx: s.glassBlurPx,
            glassOpacity: s.glassOpacity,
            editorFontSize: s.editorFontSize,
            audioVolume: s.audioVolume,
            skipLearnBriefing: s.skipLearnBriefing,
            autoShowHints: s.autoShowHints,
            reducedMotion: s.reducedMotion,
            zenMode: s.zenMode,
          },
          null,
          2
        );
      },
      importProfileJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as Partial<GameState>;
          if (!parsed || typeof parsed !== 'object') return false;
          set((s) => ({
            ...s,
            ...parsed,
            onboardingCompleted: true,
          }));
          return true;
        } catch {
          return false;
        }
      },

      recordBossDefeat: (bossId, bonusXp) =>
        set((s) => {
          const already = s.defeatedBossIds?.includes(bossId);
          const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
          const earnedXp = bonusXp * boostFactor;
          const today = getTodayIso();
          const nextTodayXp =
            s.lastPracticeDate === today ? s.todayXp + earnedXp : earnedXp;
          return {
            xp: s.xp + earnedXp,
            todayXp: nextTodayXp,
            gems: (s.gems ?? 150) + 25,
            lastPracticeDate: today,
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

      recordBlitzScore: (score, gemsEarned) =>
        set((s) => ({
          blitzHighScore: Math.max(s.blitzHighScore ?? 0, score),
          gems: (s.gems ?? 150) + gemsEarned,
          xp: s.xp + Math.round(score / 10),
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
        const today = getTodayIso();
        const nextTodayXp =
          s.lastPracticeDate === today ? s.todayXp + earnedXp : earnedXp;
        const streakUpdate = computeStreakWithFreeze(s, today);
        const prevStars = s.world3dStars?.[levelNum] ?? 0;
        const bossId = `world3d-boss-${levelNum}`;
        const nextBosses =
          isBoss && !(s.defeatedBossIds ?? []).includes(bossId)
            ? [...(s.defeatedBossIds ?? []), bossId]
            : s.defeatedBossIds ?? [];
        set({
          xp: s.xp + earnedXp,
          todayXp: nextTodayXp,
          gems: (s.gems ?? 150) + earnedGems,
          streak: streakUpdate.streak,
          streakFreezes: streakUpdate.streakFreezes,
          lastFreezeSavedDate: streakUpdate.lastFreezeSavedDate,
          lastPracticeDate: today,
          world3dStars: {
            ...(s.world3dStars ?? {}),
            [levelNum]: Math.max(prevStars, stars),
          },
          defeatedBossIds: nextBosses,
        });
        return { earnedXp, earnedGems };
      },


      saveMap:(name,map)=>set(s=>({savedMaps:{...s.savedMaps,[name]:map}})),
      saveSpeed:(key,value,accuracy=0)=>set(s=>({accuracyRecords:{...s.accuracyRecords,[key]:Math.max(accuracy,s.accuracyRecords[key]??0)},speedRecords:{...s.speedRecords,[key]:Math.min(value,s.speedRecords[key]??Infinity)}})),
      claimJob:(id,tier)=>set(s=>{
        if(s.completedJobs.includes(id))return s;
        const today=getTodayIso(), xp=125*tier;
        return {...computeStreakWithFreeze(s,today),lastPracticeDate:today,todayXp:(s.lastPracticeDate===today?s.todayXp:0)+xp,xp:s.xp+xp,gems:s.gems+25*tier,completedJobs:[...s.completedJobs,id]};
      }),
      recordComputeItWin: (levelNum) => {
        const s = get();
        const boostFactor = (s.xpBoostUntil ?? 0) > Date.now() ? 2 : 1;
        const earnedXp = (30 + Math.min(30, Math.floor(levelNum / 5) * 5)) * boostFactor;
        const earnedGems = 10;
        const today = getTodayIso();
        const nextTodayXp =
          s.lastPracticeDate === today ? s.todayXp + earnedXp : earnedXp;
        const streakUpdate = computeStreakWithFreeze(s, today);
        const prev = s.computeItCompleted ?? [];
        const nextCompleted = prev.includes(levelNum) ? prev : [...prev, levelNum];
        set({
          xp: s.xp + earnedXp,
          todayXp: nextTodayXp,
          gems: (s.gems ?? 150) + earnedGems,
          streak: streakUpdate.streak,
          streakFreezes: streakUpdate.streakFreezes,
          lastFreezeSavedDate: streakUpdate.lastFreezeSavedDate,
          lastPracticeDate: today,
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
          completedLessonIds: [],
          lessonBestScores: {},
          writingPageStars: {},
          defeatedBossIds: [],
          world3dStars: {},
          savedMaps:{},accuracyRecords:{},completedJobs:[],speedRecords:{},computeItCompleted: [],
        }),
    }),
    {
      name: 'keycraft-studio-v1',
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
