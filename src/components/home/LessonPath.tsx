'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookOpen, Check, Crown, Search, Skull, Star, Swords, Trophy } from 'lucide-react';
import { projectTitle } from '@/data/lessons/practice';
import type { Lesson } from '@/data/lessons/types';
import type { LessonBestScore, TrackId } from '@/store/useGameStore';

const TIER_SIZE = 50;
const PAGE_SIZE = 10;

/** Section names by track. Past the end of a list the last name repeats with a number. */
const TIER_NAMES: Record<TrackId, string[]> = {
  blender: ['Foundations', 'Production', 'Advanced', 'Studio Pro', 'Grandmaster', 'Sculpt Lab'],
  blueprints: ['Foundations', 'Production', 'Advanced', 'Studio Pro', 'Grandmaster', 'Build Lab'],
  coding: ['Junior Developer', 'Developer', 'Senior Developer', 'Staff Engineer', 'Principal Engineer'],
  writing: ['Foundations'],
};

const SKINS: Record<TrackId, { banner: string; node: string }> = {
  blender: {
    banner: 'from-[#b45309] to-[#92400e] border-[#5f2a08]',
    node: 'from-[#FF9600] to-[#e67e00] border-[#a85c00] shadow-[0_0_26px_rgba(255,150,0,0.45)] text-slate-950',
  },
  blueprints: {
    banner: 'from-[#0369a1] to-[#075985] border-[#053b59]',
    node: 'from-[#1CB0F6] to-[#118fd1] border-[#0a6596] shadow-[0_0_26px_rgba(28,176,246,0.45)] text-slate-950',
  },
  coding: {
    banner: 'from-[#2f7a06] to-[#276505] border-[#183f03]',
    node: 'from-[#58CC02] to-[#46A302] border-[#2f6f00] shadow-[0_0_26px_rgba(88,204,2,0.45)] text-slate-950',
  },
  writing: { banner: 'from-[#7e22ce] to-[#6b21a8] border-[#44146d]', node: 'from-[#CE82FF] to-[#a55eea] border-[#6c34a6] text-slate-950' },
};

const WAVE = ['-translate-x-4 sm:-translate-x-16', 'translate-x-0', 'translate-x-4 sm:translate-x-16', 'translate-x-0'];

/** The node already shows its level number, so the title does not repeat it. */
export const levelTitle = (l: Lesson) => l.title.replace(/^(BOSS )?(Level|Lv|LV) \d+: /, '');

function tiersOf(lessons: Lesson[], track: TrackId) {
  const names = TIER_NAMES[track];
  return Array.from({ length: Math.ceil(lessons.length / TIER_SIZE) }, (_, i) => {
    const from = i * TIER_SIZE;
    const to = Math.min(lessons.length, from + TIER_SIZE);
    const extra = i - names.length + 1;
    const name = lessons[from].id.startsWith('project-') ? 'Function Workshop' : extra >= 0 && i > 4 ? `${names.at(-1)} ${extra + 1}` : names[Math.min(i, names.length - 1)];
    return { id: `t${i + 1}`, label: `${name} (${from + 1}–${to})`, from, to };
  });
}

interface LessonPathProps {
  lessons: Lesson[];
  track: TrackId;
  done: Set<string>;
  best: Record<string, LessonBestScore>;
  /** Saved steps by lesson id, for lessons that can be resumed. */
  savedSteps: (lesson: Lesson) => string | undefined;
}

