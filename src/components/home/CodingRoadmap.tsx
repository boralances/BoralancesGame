'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Play } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { codingRoadmap, type RoadmapStage } from '@/data/lessons/roadmap';
import type { CodingLanguage } from '@/store/useGameStore';

const PAGE_SIZE = 12;

interface CodingRoadmapProps {
  lang: CodingLanguage;
  langLabel: string;
  done: Set<string>;
  saved: Set<string>;
}

export function CodingRoadmap({ lang, langLabel, done, saved }: CodingRoadmapProps) {
  const stages = useMemo(() => codingRoadmap(lang), [lang]);
  const all = stages.flatMap((s) => s.stops);
  const [query, search] = useState('');
  const [status, filter] = useState('all');
  const [focus,choose] = useState('all');
  const options=[['all','Full path'],['short','5 min or less'],['basics','First programs'],['projects','Pro projects'],['editor','VS Code drills']];
  const term = query.trim().toLowerCase();
  const egg = term === '42' || term === 'sudo';
  const visible = stages.map(stage => ({
    ...stage,
    stops: stage.stops.filter(stop =>
      (focus==='all'||focus===stage.id||(focus==='short'&&(stop.minutes??Infinity)<=5)) &&
      (status === 'all' || (status === 'done' ? done.has(stop.id) :
        !done.has(stop.id) && (status !== 'saved' || saved.has(stop.id)))) &&
      (!term || egg || [stage.title, ...stage.skills, stop.title].join(' ').toLowerCase().includes(term)))
  }));
  const matches = visible.reduce((n, stage) => n + stage.stops.length, 0);
  const filtering = focus!=='all' || (!!term && !egg) || status !== 'all';
  const resume = all.find((s) => saved.has(s.id) && !done.has(s.id));
  const next = resume ?? all.find((s) => !done.has(s.id));
  return (
    <section className="learn-route" aria-label={`${langLabel} roadmap`}>
      <div className="route-head flex-wrap">
        <div className="flex min-w-0 items-center gap-2">
          <LanguageLogo lang={lang} size={34} />
          <div>
            <h2>{langLabel} roadmap</h2>
            <p className="text-sm text-slate-300">{all.filter((s) => done.has(s.id)).length} of {all.length} done, in {stages.length} stages</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {next && (
            <Link href={next.href} className="duo-btn duo-btn-emerald px-4 py-2.5 text-sm">
              <Play size={14} fill="currentColor" aria-hidden /> {resume ? 'Resume' : 'Next'}: {next.title.replace(/^Lv \d+: /, '')}
            </Link>
          )}
          <Link href={`/ide?lang=${lang}`} className="duo-btn duo-btn-slate px-4 py-2.5 text-sm">
            Open in KeyCraft IDE <ArrowUpRight size={14} aria-hidden />
          </Link>
        </div>
      </div>
      <progress aria-label="Course completion" max={all.length} value={all.filter(s=>done.has(s.id)).length}/>
      <div className="study-filter" role="group" aria-label="Study focus">
        {options.map(([id,title])=><button type="button" key={id} aria-pressed={focus===id} onClick={()=>choose(id)}>{title}</button>)}
      </div>
      <div className="route-search">
        <input type="search" aria-label="Find a lesson" placeholder="Find a lesson or skill…" value={query} onChange={e=>search(e.target.value)}/>
        <select aria-label="Lesson progress" value={status} onChange={e=>filter(e.target.value)}>
          <option value="all">All lessons</option><option value="todo">Remaining</option>
          <option value="saved">In progress</option><option value="done">Completed</option>
        </select>
        {(query || filtering) && <button onClick={()=>{search('');filter('all');choose('all')}}>Reset</button>}
      </div>
      <p role="status" className="text-sm text-slate-300 mt-2">
        {egg && <span className="text-amber-200">{term==='42' ? '★ The answer to life, the universe and everything.' : '🐧 Permission granted. You are now root of your own learning path.'} </span>}
        {filtering && (matches ? matches+' matching lessons' : 'No matches. Try another skill or reset the filters.')}
      </p>
      <ol className="mt-4">
        {visible.map((stage, i) => stage.stops.length > 0 && (
          <Stage key={[lang,stage.id,status,term,focus].join(":")} expanded={filtering} stage={stage} number={i + 1} lang={lang} done={done} saved={saved} nextId={next?.id} />
        ))}
      </ol>
    </section>
  );
}

function Stage({ expanded, stage, number, lang, done, saved, nextId }: {
  expanded: boolean; stage: RoadmapStage; number: number; lang: CodingLanguage; done: Set<string>; saved: Set<string>; nextId?: string;
}) {
  const { stops } = stage;
  const count = stops.filter((s) => done.has(s.id)).length;
  const at = stops.findIndex((s) => s.id === nextId);
  const pages = Math.ceil(stops.length / PAGE_SIZE);
  const [turned, turn] = useState<number | null>(null);
  const page = Math.min(Math.max(0,pages-1),turned ?? Math.max(0, Math.floor(at / PAGE_SIZE)));
  return (
    <li>
      <details open={expanded || at >= 0}>
        <summary>
          <span><small>{["Beginner","Intermediate","Advanced","Professional","Practice"][number-1]}</small>{stage.title}</span>
          <b>{!stops.length ? 'IDE' : count === stops.length ? 'Complete' : `${count} / ${stops.length}`}</b>
        </summary>
        <div className="space-y-3 px-1 py-3">
          <p className="text-sm text-slate-200">{stage.summary}</p>
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {stage.skills.map((skill) => (
              <li key={skill} className="rounded-full border border-emerald-300/30 bg-emerald-950 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">{skill}</li>
            ))}
          </ul>
          {!stops.length && (
            <p className="text-sm text-slate-200">
              {stage.empty} <Link className="font-bold text-cyan-200 underline" href={`/ide?lang=${lang}`}>Open the IDE</Link>
            </p>
          )}
          <ul className="grid gap-2 xl:grid-cols-2">
            {stops.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((s) => (
              <li key={s.id}>
                <Link href={s.href} aria-current={s.id === nextId ? 'step' : undefined}
                  className="studio-tool flex h-full min-h-11 items-center justify-between gap-2 aria-[current=step]:border-lime-300">
                  <span>{s.title}</span>
                  {done.has(s.id) ? (
                    <span className="flex shrink-0 items-center text-emerald-300"><Check size={16} aria-hidden /><span className="sr-only">Completed</span></span>
                  ) : (
                    <span className="shrink-0 text-xs text-slate-300">{saved.has(s.id) ? 'Resume' : s.minutes ? `${s.minutes} min` : '4 stages'}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <button type="button" className="studio-tool disabled:opacity-50" disabled={!page} onClick={() => turn(page - 1)}>Previous</button>
              <select className="bg-slate-900 text-white border border-slate-600 rounded-lg p-2" aria-label={'Page in '+stage.title} value={page} onChange={e=>turn(Number(e.target.value))}>
                {Array.from({length:pages},(_,i)=><option key={i} value={i}>{i*PAGE_SIZE+1} - {Math.min(stops.length,(i+1)*PAGE_SIZE)}</option>)}
              </select>
              <button type="button" className="studio-tool disabled:opacity-50" disabled={page + 1 === pages} onClick={() => turn(page + 1)}>Next</button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
