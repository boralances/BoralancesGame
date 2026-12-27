'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SearchInput, Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Status';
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
    <div className="space-y-5">
      <div className="ui-card divide-y divide-line-subtle p-2">
        <Group title={WORKSHOP[track]} lessons={workshop} done={done} open />
        {[...new Set(systems.map((l) => l.unitTitle))].map((unit) => (
          <Group key={unit} title={unit} lessons={systems.filter((l) => l.unitTitle === unit)} done={done} />
        ))}
      </div>
      {library.length > 0 && <LabLibrary lessons={library} done={done} />}
      <section aria-label="More places to build">
        <h2 className="ui-title mb-2">More places to build</h2>
        <ul className="grid gap-x-3 gap-y-1 sm:grid-cols-3">
          {PLACES.map((p) => (
            <li key={p.href}>
              <Link href={p.href} className="route-stop h-full items-start px-3 py-3">
                <span className="min-w-0 flex-1"><strong>{p.title}</strong><span className="text-[13px]">{p.note}</span></span>
                <ArrowUpRight size={15} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function LabLink({ lesson, done }: { lesson: Lesson; done: Set<string> }) {
  const complete = done.has(lesson.id);
  return (
    <Link href={`/lesson/${lesson.id}`} className="route-stop min-h-11 gap-2.5 px-3">
      <strong className="min-w-0 flex-1 font-medium">{lesson.title}</strong>
      {complete ? (
        <span className="shrink-0 text-ok"><Check size={16} aria-hidden /><span className="sr-only">Completed</span></span>
      ) : (
        <ChevronRight size={15} className="shrink-0 text-ink-3" aria-hidden />
      )}
    </Link>
  );
}

function Group({ title, lessons, done, open }: { title: string; lessons: Lesson[]; done: Set<string>; open?: boolean }) {
  return (
    <details className="route-fold py-1" open={open}>
      <summary>
        <span>{title}</span>
        <span className="ui-micro">{lessons.filter((l) => done.has(l.id)).length} / {lessons.length}</span>
      </summary>
      <div className="grid gap-x-3 pb-2 pt-1 sm:grid-cols-2">{lessons.map((l) => <LabLink key={l.id} lesson={l} done={done} />)}</div>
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
    <section className="ui-card p-5" aria-label="Lab library">
      <h2 className="ui-title">Lab library</h2>
      <p className="ui-body tabular-nums">{lessons.length} short labs</p>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <SearchInput label="Find a lab" className="flex-[1_1_220px]" placeholder={`Name or number 1–${lessons.length}`} value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        <Select label="Unit" className="max-sm:w-full sm:max-w-72" value={unit} onChange={(e) => { setUnit(e.target.value); setPage(0); }}>
          <option value="">All units</option>
          {[...new Set(lessons.map((l) => l.unitTitle))].map((t) => <option key={t}>{t}</option>)}
        </Select>
      </div>
      <div className="-mx-3 grid gap-x-3 sm:grid-cols-2">
        {matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((l) => <LabLink key={l.id} lesson={l} done={done} />)}
      </div>
      {!matches.length && <EmptyState icon={<SearchX />} title="No matches">Try a number from 1 to {lessons.length}.</EmptyState>}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button className="min-h-10" disabled={!page} onClick={() => setPage(page - 1)} icon={<ChevronLeft />}>Previous</Button>
          <span className="ui-num text-[13px] text-ink-2">{page + 1} / {pages}</span>
          <Button className="min-h-10" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next <ChevronRight /></Button>
        </div>
      )}
    </section>
  );
}
