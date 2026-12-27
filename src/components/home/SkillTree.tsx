'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, FlaskConical, Hammer, Map as MapIcon } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import Sprout from '@/components/icons/Sprout';
import { Meter } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { WritingAcademyView } from '@/components/writing/WritingAcademyView';
import { CAPSTONES } from '@/data/capstones';
import { getCodingLessonsByLanguage, getLessonsByTrack, getStudioRank, getTrackMeta, TOTAL_LEVELS_COUNT } from '@/data/lessons';
import { tracks as projectTracks } from '@/data/lessons/studioProjects';
import type { Lesson } from '@/data/lessons/types';
import { WRITING_PARTS } from '@/data/writingCurriculum';
import { readQuery, replaceQuery } from '@/lib/urlState';
import {
  computeAccuracy, computeAvgReactionMs, useGameStore, useHydrated, type CodingLanguage, type TrackId,
} from '@/store/useGameStore';
import { CodingRoadmap } from './CodingRoadmap';
import { CourseHero } from './CourseHero';
import { CourseSwitcher, useQuestProgress } from './CourseSwitcher';
import { GuidedProjects } from './GuidedProjects';
import { LessonPath, levelTitle } from './LessonPath';
import { Workshops } from './Workshops';

const CODING_LANGS: { id: CodingLanguage; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'web', label: 'HTML/CSS/JS' },
  { id: 'cpp', label: 'C++' },
];
const codingTotal = (lang: CodingLanguage) => getCodingLessonsByLanguage(lang).length + projectTracks[lang].length;

const ALL_TRACKS: TrackId[] = ['blender', 'blueprints', 'coding', 'writing'];
const CHAPTERS = WRITING_PARTS.filter((p) => p.partNumber <= 8).flatMap((p) => p.chapters);
const PAGES = 10;

type HomeTab = 'tree' | 'projects' | 'labs';
const HOME_TABS = [
  { id: 'tree', label: 'Skill Tree', Icon: MapIcon },
  { id: 'projects', label: 'Guided Projects', Icon: Hammer },
  { id: 'labs', label: 'Workshops', Icon: FlaskConical },
] as const satisfies readonly { id: HomeTab; label: string; Icon: unknown }[];
const firstTab = (track: TrackId): HomeTab => (track === 'blender' || track === 'blueprints' ? 'projects' : 'tree');

