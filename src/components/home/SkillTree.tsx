'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight, Award, Box, Code2, FlaskConical, Gauge, Hammer, Keyboard, Layers, Map as MapIcon, Play, Target, Trophy, Workflow,
} from 'lucide-react';
import { isBossLevel } from '@/components/world3d/questFilters';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import Sprout from '@/components/icons/Sprout';
import { WritingAcademyView } from '@/components/writing/WritingAcademyView';
import { CAPSTONES } from '@/data/capstones';
import { getCodingLessonsByLanguage, getLessonsByTrack, getStudioRank, getTrackMeta, TOTAL_LEVELS_COUNT } from '@/data/lessons';
import { tracks as projectTracks } from '@/data/lessons/studioProjects';
import type { Lesson } from '@/data/lessons/types';
import { WRITING_PARTS } from '@/data/writingCurriculum';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { readQuery, replaceQuery } from '@/lib/urlState';
import {
  computeAccuracy, computeAvgReactionMs, useGameStore, useHydrated, type CodingLanguage, type TrackId,
} from '@/store/useGameStore';
import { CodingRoadmap } from './CodingRoadmap';
import { GuidedProjects } from './GuidedProjects';
import { LessonPath } from './LessonPath';
import { Workshops } from './Workshops';

const CODING_LANGS: { id: CodingLanguage; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'web', label: 'HTML/CSS/JS' },
  { id: 'cpp', label: 'C++' },
];
const codingTotal = (lang: CodingLanguage) => getCodingLessonsByLanguage(lang).length + projectTracks[lang].length;

const HOME_TABS = [
  { id: 'tree', label: 'Skill Tree', Icon: MapIcon },
  { id: 'projects', label: 'Guided Projects', Icon: Hammer },
  { id: 'labs', label: 'Workshops & Labs', Icon: FlaskConical },
] as const;
type HomeTab = (typeof HOME_TABS)[number]['id'];

