'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Flame, Gem, Play, RotateCcw, Snowflake, Timer, Trophy, Zap } from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';

interface BlitzPrompt {
  id: string;
  category: 'Blender' | 'UE5 Blueprint' | 'VS Code' | 'Fast Type';
  prompt: string;
  expectedKey: string; // single lowercase key or word
  hint: string;
}

const BLITZ_POOL: BlitzPrompt[] = [
  { id: 'b1', category: 'Blender', prompt: 'Enter Grab / Move mode', expectedKey: 'g', hint: 'Press G' },
  { id: 'b2', category: 'Blender', prompt: 'Enter Rotate mode', expectedKey: 'r', hint: 'Press R' },
  { id: 'b3', category: 'Blender', prompt: 'Enter Scale mode', expectedKey: 's', hint: 'Press S' },
  { id: 'b4', category: 'Blender', prompt: 'Open Shading Pie Menu', expectedKey: 'z', hint: 'Press Z' },
  { id: 'b5', category: 'Blender', prompt: 'Delete selected mesh', expectedKey: 'x', hint: 'Press X' },
  { id: 'u1', category: 'UE5 Blueprint', prompt: 'Spawn Branch node shortcut key', expectedKey: 'b', hint: 'Press B' },
  { id: 'u2', category: 'UE5 Blueprint', prompt: 'Spawn Delay node shortcut key', expectedKey: 'd', hint: 'Press D' },
  { id: 'u3', category: 'UE5 Blueprint', prompt: 'Wrap selected nodes in Comment', expectedKey: 'c', hint: 'Press C' },
  { id: 'u4', category: 'UE5 Blueprint', prompt: 'Straighten / Align selected wires', expectedKey: 'q', hint: 'Press Q' },
  { id: 'c1', category: 'VS Code', prompt: 'Type key to lock X axis', expectedKey: 'x', hint: 'Press X' },
  { id: 'c2', category: 'VS Code', prompt: 'Type key to lock Y axis', expectedKey: 'y', hint: 'Press Y' },
  { id: 't1', category: 'Fast Type', prompt: 'Quick reflex key: F', expectedKey: 'f', hint: 'Left Index F' },
  { id: 't2', category: 'Fast Type', prompt: 'Quick reflex key: J', expectedKey: 'j', hint: 'Right Index J' },
  { id: 't3', category: 'Fast Type', prompt: 'Quick reflex key: K', expectedKey: 'k', hint: 'Right Middle K' },
  { id: 't4', category: 'Fast Type', prompt: 'Quick reflex key: A', expectedKey: 'a', hint: 'Left Pinky A' },
];

