'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check } from 'lucide-react';
import type { Lesson } from '@/data/lessons/types';
import type { TrackId } from '@/store/useGameStore';

const WORKSHOP: Record<Exclude<TrackId, 'writing'>, string> = {
  blender: 'Prop design workshop',
  blueprints: 'Platform game workshop',
  coding: 'Game function workshop',
};
const PLACES = [
  { href: '/jobs', title: 'Studio jobs', note: 'Client briefs with real requirements' },
  { href: '/capstone', title: 'Capstones', note: 'One project across Blender, UE5 and code' },
  { href: '/world3d/create', title: 'Level builder', note: 'Design and share a 3D level' },
];
const PAGE_SIZE = 10;

export function Workshops({ lessons, track, done }: { lessons: Lesson[]; track: Exclude<TrackId, 'writing'>; done: Set<string> }) {
  const workshop = lessons.filter((l) => l.id.startsWith('project-'));
  const systems = lessons.filter((l) => /^(modeling|gameplay)-/.test(l.id));
  const library = useMemo(() => lessons.filter((l) => l.id.startsWith('studio-')), [lessons]);
  return (
    <div className="space-y-4">
      <ul className="grid gap-2 sm:grid-cols-3">
        {PLACES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="studio-tool flex h-full items-start justify-between gap-2 !p-3.5">
              <span><strong className="block text-sm">{p.title}</strong><span className="text-xs text-slate-300">{p.note}</span></span>
              <ArrowUpRight size={15} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Group title={WORKSHOP[track]} lessons={workshop} done={done} open />
      {[...new Set(systems.map((l) => l.unitTitle))].map((unit) => (
        <Group key={unit} title={unit} lessons={systems.filter((l) => l.unitTitle === unit)} done={done} />
      ))}
      {library.length > 0 && <LabLibrary lessons={library} done={done} />}
    </div>
  );
}

function LabLink({ lesson, done }: { lesson: Lesson; done: Set<string> }) {
  return (
    <Link href={`/lesson/${lesson.id}`} className="studio-tool flex min-h-11 items-center justify-between gap-2">
      <span>{lesson.title}</span>
      {done.has(lesson.id) && (
        <span className="shrink-0 text-emerald-300"><Check size={16} aria-hidden /><span className="sr-only">Completed</span></span>
      )}
    </Link>
  );
}

function Group({ title, lessons, done, open }: { title: string; lessons: Lesson[]; done: Set<string>; open?: boolean }) {
  return (
    <details className="studio-panel p-4" open={open}>
      <summary className="cursor-pointer text-sm font-bold text-cyan-200">
        {title} · {lessons.filter((l) => done.has(l.id)).length} / {lessons.length}
      </summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">{lessons.map((l) => <LabLink key={l.id} lesson={l} done={done} />)}</div>
    </details>
  );
}

function LabLibrary({ lessons, done }: { lessons: Lesson[]; done: Set<string> }) {
  const [query, setQuery] = useState('');
  const [unit, setUnit] = useState('');
  const [page, setPage] = useState(0);
  const search = query.trim().toLowerCase();
  const matches = lessons.filter(
    (l, i) => (!unit || l.unitTitle === unit) && (!search || (/^\d+$/.test(search) ? i + 1 === Number(search) : l.title.toLowerCase().includes(search)))
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  return (
    <section className="studio-panel p-4" aria-label="Lab library">
      <h3 className="text-sm font-bold text-cyan-200">Lab library · {lessons.length} labs</h3>
      <div className="my-3 flex flex-wrap items-center gap-2 text-sm">
        <input type="search" aria-label="Find a lab" placeholder={`Name or number 1–${lessons.length}`} value={query}
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-900 p-2 placeholder:text-slate-400"
          onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        <select aria-label="Unit" value={unit} className="min-w-0 rounded-lg border border-white/15 bg-slate-900 p-2"
          onChange={(e) => { setUnit(e.target.value); setPage(0); }}>
          <option value="">All units</option>
          {[...new Set(lessons.map((l) => l.unitTitle))].map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((l) => <LabLink key={l.id} lesson={l} done={done} />)}
      </div>
      {!matches.length && <p className="text-sm text-slate-300">No lab matches that. Try a number from 1 to {lessons.length}.</p>}
      <div className="mt-3 flex items-center justify-center gap-3 text-sm">
        <button type="button" className="studio-tool disabled:opacity-50" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <span>{page + 1} / {pages}</span>
        <button type="button" className="studio-tool disabled:opacity-50" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}
