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
      <ol className="mt-4">
        {stages.map((stage, i) => (
          <Stage key={lang + stage.id} stage={stage} number={i + 1} lang={lang} done={done} saved={saved} nextId={next?.id} />
        ))}
      </ol>
    </section>
  );
}

function Stage({ stage, number, lang, done, saved, nextId }: {
  stage: RoadmapStage; number: number; lang: CodingLanguage; done: Set<string>; saved: Set<string>; nextId?: string;
}) {
  const { stops } = stage;
  const count = stops.filter((s) => done.has(s.id)).length;
  const at = stops.findIndex((s) => s.id === nextId);
  const pages = Math.ceil(stops.length / PAGE_SIZE);
  const [turned, turn] = useState<number | null>(null);
  const page = turned ?? Math.max(0, Math.floor(at / PAGE_SIZE));
  return (
    <li>
      <details open={at >= 0}>
        <summary>
          <span>{number}. {stage.title}</span>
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
          <ul className="grid gap-2 sm:grid-cols-2">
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
              <span>{page + 1} / {pages}</span>
              <button type="button" className="studio-tool disabled:opacity-50" disabled={page + 1 === pages} onClick={() => turn(page + 1)}>Next</button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