export function BlitzArena() {
  const hydrated = useHydrated();
  const blitzHighScore = useGameStore((s) => s.blitzHighScore);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const hearts = useGameStore((s) => s.hearts);
  const zenMode = useGameStore((s) => s.zenMode);
  const gems = useGameStore((s) => s.gems);
  const recordBlitzScore = useGameStore((s) => s.recordBlitzScore);
  const recordMistake = useGameStore((s) => s.recordMistake);
  const spendGems = useGameStore((s) => s.spendGems);

  const [status, setStatus] = useState<'ready' | 'playing' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [wrongStreak, setWrongStreak] = useState(0);
  const [freezesUsed, setFreezesUsed] = useState(0);
  const [promptIdx, setPromptIdx] = useState(0);
  const [feedback, setFeedback] = useState<'idle' | 'ok' | 'err'>('idle');
  const [lastGems, setLastGems] = useState(0);

  const safeBest = hydrated ? blitzHighScore ?? 0 : 0;
  const safeHearts = hydrated ? hearts : 5;
  const safeZen = hydrated ? zenMode : false;
  const safeGems = hydrated ? gems ?? 150 : 150;
  const outOfHearts = hydrated && status === 'playing' && !safeZen && safeHearts === 0;
  const current = BLITZ_POOL[promptIdx % BLITZ_POOL.length];
  const multiplier = combo >= 12 ? 5 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1;

  useEffect(() => {
    if (status !== 'playing' || outOfHearts) return;
    if (timeLeft <= 0) {
      const gemsEarned = Math.max(5, Math.round(score / 40));
      setLastGems(gemsEarned);
      recordBlitzScore(score, gemsEarned);
      playLessonComplete(soundEnabled);
      setStatus('done');
      return;
    }
    const id = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [status, outOfHearts, timeLeft, score, recordBlitzScore, soundEnabled]);

  useEffect(() => {
    if (status !== 'playing' || outOfHearts) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.length !== 1) return;
      e.preventDefault();
      const key = e.key.toLowerCase();
      if (key === current.expectedKey) {
        const nextCombo = combo + 1;
        const mult = nextCombo >= 12 ? 5 : nextCombo >= 8 ? 3 : nextCombo >= 4 ? 2 : 1;
        setCombo(nextCombo);
        setScore((s) => s + 25 * mult);
        setFeedback('ok');
        playStepSuccess(soundEnabled, nextCombo);
        setPromptIdx((idx) => (idx + 1 + Math.floor(Math.random() * 3)) % BLITZ_POOL.length);
      } else {
        setCombo(0);
        setFeedback('err');
        playError(soundEnabled);
        if (!safeZen) {
          const nextWrong = wrongStreak + 1;
          if (nextWrong >= 3) {
            setWrongStreak(0);
            recordMistake();
          } else {
            setWrongStreak(nextWrong);
          }
        }
      }
      setTimeout(() => setFeedback('idle'), 200);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, outOfHearts, current, combo, wrongStreak, safeZen, recordMistake, soundEnabled]);

  const startBlitz = () => {
    setScore(0);
    setCombo(0);
    setWrongStreak(0);
    setFreezesUsed(0);
    setTimeLeft(60);
    setPromptIdx(Math.floor(Math.random() * BLITZ_POOL.length));
    setStatus('playing');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
              <Zap className="w-6 h-6 text-amber-400" />
              60-Second Shortcut Blitz
            </h1>
            <p className="text-xs text-slate-400">
              Rapid-fire Blender, UE5 Blueprint, and Reflex prompts. Build a 5x combo to farm Gems!
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <HeartsPill compact />
          <div className="px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Best: {safeBest}
          </div>
        </div>
      </div>

      {/* Live Stats Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="duo-card p-4 text-center">
          <div className="text-[11px] font-mono uppercase text-slate-400 flex items-center justify-center gap-1">
            <Timer className="w-3.5 h-3.5 text-sky-400" /> Time
          </div>
          <div className={`text-3xl font-extrabold mt-1 ${timeLeft <= 10 && status === 'playing' ? 'text-rose-400' : 'text-white'}`}>
            {timeLeft}s
          </div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="text-[11px] font-mono uppercase text-slate-400">Score</div>
          <div className="text-3xl font-extrabold text-[#58CC02] mt-1">{score}</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="text-[11px] font-mono uppercase text-slate-400 flex items-center justify-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-400" /> Combo
          </div>
          <div className="text-3xl font-extrabold text-amber-300 mt-1">
            {combo} <span className="text-sm">({multiplier}x)</span>
          </div>
        </div>
      </div>

      {/* Main Arcade Card */}
      <div
        className={`duo-card p-8 text-center space-y-5 transition ${
          feedback === 'ok'
            ? 'border-emerald-400 bg-emerald-500/10'
            : feedback === 'err'
            ? 'border-rose-500 bg-rose-500/10'
            : ''
        }`}
      >
        {status === 'ready' && (
          <div className="space-y-4 py-6">
            <div className="text-5xl"><StudioIcon name="⚡"/></div>
            <h2 className="text-xl font-extrabold text-white">Ready for 60 Seconds of Pure Speed?</h2>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              Press the matching key as fast as you can. Every streak boosts your multiplier up to 5x and earns you bonus Gems!
            </p>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                startBlitz();
              }}
              className="duo-btn-green px-8 py-3 text-sm inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> START BLITZ
            </button>
          </div>
        )}

        {status === 'playing' && (
          <div className="space-y-4 py-4">
            <div className="inline-block px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-extrabold uppercase tracking-wider">
              {current.category}
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-white">
              {current.prompt}
            </div>
            <div className="text-xs font-mono text-slate-400">
              Hint: <span className="text-amber-300 font-bold">{current.hint}</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-slate-300">
                <StudioText text={String(safeZen ? '♾️ Zen Mode' : `🛡️ Mistake Shield: ${3 - wrongStreak}/3`)}/>
              </span>
              <button
                type="button"
                disabled={freezesUsed >= 2 || safeGems < 20}
                onClick={(e) => {
                  blurOnClick(e);
                  if (freezesUsed < 2 && spendGems(20)) {
                    setFreezesUsed((n) => n + 1);
                    setTimeLeft((t) => t + 15);
                    playStepSuccess(soundEnabled, 4);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition ${
                  freezesUsed < 2 && safeGems >= 20
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                    : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5" /> +15s Freeze (20 <StudioIcon name="💎"/>)
              </button>
            </div>
          </div>
        )}

        <OutOfHeartsModal open={outOfHearts} contextLabel="60s Blitz" />

        {status === 'done' && (
          <div className="space-y-4 py-6">
            <div className="text-5xl"><StudioIcon name="🏆"/></div>
            <h2 className="text-2xl font-extrabold text-white">Time&apos;s Up!</h2>
            <div className="text-4xl font-extrabold text-[#58CC02]">{score} pts</div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-sm font-extrabold">
              <Gem className="w-4 h-4" /> +{lastGems} Gems Earned!
            </div>
            <div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  startBlitz();
                }}
                className="duo-btn-gold px-6 py-2.5 text-sm inline-flex items-center gap-2 mt-2"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
