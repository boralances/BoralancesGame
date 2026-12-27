'use client';

import React from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Play } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ProgressRing } from '@/components/ui/Progress';
import type { Lesson } from '@/data/lessons/types';
import type { TrackId } from '@/store/useGameStore';

const HEADING: Record<Exclude<TrackId, 'writing'>, string> = {
  blender: 'Build detailed models',
  blueprints: 'Create playable games',
  coding: 'Write and run code',
};
const INTRO: Partial<Record<TrackId, string>> = {
  blender: 'Start with an empty scene. Learn to place shapes and apply materials, then assemble detailed models.',
  blueprints: 'Start with a blank graph. Wire your first movement, then build playable courses with custom controls.',
};

function stageName(p: Lesson, i: number): string {
  if (p.track === 'blender') {
    if (p.unitTitle === 'First steps') return 'First steps: one cube at a time';
    i -= 4;
  }
  if (p.track !== 'coding') return i < 3 ? 'Beginner: start from scratch' : i < 6 ? 'Intermediate: build a project' : i < 9 ? 'Advanced: combine skills' : 'Professional: final builds';
  if (p.id.includes('-start-')) return 'First programs';
  if (p.id.includes('-input-')) return 'Console input';
  if (p.id.includes('-library-')) return 'Library workshop';
  if (p.id.includes('-text-')) return 'Text processing';
  if (p.id.startsWith('lab-site-')) return 'Website capstones';
  return i < 11 ? 'Functions and logic' : 'Advanced challenges';
}

export function GuidedProjects({ projects, track, done }: { projects: Lesson[]; track: Exclude<TrackId, 'writing'>; done: Set<string> }) {
  const next = projects.find((p) => !done.has(p.id));
  const passed = projects.filter((p) => done.has(p.id)).length;
  const stages = new Map<string, Lesson[]>();
  projects.forEach((p, i) => {
    const stage = stageName(p, i);
    stages.set(stage, [...(stages.get(stage) ?? []), p]);
  });
  return (
    <section className="ui-card p-2 sm:p-3" aria-label="Guided projects">
      <div className="route-head p-3">
        <div>
          <h2>{HEADING[track]}</h2>
          {INTRO[track] && <p className="ui-body mt-1 max-w-[60ch]">{INTRO[track]}</p>}
        </div>
        <ProgressRing label={`${passed} of ${projects.length} complete`} value={passed} max={projects.length} size={58}>{passed}/{projects.length}</ProgressRing>
      </div>
      {Array.from(stages, ([stage, items], n) => {
        const count = items.filter((p) => done.has(p.id)).length;
        return (
          <details key={items[0].id} className="route-fold border-t border-line-subtle py-1" open={next ? items.includes(next) : n === 0}>
            <summary>
              <span>{stage}</span>
              {count === items.length ? <Badge tone="ok" icon={<Check aria-hidden />}>Complete</Badge> : <span className="ui-micro">{count} / {items.length}</span>}
            </summary>
            <div className="route-stops space-y-1 pb-3 pt-1">
              {items.map((p) => {
                const complete = done.has(p.id);
                const current = next === p;
                return (
                  <Link key={p.id} href={`/lesson/${p.id}`} className="route-stop" data-state={complete ? 'done' : current ? 'now' : 'new'} aria-current={current ? 'step' : undefined}>
                    <span className="route-button">
                      {complete ? <Check size={15} strokeWidth={3} aria-hidden /> : current ? <Play size={13} fill="currentColor" aria-hidden /> : projects.indexOf(p) + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong>{p.title}</strong>
                      <span className="text-[13px] tabular-nums">{current ? 'Up next, ' : complete ? 'Replay, ' : ''}{p.estimatedMinutes} min</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden />
                  </Link>
                );
              })}
            </div>
          </details>
        );
      })}
    </section>
  );
}