export function LessonPath({ lessons, track, done, best, savedSteps }: LessonPathProps) {
  const next = lessons.find((l) => !done.has(l.id)) ?? lessons[0];
  const tiers = useMemo(() => tiersOf(lessons, track), [lessons, track]);
  const nextIndex=Math.max(0,lessons.indexOf(next));
  const [tierId, setTierId] = useState('t'+(1+Math.floor(nextIndex/TIER_SIZE)));
  const [page, setPage] = useState(Math.floor((nextIndex%TIER_SIZE)/PAGE_SIZE));
  const [query, setQuery] = useState('');
  const [bossOnly, setBossOnly] = useState(false);
  const tier = tiers.find((t) => t.id === tierId) ?? tiers[0];
  const numbers = useMemo(() => new Map(lessons.map((l, i) => [l.id, i + 1])), [lessons]);

  const search = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (search)
      return lessons.filter((l, i) => String(i + 1) === search || [l.title, l.unitTitle, projectTitle(l)].some((t) => t.toLowerCase().includes(search)));
    const section = lessons.slice(tier.from, tier.to);
    return bossOnly ? section.filter((l) => l.isBoss) : section.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  }, [bossOnly, lessons, page, search, tier]);
  const shown = visible.slice(0, TIER_SIZE);

  return (
    <div className="space-y-5">
      <div className="liquid-glass space-y-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-0 items-center gap-3 text-sm font-bold">
            Section
            <select
              className="min-w-0 rounded-lg border border-white/15 bg-slate-900 p-2 text-xs"
              value={tier.id}
              onChange={(e) => {
                setTierId(e.target.value);
                setBossOnly(false);
                setQuery('');
                setPage(0);
              }}
            >
              {tiers.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </label>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              type="button"
              aria-pressed={bossOnly}
              onClick={() => {
                setQuery('');
                setBossOnly(!bossOnly);
              }}
              className="studio-tool inline-flex shrink-0 items-center gap-1.5"
            >
              <Swords className="h-3.5 w-3.5" aria-hidden /> Bosses
            </button>
            <label className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 sm:w-52">
              <Search className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden />
              <input
                type="search"
                aria-label="Find a level"
                placeholder={`Name or number 1–${lessons.length}`}
                value={query}
                onChange={(e) => {
                  setBossOnly(false);
                  setQuery(e.target.value);
                }}
                className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-400"
              />
            </label>
          </div>
        </div>
        {!bossOnly && !search && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2">
            {Array.from({ length: Math.ceil((tier.to - tier.from) / PAGE_SIZE) }, (_, p) => (
              <button key={p} type="button" aria-pressed={page === p} onClick={() => setPage(p)} className="studio-tool font-mono">
                {tier.from + p * PAGE_SIZE + 1}–{Math.min(tier.to, tier.from + (p + 1) * PAGE_SIZE)}
              </button>
            ))}
          </div>
        )}
      </div>

      {!visible.length && (
        <p className="liquid-glass rounded-2xl p-8 text-center text-sm text-slate-300">
          {bossOnly ? 'This section has no boss level.' : `No level matches “${query}”. Try a number from 1 to ${lessons.length}.`}
        </p>
      )}
      {visible.length > shown.length && (
        <p className="text-sm text-slate-300">Showing the first {shown.length} of {visible.length} matches. Type more to narrow it down.</p>
      )}
      <ol className="space-y-6 pb-4">
        {shown.map((lesson, i) => (
          <li key={lesson.id} className="space-y-5">
            {shown[i - 1]?.unitTitle !== lesson.unitTitle && (
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-3xl border-b-[5px] bg-gradient-to-r px-5 py-4 ${SKINS[track].banner}`}>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">{lesson.tier ?? 'Foundations'}</div>
                  <h3 className="mt-0.5 text-lg font-extrabold text-white">{lesson.unitTitle}</h3>
                </div>
                <Link href={`/lesson/${lesson.id}`} className="flex items-center gap-1.5 rounded-2xl border-2 border-white/25 bg-black/25 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-black/40">
                  <BookOpen className="h-4 w-4" aria-hidden /> Open brief
                </Link>
              </div>
            )}
            <PathNode
              lesson={lesson}
              number={numbers.get(lesson.id)!}
              offset={WAVE[i % WAVE.length]}
              skin={SKINS[track].node}
              complete={done.has(lesson.id)}
              current={lesson.id === next.id}
              note={savedSteps(lesson) ?? (best[lesson.id] ? `Complete · ${best[lesson.id].xpEarned} XP best` : `${lesson.challenges.length} steps · ${lesson.estimatedMinutes} min`)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function PathNode({ lesson, number, offset, skin, complete, current, note }: {
  lesson: Lesson; number: number; offset: string; skin: string; complete: boolean; current: boolean; note: string;
}) {
  const Icon = complete ? (lesson.isBoss ? Crown : Check) : lesson.isBoss ? Skull : number % 5 === 0 ? Trophy : Star;
  const color = complete
    ? 'from-[#FFC800] to-[#E5A400] border-[#a87500] shadow-[0_0_28px_rgba(255,200,0,0.55)] text-slate-950'
    : lesson.isBoss
      ? 'from-rose-700 via-fuchsia-700 to-purple-800 border-rose-950 shadow-[0_0_32px_rgba(244,63,94,0.65)] text-white'
      : skin;
  return (
    <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className={`flex flex-col items-center ${offset}`}>
      {(lesson.isBoss || current) && (
        <span className={`mb-2 flex items-center gap-1 rounded-2xl px-3 py-1 text-xs font-extrabold ${lesson.isBoss ? 'bg-rose-800 text-white' : 'bg-white text-slate-950'}`}>
          {lesson.isBoss && <Swords className="h-3.5 w-3.5" aria-hidden />}
          {lesson.isBoss ? 'Boss' : 'Start here'}
        </span>
      )}
      <Link href={`/lesson/${lesson.id}`} aria-current={current ? 'step' : undefined} className="group flex flex-col items-center rounded-2xl">
        <span className={`relative flex h-20 w-20 flex-col items-center justify-center rounded-full border-b-[7px] bg-gradient-to-b ${color}`}>
          {(current || lesson.isBoss) && (
            <span className={`pointer-events-none absolute -inset-2.5 animate-halo-pulse rounded-full border-[3px] ${lesson.isBoss ? 'border-rose-400/75' : 'border-white/70'}`} />
          )}
          <Icon className="h-7 w-7" strokeWidth={complete ? 3.2 : 2} aria-hidden />
          <span className="mt-0.5 font-mono text-[11px] font-extrabold leading-none">{number}</span>
        </span>
        <span className="mt-2 block max-w-[230px] text-center text-sm font-extrabold text-white group-hover:underline">{levelTitle(lesson)}</span>
        <span className="block text-xs text-slate-300">{note}{complete && <span className="sr-only"> Completed</span>}</span>
      </Link>
    </motion.div>
  );
}
