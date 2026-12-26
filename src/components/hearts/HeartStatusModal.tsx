'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Gem,
  Heart,
  Infinity as InfinityIcon,
  ShieldPlus,
  ShoppingBag,
  Snowflake,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { formatCountdown } from './OutOfHeartsModal';

const DRILL_KEYS = ['F', 'J', 'D', 'K', 'G', 'H', 'S', 'L'];

function pickDrill(): string[] {
  return Array.from({ length: 3 }, () => DRILL_KEYS[Math.floor(Math.random() * DRILL_KEYS.length)]);
}

interface HeartsPillProps {
  compact?: boolean;
}

export function HeartsPill({ compact = false }: HeartsPillProps) {
  const hydrated = useHydrated();
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const zenMode = useGameStore((s) => s.zenMode);
  const nextHeartAt = useGameStore((s) => s.nextHeartAt);
  const gems = useGameStore((s) => s.gems);
  const streakFreezes = useGameStore((s) => s.streakFreezes);
  const lastFreezeSavedDate = useGameStore((s) => s.lastFreezeSavedDate);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil);
  const soundEnabled = useGameStore((s) => s.soundEnabled);

  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const earnPracticeHeart = useGameStore((s) => s.earnPracticeHeart);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);

  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [drillActive, setDrillActive] = useState(false);
  const [drillKeys, setDrillKeys] = useState<string[]>(['F', 'J', 'G']);
  const [drillIdx, setDrillIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setDrillActive(false);
      setDrillIdx(0);
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open || !drillActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key.toLowerCase() === drillKeys[drillIdx]?.toLowerCase()) {
        playStepSuccess(soundEnabled, drillIdx + 1);
        if (drillIdx + 1 >= drillKeys.length) {
          earnPracticeHeart();
          playLessonComplete(soundEnabled);
          setDrillActive(false);
          setDrillIdx(0);
          setToast('You earned 1 heart.');
          setTimeout(() => setToast(null), 2200);
        } else {
          setDrillIdx((i) => i + 1);
        }
      } else {
        playError(soundEnabled);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, drillActive, drillKeys, drillIdx, soundEnabled, earnPracticeHeart]);

  const safeHearts = hydrated ? hearts : 5;
  const safeZen = hydrated ? zenMode : false;
  const safeGems = hydrated ? gems ?? 150 : 150;
  const safeFreezes = hydrated ? streakFreezes ?? 1 : 1;
  const boostActive = hydrated && nowMs > 0 && (xpBoostUntil ?? 0) > nowMs;
  const isLow = !safeZen && safeHearts <= 1;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          blurOnClick(e);
          setOpen(true);
        }}
        title="Lives & Power-Ups Hub"
        className={`flex items-center gap-1.5 font-extrabold transition cursor-pointer ${
          compact
            ? `liquid-glass px-2.5 py-1 rounded-xl text-xs ${
                isLow ? 'border-rose-500/70 text-rose-200 animate-pulse' : 'text-rose-300 hover:bg-white/10'
              }`
            : `px-2 py-1 rounded-xl text-sm hover:bg-white/10 ${
                isLow ? 'text-rose-400 animate-pulse' : 'text-rose-500'
              }`
        }`}
      >
        <Heart className={`${compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} text-rose-500 fill-rose-500`} />
        <span>{safeZen ? '∞' : `${safeHearts}/${maxHearts}`}</span>
      </button>

      {open && hydrated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="duo-card max-w-md w-full p-5 bg-[#0c1122]/95 border-rose-400/40 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                Lives &amp; Power-Ups Hub
              </div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setOpen(false);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {toast && (
              <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-xs font-extrabold text-emerald-200 text-center">
                <StudioText text={String(toast)}/>
              </div>
            )}

            {/* Hearts Row */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: maxHearts }, (_, i) => (
                    <Heart
                      key={i}
                      className={`w-6 h-6 transition ${
                        safeZen || i < safeHearts
                          ? 'text-rose-500 fill-rose-500'
                          : 'text-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-mono font-extrabold text-rose-200">
                  {safeZen ? 'ZEN ∞' : `${safeHearts}/${maxHearts}`}
                </span>
              </div>
              <div className="text-[11px] text-slate-300 flex items-center justify-between">
                {safeZen ? (
                  <span className="text-cyan-300 font-bold">Zen Mode active — unlimited lives!</span>
                ) : safeHearts >= maxHearts ? (
                  <span className="text-emerald-300 font-bold">Hearts are full! Ready for Boss Battles.</span>
                ) : (
                  <span className="flex items-center gap-1 text-rose-200 font-mono">
                    <Timer className="w-3.5 h-3.5" />
                    Next free <StudioIcon name="❤️"/> in {nextHeartAt && nowMs > 0 ? formatCountdown(nextHeartAt, nowMs) : '05:00'}
                  </span>
                )}
              </div>
            </div>

            {/* Inline Quick Recovery Drill */}
            {drillActive && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border-2 border-emerald-400/50 text-center space-y-2">
                <div className="text-[11px] font-extrabold text-emerald-300 uppercase">
                  Press keys in order to earn +1 <StudioIcon name="❤️"/>
                </div>
                <div className="flex justify-center gap-2.5">
                  {drillKeys.map((k, idx) => (
                    <div
                      key={`${k}-${idx}`}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono font-extrabold text-lg border-2 ${
                        idx < drillIdx
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : idx === drillIdx
                          ? 'bg-cyan-400 text-slate-950 border-white scale-110'
                          : 'bg-white/5 text-slate-400 border-white/15'
                      }`}
                    >
                      {k}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Defenses & Boosts */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-400/30 space-y-1">
                <div className="flex items-center gap-1.5 font-extrabold text-sky-200">
                  <Snowflake className="w-4 h-4 text-sky-300" />
                  Streak Freezes
                </div>
                <div className="text-lg font-extrabold text-white">{safeFreezes} armed</div>
                <div className="text-[10px] text-slate-400">
                  {lastFreezeSavedDate
                    ? `Saved streak on ${lastFreezeSavedDate}`
                    : 'Auto-protects missed days'}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-1">
                <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                  <Zap className="w-4 h-4 text-amber-300" />
                  2x XP Boost
                </div>
                {boostActive ? (
                  <>
                    <div className="text-lg font-mono font-extrabold text-amber-300">
                      {formatCountdown(xpBoostUntil, nowMs)}
                    </div>
                    <div className="text-[10px] text-amber-200">Active now!</div>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={safeGems < 75}
                    onClick={(e) => {
                      blurOnClick(e);
                      const res = buyShopItem('xp_boost');
                      if (res.ok) playLessonComplete(soundEnabled);
                      setToast(res.message);
                      setTimeout(() => setToast(null), 2400);
                    }}
                    className={`mt-1 w-full py-1.5 rounded-xl text-[11px] font-extrabold ${
                      safeGems >= 75
                        ? 'bg-amber-400 text-slate-950 hover:brightness-110'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Activate (75 <StudioIcon name="💎"/>)
                  </button>
                )}
              </div>
            </div>

            {/* Quick Heart Actions */}
            <div className="space-y-2">
              {!safeZen && safeHearts < maxHearts && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setDrillKeys(pickDrill());
                      setDrillIdx(0);
                      setDrillActive(true);
                    }}
                    className="duo-btn-green py-2.5 text-xs flex items-center justify-center gap-1.5"
                  >
                    <ShieldPlus className="w-4 h-4" /> Practice +1 <StudioIcon name="❤️"/>
                  </button>
                  <button
                    type="button"
                    disabled={safeGems < 40}
                    onClick={(e) => {
                      blurOnClick(e);
                      const res = buyShopItem('refill_hearts');
                      if (res.ok) playLessonComplete(soundEnabled);
                      setToast(res.message);
                      setTimeout(() => setToast(null), 2200);
                    }}
                    className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 border-2 ${
                      safeGems >= 40
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-100 hover:bg-sky-500/30'
                        : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Gem className="w-3.5 h-3.5 text-sky-300" /> Full (40 <StudioIcon name="💎"/>)
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    toggleZenMode();
                  }}
                  className="py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <InfinityIcon className="w-3.5 h-3.5 text-cyan-300" />
                  {safeZen ? 'Disable Zen Mode' : 'Zen Mode (∞)'}
                </button>
                <Link
                  href="/shop"
                  onClick={() => setOpen(false)}
                  className="py-2 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/40 text-xs font-extrabold text-fuchsia-200 flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-3.5 h-3.5" /> Open Shop
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
