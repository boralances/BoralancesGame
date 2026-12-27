'use client';

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleCheck, Skull, Star } from 'lucide-react';
import { StylizedMascot } from '@/components/brand/StylizedMascot';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Meter, ProgressRing } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EmptyState } from '@/components/ui/Status';
import {
  LEVELS_PER_WORLD,
  WORLD3D_TOTAL_LEVELS,
  WORLD3D_WORLDS,
} from '@/data/world3dLevels';
import { useGameStore, useHydrated } from '@/store/useGameStore';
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
const LevelTile = memo(function LevelTile({ level, stars, next }: { level: number; stars: number; next: boolean }) {
  const boss = isBossLevel(level);
  return (
    <Link
      href={`/world3d/${level}`}
      prefetch={false}
      aria-current={next ? 'step' : undefined}
      aria-label={`Level ${level}${boss ? ', boss' : ''}, ${stars ? `${stars} of 3 stars` : 'not cleared'}`}
      data-done={stars > 0}
      data-boss={boss}
      className="quest-level"
    >
      <span className="ui-num flex items-center gap-1 text-sm font-bold">
        {boss && <Skull className="size-3.5 text-bad" aria-hidden="true" />}
        {level}
      </span>
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((s) => <Star key={s} className={`size-3 ${s <= stars ? 'fill-current text-warn' : 'text-ink-3 opacity-40'}`} />)}
      </span>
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

  const worldStars = levelsInWorld(currentWorld, 'all', safeStars).reduce((sum, n) => sum + (safeStars[n] ?? 0), 0);
  const maxStars = LEVELS_PER_WORLD * 3;
  const grid = useRef<HTMLElement>(null);

  const chooseWorld = (world: number) => {
    showView(filter, world);
    // On a phone the levels sit far below the list of worlds.
    if ((grid.current?.getBoundingClientRect().top ?? 0) > window.innerHeight * 0.7) grid.current?.scrollIntoView({ block: 'start' });
  };

  const handleJump = (e: FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(jumpInput, 10);
    if (!Number.isFinite(num)) return;
    router.push(`/world3d/${Math.max(1, Math.min(WORLD3D_TOTAL_LEVELS, num))}`);
  };

  return (
    <div className="ui-page space-y-8">
      <section aria-label="Resume adventure" className="ui-card flex flex-wrap items-center gap-x-6 gap-y-5 rounded-modal! p-5 sm:p-6" style={{ '--accent': activeWorld.accentColor } as CSSProperties}>
        <StylizedMascot skin={safeMascot} size="lg" />
        <div className="min-w-48 flex-1">
          <p className="ui-eyebrow">{activeWorld.name}</p>
          <h2 className="ui-title-lg mt-1">{totalCleared ? 'Resume adventure' : 'Start your adventure'}</h2>
          <p className="ui-body mt-1"><span className="ui-num">{totalCleared}</span> of <span className="ui-num">{WORLD3D_TOTAL_LEVELS}</span> levels cleared</p>
        </div>
        <div className="flex items-center gap-3">
          <ProgressRing label={`Stars in ${activeWorld.name}`} value={worldStars} max={maxStars} size={68}>
            <Star className="size-5 fill-current text-warn" aria-hidden="true" />
          </ProgressRing>
          <p className="text-[13px] leading-snug text-ink-2">
            <strong className="ui-num block text-base text-ink">{worldStars}<span className="font-medium text-ink-3">/{maxStars}</span></strong>
            stars in this world
          </p>
        </div>
        <ButtonLink variant="primary" size="lg" href={`/world3d/${nextUnfinished}`} className="max-sm:w-full" style={{ '--accent': 'var(--accent-custom, var(--theme-accent))' } as CSSProperties}>
          Play level {nextUnfinished} <ArrowRight aria-hidden="true" />
        </ButtonLink>
      </section>

      <section aria-labelledby="quest-worlds">
        <h2 id="quest-worlds" className="ui-title mb-3">Choose a world</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
          {WORLD3D_WORLDS.map((w) => {
            const { done, matches } = worlds[w.worldNumber - 1];
            return (
              <button
                key={w.worldNumber}
                type="button"
                aria-pressed={w.worldNumber === currentWorld}
                onClick={() => chooseWorld(w.worldNumber)}
                data-empty={filter !== 'all' && !matches}
                className="ui-card quest-world"
                style={{ '--accent': w.tileColor, '--side': w.sideColor } as CSSProperties}
              >
                <span className="flex items-start justify-between gap-2">
                  <svg viewBox="0 0 40 34" className="w-10" aria-hidden="true">
                    <path d="M2 14 20 23v9L2 23ZM38 14 20 23v9l18-9Z" fill="var(--side)" />
                    <path d="M20 5 38 14 20 23 2 14Z" fill="var(--accent)" />
                  </svg>
                  <span className="ui-micro">{filter === 'all' ? `${done}/${LEVELS_PER_WORLD}` : `${matches} ${matches === 1 ? 'match' : 'matches'}`}</span>
                </span>
                <span className="block text-sm font-semibold leading-tight text-ink">{w.name}</span>
                <span className="ui-micro block">{w.badge}</span>
                <Meter label={`${w.name} cleared`} value={done} max={LEVELS_PER_WORLD} className="mt-1 h-1!" />
              </button>
            );
          })}
        </div>
      </section>

      <section ref={grid} aria-labelledby="quest-levels" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="ui-eyebrow">World {activeWorld.worldNumber}, {activeWorld.badge}</p>
            <h2 id="quest-levels" className="ui-title-lg mt-1">{activeWorld.name}</h2>
            <p className="ui-body">{activeWorld.subtitle}</p>
          </div>
          <form onSubmit={handleJump} className="flex items-center gap-2">
            <input
              aria-label="Level number"
              required
              type="number"
              min={1}
              max={WORLD3D_TOTAL_LEVELS}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder={`Jump to #1–${WORLD3D_TOTAL_LEVELS}`}
              className="ui-input ui-num w-44!"
            />
            <Button type="submit" className="min-h-10">Go</Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedTabs
            label="Filter levels"
            kind="filter"
            value={filter}
            onChange={(id) => showView(id, currentWorld)}
            items={QUEST_FILTERS.map(({ id, label, hint }) => ({ id, label, title: hint }))}
          />
          <p role="status" className="ui-micro">{filter === 'all' ? '' : `${levels.length} here, ${totalMatches} in all worlds`}</p>
        </div>

        {levels.length ? (
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 sm:gap-2">
            {levels.map((num) => (
              <LevelTile key={num} level={num} stars={safeStars[num] ?? 0} next={num === nextUnfinished} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CircleCheck aria-hidden="true" />}
            className="ui-card"
            title={filter === 'improve' ? 'Nothing to improve here' : 'World cleared'}
            action={elsewhere > 0 && <Button onClick={() => showView(filter, elsewhere)}>Go to {WORLD3D_WORLDS[elsewhere - 1].name}</Button>}
          >
            {filter === 'improve'
              ? totalMatches ? 'No level here has 1 or 2 stars.' : 'No level has 1 or 2 stars yet. Clear one, then come back to polish it.'
              : 'Every level in this world is cleared.'}
          </EmptyState>
        )}
      </section>
    </div>
  );
}
