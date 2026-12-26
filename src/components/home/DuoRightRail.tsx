'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Code2,
  Flame,
  Gem,
  Sliders,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getTodayIso, useGameStore, useHydrated } from '@/store/useGameStore';
import { getStudioRank } from '@/data/lessons';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { DailyQuests } from './DailyQuests';
import { StylizedMascot, useMascotMood } from '@/components/brand/StylizedMascot';

export function DuoRightRail() {
  const hydrated = useHydrated();
  const xp = useGameStore((s) => s.xp);
  const streak = useGameStore((s) => s.streak);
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
  const safeStreak = hydrated ? streak : 1;
  const safeOs = hydrated ? osMode : 'windows';
  const safeSound = hydrated ? soundEnabled : true;
  const safeBossesSlain = hydrated ? (defeatedBossIds ?? []).length : 0;
  const safeAvatar = hydrated ? avatarIcon : '⚡';
  const safeName = hydrated ? avatarName : 'Creator';
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';
  const safeGems = hydrated ? gems ?? 150 : 150;
  const safeFreezes = hydrated ? streakFreezes ?? 1 : 1;
  const boostActive = hydrated && (xpBoostUntil ?? 0) > Date.now();

  const hearts = useGameStore((s) => s.hearts);
  const practicedOn = useGameStore((s) => s.dailyActivityDate);
  const now = new Date();
  const practisedToday = hydrated && practicedOn === getTodayIso(now);
  const mood = !hydrated ? 'calm' : hearts <= 1 ? 'worried' : practisedToday ? 'happy' : now.getHours() < 6 ? 'sleepy' : 'calm';

  const liveMood = useMascotMood(mood);

  const rank = getStudioRank(safeXp);
  return (
    <aside className="hidden xl:flex w-80 shrink-0 flex-col sticky top-0 h-screen overflow-y-auto p-5 space-y-4 border-l border-white/[0.08] bg-[#090d18]/90">
      {/* Clean 4-Stat Top Strip */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 font-extrabold text-sm text-orange-400" title={`${safeFreezes} Streak Freeze(s) armed`}>
          <Flame className="w-4 h-4 fill-orange-400" />
          <span>{safeStreak}</span>
          {safeFreezes > 0 && (
            <span className="text-[10px] font-mono text-sky-300 bg-sky-500/15 px-1.5 py-0.5 rounded-md">
              <StudioIcon name="freeze"/>{safeFreezes}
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
          <StylizedMascot skin={safeMascot} size="md" floating mood={hydrated ? liveMood : 'calm'} />
          <div>
            <div className="text-sm font-extrabold text-white">{rank.title}</div>
            <div className="text-xs text-slate-200">
              <StudioText text={String(safeAvatar ?? "")}/> {safeName} • <StudioIcon name="sword"/> {safeBossesSlain} Bosses Slain
            </div>
          </div>
        </div>
      </div>

      <div className="duo-card p-4">
        <DailyQuests />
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
