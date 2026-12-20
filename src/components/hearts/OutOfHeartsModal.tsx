'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gem, Heart, Infinity as InfinityIcon, ShieldPlus, Timer } from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const DRILL_KEYS = ['F', 'J', 'D', 'K', 'G', 'H', 'S', 'L'];

function pickDrillSequence(): string[] {
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    out.push(DRILL_KEYS[Math.floor(Math.random() * DRILL_KEYS.length)]);
  }
  return out;
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface OutOfHeartsModalProps {
  open: boolean;
  contextLabel?: string;
  onRecovered?: () => void;
  onExitHref?: string;
}

export function OutOfHeartsModal({
  open,
  contextLabel = 'Practice',
  onRecovered,
  onExitHref = '/',
}: OutOfHeartsModalProps) {
  const hydrated = useHydrated();
  const gems = useGameStore((s) => s.gems);
  const nextHeartAt = useGameStore((s) => s.nextHeartAt);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const earnPracticeHeart = useGameStore((s) => s.earnPracticeHeart);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);

  const [nowMs, setNowMs] = useState(0);
  const [drillActive, setDrillActive] = useState(false);
  const [drillKeys, setDrillKeys] = useState<string[]>(['F', 'J', 'G']);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillErr, setDrillErr] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setDrillActive(false);
      setDrillIdx(0);
      setMsg(null);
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
      const expected = drillKeys[drillIdx]?.toLowerCase();
      if (e.key.toLowerCase() === expected) {
        playStepSuccess(soundEnabled, drillIdx + 1);
        if (drillIdx + 1 >= drillKeys.length) {
          earnPracticeHeart();
          playLessonComplete(soundEnabled);
          setDrillActive(false);
          setDrillIdx(0);
          onRecovered?.();
        } else {
          setDrillIdx((i) => i + 1);
        }
      } else {
        playError(soundEnabled);
        setDrillErr(true);
        setTimeout(() => setDrillErr(false), 260);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, drillActive, drillKeys, drillIdx, soundEnabled, earnPracticeHeart, onRecovered]);

  if (!open || !hydrated) return null;

  const safeGems = gems ?? 150;
  const countdown = nextHeartAt && nowMs > 0 ? formatCountdown(nextHeartAt, nowMs) : '05:00';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="duo-card max-w-md w-full p-6 text-center space-y-4 border-rose-500/50 bg-[#0d1222]/95 shadow-[0_0_50px_rgba(244,63,94,0.3)]">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/40 mx-auto flex items-center justify-center">
          <Heart className="w-8 h-8 text-rose-500" />
        </div>

        <div>
          <h2 className="text-xl font-extrabold text-white">Out of Hearts!</h2>
          <p className="text-xs text-slate-300 mt-1">
            You ran out of lives during {contextLabel}. Recover a heart to keep your run alive!
          </p>
          <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono text-rose-200">
            <Timer className="w-3.5 h-3.5 text-rose-400" />
            Next free <StudioIcon name="❤️"/> in {countdown}
          </div>
        </div>

        {msg && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200">
            {msg}
          </div>
        )}

        {drillActive ? (
          <div
            className={`p-4 rounded-2xl border-2 space-y-3 transition ${
              drillErr
                ? 'bg-rose-500/20 border-rose-400'
                : 'bg-emerald-500/10 border-emerald-400/50'
            }`}
          >
            <div className="text-xs font-extrabold text-emerald-300 uppercase tracking-wider">
              Heart Recovery Drill — Press the highlighted key!
            </div>
            <div className="flex items-center justify-center gap-3">
              {drillKeys.map((k, idx) => (
                <div
                  key={`${k}-${idx}`}
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl font-mono font-extrabold border-2 transition ${
                    idx < drillIdx
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : idx === drillIdx
                      ? 'bg-cyan-400 text-slate-950 border-white scale-110 shadow-[0_0_20px_rgba(34,211,238,0.6)]'
                      : 'bg-white/5 text-slate-400 border-white/15'
                  }`}
                >
                  {k}
                </div>
              ))}
            </div>
            <div className="text-[11px] text-slate-300">
              Complete all 3 keys to earn <strong>+1 <StudioIcon name="❤️"/></strong> immediately!
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setDrillKeys(pickDrillSequence());
                setDrillIdx(0);
                setDrillActive(true);
              }}
              className="duo-btn-green w-full py-3 text-sm flex items-center justify-center gap-2"
            >
              <ShieldPlus className="w-4 h-4" />
              Practice Drill for +1 <StudioIcon name="❤️"/> (Free)
            </button>

            <button
              type="button"
              disabled={safeGems < 40}
              onClick={(e) => {
                blurOnClick(e);
                const res = buyShopItem('refill_hearts');
                if (res.ok) {
                  playLessonComplete(soundEnabled);
                  onRecovered?.();
                } else {
                  setMsg(res.message);
                }
              }}
              className={`w-full py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 border-2 transition ${
                safeGems >= 40
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-100 hover:bg-sky-500/30'
                  : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Gem className="w-4 h-4 text-sky-300" />
              Refill Full 5 Hearts (40 <StudioIcon name="💎"/> • You have {safeGems})
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  toggleZenMode();
                  onRecovered?.();
                }}
                className="py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
              >
                <InfinityIcon className="w-3.5 h-3.5 text-cyan-300" /> Zen Mode (∞)
              </button>
              <Link
                href={onExitHref}
                className="py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-bold text-slate-300 flex items-center justify-center"
              >
                Return Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
