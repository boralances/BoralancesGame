'use client';

import Sprout from '@/components/icons/Sprout';
import { WRITING_PARTS } from '@/data/writingCurriculum';
import {LanguageLogo} from '@/components/icons/LanguageLogo';
import {tracks as projectTracks} from '@/data/lessons/studioProjects';
import {projectTitle} from '@/data/lessons/practice';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Award,
  BookOpen,
  Check,
  Crown,
  FlaskConical,
  Gauge,
  Box, Workflow, Code2, Keyboard, ArrowUpRight, Layers,
  Play,
  Search,
  Skull,
  Star,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import {
  computeAccuracy,
  computeAvgReactionMs,
  useGameStore,
  useHydrated,
  type CodingLanguage,
  type TrackId,
} from '@/store/useGameStore';
import {
  getCodingLessonsByLanguage,
  getLessonsByTrack,
  getStudioRank,
  getTrackMeta,
  TOTAL_LEVELS_COUNT,
} from '@/data/lessons';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { WritingAcademyView } from '@/components/writing/WritingAcademyView';

const BASE_TIERS = [
  { id: 't1', label: 'Foundations (1–50)', minIdx: 0, maxIdx: 49 },
  { id: 't2', label: 'Production (51–100)', minIdx: 50, maxIdx: 99 },
  { id: 't3', label: 'Advanced (101–150)', minIdx: 100, maxIdx: 149 },
  { id: 't4', label: 'Studio Pro (151–200)', minIdx: 150, maxIdx: 199 },
  { id: 't5', label: 'Grandmaster (201–250)', minIdx: 200, maxIdx: 249 },
];

const BLUEPRINT_LAB_TIER = {
  id: 't6',
  label: 'Build & Test Labs (251–300)',
  minIdx: 250,
  maxIdx: 299,
};

