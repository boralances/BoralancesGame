'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Cpu,
  Gem,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  COMPUTE_IT_LEVELS,
  traceComputeProgram,
  type ComputeDir,
  type TileColor,
} from '@/data/computeItLevels';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const TILE_STYLES: Record<TileColor, string> = {
  slate: 'bg-slate-800/80 border-white/10',
  pink: 'bg-pink-500/35 border-pink-400/70 shadow-[inset_0_0_16px_rgba(236,72,153,0.35)]',
  cyan: 'bg-cyan-500/35 border-cyan-400/70 shadow-[inset_0_0_16px_rgba(34,211,238,0.35)]',
  gold: 'bg-amber-400/35 border-amber-300/75 shadow-[inset_0_0_16px_rgba(251,191,36,0.35)]',
};

const SWATCH_STYLES: Record<Exclude<TileColor, 'slate'>, string> = {
  pink: 'bg-pink-400 border-pink-200',
  cyan: 'bg-cyan-400 border-cyan-200',
  gold: 'bg-amber-400 border-amber-200',
};

function renderCodeText(text: string) {
  const match = text.match(/^(if |while not |while )(pink|cyan|gold)(:)$/);
  if (!match) return <span>{text}</span>;
  const [, prefix, color, suffix] = match;
  const swatch = SWATCH_STYLES[color as Exclude<TileColor, 'slate'>];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{prefix.trimEnd()}</span>
      <span
        className={`inline-block w-3.5 h-3.5 rounded-[4px] border ${swatch} shrink-0`}
        title={color}
      />
      <span>
        {color}
        {suffix}
      </span>
    </span>
  );
}

