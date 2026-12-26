'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  Gem,
  HelpCircle,
  Lightbulb,
  ListChecks,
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
import { getCodingLessonsByLanguage, getLessonById, getLessonsByTrack } from '@/data/lessons';
import { modelGoals, modelTarget, nextModelStep, type Goal } from '@/data/lessons/assist';
import { codeGoals, nextCodeStep } from '@/data/lessons/codeAssist';
import { lessonCues } from '@/data/lessons/coachSteps';
import { graphGoals, nextGraphStep } from '@/data/lessons/graphAssist';
import { practiceLesson } from '@/data/lessons/practice';
import { tracks } from '@/data/lessons/studioProjects';
import type { LessonChallenge } from '@/data/lessons/types';
import {
  getComboMultiplier,
  useGameStore,
  useHydrated,
} from '@/store/useGameStore';
import { formatShortcutTokens, getHighlightKeyCodes } from '@/lib/keymap';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { readQuery, replaceQuery } from '@/lib/urlState';
import { blurOnClick, useShortcutGuard } from '@/hooks/useShortcutGuard';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';
import { StylizedMascot, useMascotMood } from '@/components/brand/StylizedMascot';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';
import type { BlenderSceneState } from '@/engines/blender/types';
import type { BlueprintGraphState } from '@/engines/blueprints/types';
import type { CodingEditorState } from '@/engines/coding/types';
import type { WritingState } from '@/engines/writing/types';
import { currentReader } from './liveFeed';
import { ConceptBriefing } from './ConceptBriefing';
import { GoalList } from './GoalList';
import { HelpPanel } from './HelpPanel';
import { editCode, playLevelMove, pressGuide, readCanvas, type LiveWork, type WorkSeed } from './liveWork';
import { ModeSwitch, type LessonMode } from './ModeSwitch';
import { QuickReference } from './QuickReference';
import { SandboxHost } from './SandboxHost';
import { StepCoach } from './StepCoach';

interface LessonArenaProps {
  lessonId: string;
}

/** Where a mode was left, so that switching back continues there. */
interface SessionSnapshot {
  stepIdx: number;
  times: number[];
  xp: number;
  runHelped: boolean;
  phase: 'learn' | 'practice';
  bossTimeLeft: number;
  seed?: WorkSeed;
  stepHelped: boolean;
}

const hasTwoModes = (lessonId: string) => {
  const lesson = getLessonById(lessonId);
  return !!lesson && lesson.track !== 'writing' && !lessonId.startsWith('lab-');
};
/** Guided progress keeps the key it was always saved under. */
const progressKeyFor = (lessonId: string, mode: LessonMode) => (mode === 'guided' && hasTwoModes(lessonId) ? 'legacy:' : '') + lessonId;

function startingMode(lessonId: string): LessonMode {
  if (!hasTwoModes(lessonId)) return 'guided';
  const asked = readQuery().get('mode');
  if (asked === 'studio' || asked === 'guided') return asked;
  const saved = useGameStore.getState().codingProgress;
  return saved[progressKeyFor(lessonId, 'studio')] && !saved[progressKeyFor(lessonId, 'guided')] ? 'studio' : 'guided';
}

export function LessonArena({ lessonId }: LessonArenaProps) {
  return <ModeGate key={lessonId} lessonId={lessonId} />;
}

function ModeGate({ lessonId }: LessonArenaProps) {
  const hydrated = useHydrated();
  const [picked, pick] = useState<LessonMode | null>(null);
  const [kept, keep] = useState<Partial<Record<LessonMode, SessionSnapshot>>>({});
  const mode = hydrated ? picked ?? startingMode(lessonId) : 'guided';
  const switchMode = (next: LessonMode, snapshot?: SessionSnapshot) => {
    keep({ ...kept, [mode]: snapshot });
    pick(next);
    replaceQuery({ mode: next === 'studio' ? next : undefined });
  };
  // Saved progress is only readable in the browser, so the session starts over once it is.
  return <Session key={`${mode}-${hydrated}`} lessonId={lessonId} mode={mode} ready={hydrated} restore={kept[mode]} onSwitch={switchMode} />;
}

