'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { CourseIcon } from '@/components/icons/CourseIcon';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { isBossLevel } from '@/components/world3d/questFilters';
import { getTrackMeta } from '@/data/lessons';
import type { TrackId } from '@/store/useGameStore';

export interface CourseCount {
  id: TrackId;
  done: number;
  total: number;
}

/** The courses side by side, with 3D Quest underneath: it is a game of its own, not a course to switch to. */
export function CourseSwitcher({ courses, active, onChoose, quest }: {
  courses: CourseCount[]; active: TrackId; onChoose: (id: TrackId) => void; quest: QuestProgress;
}) {
  return (
    <nav aria-label="Courses" className="ui-card overflow-hidden">
      <div className="course-row grid" style={{ '--courses': courses.length } as React.CSSProperties}>
        {courses.map(({ id, done, total }) => {
          const meta = getTrackMeta(id);
          return (
            <button key={id} type="button" className="course-tile" aria-pressed={id === active} onClick={() => onChoose(id)} style={{ '--accent': meta.accentHex } as React.CSSProperties}>
              <span className="flex items-center gap-2 text-accent"><CourseIcon track={id} size={18} /></span>
              <span className="mt-2 block text-sm font-bold leading-tight text-ink">{meta.shortName}</span>
              <span className="ui-micro mt-1 block text-ink-2">{done.toLocaleString('en-US')} / {total.toLocaleString('en-US')}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle px-4 py-3">
        <Link href="/world3d" aria-label={`3D Quest, ${quest.done} of 2000 levels`} className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg">
          <Layers size={18} className="shrink-0 text-ink-3" aria-hidden />
          <span className="min-w-0 text-sm">
            <span className="block font-bold text-ink group-hover:underline">3D Quest</span>
            <span className="block text-[13px] tabular-nums text-ink-2">
              {quest.done} / 2,000 levels, {quest.stars} stars{quest.next ? `. Boss at level ${quest.boss}` : '. All levels cleared'}
            </span>
          </span>
        </Link>
        <ButtonLink href={quest.next ? `/world3d/${quest.next}` : '/world3d'} className="min-h-10">
          {quest.next ? `Play level ${quest.next}` : 'Review map'}
        </ButtonLink>
      </div>
    </nav>
  );
}

const QUEST_LEVELS = Array.from({ length: 2000 }, (_, i) => i + 1);

export interface QuestProgress {
  done: number;
  stars: number;
  next?: number;
  boss?: number;
}

export function useQuestProgress(stars: Record<number, number>, hydrated: boolean): QuestProgress {
  return useMemo(() => {
    const won = hydrated ? QUEST_LEVELS.filter((n) => stars[n] > 0) : [];
    const next = hydrated ? QUEST_LEVELS.find((n) => !stars[n]) : 1;
    return {
      done: won.length,
      stars: won.reduce((sum, n) => sum + stars[n], 0),
      next,
      boss: next && QUEST_LEVELS.find((n) => n >= next && isBossLevel(n)),
    };
  }, [stars, hydrated]);
}
