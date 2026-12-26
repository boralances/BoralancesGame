'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Box,
  Compass,
  Skull,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  LEVELS_PER_WORLD,
  WORLD3D_TOTAL_LEVELS,
  WORLD3D_WORLDS,
} from '@/data/world3dLevels';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { StylizedMascot } from '@/components/brand/StylizedMascot';
import { readQuery, replaceQuery } from '@/lib/urlState';
import {
  QUEST_FILTERS,
  isBossLevel,
  levelsInWorld,
  parseFilter,
  parseWorld,
  summarizeWorlds,
  type QuestFilter,
  type StarMap,
} from './questFilters';

const NO_STARS: StarMap = {};

/** One memoised cell per level, so switching a filter only touches what changed. */
const LevelTile = React.memo(function LevelTile({ level, stars, next }: { level: number; stars: number; next: boolean }) {
  const boss = isBossLevel(level);
  return (
    <Link
      href={`/world3d/${level}`}
      prefetch={false}
      aria-current={next ? 'step' : undefined}
      aria-label={`Level ${level}${boss ? ', boss' : ''}, ${stars ? `${stars} of 3 stars` : 'not cleared'}`}
      className={`py-2 aria-[current=step]:ring-2 ring-cyan-300 rounded-xl border text-center transition hover:scale-105 ${
        stars > 0
          ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
          : boss
          ? 'bg-rose-500/15 border-rose-500/50 text-rose-200 hover:bg-rose-500/25'
          : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.09]'
      }`}
    >
      <div className="text-sm font-mono font-extrabold flex items-center justify-center gap-0.5">
        {boss && <Skull className="w-3 h-3 text-rose-400" aria-hidden="true" />}
        {level}
      </div>
      <div className="flex items-center justify-center gap-0.5 mt-1" aria-hidden="true">
        {[1, 2, 3].map((s) => (
          <Star key={s} className={`w-2.5 h-2.5 ${s <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
        ))}
      </div>
    </Link>
  );
});

export function World3DHub() {
  const router = useRouter();
  const hydrated = useHydrated();
  const world3dStars = useGameStore((s) => s.world3dStars);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const safeStars = hydrated ? world3dStars ?? NO_STARS : NO_STARS;
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';

  const [selectedWorld, setSelectedWorld] = useState<number | null>(null);
  const [filter, setFilter] = useState<QuestFilter>('all');

  // The address keeps the view, so Back from a level returns to the same list.
  useEffect(() => {
    const query = readQuery();
    setFilter(parseFilter(query.get('show')));
    setSelectedWorld(parseWorld(query.get('world')));
  }, []);

  const showView = (nextFilter: QuestFilter, world: number | null) => {
    setFilter(nextFilter);
    setSelectedWorld(world);
    replaceQuery({
      show: nextFilter === 'all' ? undefined : nextFilter,
      world: world ? String(world) : undefined,
    });
  };

  const worlds = useMemo(() => summarizeWorlds(filter, safeStars), [filter, safeStars]);
  const firstOpenWorld = worlds.findIndex((w) => w.done < LEVELS_PER_WORLD) + 1;
  const currentWorld = selectedWorld ?? (firstOpenWorld || 1);
  const [jumpInput, setJumpInput] = useState('');

  const activeWorld =
    WORLD3D_WORLDS.find((w) => w.worldNumber === currentWorld) ?? WORLD3D_WORLDS[0];
  const startLevel = (activeWorld.worldNumber - 1) * LEVELS_PER_WORLD + 1;
  const levels = useMemo(() => levelsInWorld(currentWorld, filter, safeStars), [currentWorld, filter, safeStars]);
  const totalCleared = worlds.reduce((sum, w) => sum + w.done, 0);
  const totalMatches = worlds.reduce((sum, w) => sum + w.matches, 0);
  const elsewhere = worlds.findIndex((w) => w.matches > 0) + 1;
  const nextUnfinished =
    Array.from({ length: LEVELS_PER_WORLD }, (_, i) => startLevel + i).find((n) => !(safeStars[n] > 0)) ?? startLevel;

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(jumpInput, 10);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(1, Math.min(WORLD3D_TOTAL_LEVELS, num));
    router.push(`/world3d/${clamped}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-16">
      {/* Hero Banner */}
      <div className="quest-welcome duo-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <StylizedMascot skin={safeMascot} size="lg" floating />
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-white">Continue your quest</h2>
              <p className="text-sm text-slate-200 leading-relaxed">Your coach can walk you through each turn.</p>
            </div>
          </div>

          <Link
            href={`/world3d/${nextUnfinished}`}
            className="duo-btn duo-btn-green px-5 py-3 text-sm inline-flex items-center gap-2 shrink-0"
          >
            Play level {nextUnfinished} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="text-xs font-mono text-emerald-200">
            Progress: <strong>{totalCleared}</strong> / {WORLD3D_TOTAL_LEVELS} Levels Cleared
          </div>
          <form onSubmit={handleJump} className="flex items-center gap-2">
            <input
              aria-label="Level number" required type="number"
              min={1}
              max={WORLD3D_TOTAL_LEVELS}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="Jump to #1–2000"
              className="w-36 px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
            >
              Go
            </button>
          </form>
        </div>
      </div>

      {/* 20 Worlds Selector */}
      <div className="duo-card p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
          <Compass className="w-4 h-4" />
          Choose a world
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
          {WORLD3D_WORLDS.map((w) => {
            const active = w.worldNumber === currentWorld;
            const { done, matches } = worlds[w.worldNumber - 1];
            return (
              <button
                key={w.worldNumber}
                type="button"
                aria-pressed={active}
                onClick={(e) => {
                  blurOnClick(e);
                  showView(filter, w.worldNumber);
                }}
                className={`p-2.5 rounded-xl border text-left transition ${filter !== 'all' && !matches ? 'opacity-60 ' : ''}${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400/70 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="flex items-center gap-1 font-bold">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ background: w.tileColor }}
                    />
                    W{w.worldNumber}
                  </span>
                  <span className="text-slate-300">{filter === 'all' ? `${done}/100` : `${matches} ${matches === 1 ? 'match' : 'matches'}`}</span>
                </div>
                <div className="text-[13px] font-extrabold mt-0.5 line-clamp-1">{w.name}</div>
                <div className="text-[11px] text-slate-300">{w.badge}</div>
                <div className="mt-2 h-1 rounded bg-white/10"><div className="h-full rounded" style={{background:w.tileColor,width:done/LEVELS_PER_WORLD*100+"%"}}/></div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active World 100-Level Grid */}
      <div className="duo-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono uppercase text-emerald-300 font-bold">
              World {activeWorld.worldNumber} • {activeWorld.badge}
            </div>
            <h2 className="text-xl font-extrabold text-white">{activeWorld.name}</h2>
            <p className="text-xs text-slate-400">{activeWorld.subtitle}</p>
          </div>
          <Link
            href={`/world3d/${nextUnfinished}`}
            className="duo-btn duo-btn-sky px-4 py-2 text-xs"
          >
            Start #{nextUnfinished}
          </Link>
        </div>

        <div role="group" aria-label="Filter levels" className="flex flex-wrap gap-1.5">
          {QUEST_FILTERS.map(({ id, label, hint }) => (
            <button
              key={id}
              type="button"
              title={hint}
              aria-pressed={filter === id}
              className="studio-tool min-h-9"
              onClick={() => showView(id, currentWorld)}
            >
              {label}
            </button>
          ))}
          <p role="status" className="ml-auto self-center text-xs text-slate-300">
            {filter === 'all' ? '' : `${levels.length} here, ${totalMatches} in all worlds`}
          </p>
        </div>

        {levels.length ? (
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {levels.map((num) => (
              <LevelTile key={num} level={num} stars={safeStars[num] ?? 0} next={num === nextUnfinished} />
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-slate-200 space-y-3">
            <p>
              {filter === 'improve'
                ? totalMatches ? 'No level here has 1 or 2 stars.' : 'No level has 1 or 2 stars yet. Clear one, then come back to polish it.'
                : 'Every level in this world is cleared.'}
            </p>
            {elsewhere > 0 && (
              <button type="button" className="studio-tool" onClick={() => showView(filter, elsewhere)}>
                Go to {WORLD3D_WORLDS[elsewhere - 1].name}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
