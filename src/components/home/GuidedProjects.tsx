'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Crown, Play, Star } from 'lucide-react';
import type { Lesson } from '@/data/lessons/types';
import type { TrackId } from '@/store/useGameStore';

const HEADING: Record<Exclude<TrackId, 'writing'>, string> = {
  blender: 'Build detailed models',
  blueprints: 'Create playable games',
  coding: 'Write and run code',
};

function stageName(p: Lesson, i: number): string {
  if (p.track === 'blender') {
    if (p.unitTitle === 'First steps') return 'First steps · One cube at a time';
    i -= 4;
  }
  if (p.track !== 'coding') return i < 3 ? 'Beginner · Start from scratch' : i < 6 ? 'Intermediate · Build a project' : i < 9 ? 'Advanced · Combine skills' : 'Professional · Final builds';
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
    <section className="learn-route" aria-label="Guided projects">
      {track !== 'coding' && <p className="text-base leading-6 text-slate-300 mb-4">
        {track === 'blender' ? 'Start with an empty scene. Learn to place shapes and apply materials, then assemble detailed models.' : 'Start with a blank graph. Wire your first movement, then build playable courses with custom controls.'}
      </p>}
      <div className="route-head">
        <h2>{HEADING[track]}</h2>
        <div className="route-meter" role="img" aria-label={`${passed} of ${projects.length} complete`}>
          <svg viewBox="0 0 60 60" aria-hidden="true">
            <circle cx="30" cy="30" r="25" fill="none" stroke="#294158" strokeWidth="6" />
            <circle cx="30" cy="30" r="25" fill="none" stroke="#a5e859" strokeWidth="6" strokeLinecap="round" pathLength="100"
              strokeDasharray={`${(100 * passed) / projects.length} 100`} transform="rotate(-90 30 30)" />
          </svg>
          <strong>{passed}/{projects.length}</strong>
        </div>
      </div>
      <div className="route-milestones" aria-hidden="true">
        {Array.from(stages, ([stage, items]) => (
          <span key={stage} className={items.every((p) => done.has(p.id)) ? 'earned' : next && items.includes(next) ? 'active' : ''} />
        ))}
      </div>
      {Array.from(stages, ([stage, items], n) => {
        const count = items.filter((p) => done.has(p.id)).length;
        return (
          <details key={items[0].id} open={next ? items.includes(next) : n === 0}>
            <summary>
              <span>{n + 1}. {stage}</span>
              <b>{count === items.length ? 'Complete' : `${count} / ${items.length}`}</b>
            </summary>
            <div className="route-stops">
              {items.map((p, i) => {
                const complete = done.has(p.id);
                const current = next === p;
                const Icon = complete ? Check : current ? Play : i === items.length - 1 ? Crown : Star;
                return (
                  <Link key={p.id} href={`/lesson/${p.id}`} className="route-stop" data-state={complete ? 'done' : current ? 'now' : 'new'} aria-current={current ? 'step' : undefined}>
                    <span className="route-button"><Icon size={24} fill={complete ? 'none' : 'currentColor'} strokeWidth={3} aria-hidden /></span>
                    <span>
                      <small>{current ? 'Up next' : complete ? 'Replay' : `Project ${projects.indexOf(p) + 1}`} · {p.estimatedMinutes} min</small>
                      <strong>{p.title}</strong>
                    </span>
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