export function ComputeItArena() {
  const hydrated = useHydrated();
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const computeItCompleted = useGameStore((s) => s.computeItCompleted);
  const recordComputeItWin = useGameStore((s) => s.recordComputeItWin);

  const safeSound = hydrated ? soundEnabled : true;
  const safeDone = hydrated ? computeItCompleted ?? [] : [];

  const [levelIdx, setLevelIdx] = useState(0);
  const level = COMPUTE_IT_LEVELS[levelIdx] ?? COMPUTE_IT_LEVELS[0];
  const trace = useMemo(() => traceComputeProgram(level), [level]);

  const [stepIdx, setStepIdx] = useState(0);
  const [pos, setPos] = useState(level.start);
  const [trail, setTrail] = useState<string[]>([`${level.start.x},${level.start.y}`]);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [errorFlash, setErrorFlash] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [won, setWon] = useState<{ earnedXp: number; earnedGems: number } | null>(null);

  const resetLevel = useCallback(() => {
    setStepIdx(0);
    setPos(level.start);
    setTrail([`${level.start.x},${level.start.y}`]);
    setWrongMsg(null);
    setWon(null);
  }, [level.start]);

  useEffect(() => {
    resetLevel();
  }, [levelIdx, resetLevel]);

  const handleMove = useCallback(
    (dir: ComputeDir) => {
      if (won) return;
      const expected = trace[stepIdx];
      if (!expected) return;

      if (dir === expected.expectedDir) {
        setWrongMsg(null);
        setPos({ x: expected.toX, y: expected.toY });
        setTrail((prev) => [...prev, `${expected.toX},${expected.toY}`]);
        const nextStep = stepIdx + 1;
        setStepIdx(nextStep);
        if (nextStep >= trace.length) {
          playLessonComplete(safeSound);
          const reward = recordComputeItWin(level.id);
          setWon(reward);
        } else {
          playStepSuccess(safeSound, nextStep);
        }
      } else {
        playError(safeSound);
        setWrongMsg('Wrong move! CPU reset to start — trace the code carefully.');
        setErrorFlash(true);
        setTimeout(() => setErrorFlash(false), 350);
        setStepIdx(0);
        setPos(level.start);
        setTrail([`${level.start.x},${level.start.y}`]);
      }
    },
    [won, trace, stepIdx, safeSound, recordComputeItWin, level.id, level.start]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (won && e.key === 'Enter') {
        e.preventDefault();
        if (levelIdx < COMPUTE_IT_LEVELS.length - 1) setLevelIdx((i) => i + 1);
        return;
      }

      const keyMap: Record<string, ComputeDir> = {
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
      };
      const dir = keyMap[e.key];
      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove, won, levelIdx]);

  const activeLineId = trace[stepIdx]?.lineId ?? -1;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2 rounded-xl bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
              <Cpu className="w-6 h-6 text-violet-400" />
              Compute It! — You Are The CPU
            </h1>
            <p className="text-xs text-slate-300">
              Read the highlighted code and press <strong>Arrow Keys</strong> (or <strong>WASD</strong>) to execute each line!
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-3 py-1.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 font-bold">
            {safeDone.length} / {COMPUTE_IT_LEVELS.length} Cleared
          </span>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setGuidedMode((v) => !v);
            }}
            className={`studio-tool ${guidedMode ? 'border-amber-400/60 text-amber-200' : ''}`}
            title="Toggle between Authentic Toxicode mode and Guided line pointer"
          >
            {guidedMode ? 'Guided Pointer' : 'Authentic'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              resetLevel();
            }}
            className="studio-tool flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Main Split: Code Program (Left) + Colored Grid (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Program Panel */}
        <div className="lg:col-span-5 duo-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-lg bg-violet-500/20 border border-violet-400/40 text-[11px] font-mono font-bold text-violet-200">
                Level {level.id} · {level.tier}
              </span>
              <span className="text-xs font-mono text-slate-300">
                Step {Math.min(stepIdx + 1, trace.length)} / {trace.length}
              </span>
            </div>

            <div className="text-base font-extrabold text-white">{level.title}</div>

            <div className="rounded-xl bg-[#080d1a] border border-white/10 p-4 font-mono text-sm space-y-1">
              {level.codeLines.map((line, idx) => {
                const isActive = guidedMode && !won && line.lineId === activeLineId;
                return (
                  <div
                    key={`${line.lineId}-${idx}`}
                    style={{ paddingLeft: `${line.indent * 18 + 10}px` }}
                    className={`py-1.5 pr-3 rounded-lg transition flex items-center justify-between ${
                      isActive
                        ? 'bg-amber-400/20 border-l-4 border-amber-400 text-amber-100 font-bold'
                        : 'text-slate-300'
                    }`}
                  >
                    {renderCodeText(line.text)}
                    {isActive && <span className="text-[10px] text-amber-300">◀ EXEC</span>}
                  </div>
                );
              })}
            </div>

            {wrongMsg && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-200">
                {wrongMsg}
              </div>
            )}

            {won && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-emerald-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Program Executed!
                  </span>
                  <span className="text-xs font-mono text-amber-200 flex items-center gap-2">
                    <span className="flex items-center gap-0.5"><Zap className="w-3.5 h-3.5" />+{won.earnedXp} XP</span>
                    <span className="flex items-center gap-0.5"><Gem className="w-3.5 h-3.5 text-sky-300" />+{won.earnedGems}</span>
                  </span>
                </div>
                {levelIdx < COMPUTE_IT_LEVELS.length - 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setLevelIdx((i) => i + 1);
                    }}
                    className="duo-btn duo-btn-green w-full py-2.5 text-sm"
                  >
                    Next Level (Enter) →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Clickable D-Pad for mouse/touch */}
          <div className="pt-2 border-t border-white/10 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => { blurOnClick(e); handleMove('up'); }}
              className="studio-tool w-12 h-10 flex items-center justify-center"
              aria-label="Move up"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('left'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move left"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('down'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('right'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move right"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Colored Grid Board */}
        <div
          className={`lg:col-span-7 duo-card p-6 flex flex-col items-center justify-center gap-4 transition ${
            errorFlash ? 'ring-2 ring-rose-500 border-rose-400/80' : ''
          }`}
        >
          <div
            className="grid gap-2 w-full max-w-md aspect-square"
            style={{ gridTemplateColumns: `repeat(${level.gridSize}, minmax(0, 1fr))` }}
          >
            {level.colors.map((row, y) =>
              row.map((col, x) => {
                const isHere = pos.x === x && pos.y === y;
                const visited = trail.includes(`${x},${y}`);
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`relative rounded-2xl border-2 flex items-center justify-center transition ${TILE_STYLES[col]}`}
                  >
                    {visited && !isHere && (
                      <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
                    )}
                    {isHere && (
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white shadow-[0_0_24px_rgba(255,255,255,0.9)] flex items-center justify-center">
                        <div className="w-3.5 h-3.5 rounded-full bg-violet-600" />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-slate-300">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-pink-500/60" /> pink</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-cyan-500/60" /> cyan</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-400/60" /> gold</span>
          </div>
        </div>
      </div>

      {/* Compact 50-Level Selector */}
      <div className="duo-card p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
          50 Levels · Sequential (1–10) · Loops (11–20) · Conditionals (21–30) · While (31–40) · Master (41–50)
        </div>
        <div className="grid grid-cols-10 gap-1.5">
          {COMPUTE_IT_LEVELS.map((lv, idx) => {
            const done = safeDone.includes(lv.id);
            const active = idx === levelIdx;
            return (
              <button
                key={lv.id}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setLevelIdx(idx);
                }}
                className={`py-1.5 rounded-lg text-xs font-mono font-bold border transition flex items-center justify-center gap-0.5 ${
                  active
                    ? 'bg-violet-500 text-white border-violet-300'
                    : done
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                }`}
              >
                {done && !active && <Check className="w-3 h-3" />}
                {lv.id}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