const CODING_LANG_TABS: Array<{ id: CodingLanguage; label: string }> = [
  { id: 'python', label: 'Python (200)' },
  { id: 'go', label: 'Go (200)' },
  { id: 'web', label: 'HTML/CSS/JS (200)' },
  { id: 'cpp', label: 'C++ (200)' },
];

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

  const [activeTierId, setActiveTierId] = useState<string>('t1');
  const [subPage, setSubPage] = useState<number>(0); // 0..4 (10 levels per sub-chapter)
  const [searchQuery, setSearchQuery] = useState('');
  const [bossOnly, setBossOnly] = useState(false);

  useEffect(() => {
    setBossOnly(false);
    setActiveTierId('t1');
    setSubPage(0);
    setSearchQuery('');
  }, [safeTrack, safeCodingLang]);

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
  const checkpoints=useGameStore(s=>s.codingProgress);
  const labs=safeTrack==='coding'?projectTracks[safeCodingLang]:[];
  const partial=hydrated&&safeTrack==='coding'?lessons.find(l=>checkpoints[l.id]&&!completedIds.has(l.id)):undefined;
  const total = writing ? chapters.length * 10 : lessons.length+labs.length;
  const completedInTrack = writing ? completedPages : [...lessons,...labs].filter((l) => safeCompleted.includes(l.id)).length;
  const projects=safeTrack==='writing'?[]:projectTracks[safeTrack==='coding'?safeCodingLang:safeTrack];
  const nextProject=projects.find(p=>!completedIds.has(p.id));
  const stages=new Map<string,typeof projects>();
  projects.forEach((p,i)=>{
    const stage=safeTrack!=='coding'?(i<3?'Foundations':i<6?'Advanced builds':'Master projects'):
      p.id.includes('-start-')?'First programs':p.id.includes('-library-')?'Library workshop':
      p.id.includes('-text-')?'Text processing':p.id.startsWith('lab-site-')?'Website capstones':
      i<11?'Functions and logic':'Advanced challenges';
    stages.set(stage,[...(stages.get(stage)??[]),p]);
  });
  const passed=projects.filter(p=>completedIds.has(p.id)).length;
  const nextLesson =
    lessons.find((l) => !safeCompleted.includes(l.id)) ?? lessons[0];

  const tiers = useMemo(() => {
    const count = Math.ceil(lessons.length / 50);
    const baseLabels = ['Foundations', 'Production', 'Advanced', 'Studio Pro', 'Grandmaster'];
    return Array.from({ length: count }, (_, idx) => {
      const minIdx = idx * 50;
      const maxIdx = Math.min(lessons.length - 1, minIdx + 49);
      const range = `${minIdx + 1}–${maxIdx + 1}`;
      const prefix =
        lessons[minIdx].id.startsWith('project-') ? 'Projects' : idx < baseLabels.length
          ? baseLabels[idx]
          : safeTrack === 'blueprints'
          ? `Build Lab ${idx - 4}`
          : `Sculpt Lab ${idx - 4}`;
      return { id: `t${idx + 1}`, label: `${prefix} (${range})`, minIdx, maxIdx };
    });
  }, [lessons.length, safeTrack]);
  const activeTier = tiers.find((t) => t.id === activeTierId) ?? tiers[0];

  const visibleLessons = useMemo(() => {
    if (bossOnly) {
      return lessons.slice(activeTier.minIdx, activeTier.maxIdx + 1).filter(l => l.isBoss);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return lessons.filter(
        (l, idx) =>
          projectTitle(l).toLowerCase().includes(q) || l.title.toLowerCase().includes(q) ||
          l.unitTitle.toLowerCase().includes(q) ||
          String(idx + 1) === q
      );
    }
    const start = activeTier.minIdx + subPage * 10;
    return lessons.slice(start, Math.min(activeTier.maxIdx + 1, start + 10));
  }, [activeTier, bossOnly, lessons, searchQuery, subPage]);

  const unitAccent =
    safeTrack === 'blender'
      ? 'from-orange-500/30 via-amber-500/20 to-transparent border-orange-400/40'
      : safeTrack === 'blueprints'
      ? 'from-cyan-500/30 via-indigo-500/20 to-transparent border-cyan-400/40'
      : safeTrack === 'writing'
      ? 'from-pink-500/30 via-fuchsia-500/20 to-transparent border-pink-400/40'
      : 'from-emerald-500/30 via-teal-500/20 to-transparent border-emerald-400/40';

  const unitBannerBg =
    safeTrack === 'blender'
      ? 'from-[#FF9600] to-[#e07b00] border-[#a85c00] text-white'
      : safeTrack === 'blueprints'
      ? 'from-[#1CB0F6] to-[#118fd1] border-[#0a6596] text-white'
      : safeTrack === 'writing'
      ? 'from-[#CE82FF] to-[#a55eea] border-[#6c34a6] text-white'
      : 'from-[#58CC02] to-[#46A302] border-[#2f6f00] text-white';

  const nodeColor =
    safeTrack === 'blender'
      ? 'from-[#FF9600] to-[#e67e00] border-[#a85c00] shadow-[0_0_26px_rgba(255,150,0,0.45)]'
      : safeTrack === 'blueprints'
      ? 'from-[#1CB0F6] to-[#118fd1] border-[#0a6596] shadow-[0_0_26px_rgba(28,176,246,0.45)]'
      : safeTrack === 'writing'
      ? 'from-[#CE82FF] to-[#a55eea] border-[#6c34a6] shadow-[0_0_26px_rgba(206,130,255,0.45)]'
      : 'from-[#58CC02] to-[#46A302] border-[#2f6f00] shadow-[0_0_26px_rgba(88,204,2,0.45)]';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="welcome-note"><Sprout size={56} happy={passed>0}/><div><h2>{passed||completedPages?'Welcome back':'What would you like to learn?'}</h2><p>{safeTrack==='writing'?'Find a comfortable pace. Accuracy comes first.':nextProject?'Up next · '+nextProject.title:'Pick a project to revisit or try a new skill.'}</p></div></div>
        <div className="flex gap-2"><Link href="/cps" className="studio-tool">CPS tester</Link>
        <Link href="/world3d" className="studio-tool inline-flex gap-2 items-center"><Layers size={15}/>3D Quest 2K<ArrowUpRight size={14}/></Link></div>
      </header>
      <nav aria-label="Courses" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {safeOrder.filter(id => safeEnabled.includes(id)).map(id => {
          const meta = getTrackMeta(id);
          const Icon = {blender:Box,blueprints:Workflow,coding:Code2,writing:Keyboard}[id];
          const list = id === 'coding' ? [...getCodingLessonsByLanguage(safeCodingLang),...projectTracks[safeCodingLang]] : getLessonsByTrack(id);
          const done = id === 'writing' ? completedPages : list.filter(l => completedIds.has(l.id)).length;
          const count = id === 'writing' ? chapters.length*10 : list.length;
          return <button key={id} className="course-tile" aria-pressed={id === safeTrack}
            style={{'--accent':meta.accentHex} as React.CSSProperties}
            onClick={() => setActiveTrack(id)}>
            <div className="flex items-center justify-between">
              <Icon size={20} color={meta.accentHex}/>
              <span className="font-mono text-[11px] text-slate-300">{done}/{count}</span>
            </div>
            <div className="font-bold text-sm mt-3">{meta.shortName}</div>
            <div className="h-1 mt-2 rounded bg-white/10"><div className="h-full rounded" style={{width:100*done/Math.max(1,count)+'%',background:meta.accentHex}}/></div>
          </button>
        })}
      </nav>
      {/* Executive Studio Telemetry Strip (Mobile/Tablet only — desktop uses DuoRightRail) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 xl:hidden">
        <div className="liquid-glass rounded-2xl p-3.5 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Trophy className="w-3 h-3 text-amber-400" />
            Academy Mastery
          </div>
          <div className="text-lg font-extrabold text-white">
            {safeCompleted.length}{' '}
            <span className="text-xs font-mono text-slate-400">/ {TOTAL_LEVELS_COUNT}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-orange-400"
              style={{
                width: `${Math.min(100, Math.round((safeCompleted.length / TOTAL_LEVELS_COUNT) * 100))}%`,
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
              {partial?'Resume exercise '+(checkpoints[partial.id].step+1):nextProject ? (passed?'Continue path':'Start guided path') : completedInTrack === total ? 'Review course' : completedInTrack ? 'Resume course' : 'Start course'}
            </Link>
            <Link href={safeTrack === 'coding' ? '/ide' : '/sandbox/'+safeTrack}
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
        <div className="liquid-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Select Programming Language:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CODING_LANG_TABS.map((lt) => (
              <button
                key={lt.id}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setCodingLanguage(lt.id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                  safeCodingLang === lt.id
                    ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <LanguageLogo lang={lt.id}/>{lt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {safeTrack === 'writing' ? (
        <WritingAcademyView />
      ) : (
        <>
<section className="learn-route" aria-label="Guided project path">
            <div className="route-head">
              <div><small>GUIDED PATH</small><h2>{safeTrack==='coding'?'Write and run code':safeTrack==='blender'?'Build detailed models':'Create playable games'}</h2></div>
              <div className="route-meter" aria-label={passed+' of '+projects.length+' complete'}>
                <svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25" fill="none" stroke="#294158" strokeWidth="6"/><circle cx="30" cy="30" r="25" fill="none" stroke="#a5e859" strokeWidth="6" strokeLinecap="round" pathLength="100" strokeDasharray={100*passed/projects.length+' 100'} transform="rotate(-90 30 30)"/></svg>
                <strong>{passed}/{projects.length}</strong>
              </div>
            </div>
            <div className="route-milestones">{Array.from(stages,([stage,items])=><span key={stage} title={stage} className={items.every(p=>completedIds.has(p.id))?'earned':nextProject&&items.includes(nextProject)?'active':''}/>)}</div>
            {Array.from(stages,([stage,items],n)=>{
              const count=items.filter(p=>completedIds.has(p.id)).length;
              return <details key={safeTrack+safeCodingLang+stage} open={nextProject?items.includes(nextProject):n===0}>
                <summary><span>Unit {n+1} · {stage}</span><b>{count===items.length?'Complete':count+' / '+items.length}</b></summary>
                <div className="route-stops">{items.map((p,i)=>{
                  const done=completedIds.has(p.id),current=nextProject===p;
                  const Icon=done?Check:current?Play:i===items.length-1?Crown:Star;
                  return <Link key={p.id} href={'/lesson/'+p.id} className="route-stop" data-state={done?'done':current?'now':'new'} aria-current={current?'step':undefined}>
                    <span className="route-button"><Icon size={24} fill={done?'none':'currentColor'} strokeWidth={3}/></span>
                    <span><small>{current?'UP NEXT':done?'REPLAY':'LESSON '+(projects.indexOf(p)+1)} · {p.estimatedMinutes} MIN</small><strong>{p.title}</strong></span>
                  </Link>
                })}</div>
              </details>
            })}
            {safeTrack==='coding'&&<p className="text-sm text-slate-300">Practice goal · Complete {Math.ceil(projects.length*.8)} projects to reach 80% of this path.</p>}
          </section>
<div className="flex gap-2"><Link href="/jobs" className="studio-tool">Studio jobs</Link><Link href="/world3d/create" className="studio-tool">Level builder</Link></div>
          {(safeTrack==="blender"||safeTrack==="blueprints")&&<ProjectLibrary key={safeTrack} lessons={lessons} done={completedIds}/>}
          {[...new Set(lessons.filter(l=>/^(modeling|gameplay)-/.test(l.id)).map(l=>l.unitTitle))].map(unit=><details key={unit} className="liquid-glass p-3"><summary className="cursor-pointer font-bold text-sky-200">{unit}</summary><div className="grid sm:grid-cols-2 gap-2 mt-2">{lessons.filter(l=>l.unitTitle===unit).map(l=><Link className="studio-tool" key={l.id} href={'/lesson/'+l.id}>{completedIds.has(l.id)?'✓ ':''}{projectTitle(l)}</Link>)}</div></details>)}
          <details className="liquid-glass p-4">
            <summary className="cursor-pointer text-sm font-bold text-cyan-200">
              Project workshop · {safeTrack==='coding' ? 'Write game functions' : safeTrack==='blender' ? 'Design 3D props' : 'Build gameplay systems'} · 10 levels
            </summary>
            <div className="grid sm:grid-cols-2 mt-3 gap-2">
              {lessons.filter(l=>l.id.startsWith('project-')).map((l,i)=>
                <Link key={l.id} href={'/lesson/'+l.id} className="studio-tool flex items-center justify-between">
                  <span>{i+1}. {projectTitle(l)}</span>
                  {completedIds.has(l.id)?<Check size={16} color="#34d399"/>:<ArrowUpRight size={15}/>}
                </Link>)}
            </div>
          </details>
      <div className="liquid-glass rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-3 text-sm font-bold">
            Section
            <select className="rounded-lg border border-white/15 bg-slate-900 p-2 text-xs" value={activeTier.id}
              onChange={e => {
                setActiveTierId(e.target.value);
                setBossOnly(false);
                setSearchQuery('');
                setSubPage(0);
              }}>
              {tiers.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setBossOnly((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 shrink-0 transition ${
                bossOnly
                  ? 'bg-rose-500/30 border-rose-400 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                  : 'bg-white/5 border-white/10 text-rose-300 hover:bg-rose-500/15'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              Boss Battles Only
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <input
                type="text"
                placeholder={`Jump to level 1–${lessons.length}...`}
                value={searchQuery}
                onChange={(e) => {
                  setBossOnly(false);
                  setSearchQuery(e.target.value);
                }}
                className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Sub-chapter 10-level range pills */}
        {!bossOnly && !searchQuery.trim() && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/8">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1">
              Levels
            </span>
            {[0, 1, 2, 3, 4].map((p) => {
              const from = activeTier.minIdx + p * 10 + 1;
              if (from > activeTier.maxIdx + 1) return null;
              const to = Math.min(activeTier.maxIdx + 1, from + 9);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setSubPage(p);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition ${
                    subPage === p
                      ? 'bg-white/15 border-cyan-400/50 text-white'
                      : 'bg-white/5 border-white/8 text-slate-400 hover:text-white'
                  }`}
                >
                  Lv {from}–{to}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Winding Skill Tree Nodes */}
      <div className="space-y-6 pb-12">
        {visibleLessons.length === 0 ? (
          <div className="liquid-glass rounded-2xl p-8 text-center text-sm text-slate-400">
            No levels matched &ldquo;{searchQuery}&rdquo;. Try a number from 1 to 250.
          </div>
        ) : (
          visibleLessons.map((lesson, idx) => {
            const globalNum = lessons.findIndex((l) => l.id === lesson.id) + 1;
            const prevLesson = idx > 0 ? visibleLessons[idx - 1] : null;
            const showUnitBanner = !prevLesson || prevLesson.unitTitle !== lesson.unitTitle;
            const isCompleted = safeCompleted.includes(lesson.id);
            const isRecommended = lesson.id === nextLesson.id;
            const best = safeBest[lesson.id];
            const waveOffsets = [
              '-translate-x-10 sm:-translate-x-16',
              'translate-x-0',
              'translate-x-10 sm:translate-x-16',
              'translate-x-0',
            ];
            const offsetClass = waveOffsets[idx % waveOffsets.length];

            return (
              <div key={lesson.id} className="space-y-5">
                {showUnitBanner && (
                  <div
                    className={`rounded-3xl px-5 py-4 bg-gradient-to-r ${unitBannerBg} border-b-[5px] shadow-xl flex flex-wrap items-center justify-between gap-3`}
                  >
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-white/85 font-bold">
                        Unit {lesson.unitNumber} • {lesson.tier ?? 'Foundations'}
                      </div>
                      <h2 className="text-lg font-extrabold text-white mt-0.5 drop-shadow-sm">
                        {lesson.track==='coding'?'Functions, decisions & loops':lesson.track==='blueprints'?'Gameplay systems':'Prop modeling'}
                      </h2>
                    </div>
                    <Link
                      href={`/lesson/${lesson.id}`}
                      className="px-3.5 py-2 rounded-2xl bg-black/20 hover:bg-black/30 border-2 border-white/25 text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5 transition"
                    >
                      <BookOpen className="w-4 h-4" />
                      Project brief
                    </Link>
                  </div>
                )}

                <div className="flex flex-col items-center">
                  <motion.div
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.94 }}
                    className={`relative flex flex-col items-center ${offsetClass}`}
                  >
                    {lesson.isBoss ? (
                      <div className="mb-2 px-3 py-1 rounded-2xl bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white text-[11px] font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(244,63,94,0.6)] animate-float-bounce border-b-2 border-rose-900 flex items-center gap-1">
                        <Swords className="w-3.5 h-3.5" />
                        BOSS
                      </div>
                    ) : (
                      isRecommended && (
                        <div className="mb-2 px-3.5 py-1.5 rounded-2xl bg-white text-slate-950 text-xs font-extrabold uppercase tracking-wider shadow-xl animate-float-bounce border-b-2 border-slate-300">
                          START
                        </div>
                      )
                    )}

                    <Link
                      href={`/lesson/${lesson.id}`}
                      className={`relative w-20 h-20 rounded-full bg-gradient-to-b ${
                        lesson.isBoss
                          ? isCompleted
                            ? 'from-[#FFC800] to-[#E5A400] border-[#a87500] shadow-[0_0_32px_rgba(255,200,0,0.65)] text-slate-950'
                            : 'from-rose-500 via-fuchsia-600 to-purple-700 border-rose-950 shadow-[0_0_32px_rgba(244,63,94,0.65)] text-white'
                          : isCompleted
                          ? 'from-[#FFC800] to-[#E5A400] border-[#a87500] shadow-[0_0_28px_rgba(255,200,0,0.55)] text-slate-950'
                          : `${nodeColor} text-white`
                      } border-b-[7px] flex flex-col items-center justify-center transition-transform`}
                    >
                      {(isRecommended || lesson.isBoss) && (
                        <span
                          className={`pointer-events-none absolute -inset-2.5 rounded-full border-[3px] ${
                            lesson.isBoss ? 'border-rose-400/75' : 'border-white/70'
                          } animate-halo-pulse`}
                        />
                      )}
                      {lesson.isBoss ? (
                        <>
                          {isCompleted ? (
                            <Crown className="w-7 h-7 fill-current" />
                          ) : (
                            <Skull className="w-7 h-7" />
                          )}
                          <span className="text-[10px] font-mono font-extrabold leading-none mt-0.5">
                            LV {globalNum}
                          </span>
                        </>
                      ) : isCompleted ? (
                        <Check className="w-8 h-8 stroke-[3.5]" />
                      ) : globalNum % 5 === 0 ? (
                        <>
                          <Trophy className="w-6 h-6" />
                          <span className="text-[10px] font-mono font-extrabold leading-none mt-0.5">
                            LV {globalNum}
                          </span>
                        </>
                      ) : (
                        <>
                          <Star className="w-6 h-6 fill-current" />
                          <span className="text-[10px] font-mono font-extrabold leading-none mt-0.5">
                            LV {globalNum}
                          </span>
                        </>
                      )}
                    </Link>

                    <div className="mt-2 text-center max-w-[240px]">
                      <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {projectTitle(lesson)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {hydrated&&checkpoints[lesson.id]?'Resume · '+checkpoints[lesson.id].step+' / 3 exercises complete':best
                          ? `Mastered • ${best.accuracy}% • ${best.avgMs}ms`
                          : `Learn + ${lesson.challenges.length} live steps`}
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </div>
  );
}

function ProjectLibrary({lessons,done}:{lessons:ReturnType<typeof getLessonsByTrack>;done:Set<string>}){
 const [query,search]=useState(''),[unit,pick]=useState(''),[page,go]=useState(0);
 const all=useMemo(()=>lessons.filter(l=>l.id.startsWith('studio-')),[lessons]);
 const matches=all.filter((l,i)=>(!unit||l.unitTitle===unit)&&(!query.trim()||(/^\d+$/.test(query.trim())?i+1===+query:projectTitle(l).toLowerCase().includes(query.toLowerCase()))));
 return <details className="studio-panel p-4 bg-slate-900"><summary className="cursor-pointer font-bold text-cyan-200">Studio labs · 500 levels · Search & jump</summary>
 <div className="catalog-bar my-4"><input placeholder="Number, subject or boss" aria-label="Find lab" value={query} onChange={e=>{search(e.target.value);go(0)}}/>
 <select aria-label="Unit" value={unit} onChange={e=>{pick(e.target.value);go(0)}}><option value="">All units</option>{[...new Set(all.map(l=>l.unitTitle))].map(t=><option key={t}>{t}</option>)}</select>
 <button disabled={!page} onClick={()=>go(page-1)}>Previous</button>{page+1} / {Math.max(1,Math.ceil(matches.length/10))}<button disabled={(page+1)*10>=matches.length} onClick={()=>go(page+1)}>Next</button></div>
 <div className="grid gap-2">{matches.slice(page*10,page*10+10).map(l=><Link className="rounded-lg p-3 text-sm bg-slate-800 hover:bg-sky-900" href={'/lesson/'+l.id} key={l.id}>{done.has(l.id)?'✓ ':''}{projectTitle(l)}</Link>)}{!matches.length&&'No matching labs'}</div></details>
}
