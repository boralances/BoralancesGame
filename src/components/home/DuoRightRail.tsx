'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Code2,
  Flame,
  Gem,
  Heart,
  Shield,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { getStudioRank } from '@/data/lessons';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { StylizedMascot } from '@/components/brand/StylizedMascot';

export function DuoRightRail() {
  const hydrated = useHydrated();
  const xp = useGameStore((s) => s.xp);
  const todayXp = useGameStore((s) => s.todayXp);
  const dailyXpGoal = useGameStore((s) => s.dailyXpGoal);
  const streak = useGameStore((s) => s.streak);
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const maxCombo = useGameStore((s) => s.maxCombo);
  const completedLessonIds = useGameStore((s) => s.completedLessonIds);
  const writingPageStars = useGameStore((s) => s.writingPageStars);
  const defeatedBossIds = useGameStore((s) => s.defeatedBossIds);
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const avatarName = useGameStore((s) => s.avatarName);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const gems = useGameStore((s) => s.gems);
  const streakFreezes = useGameStore((s) => s.streakFreezes);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  const safeXp = hydrated ? xp : 0;
  const safeTodayXp = hydrated ? todayXp : 0;
  const safeGoal = hydrated ? dailyXpGoal : 250;
  const safeStreak = hydrated ? streak : 1;
  const safeHearts = hydrated ? hearts : 5;
  const safeCombo = hydrated ? maxCombo : 0;
  const safeOs = hydrated ? osMode : 'windows';
  const safeSound = hydrated ? soundEnabled : true;
  const safeCompletedCount = hydrated
    ? completedLessonIds.length + Object.values(writingPageStars ?? {}).filter(n => n > 0).length
    : 0;
  const safeBossesSlain = hydrated ? (defeatedBossIds ?? []).length : 0;
  const safeAvatar = hydrated ? avatarIcon : '⚡';
  const safeName = hydrated ? avatarName : 'Creator';
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';
  const safeGems = hydrated ? gems ?? 150 : 150;
  const safeFreezes = hydrated ? streakFreezes ?? 1 : 1;
  const boostActive = hydrated && (xpBoostUntil ?? 0) > Date.now();

  const rank = getStudioRank(safeXp);
  const questXpPct = Math.min(100, Math.round((safeTodayXp / Math.max(1, safeGoal)) * 100));
  const questLevelsPct = Math.min(100, Math.round((safeCompletedCount / 3) * 100));
  const questComboPct = Math.min(100, Math.round((safeCombo / 3) * 100));

  return (
    <aside className="hidden xl:flex w-80 shrink-0 flex-col sticky top-0 h-screen overflow-y-auto p-5 space-y-4 border-l border-white/[0.08] bg-[#090d18]/90">
      {/* Clean 4-Stat Top Strip */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 font-extrabold text-sm text-orange-400" title={`${safeFreezes} Streak Freeze(s) armed`}>
          <Flame className="w-4 h-4 fill-orange-400" />
          <span>{safeStreak}</span>
          {safeFreezes > 0 && (
            <span className="text-[10px] font-mono text-sky-300 bg-sky-500/15 px-1.5 py-0.5 rounded-md">
              <StudioIcon name="🧊"/>{safeFreezes}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 font-extrabold text-sm text-sky-400">
          <Zap className="w-4 h-4 fill-sky-400" />
          <span>{safeXp}</span>
          {boostActive && (
            <span className="text-[9px] font-mono bg-amber-400 text-slate-950 px-1 rounded font-extrabold">
              2x
            </span>
          )}
        </div>
        <Link
          href="/shop"
          className="flex items-center gap-1 font-extrabold text-sm text-cyan-300 hover:brightness-125 transition"
          title="Open Gem Shop"
        >
          <Gem className="w-4 h-4 text-cyan-300" />
          <span>{safeGems}</span>
        </Link>
        <HeartsPill />
      </div>

      {/* League / Studio Rank Card */}
      <div className="duo-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            Studio League • Tier {rank.level}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setOsMode(safeOs === 'mac' ? 'windows' : 'mac');
              }}
              className="px-2 py-0.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-[10px] font-mono font-bold text-slate-200"
            >
              {safeOs === 'mac' ? '⌘ Mac' : 'Ctrl'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                toggleSound();
              }}
              aria-label="Sound effects" aria-pressed={safeSound} className="p-1 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-slate-300 hover:text-white"
            >
              {!safeSound ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StylizedMascot skin={safeMascot} size="md" floating />
          <div>
            <div className="text-sm font-extrabold text-white">{rank.title}</div>
            <div className="text-xs text-slate-200">
              <StudioText text={String(safeAvatar ?? "")}/> {safeName} • <StudioIcon name="⚔️"/> {safeBossesSlain} Bosses Slain
            </div>
          </div>
        </div>
      </div>

      {/* Quests Card */}
      <div className="duo-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-white">
            Daily Quests
          </span>
          <Sparkles className="w-4 h-4 text-[#FFC800]" />
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-200">Daily XP</span>
              <span className="text-[#58CC02] font-mono">
                {safeTodayXp}/{safeGoal}
              </span>
            </div>
            <div className="duo-progress-bar">
              <div className="duo-progress-fill" style={{ width: `${questXpPct}%` }} />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-200">Finish 3 lessons or pages</span>
              <span className="text-sky-300 font-mono">
                {Math.min(3, safeCompletedCount)}/3
              </span>
            </div>
            <div className="duo-progress-bar">
              <div
                className="duo-progress-fill"
                style={{
                  width: `${questLevelsPct}%`,
                  background: 'linear-gradient(90deg, #1cb0f6, #38bdf8)',
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-200">Best combo</span>
              <span className="text-amber-300 font-mono">{Math.min(3, safeCombo)}/3</span>
            </div>
            <div className="duo-progress-bar">
              <div
                className="duo-progress-fill"
                style={{
                  width: `${questComboPct}%`,
                  background: 'linear-gradient(90deg, #ff9600, #ffc800)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Quick Studio Shortcuts */}
      <div className="duo-card p-4 space-y-2.5">
        <Link href="/ide" className="duo-btn duo-btn-green w-full py-2.5 text-xs uppercase tracking-wider">
          <Code2 className="w-4 h-4" />
          Open KeyCraft IDE
        </Link>
        <Link href="/customize" className="duo-btn duo-btn-sky w-full py-2.5 text-xs uppercase tracking-wider">
          <Sliders className="w-4 h-4" />
          Customize Studio
        </Link>
      </div>
    </aside>
  );
}
