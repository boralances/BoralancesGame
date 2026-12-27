'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Play, SearchX } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { HANDOFF_KEY } from '@/components/ide/workspace';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SearchInput, Select } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { ProgressRing } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EmptyState } from '@/components/ui/Status';
import { getLessonById } from '@/data/lessons';
import type { CodingChallenge } from '@/data/lessons/types';
import { codingRoadmap, type RoadmapStage, type RoadmapStop } from '@/data/lessons/roadmap';
import type { CodingLanguage } from '@/store/useGameStore';

const PAGE_SIZE = 12;
const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Professional', 'Practice'];
const FOCUS = [['all', 'Full path'], ['short', '5 min or less'], ['basics', 'First programs'], ['projects', 'Pro projects'], ['editor', 'VS Code drills']].map(([id, label]) => ({ id, label }));
const ENDINGS = { javascript: 'js', typescript: 'js', python: 'py', go: 'go', cpp: 'cpp', html: 'html', css: 'css' };

const plainTitle = (title: string) => title.replace(/^Lv \d+: /, '');

/**
 * The first exercise of a lesson. Capstones have a workspace of their own, so they give none.
 * Website lessons are whole pages, which would clash with the scripts and styles of the IDE's web project.
 */
const exerciseOf = (stop: RoadmapStop | undefined) => {
  const challenge = stop && getLessonById(stop.id)?.challenges.find((c) => c.track === 'coding');
  return challenge?.track === 'coding' && challenge.initialFile.site === undefined ? challenge : undefined;
};

/** The task as a comment, then the starter. Lessons that start empty show their worked example instead. */
async function lessonFile({ instruction, initialFile }: CodingChallenge): Promise<string> {
  const { language, code, example = '' } = initialFile;
  const [open, close] = { python: ['# ', ''], html: ['<!-- ', ' -->'], css: ['/* ', ' */'] }[language as string] ?? ['// ', ''];
  const task = instruction.split('\n').filter((line) => line.trim()).map((line) => open + line + close).join('\n');
  if (!code.trim()) return `${task}\n\n${example}\n`;
  const { casesOf, makeProgram } = await import('@/engines/coding/RunLab');
  const calls = casesOf(initialFile)?.map((c) => c.label);
  return `${task}\n\n${calls && language !== 'html' && language !== 'css' ? makeProgram(language, code, calls) : code}\n`;
}

interface CodingRoadmapProps {
  lang: CodingLanguage;
  langLabel: string;
  done: Set<string>;
  saved: Set<string>;
}