export function SkillTree() {
  const hydrated = useHydrated();
  const activeTrack = useGameStore((s) => s.activeTrack);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);
  const codingLanguage = useGameStore((s) => s.codingLanguage);
  const setCodingLanguage = useGameStore((s) => s.setCodingLanguage);
  const learningOrder = useGameStore((s) => s.learningOrder);
  const enabledTracks = useGameStore((s) => s.enabledTracks);
  const completedLessonIds = useGameStore((s) => s.completedLessonIds);
  const lessonBestScores = useGameStore((s) => s.lessonBestScores);
  const writingPageStars = useGameStore((s) => s.writingPageStars);
  const checkpoints = useGameStore((s) => s.codingProgress);
  const capstoneStages = useGameStore((s) => s.capstoneStages);
  const quest = useQuestProgress(useGameStore((s) => s.world3dStars), hydrated);

  const track: TrackId = hydrated ? activeTrack : 'blender';
  const lang: CodingLanguage = hydrated ? codingLanguage : 'python';
  const order = hydrated && learningOrder?.length ? learningOrder : ALL_TRACKS;
  const enabled = hydrated && enabledTracks?.length ? enabledTracks : ALL_TRACKS;
  const writing = track === 'writing';

  const [selectedTab, setTab] = useState<HomeTab | null>(null);
  const tab = selectedTab ?? firstTab(track);
  useEffect(() => {
    const wanted = readQuery().get('tab');
    const known = HOME_TABS.find((t) => t.id === wanted);
    if (known) setTab(known.id);
  }, []);
  const openTab = (id: HomeTab) => {
    setTab(id);
    replaceQuery({ tab: id });
  };

  const done = useMemo(() => new Set(hydrated ? completedLessonIds : []), [hydrated, completedLessonIds]);
  const lessonsOf = (id: TrackId) => (id === 'coding' ? getCodingLessonsByLanguage(lang) : getLessonsByTrack(id));
  const projectsOf = (id: TrackId) => (id === 'writing' ? [] : projectTracks[id === 'coding' ? lang : id]);
  const lessons = lessonsOf(track);
  const projects = projectsOf(track);

  const pagesDone = useMemo(() => {
    const stars = hydrated ? writingPageStars ?? {} : {};
    return new Map(CHAPTERS.map((c) => [c.id, Array.from({ length: PAGES }, (_, i) => stars[`${c.id}:p${i + 1}`] ?? 0).filter((n) => n > 0).length]));
  }, [writingPageStars, hydrated]);
  const allPagesDone = [...pagesDone.values()].reduce((sum, n) => sum + n, 0);

  const courses = order.filter((id) => enabled.includes(id)).map((id) => {
    if (id === 'writing') return { id, done: allPagesDone, total: CHAPTERS.length * PAGES };
    const all = [...lessonsOf(id), ...projectsOf(id)];
    return { id, done: all.filter((l) => done.has(l.id)).length, total: all.length };
  });
  const total = writing ? CHAPTERS.length * PAGES : lessons.length + projects.length;
  const completed = writing ? allPagesDone : [...lessons, ...projects].filter((l) => done.has(l.id)).length;

  // Guided steps save under a prefixed key and studio builds under the lesson id.
  const savedStep = (l: Lesson) => {
    if (!hydrated || writing) return undefined;
    const guided = checkpoints[`legacy:${l.id}`];
    const saved = guided ?? checkpoints[l.id];
    return saved && { step: saved.step, of: guided || l.id.startsWith('lab-') ? l.challenges.length : 3 };
  };
  const partial = [...lessons, ...projects].find((l) => savedStep(l) && !done.has(l.id));
  const nextProject = projects.find((p) => !done.has(p.id));
  const passed = projects.filter((p) => done.has(p.id)).length;
  const target = partial ?? nextProject ?? lessons.find((l) => !done.has(l.id)) ?? lessons[0];
  const chapter = CHAPTERS.find((c) => pagesDone.get(c.id)! < PAGES) ?? CHAPTERS[0];

  const roadmapDone = useMemo(
    () => new Set([...done, ...CAPSTONES.filter((c) => hydrated && capstoneStages[c.id]?.length === 4).map((c) => `capstone-${c.id}`)]),
    [done, capstoneStages, hydrated]
  );
  const roadmapSaved = new Set(Object.keys(hydrated ? checkpoints : {}).map((key) => key.replace(/^legacy:/, '')));

  const meta = getTrackMeta(track);
  const action = partial
    ? `Resume exercise ${(savedStep(partial)?.step ?? 0) + 1}`
    : nextProject
      ? passed ? 'Continue path' : 'Start guided path'
      : completed === total ? 'Review course' : completed ? 'Resume course' : 'Start course';

  return (
    <div className="home-column mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-7 lg:py-8" style={{ '--accent': meta.accentHex } as React.CSSProperties}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Sprout size={48} happy={passed > 0} />
          <h1 className="ui-display">{passed || completed ? 'Welcome back' : 'What would you like to learn?'}</h1>
        </div>
        <div className="hidden gap-4 text-sm font-semibold text-ink-2 sm:flex">
          <Link href="/cps" className="rounded-md hover:text-ink">CPS tester</Link>
          <Link href="/capstone" className="inline-flex items-center gap-1 rounded-md hover:text-ink">Capstones <ArrowUpRight size={14} aria-hidden /></Link>
        </div>
      </header>

      <CourseHero
        name={meta.name}
        tagline={meta.tagline}
        next={writing ? 'Find a comfortable pace. Accuracy comes first.' : completed === total ? 'Pick a project to revisit or try a new skill.' : `Up next: ${levelTitle(target)}`}
        done={completed}
        total={total}
        unit={writing ? 'pages' : 'levels'}
        href={writing ? `/writing/${chapter.id}` : `/lesson/${target.id}`}
        action={action}
        practice={track === 'coding' ? { href: `/ide?lang=${lang}`, label: 'Open IDE' } : { href: `/sandbox/${track}`, label: 'Free practice' }}
      />

      <CourseSwitcher
        courses={courses}
        active={track}
        quest={quest}
        onChoose={(id) => {
          setActiveTrack(id);
          openTab(firstTab(id));
        }}
      />

      <StudioNumbers levels={done.size + quest.done} />

      {writing ? (
        <WritingAcademyView />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedTabs
              label="Ways to learn"
              size="lg"
              className="max-sm:w-full max-sm:[&>.ui-tab]:flex-1 max-sm:[&>.ui-tab]:px-2"
              value={tab}
              onChange={openTab}
              items={HOME_TABS.map(({ id, label, Icon }) => ({ id, label, controls: 'home-panel', icon: <Icon className="max-sm:hidden" aria-hidden /> }))}
            />
            {track === 'coding' && (
              <SegmentedTabs
                kind="filter"
                label="Programming language"
                className="sm:ml-auto"
                value={lang}
                onChange={setCodingLanguage}
                items={CODING_LANGS.map((l) => ({
                  id: l.id,
                  title: `${codingTotal(l.id)} lessons`,
                  icon: <LanguageLogo lang={l.id} size={15} className="" />,
                  label: l.label,
                }))}
              />
            )}
          </div>
          <div role="tabpanel" id="home-panel" aria-label={HOME_TABS.find((t) => t.id === tab)!.label} className="space-y-5 pb-6">
            {tab === 'projects' && <GuidedProjects key={track + lang} projects={projects} track={track} done={done} />}
            {tab === 'labs' && <Workshops key={track + lang} lessons={lessons} track={track} done={done} />}
            {tab === 'tree' && track === 'coding' && (
              <CodingRoadmap key={lang} lang={lang} langLabel={CODING_LANGS.find((l) => l.id === lang)!.label} done={roadmapDone} saved={roadmapSaved} />
            )}
            {tab === 'tree' && (
              <LevelBrowser folded={track === 'coding'} count={lessons.length}>
                <LessonPath
                  key={track + lang}
                  lessons={lessons}
                  track={track}
                  done={done}
                  best={hydrated ? lessonBestScores : {}}
                  savedSteps={(l) => {
                    const saved = savedStep(l);
                    return saved && `Resume · ${saved.step} of ${saved.of} steps done`;
                  }}
                />
              </LevelBrowser>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Tablets only: the right rail shows these on wide screens, and phones have them in the top bar. */
function StudioNumbers({ levels }: { levels: number }) {
  const hydrated = useHydrated();
  const s = useGameStore();
  const xp = hydrated ? s.xp : 0;
  const today = hydrated ? s.todayXp : 0;
  const goal = hydrated ? s.dailyXpGoal : 250;
  const avgMs = hydrated ? computeAvgReactionMs(s.reactionTimesMs) : 0;
  const rank = getStudioRank(xp);
  const all = TOTAL_LEVELS_COUNT + 2000;
  const cells = [
    { label: 'Levels cleared', value: levels.toLocaleString('en-US'), note: `of ${all.toLocaleString('en-US')}`, part: levels / all },
    { label: 'Studio rank', value: rank.title, note: `${xp.toLocaleString('en-US')} / ${rank.nextXp.toLocaleString('en-US')} XP`, part: xp / rank.nextXp },
    { label: 'Accuracy', value: `${hydrated ? computeAccuracy(s.correctAttempts, s.totalAttempts) : 100}%`, note: avgMs > 0 ? `${avgMs} ms average reaction` : 'No reaction times yet' },
    { label: 'Daily XP target', value: today.toLocaleString('en-US'), note: `of ${goal} XP`, part: today / Math.max(1, goal) },
  ];
  return (
    <dl className="ui-card hidden grid-cols-4 divide-x divide-line-subtle sm:grid xl:hidden">
      {cells.map(({ label, value, note, part }) => (
        <div key={label} className="min-w-0 p-4">
          <dt className="text-[13px] text-ink-2">{label}</dt>
          <dd>
            <span className="mt-1 block truncate text-base font-bold tabular-nums text-ink">{value}</span>
            <span className="ui-micro mt-0.5 block">{note}</span>
            {part !== undefined && <Meter label={label} value={Math.min(100, Math.round(part * 100))} className="mt-2.5" />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Coding leads with its roadmap, so the full level list folds away underneath. */
function LevelBrowser({ folded, count, children }: { folded: boolean; count: number; children: React.ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details className="route-fold ui-card p-2">
      <summary>Browse all {count} levels</summary>
      <div className="p-3 pt-4">{children}</div>
    </details>
  );
}