/** Keys are worth showing for shortcut drills. Builds need the room for the workspace. */
const isDrill = (c: LessonChallenge) =>
  c.track === 'writing' || (c.track === 'blender' ? !c.initialScene?.guide?.length : c.track === 'blueprints' ? !c.testSpecs?.length : !c.solution);

interface SessionProps {
  lessonId: string;
  mode: LessonMode;
  ready: boolean;
  restore?: SessionSnapshot;
  /** Without a snapshot, the mode being left starts over next time. */
  onSwitch: (mode: LessonMode, snapshot?: SessionSnapshot) => void;
}

function Session({ lessonId, mode, ready, restore, onSwitch }: SessionProps) {
  const lesson = useMemo(() => {
    const base = getLessonById(lessonId);
    return base && mode === 'studio' ? practiceLesson(base) : base;
  }, [lessonId, mode]);
  const twoModes = hasTwoModes(lessonId);
  const hydrated = useHydrated();
  const hearts = useGameStore((s) => s.hearts);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const mascotMood = useMascotMood();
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

  const [phase, setPhase] = useState<'learn' | 'practice'>(restore?.phase ?? (ready && skipLearnBriefing ? 'practice' : 'learn'));
  const progressKey = progressKeyFor(lessonId, mode);
  const [resume] = useState(() => {
    if (restore) return { step: restore.stepIdx, times: restore.times, xp: restore.xp, helped: restore.runHelped };
    if (!ready || lesson?.track !== 'coding') return undefined;
    const saved = useGameStore.getState().codingProgress[progressKey];
    return saved && saved.step < lesson.challenges.length && saved.times.length === saved.step ? saved : undefined;
  });
  const [stepIdx, setStepIdx] = useState(resume?.step ?? 0);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(() => ready && window.innerWidth >= 768);
  const [work, setWork] = useState<LiveWork>({});
  const [seed, setSeed] = useState<WorkSeed | undefined>(restore?.seed);
  const [undo, setUndo] = useState<WorkSeed[]>([]);
  const [helpLog, setHelpLog] = useState<string[]>([]);
  const [stepHelped, setStepHelped] = useState(restore ? restore.stepHelped : resume !== undefined && 'helpedStep' in resume && resume.helpedStep === resume.step);
  const [helping, setHelping] = useState(false);
  const [bonusPaid, setBonusPaid] = useState(0);
  const [stepClearedToast, setStepClearedToast] = useState<{
    xp: number;
    multiplier: number;
  } | null>(null);
  const [damageToast, setDamageToast] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [bossTimeLeft, setBossTimeLeft] = useState<number>(
    restore?.bossTimeLeft ?? lesson?.bossMeta?.timeLimitSec ?? 90
  );

  const stepStartRef = useRef<number>(0);
  const sessionXpRef = useRef(resume?.xp ?? 0);
  const sessionTimesRef = useRef<number[]>([...(resume?.times ?? [])]);
  /** Help or a skip anywhere in this run gives up the studio bonus. */
  const runHelpedRef = useRef(resume?.helped ?? false);
  const stepHelpedRef = useRef(stepHelped);
  const workRef = useRef<LiveWork>({});
  const transitioningRef = useRef(false);
  const bossStrikeFiredRef = useRef(false);
  const wrongKeyStrikesRef = useRef(0);

  useShortcutGuard(lesson?.track ?? null);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  useEffect(() => {
    if (!lesson?.isBoss || phase !== 'practice' || finished) return;
    if (!safeZen && safeHearts === 0) return;
    if (referenceOpen || helpOpen) return;
    const id = setInterval(() => {
      setBossTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lesson?.isBoss, phase, finished, safeZen, safeHearts, referenceOpen, helpOpen]);

  useEffect(() => {
    if (!lesson?.isBoss || phase !== 'practice' || finished) return;
    if (bossTimeLeft === 0 && !bossStrikeFiredRef.current) {
      bossStrikeFiredRef.current = true;
      recordMistake();
      playError(safeSound);
      setDamageToast('Boss strike: you lost 1 heart. 30 more seconds.');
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
  }, [stepIdx, lessonId]);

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

  const studioBonus = useMemo(
    () => (hasTwoModes(lessonId) ? Math.round(practiceLesson(getLessonById(lessonId)!).challenges.reduce((sum, c) => sum + c.xp, 0) / 2) : 0),
    [lessonId]
  );
  const clearStep = useCallback(() => {
    workRef.current = {};
    stepHelpedRef.current = false;
    setWork({});
    setSeed(undefined);
    setUndo([]);
    setHelpLog([]);
    setStepHelped(false);
  }, []);
  const report = useCallback((next: LiveWork) => {
    workRef.current = next;
    setWork(next);
  }, []);

  const advanceStep = useCallback(() => {
    if (!lesson || !challenge || transitioningRef.current || finished) return;
    transitioningRef.current = true;

    const elapsedMs = stepStartRef.current > 0 ? Date.now() - stepStartRef.current : 1200;
    const { earnedXp, multiplier: mult } = recordCorrect(
      elapsedMs,
      stepHelpedRef.current ? Math.round(challenge.xp / 2) : challenge.xp
    );
    sessionXpRef.current += earnedXp;
    sessionTimesRef.current.push(elapsedMs);

    const last=stepIdx+1>=lesson.challenges.length;
    if(!last&&lesson.track==='coding'){
      useGameStore.getState().saveCodingStep(progressKey, sessionTimesRef.current, sessionXpRef.current, runHelpedRef.current);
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
        }, progressKey);
        if (mode === 'studio' && !runHelpedRef.current) {
          const paid = useGameStore.getState().claimStudioBonus(lesson.id, studioBonus);
          sessionXpRef.current += paid;
          setBonusPaid(paid);
        }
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
        clearStep();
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
    clearStep,
    mode,
    studioBonus,
  ]);

  const handleBlenderState = useCallback(
    (state: BlenderSceneState) => {
      report({ scene: state });
      if (challenge?.track === 'blender' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge, report]
  );

  const handleBlueprintState = useCallback(
    (state: BlueprintGraphState) => {
      report({ graph: state });
      if (challenge?.track === 'blueprints' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge, report]
  );

  const handleCodingState = useCallback(
    (state: CodingEditorState) => {
      report({ code: state });
      if (challenge?.track === 'coding' && (state.lastShortcut==='runtime-pass'||challenge.validate(state))) {
        advanceStep();
      }
    },
    [advanceStep, challenge, report]
  );

  const handleWritingState = useCallback(
    (state: WritingState) => {
      if (challenge?.track === 'writing' && challenge.validate(state)) {
        advanceStep();
      }
    },
    [advanceStep, challenge]
  );

  /** The current step's work, whether or not the learner has touched it yet. */
  const readWork = useCallback((): WorkSeed => {
    const live = workRef.current;
    if (challenge?.track === 'blender') return { scene: live.scene ?? seed?.scene ?? challenge.initialScene };
    if (challenge?.track === 'blueprints') {
      const from = live.graph ?? seed?.graph ?? { nodes: challenge.initialNodes ?? [], edges: challenge.initialEdges ?? [] };
      return { graph: { nodes: readCanvas(from.nodes), edges: from.edges } };
    }
    if (challenge?.track === 'coding') return { code: live.code?.code ?? seed?.code ?? challenge.initialFile.code };
    return {};
  }, [challenge, seed]);

  const goals = useMemo<Goal[]>(() => {
    if (!challenge || challenge.track === 'writing' || phase !== 'practice') return [];
    const list =
      challenge.track === 'blender'
        ? modelGoals(challenge, work.scene ?? seed?.scene ?? challenge.initialScene!)
        : challenge.track === 'blueprints'
          ? graphGoals(challenge, work.graph ?? {
              compiled: false, logs: [], lastAction: null, nodes: challenge.initialNodes ?? [], edges: challenge.initialEdges ?? [], ...seed?.graph,
            })
          : codeGoals(challenge, work.code, false);
    return stepClearedToast || finished ? list.map((g) => ({ ...g, done: true })) : list;
  }, [challenge, finished, phase, seed, stepClearedToast, work]);

  // Typed node values are not reported by every graph, so the goals re-read the canvas after each edit.
  const refreshGraph = useCallback(() => {
    requestAnimationFrame(() => {
      const { graph } = readWork();
      if (graph && workRef.current.graph) report({ graph: { ...workRef.current.graph, ...graph } });
    });
  }, [readWork, report]);

  /** Puts work into the sandbox and checks it, because sandboxes stay silent about work they are given. */
  const applyWork = async (next: WorkSeed, lastAction: string | null) => {
    if (next.scene) {
      setSeed(next);
      handleBlenderState(next.scene);
    } else if (next.graph) {
      setSeed(next);
      handleBlueprintState({ ...next.graph, compiled: false, logs: [], lastAction });
    } else if (next.code !== undefined && !(await editCode(readWork().code ?? '', { code: next.code }))) setSeed(next);
  };

  const helpNextStep = async () => {
    if (!challenge || helping || transitioningRef.current) return;
    setHelping(true);
    try {
      const before = readWork();
      let message: string | undefined;
      // Marked before the change lands, because the change itself may finish the step and pay it out.
      const markHelped = () => {
        setUndo((stack) => [...stack, before]);
        stepHelpedRef.current = true;
        runHelpedRef.current = true;
        setStepHelped(true);
        // Kept in the save, so reloading the page does not turn a helped step into a clean one.
        if (challenge.track === 'coding') useGameStore.getState().markCodingHelp(progressKey);
      };
      if (challenge.track === 'blender' && before.scene) {
        const step = nextModelStep(challenge, before.scene);
        message = step?.message;
        if (step) {
          markHelped();
          await applyWork({ scene: step.scene }, null);
        }
      } else if (challenge.track === 'blueprints' && before.graph) {
        if (currentReader('course')) {
          markHelped();
          setUndo([]);
          message = await playLevelMove(lessonCues(challenge));
        } else {
          const step = nextGraphStep(challenge, { ...workRef.current.graph, ...before.graph });
          message = step.message;
          if (step.press) pressGuide(step.press);
          else {
            markHelped();
            await applyWork({ graph: { nodes: step.nodes!, edges: step.edges! } }, step.lastAction ?? null);
          }
        }
      } else if (challenge.track === 'coding') {
        const code = before.code ?? '';
        const step = nextCodeStep(challenge, code, workRef.current.code?.selections.length);
        message = step.message;
        if (step.press) pressGuide(step.press);
        else {
          markHelped();
          if (!(await editCode(code, step)) && step.code !== undefined) setSeed({ code: step.code });
        }
      }
      const said = message;
      // A step that finished the exercise has already moved on to a fresh log.
      if (said && !transitioningRef.current) setHelpLog((log) => [...log, said]);
    } finally {
      setHelping(false);
    }
  };

  const undoHelp = () => {
    const back = undo.at(-1);
    if (!back) return;
    setUndo(undo.slice(0, -1));
    setHelpLog((log) => [...log, 'Took that step back.']);
    void applyWork(back.scene ? { scene: { ...back.scene } } : back, null);
  };

  const restartStep = () => {
    if (!challenge) return;
    setUndo([]);
    setHelpLog((log) => [...log, 'Put the starting workspace back.']);
    const start: WorkSeed =
      challenge.track === 'blender'
        ? { scene: { ...challenge.initialScene! } }
        : challenge.track === 'blueprints'
          ? { graph: { nodes: [...(challenge.initialNodes ?? [])], edges: [...(challenge.initialEdges ?? [])] } }
          : { code: challenge.track === 'coding' ? challenge.initialFile.code : undefined };
    void applyWork(start, null);
  };

  const switchMode = (next: LessonMode) => {
    // A solved step is paid at once, but the page only moves on a moment later. Its answer must not come back.
    const solved = transitioningRef.current || finished;
    const at = solved ? stepIdx + 1 : stepIdx;
    if (at >= totalChallenges) return onSwitch(next);
    onSwitch(next, {
      stepIdx: at,
      times: sessionTimesRef.current,
      xp: sessionXpRef.current,
      runHelped: runHelpedRef.current,
      phase,
      bossTimeLeft,
      stepHelped: !solved && stepHelpedRef.current,
      seed: solved ? undefined : phase === 'practice' ? readWork() : seed,
    });
  };

  const codingFile = useMemo(() => {
    if (challenge?.track !== 'coding') return undefined;
    return seed?.code === undefined ? challenge.initialFile : { ...challenge.initialFile, startCode: seed.code };
  }, [challenge, seed?.code]);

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
  const nextLesson=series[series.findIndex(l=>l.id===lesson.id)+1] ??
    (series !== trackLessons && (lesson.track === 'blender' || lesson.track === 'blueprints')
      ? trackLessons.find(l => !useGameStore.getState().completedLessonIds.includes(l.id)) : undefined);

  return (
    <div className="studio-session h-dvh w-full flex flex-col overflow-hidden bg-[#070a14]" data-course={lesson.track}>
      {/* Compact Lesson Top Bar */}
      <header className="shrink-0 h-13 px-3 sm:px-4 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to Skill Tree"
            aria-label="Back to Skill Tree"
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

        {twoModes && phase === 'practice' && !finished && <ModeSwitch mode={mode} onChange={switchMode} className="in-header shrink-0" />}
        <div className="flex-1 max-w-lg flex items-center gap-3">
          <div role="progressbar" aria-label="Lesson progress" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}
            className="flex-1 h-3 rounded-full bg-slate-800/90 border border-white/10 overflow-hidden p-0.5">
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

          <span className="hidden md:block">
            <StylizedMascot skin={hydrated ? mascotSkin : undefined} size="sm" mood={hydrated ? mascotMood : 'calm'} />
          </span>
          <HeartsPill compact />

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
            aria-label={`Keyboard layout: ${hydrated && osMode === 'mac' ? 'Mac' : 'Windows'}. Switch.`}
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
            aria-label={safeSound ? 'Mute sound' : 'Turn sound on'}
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
          mode={twoModes ? mode : undefined}
          onMode={switchMode}
          resumeAt={stepIdx}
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
                  <Timer className="w-3.5 h-3.5" aria-hidden />
                  {(referenceOpen || helpOpen) && <span>Paused</span>}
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

              <div className="flex flex-wrap items-center gap-2">
                <div className="hidden items-center gap-1 sm:flex">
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
                    setReferenceOpen(true);
                  }}
                  className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 flex items-center gap-1 transition"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Reference
                </button>

                {goals.length > 1 && (
                  <button
                    type="button"
                    aria-expanded={goalsOpen}
                    aria-controls="step-goals"
                    onClick={(e) => {
                      blurOnClick(e);
                      setGoalsOpen(!goalsOpen);
                    }}
                    className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15 flex items-center gap-1 transition"
                  >
                    <ListChecks className="w-3.5 h-3.5" aria-hidden />
                    Goals {goals.filter((g) => g.done).length}/{goals.length}
                  </button>
                )}

                <button
                  type="button"
                  aria-expanded={helpOpen}
                  onClick={(e) => {
                    blurOnClick(e);
                    setHelpOpen(!helpOpen);
                  }}
                  className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-amber-200 hover:bg-amber-500/15 flex items-center gap-1 transition"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden />
                  {lesson.track === 'writing' ? 'Hint' : 'Help'}
                </button>

                {!lesson.id.startsWith('lab-')&&<button
                  type="button"
                  disabled={safeGems < 15}
                  onClick={(e) => {
                    blurOnClick(e);
                    if (transitioningRef.current || finished) return;
                    if (spendGems(15)) {
                      stepHelpedRef.current = true;
                      runHelpedRef.current = true;
                      advanceStep();
                    }
                  }}
                  title={`Skip this step for 15 gems. It earns half XP${mode === 'studio' ? ' and gives up the studio bonus for this run' : ''}.`}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1 border transition ${
                    safeGems >= 15
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                      : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip <span className="sr-only">for</span> 15 <Gem className="w-3 h-3 inline text-sky-300" aria-label="gems" />
                </button>}
              </div>
            </div>

            {challenge.track!=='writing'&&<div className="max-w-5xl mx-auto mt-1"><StepCoach challenge={challenge} key={challenge.id} track={challenge.track} steps={lessonCues(challenge)} brief={challenge.instruction}/></div>}
            {goalsOpen && goals.length > 1 && <GoalList goals={goals} id="step-goals" />}
            {(autoShowHints || (helpOpen && lesson.track === 'writing')) && (
              <div className="max-w-5xl mx-auto mt-1.5 flex items-start gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {challenge.hint}
              </div>
            )}
          </div>

      {/* Main Live Interactive Sandbox */}
      <div className="relative flex flex-1 min-h-0">
        <div className="relative h-full min-w-0 flex-1" onInput={challenge.track === 'blueprints' ? refreshGraph : undefined}>
        <SandboxHost
          track={lesson.track}
          key={challenge.id} resetSignal={stepIdx}
          blenderInitial={challenge.track === 'blender' ? seed?.scene ?? challenge.initialScene : undefined}
          blueprintInitialNodes={
            challenge.track === 'blueprints' ? seed?.graph?.nodes ?? challenge.initialNodes : undefined
          }
          blueprintInitialEdges={
            challenge.track === 'blueprints' ? seed?.graph?.edges ?? challenge.initialEdges : undefined
          }
          blueprintTestSpecs={
            challenge.track === 'blueprints' ? challenge.testSpecs : undefined
          }
          codingInitialFile={codingFile}
          writingInitialConfig={challenge.track === 'writing' ? challenge.writingConfig : undefined}
          onBlenderState={handleBlenderState}
          onBlueprintState={handleBlueprintState}
          onCodingState={handleCodingState}
          onWritingState={handleWritingState}
        />
        </div>
        {helpOpen && !finished && lesson.track !== 'writing' && (
          <HelpPanel
            key={challenge.id}
            challenge={challenge}
            keys={formattedBadges}
            fallbackTarget={
              challenge.track === 'blender'
                ? modelTarget(nextModelStep(challenge, work.scene ?? seed?.scene ?? challenge.initialScene!))
                : challenge.track === 'coding' ? 'editor' : 'pane'
            }
            log={helpLog}
            busy={helping || !!stepClearedToast}
            helped={stepHelped}
            bonusAtStake={mode === 'studio' && !useGameStore.getState().studioBonusIds.includes(lessonId)}
            timed={!!lesson.isBoss}
            onNextStep={() => void helpNextStep()}
            onUndo={undo.length ? undoHelp : undefined}
            onRestart={stepHelped ? restartStep : undefined}
            onClose={() => setHelpOpen(false)}
          />
        )}
        {referenceOpen && (
          <QuickReference
            lesson={lesson}
            challenge={challenge}
            osMode={safeOsMode}
            mode={twoModes ? mode : undefined}
            onMode={switchMode}
            onClose={() => setReferenceOpen(false)}
          />
        )}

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
            {damageToast}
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
              className="relative liquid-glass-strong max-w-md w-full rounded-3xl p-7 text-center space-y-5 border-amber-400/50 shadow-[0_0_60px_rgba(251,191,36,0.28)]"
            >
              <RewardBurst />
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
                    +<CountUp to={sessionXpRef.current} />
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-slate-400">Challenges</div>
                  <div className="text-xl font-extrabold text-emerald-300">
                    {lesson.challenges.length}/{lesson.challenges.length}
                  </div>
                </div>
              </div>

              {mode === 'studio' && (
                <p className="text-sm text-slate-200">
                  {bonusPaid
                    ? `Studio bonus: +${bonusPaid} XP is included.`
                    : runHelpedRef.current && !useGameStore.getState().studioBonusIds.includes(lessonId)
                      ? `Finish a run without help or skips to earn the +${studioBonus} XP studio bonus.`
                      : 'You already earned the studio bonus for this lesson.'}
                </p>
              )}
              {mode === 'guided' && twoModes && !useGameStore.getState().studioBonusIds.includes(lessonId) && (
                <button type="button" className="studio-tool" onClick={() => switchMode('studio')}>
                  Try the studio build for +{studioBonus} bonus XP
                </button>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {nextLesson && (
                  <Link
                    href={`/lesson/${nextLesson.id}${mode === "studio" && hasTwoModes(nextLesson.id) ? "?mode=studio" : ""}`}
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
      {isDrill(challenge) && <MechanicalKeyboard
        targetCodes={keyHighlight.targetCodes}
        modifierCodes={keyHighlight.modifierCodes}
        mouseAction={keyHighlight.mouseAction}
      />}
        </>
      )}
    </div>
  );
}