export function CodingRoadmap({ lang, langLabel, done, saved }: CodingRoadmapProps) {
  const router = useRouter();
  const stages = useMemo(() => codingRoadmap(lang), [lang]);
  const all = stages.flatMap((s) => s.stops);
  const [query, search] = useState('');
  const [status, filter] = useState('all');
  const [focus, choose] = useState('all');
  const [problem, setProblem] = useState('');
  const term = query.trim().toLowerCase();
  const egg = term === '42' || term === 'sudo';
  const visible = stages.map((stage) => ({
    ...stage,
    stops: stage.stops.filter(
      (stop) =>
        (focus === 'all' || focus === stage.id || (focus === 'short' && (stop.minutes ?? Infinity) <= 5)) &&
        (status === 'all' || (status === 'done' ? done.has(stop.id) : !done.has(stop.id) && (status !== 'saved' || saved.has(stop.id)))) &&
        (!term || egg || [stage.title, ...stage.skills, stop.title].join(' ').toLowerCase().includes(term))
    ),
  }));
  const matches = visible.reduce((n, stage) => n + stage.stops.length, 0);
  const filtering = focus !== 'all' || (!!term && !egg) || status !== 'all';
  const resume = all.find((s) => saved.has(s.id) && !done.has(s.id));
  const next = resume ?? all.find((s) => !done.has(s.id));
  const finished = all.filter((s) => done.has(s.id)).length;
  const exercise = exerciseOf(next);

  /** Leaves the next lesson's file for the IDE, which opens it in a tab of its own. */
  const openInIde = async () => {
    if (exercise && next) {
      const content = await lessonFile(exercise);
      try {
        localStorage.setItem(HANDOFF_KEY, JSON.stringify({ lang, name: `${next.id}.${ENDINGS[exercise.initialFile.language]}`, content, reopen: true }));
      } catch {
        setProblem('Browser storage is full or blocked, so the IDE cannot receive this lesson.');
        return;
      }
    }
    router.push(`/ide?lang=${lang}`);
  };
  const reset = () => {
    search('');
    filter('all');
    choose('all');
  };

  return (
    <section aria-label={`${langLabel} roadmap`} className="space-y-4">
      <div className="ui-card flex flex-wrap items-center gap-x-5 gap-y-4 p-4 sm:p-5">
        <ProgressRing label="Course completion" value={finished} max={all.length} size={64} />
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="ui-title flex items-center gap-1">
            <LanguageLogo lang={lang} size={22} />
            {langLabel} roadmap
          </h2>
          <p className="ui-body tabular-nums">
            {finished} of {all.length} done, in {stages.length} stages
          </p>
          {next && (
            <p className="mt-0.5 truncate text-sm font-medium text-ink" title={next.title}>
              {resume ? 'In progress' : 'Up next'}: {plainTitle(next.title)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
          {next && (
            <ButtonLink href={next.href} className="min-h-10" aria-label={`${resume ? 'Resume' : 'Next'}: ${plainTitle(next.title)}`} icon={<Play className="fill-current" aria-hidden />}>
              {resume ? 'Resume' : 'Start next'}
            </ButtonLink>
          )}
          <Button variant="ghost" className="min-h-10" title={exercise && next ? `Opens the code of ${plainTitle(next.title)} in a file of its own` : undefined} onClick={openInIde}>
            Open in KeyCraft IDE <ArrowUpRight aria-hidden />
          </Button>
        </div>
        {problem && <p role="alert" className="w-full text-sm text-bad">{problem}</p>}
      </div>

      <div className="space-y-2">
        <SegmentedTabs kind="filter" label="Study focus" items={FOCUS} value={focus} onChange={choose} />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput label="Find a lesson" placeholder="Find a lesson or skill" className="min-w-0 flex-1 basis-56" value={query} onChange={(e) => search(e.target.value)} />
          <Select label="Lesson progress" value={status} onChange={(e) => filter(e.target.value)}>
            <option value="all">All lessons</option>
            <option value="todo">Remaining</option>
            <option value="saved">In progress</option>
            <option value="done">Completed</option>
          </Select>
          {(query || filtering) && <Button variant="ghost" className="min-h-10" onClick={reset}>Reset</Button>}
        </div>
        <p role="status" className="text-sm text-ink-3 tabular-nums empty:hidden">
          {egg && (term === '42' ? 'The answer to life, the universe and everything.' : 'Permission granted. You are now root of your own learning path.')}
          {filtering && matches > 0 && `${matches} matching ${matches === 1 ? 'lesson' : 'lessons'}`}
          {filtering && !matches && 'No matches'}
        </p>
      </div>

      {filtering && !matches ? (
        <EmptyState icon={<SearchX aria-hidden />} title="No lessons found">Try another skill or reset the filters.</EmptyState>
      ) : (
        <ol>
          {visible.map((stage, i) =>
            stage.stops.length > 0 || !filtering ? (
              <Stage key={[lang, stage.id, status, term, focus].join(':')} expanded={filtering} stage={stage} number={i + 1} last={i === visible.length - 1} lang={lang} done={done} saved={saved} nextId={next?.id} />
            ) : null
          )}
        </ol>
      )}
    </section>
  );
}

interface StageProps {
  expanded: boolean;
  stage: RoadmapStage;
  number: number;
  last: boolean;
  lang: CodingLanguage;
  done: Set<string>;
  saved: Set<string>;
  nextId?: string;
}

function Stage({ expanded, stage, number, last, lang, done, saved, nextId }: StageProps) {
  const { stops } = stage;
  const count = stops.filter((s) => done.has(s.id)).length;
  const at = stops.findIndex((s) => s.id === nextId);
  const complete = stops.length > 0 && count === stops.length;
  const pages = Math.ceil(stops.length / PAGE_SIZE);
  const [turned, turn] = useState<number | null>(null);
  const page = Math.min(Math.max(0, pages - 1), turned ?? Math.max(0, Math.floor(at / PAGE_SIZE)));
  return (
    <li className="relative flex gap-3 pb-3 sm:gap-4">
      {/* The trunk of the tree, from one chapter mark to the next. */}
      {!last && <span aria-hidden className={`absolute top-12 -bottom-3 left-[17px] w-0.5 ${complete ? 'bg-ok' : 'bg-line'}`} />}
      <span
        aria-hidden
        className={`ui-num relative mt-3 grid size-9 shrink-0 place-items-center rounded-full border text-sm font-bold ${
          complete ? 'border-ok bg-ok-soft text-ok' : at >= 0 ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface-1 text-ink-3'
        }`}
      >
        {complete ? <Check className="size-4" /> : number}
      </span>
      <details open={expanded || at >= 0} className="group ui-card min-w-0 flex-1 overflow-hidden">
        <summary className="flex min-h-15 cursor-pointer list-none items-center gap-3 px-4 py-2.5 -outline-offset-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <small className="ui-eyebrow block">{LEVELS[number - 1]}</small>
            <span className="block font-semibold text-ink">{stage.title}</span>
          </span>
          <Badge tone={complete ? 'ok' : at >= 0 ? 'accent' : 'neutral'}>{!stops.length ? 'IDE' : complete ? 'Complete' : `${count} / ${stops.length}`}</Badge>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-line-subtle p-3 sm:p-4">
          <p className="ui-body">{stage.summary}</p>
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {stage.skills.map((skill) => (
              <li key={skill} className="inline-flex"><Badge>{skill}</Badge></li>
            ))}
          </ul>
          {!stops.length && (
            <p className="ui-body">
              {stage.empty} <Link className="font-semibold text-accent-text underline underline-offset-2" href={`/ide?lang=${lang}`}>Open the IDE</Link>
            </p>
          )}
          <ul className="grid gap-x-3 gap-y-0.5 md:grid-cols-2">
            {stops.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((s) => (
              <li key={s.id}>
                <Link
                  href={s.href}
                  aria-current={s.id === nextId ? 'step' : undefined}
                  className="flex h-full min-h-11 items-center gap-2.5 rounded-control border border-transparent px-2.5 py-1.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink aria-[current=step]:border-(--accent-line) aria-[current=step]:bg-accent-soft aria-[current=step]:font-semibold aria-[current=step]:text-ink"
                >
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${done.has(s.id) ? 'border-ok text-ok' : s.id === nextId ? 'border-accent text-accent-text' : 'border-line-strong'}`}>
                    {done.has(s.id) ? <Check role="img" aria-label="Completed" className="size-3" strokeWidth={3} /> : s.id === nextId && <Play aria-hidden className="size-2.5 fill-current" />}
                  </span>
                  <span className="min-w-0 flex-1">{s.title}</span>
                  {!done.has(s.id) && <span className="ui-num shrink-0 text-xs font-normal text-ink-3">{saved.has(s.id) ? 'Resume' : s.minutes ? `${s.minutes} min` : '4 stages'}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <IconButton label="Previous" side="top" outline className="size-10" disabled={!page} onClick={() => turn(page - 1)}><ChevronLeft aria-hidden /></IconButton>
              <Select label={'Page in ' + stage.title} value={page} onChange={(e) => turn(Number(e.target.value))}>
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i}>{i * PAGE_SIZE + 1} to {Math.min(stops.length, (i + 1) * PAGE_SIZE)} of {stops.length}</option>
                ))}
              </Select>
              <IconButton label="Next" side="top" outline className="size-10" disabled={page + 1 === pages} onClick={() => turn(page + 1)}><ChevronRight aria-hidden /></IconButton>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
