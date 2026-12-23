'use client';

import {StepCoach} from '@/components/lesson/StepCoach';
import {lessonCues} from '@/data/lessons/coachSteps';
import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  Gem,
  Heart,
  HelpCircle,
  SkipForward,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ConceptBriefing } from './ConceptBriefing';
import { getCodingLessonsByLanguage, getLessonById, getLessonsByTrack } from '@/data/lessons';
import {
  getComboMultiplier,
  useGameStore,
  useHydrated,
} from '@/store/useGameStore';
import { formatShortcutTokens, getHighlightKeyCodes } from '@/lib/keymap';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick, useShortcutGuard } from '@/hooks/useShortcutGuard';
import { SandboxHost } from './SandboxHost';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';
import type { BlenderSceneState } from '@/engines/blender/types';
import type { BlueprintGraphState } from '@/engines/blueprints/types';
import type { CodingEditorState } from '@/engines/coding/types';
import type { WritingState } from '@/engines/writing/types';

interface LessonArenaProps {
  lessonId: string;
}

import {tracks} from '@/data/lessons/studioProjects';
import {practiceLesson} from '@/data/lessons/practice';
export function LessonArena({lessonId}:LessonArenaProps){
  const [guided,setGuided]=useState(false);
  return <Session key={lessonId+String(guided)} lessonId={lessonId} guided={guided} toggle={()=>setGuided(v=>!v)}/>;
}
function Session({lessonId,guided,toggle}:LessonArenaProps & {guided:boolean;toggle:()=>void}){
  const lesson=useMemo(()=>{
    const base=getLessonById(lessonId);
    return base&&!guided?practiceLesson(base):base;
  },[lessonId,guided]);
  const hydrated = useHydrated();
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const combo = useGameStore((s) => s.combo);
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const recordCorrect = useGameStore((s) => s.recordCorrect);
  const recordMistake = useGameStore((s) => s.recordMistake);
  const zenMode = useGameStore((s) => s.zenMode);
  const gems = useGameStore((s) => s.gems);
  const spendGems = useGameStore((s) => s.spendGems);
  const completeLesson = useGameStore((s) => s.completeLesson);
  const recordBossDefeat = useGameStore((s) => s.recordBossDefeat);
  const skipLearnBriefing = useGameStore((s) => s.skipLearnBriefing);
  const autoShowHints = useGameStore((s) => s.autoShowHints);

  useEffect(()=>{
    if(lesson?.track!=='coding')return;
    const store=useGameStore.getState();
    const language=(['python','go','web','cpp'] as const).find(l=>tracks[l].some(p=>p.id===lessonId)||getCodingLessonsByLanguage(l).some(p=>p.id===lessonId));
    if(language&&store.codingLanguage!==language)store.setCodingLanguage(language);
    if(store.activeTrack!=='coding')store.setActiveTrack('coding');
  },[lesson,lessonId]);

  const safeOsMode = hydrated ? osMode : 'windows';
  const safeCombo = hydrated ? combo : 0;
  const safeHearts = hydrated ? hearts : 5;
  const safeSound = hydrated ? soundEnabled : true;
  const safeZen = hydrated ? zenMode : false;
  const safeGems = hydrated ? gems ?? 150 : 150;

  const [phase, setPhase] = useState<'learn' | 'practice'>('learn');
  const progressKey=(guided?'legacy:':'')+lessonId;
  const [resume]=useState(()=>{
    if(lesson?.track!=='coding')return;
    const saved=useGameStore.getState().codingProgress[progressKey];
    if(saved&&saved.step<lesson.challenges.length&&saved.times.length===saved.step)return saved;
  });
  const [stepIdx, setStepIdx] = useState(resume?.step??0);
  const [showHint, setShowHint] = useState(false);
  const [stepClearedToast, setStepClearedToast] = useState<{
    xp: number;
    multiplier: number;
  } | null>(null);
  const [damageToast, setDamageToast] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [bossTimeLeft, setBossTimeLeft] = useState<number>(
    lesson?.bossMeta?.timeLimitSec ?? 90
  );

  const stepStartRef = useRef<number>(0);
  const sessionXpRef = useRef(0);
  const sessionTimesRef = useRef<number[]>([]);
  const transitioningRef = useRef(false);
  const bossStrikeFiredRef = useRef(false);
  const wrongKeyStrikesRef = useRef(0);

  useShortcutGuard(lesson?.track ?? null);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  useEffect(() => {
    setPhase(skipLearnBriefing ? 'practice' : 'learn');
    setStepIdx(resume?.step??0);
    setFinished(false);
    setBossTimeLeft(lesson?.bossMeta?.timeLimitSec ?? 90);
    sessionXpRef.current = resume?.xp??0;
    sessionTimesRef.current = [...(resume?.times??[])];
  }, [lessonId, skipLearnBriefing, lesson?.bossMeta?.timeLimitSec,resume]);

  useEffect(() => {
    if (!lesson?.isBoss || phase !== 'practice' || finished) return;
    if (!safeZen && safeHearts === 0) return;
    const id = setInterval(() => {
      setBossTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lesson?.isBoss, phase, finished, safeZen, safeHearts]);

  useEffect(() => {
    if (!lesson?.isBoss || phase !== 'practice' || finished) return;
    if (bossTimeLeft === 0 && !bossStrikeFiredRef.current) {
      bossStrikeFiredRef.current = true;
      recordMistake();
      playError(safeSound);
      setDamageToast('💥 Boss Strike! -1 ❤️ (+30s overtime)');
      setTimeout(() => setDamageToast(null), 2200);
      setBossTimeLeft(30);
    } else if (bossTimeLeft > 0) {
      bossStrikeFiredRef.current = false;
    }
  }, [bossTimeLeft, lesson?.isBoss, phase, finished, recordMistake, safeSound]);

  useEffect(() => {
    stepStartRef.current = Date.now();
    transitioningRef.current = false;
    wrongKeyStrikesRef.current = 0;
    setShowHint(autoShowHints);
  }, [stepIdx, lessonId, autoShowHints]);

  const challenge = lesson?.challenges[stepIdx];
  const totalChallenges = lesson?.challenges.length ?? 1;
  const progressPct = Math.round(
    ((finished ? totalChallenges : stepIdx) / totalChallenges) * 100
  );
  const multiplier = getComboMultiplier(safeCombo);

  const formattedBadges = useMemo(
    () => (challenge ? formatShortcutTokens(challenge.shortcutTokens, safeOsMode) : []),
    [challenge, safeOsMode]
  );

  const keyHighlight = useMemo(
    () =>
      challenge
        ? getHighlightKeyCodes(challenge.shortcutTokens, safeOsMode, challenge.mouseAction)
        : { targetCodes: [], modifierCodes: [], mouseAction: null },
    [challenge, safeOsMode]
  );

  const advanceStep = useCallback(() => {
    if (!lesson || !challenge || transitioningRef.current || finished) return;
    transitioningRef.current = true;

    const elapsedMs = stepStartRef.current > 0 ? Date.now() - stepStartRef.current : 1200;
    const { earnedXp, multiplier: mult } = recordCorrect(elapsedMs, challenge.xp);
    sessionXpRef.current += earnedXp;
    sessionTimesRef.current.push(elapsedMs);

    const last=stepIdx+1>=lesson.challenges.length;
    if(!last&&lesson.track==='coding'){
      useGameStore.getState().saveCodingStep(progressKey,sessionTimesRef.current,sessionXpRef.current);
    }
    if(last){
        const avgMs = Math.round(
          sessionTimesRef.current.reduce((a, b) => a + b, 0) /
            Math.max(1, sessionTimesRef.current.length)
        );
        completeLesson(lesson.id, {
          accuracy: 100,
          avgMs,
          xpEarned: sessionXpRef.current,
        });
        if (lesson.isBoss && lesson.bossMeta) {
          recordBossDefeat(lesson.id, lesson.bossMeta.bonusXp);
          sessionXpRef.current += lesson.bossMeta.bonusXp;
        }
    }
    setStepClearedToast({ xp: earnedXp, multiplier: mult });
    setTimeout(() => {
      setStepClearedToast(null);
      if(last){
        setFinished(true);
      } else {
        setStepIdx((i) => i + 1);
      }
    }, 850);
    if(last)playLessonComplete(safeSound);else playStepSuccess(safeSound,safeCombo+1);
  }, [
    challenge,
    progressKey,
    completeLesson,
    finished,
    lesson,
    recordBossDefeat,
    recordCorrect,
    safeCombo,
    safeSound,
    stepIdx,
  ]);

  const handleBlenderState = useCallback(
    (state: BlenderSceneState) => {
      if (challenge?.track === 'blender' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge]
  );

  const handleBlueprintState = useCallback(
    (state: BlueprintGraphState) => {
      if (challenge?.track === 'blueprints' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge]
  );

  const handleCodingState = useCallback(
    (state: CodingEditorState) => {
      if (challenge?.track === 'coding' && (state.lastShortcut==='runtime-pass'||challenge.validate(state))) {
        advanceStep();
      }
    },
    [advanceStep, challenge]
  );

  const handleWritingState = useCallback(
    (state: WritingState) => {
      if (challenge?.track === 'writing' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge]
  );

  if (!lesson || !challenge) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#070a14] text-white">
        <p className="text-lg font-bold">Lesson not found</p>
        <Link href="/" className="duo-btn duo-btn-cyan px-4 py-2 text-sm">
          Back to Skill Tree
        </Link>
      </div>
    );
  }

  const lang = (['python','go','web','cpp'] as const).find(l =>
    lesson.track === 'coding' && getCodingLessonsByLanguage(l).some(item=>item.id===lesson.id));
  const trackLessons = lang ? getCodingLessonsByLanguage(lang) : getLessonsByTrack(lesson.track);
  const series=Object.values(tracks).find(list=>list.some(l=>l.id===lesson.id))??trackLessons;
  const nextLesson=series[series.findIndex(l=>l.id===lesson.id)+1];

  return (
    <div className="studio-session h-screen w-screen flex flex-col overflow-hidden bg-[#070a14]" data-course={lesson.track}>
      {/* Compact Lesson Top Bar */}
      <header className="shrink-0 h-13 px-3 sm:px-4 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to Skill Tree"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="hidden sm:block truncate">
            <div className="text-xs font-extrabold text-white truncate">{lesson.title}</div>
            <div className="text-[10px] font-mono text-slate-400">
              Step {Math.min(stepIdx + 1, lesson.challenges.length)} / {lesson.challenges.length}
            </div>
          </div>
        </div>

        {lesson.track!=='writing'&&!lesson.id.startsWith('lab-')&&<button className="shrink-0 text-xs font-semibold text-teal-100 rounded-lg bg-teal-900/60 px-3 py-1.5 border border-teal-400/30"
          onClick={()=>{if(phase==='learn'||window.confirm('Switch practice mode? This clears the current workspace.'))toggle()}}>
          {guided?'Build from scratch':'Legacy drills'}</button>}
        {/* 1. LEARN -> 2. PRACTICE Stepper + Progress Bar */}
        <div className="flex-1 max-w-lg flex items-center gap-3">
          <div className="hidden md:flex items-center rounded-xl liquid-glass p-0.5 text-[10px] font-mono font-extrabold shrink-0">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setPhase('learn');
              }}
              className={`px-2.5 py-1 rounded-lg transition ${
                phase === 'learn'
                  ? 'bg-cyan-500/30 text-cyan-100'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              1. LEARN
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setPhase('practice');
              }}
              className={`px-2.5 py-1 rounded-lg transition ${
                phase === 'practice'
                  ? 'bg-emerald-500/30 text-emerald-100'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              2. PRACTICE
            </button>
          </div>

          <div className="flex-1 h-3 rounded-full bg-slate-800/90 border border-white/10 overflow-hidden p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-lime-300 shadow-[0_0_12px_rgba(52,211,153,0.6)]"
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 180, damping: 24 }}
            />
          </div>
        </div>

        {/* Right Controls: Combo, Hearts, OS, Sound */}
        <div className="flex items-center gap-2">
          {safeCombo >= 2 && (
            <div className="px-2.5 py-1 rounded-xl bg-orange-500/25 border border-orange-400/50 text-orange-200 text-xs font-extrabold flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
              <span>{multiplier}x</span>
            </div>
          )}

          <HeartsPill compact />

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
            className="liquid-glass px-2 py-1 rounded-xl text-[11px] font-mono font-bold text-cyan-200 hover:bg-white/10 transition"
          >
            {hydrated && osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
            className="liquid-glass p-1.5 rounded-xl text-slate-300 hover:text-white transition"
          >
            {hydrated && !soundEnabled ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>
        </div>
      </header>

      {/* PHASE 1: LEARN CONCEPT BRIEFING */}
      {phase === 'learn' ? (
        <ConceptBriefing
          lesson={lesson}
          osMode={safeOsMode}
          soundEnabled={safeSound}
          onStartPractice={() => setPhase('practice')}
        />
      ) : (
        <>
          {/* Live Boss HP Bar & Speed Bonus Timer */}
          {lesson.isBoss && lesson.bossMeta && (
            <div className="shrink-0 px-4 py-2 bg-gradient-to-r from-rose-950/90 via-purple-950/90 to-rose-950/90 border-b border-rose-400/40">
              <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Skull className="w-5 h-5 text-rose-400" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-rose-200">
                    BOSS: {lesson.bossMeta.name}
                  </span>
                </div>
                <div className="flex-1 max-w-md flex items-center gap-2">
                  <div className="flex-1 h-3 rounded-full bg-black/60 border border-rose-400/40 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-300"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.round(
                            ((lesson.challenges.length - (finished ? lesson.challenges.length : stepIdx)) /
                              lesson.challenges.length) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-extrabold text-rose-200">
                    {lesson.challenges.length - (finished ? lesson.challenges.length : stepIdx)}/
                    {lesson.challenges.length} HP
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/45 border border-amber-400/45 text-xs font-mono font-extrabold text-amber-300">
                  <Timer className="w-3.5 h-3.5" />
                  {Math.floor(bossTimeLeft / 60)}:{String(bossTimeLeft % 60).padStart(2, '0')}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 2: PRACTICE — Floating Liquid-Glass Challenge Banner */}
          <div className="session-brief shrink-0 px-3 sm:px-4 py-2 border-b border-white/10">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-mono font-extrabold shrink-0">
                  STEP {stepIdx + 1} / {lesson.challenges.length}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white leading-tight">
                    {challenge.title}
                  </div>
                  {challenge.track==='writing'&&<div className="text-xs leading-5 text-slate-200 whitespace-pre-line max-h-24 overflow-auto">{challenge.instruction}</div>}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1">
                  {formattedBadges.map((b, i) => (
                    <React.Fragment key={`${b}-${i}`}>
                      {i > 0 && <span className="text-slate-500 text-xs font-bold">+</span>}
                      <kbd className="px-2 py-1 rounded-lg liquid-glass-strong border-cyan-400/45 text-cyan-200 font-mono text-xs font-extrabold">
                        {b}
                      </kbd>
                    </React.Fragment>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setPhase('learn');
                  }}
                  className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 flex items-center gap-1 transition"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Lesson guide
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setShowHint((v) => !v);
                  }}
                  className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-amber-200 hover:bg-amber-500/15 flex items-center gap-1 transition"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Hint
                </button>

                {!lesson.id.startsWith('lab-')&&<button
                  type="button"
                  disabled={safeGems < 15}
                  onClick={(e) => {
                    blurOnClick(e);
                    if (spendGems(15)) {
                      advanceStep();
                    }
                  }}
                  title="Spend 15 Gems to skip this step"
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1 border transition ${
                    safeGems >= 15
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                      : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip (15 <Gem className="w-3 h-3 inline text-sky-300" />)
                </button>}
              </div>
            </div>

            {challenge.track!=='writing'&&<div className="max-w-5xl mx-auto mt-1"><StepCoach challenge={challenge} key={challenge.id} track={challenge.track} steps={lessonCues(challenge)} brief={challenge.instruction}/></div>}
            {showHint && (
              <div className="max-w-5xl mx-auto mt-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
                <StudioIcon name="💡"/> {challenge.hint}
              </div>
            )}
          </div>

      {/* Main Live Interactive Sandbox */}
      <div className="relative flex-1 min-h-0">
        <SandboxHost
          track={lesson.track}
          key={challenge.id} resetSignal={stepIdx}
          blenderInitial={challenge.track === 'blender' ? challenge.initialScene : undefined}
          blueprintInitialNodes={
            challenge.track === 'blueprints' ? challenge.initialNodes : undefined
          }
          blueprintInitialEdges={
            challenge.track === 'blueprints' ? challenge.initialEdges : undefined
          }
          blueprintTestSpecs={
            challenge.track === 'blueprints' ? challenge.testSpecs : undefined
          }
          codingInitialFile={challenge.track === 'coding' ? challenge.initialFile : undefined}
          writingInitialConfig={challenge.track === 'writing' ? challenge.writingConfig : undefined}
          onBlenderState={handleBlenderState}
          onBlueprintState={handleBlueprintState}
          onCodingState={handleCodingState}
          onWritingState={handleWritingState}
        />

        {/* XP Burst Toast on Step Clear */}
        <AnimatePresence>
          {stepClearedToast && (
            <motion.div
              initial={{ opacity: 0, scale: 0.75, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 liquid-glass-strong px-6 py-4 rounded-3xl border-emerald-400/60 shadow-[0_0_50px_rgba(52,211,153,0.45)] flex items-center gap-3"
            >
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              <div>
                <div className="text-lg font-extrabold text-white">You got it!</div>
                <div className="text-xs font-mono font-bold text-amber-300 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 fill-amber-300" />+{stepClearedToast.xp} XP
                  {stepClearedToast.multiplier > 1 && ` (${stepClearedToast.multiplier}x Combo)`}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Heart Damage Toast */}
        {damageToast && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-2xl bg-rose-600/90 border border-rose-300/60 text-white text-xs font-extrabold shadow-xl">
            <StudioText text={String(damageToast)}/>
          </div>
        )}

        {/* Out of Hearts Recovery Modal */}
        <OutOfHeartsModal
          open={hydrated && !safeZen && safeHearts === 0 && !finished}
          contextLabel={lesson.isBoss ? 'Boss Battle' : 'Lesson'}
        />

        {/* Lesson Complete Celebration Overlay */}
        {finished && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="liquid-glass-strong max-w-md w-full rounded-3xl p-7 text-center space-y-5 border-amber-400/50 shadow-[0_0_60px_rgba(251,191,36,0.28)]"
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 mx-auto flex items-center justify-center text-slate-950 shadow-lg">
                <Trophy className="w-9 h-9" />
              </div>
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold flex items-center justify-center gap-1">
                  {lesson.isBoss ? (
                    <>
                      <Swords className="w-3.5 h-3.5 text-rose-400" />
                      BOSS DEFEATED!
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Lesson complete
                    </>
                  )}
                </div>
                <h2 className="text-2xl font-extrabold text-white mt-1">{lesson.title}</h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-slate-400">XP Earned</div>
                  <div className="text-xl font-extrabold text-amber-300">
                    +{sessionXpRef.current}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-slate-400">Challenges</div>
                  <div className="text-xl font-extrabold text-emerald-300">
                    {lesson.challenges.length}/{lesson.challenges.length}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {nextLesson && (
                  <Link
                    href={`/lesson/${nextLesson.id}`}
                    className="duo-btn duo-btn-emerald flex-1 py-3 text-sm"
                  >
                    Next Lesson
                  </Link>
                )}
                <Link href="/" className="duo-btn duo-btn-slate flex-1 py-3 text-sm">
                  Skill Tree
                </Link>
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* Docked 75% 3D Mechanical Keyboard Overlay */}
      {(guided||lesson.track==="writing")&&<MechanicalKeyboard
        targetCodes={keyHighlight.targetCodes}
        modifierCodes={keyHighlight.modifierCodes}
        mouseAction={keyHighlight.mouseAction}
      />}
        </>
      )}
    </div>
  );
}
