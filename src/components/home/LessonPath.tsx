'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, Crown, SearchX, Skull, Star, Swords, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SearchInput, Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Status';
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

/** How far each marker stands from the left, in swings. */
const WAVE = [0, 1, 2, 1];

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
  const nextIndex = Math.max(0, lessons.indexOf(next));
  const [tierId, setTierId] = useState(`t${1 + Math.floor(nextIndex / TIER_SIZE)}`);
  const [page, setPage] = useState(Math.floor((nextIndex % TIER_SIZE) / PAGE_SIZE));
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
  const opensUnit = (i: number) => shown[i - 1]?.unitTitle !== shown[i].unitTitle;
  // Every unit starts at the left, under its heading.
  const places = shown.reduce<number[]>((all, _, i) => [...all, opensUnit(i) ? 0 : all[i - 1] + 1], []);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            label="Section"
            className="min-w-0 max-sm:flex-1"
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
          </Select>
          <Button
            aria-pressed={bossOnly}
            className="min-h-10"
            icon={<Swords />}
            onClick={() => {
              setQuery('');
              setBossOnly(!bossOnly);
            }}
          >
            Bosses
          </Button>
          <SearchInput
            label="Find a level"
            className="w-full sm:ml-auto sm:w-64"
            placeholder={`Name or number 1–${lessons.length}`}
            value={query}
            onChange={(e) => {
              setBossOnly(false);
              setQuery(e.target.value);
            }}
          />
        </div>
        {!bossOnly && !search && (
          <div role="group" aria-label="Levels" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
            {Array.from({ length: Math.ceil((tier.to - tier.from) / PAGE_SIZE) }, (_, p) => (
              <Button key={p} variant="ghost" size="sm" aria-pressed={page === p} onClick={() => setPage(p)} className="font-mono tabular-nums max-sm:min-h-10">
                {tier.from + p * PAGE_SIZE + 1}–{Math.min(tier.to, tier.from + (p + 1) * PAGE_SIZE)}
              </Button>
            ))}
          </div>
        )}
      </div>

      {!visible.length && (
        <EmptyState className="ui-card" icon={<SearchX />} title={bossOnly ? 'No boss here' : 'No matches'}>
          {bossOnly ? 'This section has no boss level.' : `No level matches “${query}”. Try a number from 1 to ${lessons.length}.`}
        </EmptyState>
      )}
      {visible.length > shown.length && (
        <p className="ui-body">Showing the first {shown.length} of {visible.length} matches. Type more to narrow it down.</p>
      )}
      <ol className="level-path mx-auto max-w-2xl pb-4">
        {shown.map((lesson, i) => {
          const complete = done.has(lesson.id);
          const joined = i + 1 < shown.length && !opensUnit(i + 1);
          return (
            <li key={lesson.id}>
              {opensUnit(i) && (
                <div className={`mb-5 flex items-center justify-between gap-3 ${i ? 'mt-3 border-t border-line-subtle pt-6' : ''}`}>
                  <div className="min-w-0">
                    <p className="ui-eyebrow">{lesson.tier ?? 'Foundations'}</p>
                    <h3 className="ui-title mt-0.5">{lesson.unitTitle}</h3>
                  </div>
                  <ButtonLink href={`/lesson/${lesson.id}`} size="sm" icon={<BookOpen />}>Open brief</ButtonLink>
                </div>
              )}
              <LevelStop
                lesson={lesson}
                number={numbers.get(lesson.id)!}
                at={WAVE[places[i] % WAVE.length]}
                to={joined ? WAVE[places[i + 1] % WAVE.length] : undefined}
                complete={complete}
                current={lesson.id === next.id}
                note={savedSteps(lesson) ?? (best[lesson.id] ? `Complete · ${best[lesson.id].xpEarned} XP best` : `${lesson.challenges.length} steps · ${lesson.estimatedMinutes} min`)}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LevelStop({ lesson, number, at, to, complete, current, note }: {
  lesson: Lesson; number: number; at: number; to?: number; complete: boolean; current: boolean; note: string;
}) {
  const Icon = complete ? (lesson.isBoss ? Crown : Check) : lesson.isBoss ? Skull : number % 5 === 0 ? Trophy : Star;
  return (
    <div
      className="level-stop"
      data-state={complete ? 'done' : current ? 'now' : undefined}
      data-boss={lesson.isBoss || undefined}
      style={{ '--at': at, '--to': to ?? at } as React.CSSProperties}
    >
      {to !== undefined && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={to > at ? 'M0 0C0 55 100 45 100 100' : 'M100 0C100 55 0 45 0 100'} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <Link href={`/lesson/${lesson.id}`} aria-current={current ? 'step' : undefined} className="group relative flex w-fit max-w-full items-center gap-4 rounded-card pr-3">
        <span className="level-node">
          <Icon size={20} strokeWidth={complete ? 3 : 2} aria-hidden />
          <span className="ui-num text-xs font-bold leading-none">{number}</span>
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink group-hover:underline">{levelTitle(lesson)}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] tabular-nums text-ink-2">
            {note}
            {complete && <span className="sr-only"> Completed</span>}
            {lesson.isBoss ? <Badge tone="bad">Boss</Badge> : current && <Badge tone="accent">Start here</Badge>}
          </span>
        </span>
      </Link>
    </div>
  );
}