export function SkillTree() {
  const hydrated = useHydrated();
  const activeTrack = useGameStore((s) => s.activeTrack);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);
  const codingLanguage = useGameStore((s) => s.codingLanguage);
  const setCodingLanguage = useGameStore((s) => s.setCodingLanguage);
  const learningOrder = useGameStore((s) => s.learningOrder);
  const enabledTracks = useGameStore((s) => s.enabledTracks);
  const xp = useGameStore((s) => s.xp);
  const todayXp = useGameStore((s) => s.todayXp);
  const dailyXpGoal = useGameStore((s) => s.dailyXpGoal);
  const totalAttempts = useGameStore((s) => s.totalAttempts);
  const correctAttempts = useGameStore((s) => s.correctAttempts);
  const reactionTimesMs = useGameStore((s) => s.reactionTimesMs);
  const completedLessonIds = useGameStore((s) => s.completedLessonIds);
  const lessonBestScores = useGameStore((s) => s.lessonBestScores);

  const safeTrack: TrackId = hydrated ? activeTrack : 'blender';
  const safeCodingLang: CodingLanguage = hydrated ? codingLanguage : 'python';
  const safeOrder: TrackId[] =
    hydrated && learningOrder?.length
      ? learningOrder
      : ['blender', 'blueprints', 'coding', 'writing'];
  const safeEnabled: TrackId[] =
    hydrated && enabledTracks?.length
      ? enabledTracks
      : ['blender', 'blueprints', 'coding', 'writing'];
  const questStars = useGameStore(s => s.world3dStars);
  const questLevels = Array.from({length:2000},(_,i)=>i+1);
  const questDone = hydrated ? questLevels.filter(n=>questStars[n]>0) : [];
  const nextQuest = hydrated ? questLevels.find(n=>!questStars[n]) : 1;
  const questScore = questDone.reduce((sum,n)=>sum+questStars[n],0);
  const safeXp = hydrated ? xp : 0;
  const safeTodayXp = hydrated ? todayXp : 0;
  const safeGoal = hydrated ? dailyXpGoal : 250;
  const safeCompleted = useMemo(
    () => (hydrated ? completedLessonIds : []),
    [hydrated, completedLessonIds]
  );
  const safeBest = hydrated ? lessonBestScores : {};
  const accuracy = hydrated ? computeAccuracy(correctAttempts, totalAttempts) : 100;
  const avgMs = hydrated ? computeAvgReactionMs(reactionTimesMs) : 0;
  const rank = getStudioRank(safeXp);
  const goalPct = Math.min(100, Math.round((safeTodayXp / Math.max(1, safeGoal)) * 100));

  const [selectedTab, setTab] = useState<HomeTab | null>(null);
  const tab = selectedTab ?? (safeTrack === 'blender' || safeTrack === 'blueprints' ? 'projects' : 'tree');
  useEffect(() => {
    const wanted = readQuery().get('tab');
    const known = HOME_TABS.find((t) => t.id === wanted);
    if (known) setTab(known.id);
  }, []);
  const openTab = (id: HomeTab) => {
    setTab(id);
    replaceQuery({ tab: id });
  };
  const moveTab = (e: React.KeyboardEvent) => {
    const at = HOME_TABS.findIndex((t) => t.id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: HOME_TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const { id } = HOME_TABS[(to + HOME_TABS.length) % HOME_TABS.length];
    openTab(id);
    document.getElementById(`home-tab-${id}`)?.focus();
  };

  const track = getTrackMeta(safeTrack);
  const lessons =
    safeTrack === 'coding'
      ? getCodingLessonsByLanguage(safeCodingLang)
      : getLessonsByTrack(safeTrack);

  const stars = useGameStore(s => s.writingPageStars);
  const chapters = WRITING_PARTS.filter(p => p.partNumber <= 8).flatMap(p => p.chapters);
  const pageCount = (id: string) => Array.from({length:10}, (_,i) =>
    hydrated && (stars?.[id + ':p' + (i+1)] ?? 0) > 0).filter(Boolean).length;
  const writing = safeTrack === 'writing';
  const completedPages = useMemo(() => chapters.reduce((n,c) => n + pageCount(c.id),0), [stars, hydrated]);
  const completedIds = useMemo(() => new Set(safeCompleted), [safeCompleted]);
  const chapter = writing && (chapters.find(c => pageCount(c.id) < 10) ?? chapters[0]);
  const checkpoints = useGameStore((s) => s.codingProgress);
  const capstoneStages = useGameStore((s) => s.capstoneStages);
  const labs = safeTrack === 'writing' ? [] : projectTracks[safeTrack === 'coding' ? safeCodingLang : safeTrack];
  // Guided steps save under a prefixed key and studio builds under the lesson id.
  const savedStep = (l: Lesson) => {
    if (!hydrated || writing) return undefined;
    const guided = checkpoints[`legacy:${l.id}`];
    const saved = guided ?? checkpoints[l.id];
    return saved && { step: saved.step, of: guided || l.id.startsWith('lab-') ? l.challenges.length : 3 };
  };
  const partial = [...lessons, ...labs].find((l) => savedStep(l) && !completedIds.has(l.id));
  const roadmapDone = useMemo(
    () => new Set([...completedIds, ...CAPSTONES.filter((c) => hydrated && capstoneStages[c.id]?.length === 4).map((c) => `capstone-${c.id}`)]),
    [completedIds, capstoneStages, hydrated]
  );
  const roadmapSaved = new Set(Object.keys(hydrated ? checkpoints : {}).map((key) => key.replace(/^legacy:/, '')));
  const total = writing ? chapters.length * 10 : lessons.length+labs.length;
  const completedInTrack = writing ? completedPages : [...lessons,...labs].filter((l) => safeCompleted.includes(l.id)).length;
  const projects = labs;
  const nextProject=projects.find(p=>!completedIds.has(p.id));
  const passed = projects.filter((p) => completedIds.has(p.id)).length;
  const nextLesson =
    lessons.find((l) => !safeCompleted.includes(l.id)) ?? lessons[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="welcome-note"><Sprout size={56} happy={passed>0}/><div><h2>{passed||completedPages?'Welcome back':'What would you like to learn?'}</h2><p>{safeTrack==='writing'?'Find a comfortable pace. Accuracy comes first.':nextProject?'Up next: '+nextProject.title:'Pick a project to revisit or try a new skill.'}</p></div></div>
        <div className="flex gap-2"><Link href="/cps" className="studio-tool">CPS tester</Link>
        <Link href="/capstone" className="studio-tool inline-flex gap-2 items-center">Capstones<ArrowUpRight size={14}/></Link></div>
      </header>
      <nav aria-label="Courses" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {safeOrder.filter(id => safeEnabled.includes(id)).map(id => {
          const meta = getTrackMeta(id);
          const Icon = {blender:Box,blueprints:Workflow,coding:Code2,writing:Keyboard}[id];
          const list = id === 'coding' ? [...getCodingLessonsByLanguage(safeCodingLang),...projectTracks[safeCodingLang]] : [...getLessonsByTrack(id), ...(id==='writing'?[]:projectTracks[id])];
          const done = id === 'writing' ? completedPages : list.filter(l => completedIds.has(l.id)).length;
          const count = id === 'writing' ? chapters.length*10 : list.length;
          return <button key={id} className="course-tile" aria-pressed={id === safeTrack}
            style={{'--accent':meta.accentHex} as React.CSSProperties}
            onClick={() => { setActiveTrack(id); openTab(id === "blender" || id === "blueprints" ? "projects" : "tree"); }}>
            <div className="flex items-center justify-between">
              <Icon size={20} color={meta.accentHex}/>
              <span className="font-mono text-[11px] text-slate-300">{done}/{count}</span>
            </div>
            <div className="font-bold text-sm mt-3">{meta.shortName}</div>
            <div className="h-1 mt-2 rounded bg-white/10"><div className="h-full rounded" style={{width:100*done/Math.max(1,count)+'%',background:meta.accentHex}}/></div>
          </button>
        })}
        <Link href="/world3d" className="course-tile block" aria-label={'3D Quest, '+questDone.length+' of 2000 levels'}>
          <div className="flex items-center justify-between gap-1"><Layers size={20} className="text-sky-300"/><span className="text-xs">{questDone.length}/2000</span></div>
          <div className="font-bold text-sm mt-3">3D Quest</div>
          <div className="h-1 mt-2 rounded bg-white/10"><div className="h-full bg-sky-300 rounded" style={{width:questDone.length/20+'%'}}/></div>
        </Link>
      </nav>
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-300/25 bg-sky-950/40 px-4 py-3">
        <Sprout size={46} happy={questDone.length>0}/>
        <div className="flex-1 min-w-40"><strong>3D Quest 2K</strong>
          <p className="text-sm text-sky-100">{questScore} stars {nextQuest ? ' / Boss at level '+questLevels.find(n=>n>=nextQuest&&isBossLevel(n)) : ' / All levels cleared'}</p>
        </div>
        <Link className="studio-tool" href={nextQuest?'/world3d/'+nextQuest:'/world3d'}>{nextQuest?'Play level '+nextQuest:'Review map'}</Link>
      </section>
      {/* Executive Studio Telemetry Strip (Mobile/Tablet only — desktop uses DuoRightRail) */}
      <div className="hidden sm:grid sm:grid-cols-4 gap-3 xl:hidden">
        <div className="liquid-glass rounded-2xl p-3.5 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Trophy className="w-3 h-3 text-amber-400" />
            Academy Mastery
          </div>
          <div className="text-lg font-extrabold text-white">
            {safeCompleted.length+questDone.length}{' '}
            <span className="text-xs font-mono text-slate-400">/ {TOTAL_LEVELS_COUNT+2000}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-orange-400"
              style={{
                width: `${Math.min(100, Math.round(((safeCompleted.length+questDone.length) / (TOTAL_LEVELS_COUNT+2000)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="liquid-glass rounded-2xl p-3.5 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Award className="w-3 h-3 text-cyan-400" />
            Studio Rank
          </div>
          <div className="text-base font-extrabold text-cyan-200 truncate">{rank.title}</div>
          <div className="text-[11px] font-mono text-slate-400">
            {safeXp} / {rank.nextXp} XP
          </div>
        </div>

        <div className="liquid-glass rounded-2xl p-3.5 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Gauge className="w-3 h-3 text-emerald-400" />
            Precision &amp; Speed
          </div>
          <div className="text-lg font-extrabold text-emerald-300">{accuracy}%</div>
          <div className="text-[11px] font-mono text-slate-400">
            {avgMs > 0 ? `${avgMs}ms avg reaction` : 'Ready to train'}
          </div>
        </div>

        <div className="liquid-glass rounded-2xl p-3.5 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Target className="w-3 h-3 text-pink-400" />
            Daily XP Target
          </div>
          <div className="text-lg font-extrabold text-white">
            {safeTodayXp}{' '}
            <span className="text-xs font-mono text-slate-400">/ {safeGoal} XP</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>
      </div>

      <section className="course-cover" style={{'--accent':track.accentHex} as React.CSSProperties}>
        <svg aria-hidden="true" viewBox="0 0 240 230">
          <g fill="none" stroke="currentColor" opacity=".4">
            <ellipse cx="120" cy="115" rx="118" ry="53" transform="rotate(-32 120 115)" />
            <circle cx="120" cy="115" r="100" strokeDasharray="2 6"/>
          </g>
          {[0,1,2].map(i => <g key={i} transform={'translate(120 '+(139-i*34)+')'} stroke="currentColor" strokeLinejoin="round">
            <path d="M-68 0 0 36 68 0V22L0 58 -68 22Z" fill="#121829"/>
            <path d="M-68 0 0 36V58L-68 22Z" fill="currentColor" opacity=".42"/>
            <path d="M-68 0 0 -36 68 0 0 36Z" fill="currentColor" fillOpacity={i===2?.95:.3}/>
          </g>)}
        </svg>
        <div className="relative">
          <div className="text-xs font-bold tracking-widest uppercase" style={{color:track.accentHex}}>
            {completedInTrack} / {total} {writing ? 'pages' : 'levels'} complete
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{track.name}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">{track.tagline}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={chapter ? '/writing/'+chapter.id : '/lesson/'+(partial??nextProject??nextLesson).id}
              className={'duo-btn px-4 py-3 text-sm '+track.btnClass}>
              <Play size={15} fill="currentColor"/>
              {partial?'Resume exercise '+((savedStep(partial)?.step ?? 0)+1):nextProject ? (passed?'Continue path':'Start guided path') : completedInTrack === total ? 'Review course' : completedInTrack ? 'Resume course' : 'Start course'}
            </Link>
            <Link href={safeTrack === 'coding' ? '/ide?lang='+safeCodingLang : '/sandbox/'+safeTrack}
              className="duo-btn duo-btn-slate px-4 py-3 text-sm">
              <FlaskConical size={16}/> {safeTrack === 'coding' ? 'Open IDE' : 'Free practice'}
            </Link>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
          <div className="h-full" style={{width:100*completedInTrack/total+'%', background:track.accentHex}}/>
        </div>
      </section>

      {safeTrack === 'coding' && (
        <div role="group" aria-label="Programming language" className="liquid-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Language
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CODING_LANGS.map((lt) => (
              <button
                key={lt.id}
                type="button"
                aria-pressed={safeCodingLang === lt.id}
                onClick={(e) => {
                  blurOnClick(e);
                  setCodingLanguage(lt.id);
                }}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold border transition ${
                  safeCodingLang === lt.id
                    ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <LanguageLogo lang={lt.id}/>{lt.label} <span className="font-normal text-slate-300">{codingTotal(lt.id)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {safeTrack === 'writing' ? (
        <WritingAcademyView />
      ) : (
        <>
          <div role="tablist" aria-label="Ways to learn" className="home-tabs" onKeyDown={moveTab}>
            {HOME_TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" role="tab" id={`home-tab-${id}`} aria-controls="home-panel" aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1} onClick={() => openTab(id)}>
                <Icon size={16} aria-hidden /> {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="home-panel" aria-labelledby={`home-tab-${tab}`} className="space-y-5 pb-12">
            {tab === 'projects' && <GuidedProjects key={safeTrack + safeCodingLang} projects={projects} track={safeTrack} done={completedIds} />}
            {tab === 'labs' && <Workshops key={safeTrack + safeCodingLang} lessons={lessons} track={safeTrack} done={completedIds} />}
            {tab === 'tree' && safeTrack === 'coding' && (
              <CodingRoadmap key={safeCodingLang} lang={safeCodingLang} langLabel={CODING_LANGS.find((l) => l.id === safeCodingLang)!.label} done={roadmapDone} saved={roadmapSaved} />
            )}
            {tab === 'tree' && (
              <LevelBrowser folded={safeTrack === 'coding'} count={lessons.length}>
                <LessonPath key={safeTrack + safeCodingLang} lessons={lessons} track={safeTrack} done={completedIds} best={safeBest}
                  savedSteps={(l) => {
                    const saved = savedStep(l);
                    return saved && `Resume · ${saved.step} of ${saved.of} steps done`;
                  }} />
              </LevelBrowser>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Coding leads with its roadmap, so the full level list folds away underneath. */
function LevelBrowser({ folded, count, children }: { folded: boolean; count: number; children: React.ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details className="studio-panel p-4">
      <summary className="cursor-pointer text-sm font-bold text-cyan-200">Browse all {count} levels</summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
