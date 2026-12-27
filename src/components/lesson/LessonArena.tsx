'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, BookOpen, CheckCircle2, Flame, Gem, HelpCircle, Lightbulb, ListChecks, SkipForward, Skull, Timer, Trophy, Volume2, VolumeX,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { IconButton } from '@/components/ui/IconButton';
import { Meter } from '@/components/ui/Progress';
import { EmptyState, StatusCard } from '@/components/ui/Status';
import { getCodingLessonsByLanguage, getLessonById, getLessonsByTrack, getTrackMeta } from '@/data/lessons';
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
import { KeyCombo } from './KeyCombo';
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
  const bossHealth = totalChallenges - (finished ? totalChallenges : stepIdx);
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
      <div className="flex min-h-dvh items-center justify-center">
        <EmptyState icon={<BookOpen aria-hidden />} title="Lesson not found" action={<ButtonLink href="/">Back to Skill Tree</ButtonLink>} />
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
    <div
      className="studio-session flex h-dvh w-full flex-col overflow-hidden"
      data-course={lesson.track}
      style={{ '--accent': getTrackMeta(lesson.track).accentHex } as React.CSSProperties}
    >
      <header className="ui-workbar h-13 gap-3 px-3 sm:px-4">
        <Link href="/" className="ui-icon-btn" data-tip="Back to Skill Tree" data-side="right" aria-label="Back to Skill Tree">
          <ArrowLeft aria-hidden />
        </Link>
        <p className="hidden min-w-0 truncate text-sm font-semibold text-ink sm:block">{lesson.title}</p>
        {twoModes && phase === 'practice' && !finished && <ModeSwitch mode={mode} onChange={switchMode} className="hidden shrink-0 lg:inline-flex" />}
        <div className="ml-auto flex min-w-0 flex-1 items-center gap-2.5 sm:max-w-xs">
          <Meter label="Lesson progress" value={progressPct} />
          <span className="ui-num shrink-0 text-xs text-ink-2">
            <span className="sr-only">Step </span>{Math.min(stepIdx + 1, totalChallenges)}/{totalChallenges}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {safeCombo >= 2 && <Badge tone="warn" icon={<Flame aria-hidden />} title="Combo" className="hidden sm:inline-flex">{multiplier}x</Badge>}
          <span className="hidden md:block">
            <StylizedMascot skin={hydrated ? mascotSkin : undefined} size="sm" mood={hydrated ? mascotMood : 'calm'} />
          </span>
          <HeartsPill compact />
          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
            aria-label={`Keyboard layout: ${hydrated && osMode === 'mac' ? 'Mac' : 'Windows'}. Switch.`}
            className="px-2 font-mono text-xs"
          >
            {hydrated && osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'}
          </Button>
          <IconButton
            label={safeSound ? 'Mute sound' : 'Turn sound on'}
            side="end"
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
          >
            {safeSound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          </IconButton>
        </div>
      </header>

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
          {lesson.isBoss && lesson.bossMeta && (
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-subtle bg-bad-soft px-4 py-1.5">
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                <Skull className="size-4 shrink-0 text-bad" aria-hidden />
                <span className="truncate">Boss: {lesson.bossMeta.name}</span>
              </span>
              <span className="flex min-w-40 flex-1 items-center gap-2.5 sm:max-w-md">
                <Meter label="Boss health" tone="bad" value={bossHealth} max={totalChallenges} />
                <span className="ui-num shrink-0 text-xs text-ink-2">{bossHealth}/{totalChallenges} HP</span>
              </span>
              <Badge tone="warn" icon={<Timer aria-hidden />} className="ui-num ml-auto">
                {(referenceOpen || helpOpen) && <span>Paused</span>}
                {Math.floor(bossTimeLeft / 60)}:{String(bossTimeLeft % 60).padStart(2, '0')}
              </Badge>
            </div>
          )}

          <div className="session-brief">
            <div className="session-row">
              <div className="flex min-w-0 items-center gap-3">
                <h2 className="min-w-0 text-[15px] font-semibold leading-snug text-ink">{challenge.title}</h2>
                <KeyCombo keys={formattedBadges} className="!hidden shrink-0 sm:!inline-flex" />
              </div>
              <div className="session-tools">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<BookOpen aria-hidden />}
                  onClick={(e) => {
                    blurOnClick(e);
                    setReferenceOpen(true);
                  }}
                >
                  Reference
                </Button>
                {goals.length > 1 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ListChecks aria-hidden />}
                    aria-expanded={goalsOpen}
                    aria-controls="step-goals"
                    onClick={(e) => {
                      blurOnClick(e);
                      setGoalsOpen(!goalsOpen);
                    }}
                  >
                    Goals <span className="tabular-nums">{goals.filter((g) => g.done).length}/{goals.length}</span>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<HelpCircle aria-hidden />}
                  aria-expanded={helpOpen}
                  onClick={(e) => {
                    blurOnClick(e);
                    setHelpOpen(!helpOpen);
                  }}
                >
                  {lesson.track === 'writing' ? 'Hint' : 'Help'}
                </Button>
                {!lesson.id.startsWith('lab-') && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<SkipForward aria-hidden />}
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
                  >
                    <span>Skip <span className="sr-only">for</span> <span className="tabular-nums">15</span></span>
                    <Gem className="text-info" aria-label="gems" />
                  </Button>
                )}
              </div>
            </div>

            {challenge.track === 'writing' ? (
              <p className="max-h-24 overflow-auto whitespace-pre-line px-4 pb-2 text-sm text-ink-2">{challenge.instruction}</p>
            ) : (
              <StepCoach challenge={challenge} key={challenge.id} track={challenge.track} steps={lessonCues(challenge)} brief={challenge.instruction} />
            )}
            {goalsOpen && goals.length > 1 && <GoalList goals={goals} id="step-goals" />}
            {(autoShowHints || (helpOpen && lesson.track === 'writing')) && (
              <p className="flex items-start gap-2 border-t border-line-subtle px-4 py-2 text-[13px] text-ink-2">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden /> {challenge.hint}
              </p>
            )}
          </div>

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

        <AnimatePresence>
          {stepClearedToast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="ui-floating pointer-events-none absolute inset-x-0 top-1/3 z-40 mx-auto flex w-max items-center gap-3 px-5 py-3.5"
            >
              <CheckCircle2 className="size-7 text-ok" aria-hidden />
              <div>
                <div className="text-base font-bold text-ink">Step complete</div>
                <div className="ui-micro">
                  +{stepClearedToast.xp} XP
                  {stepClearedToast.multiplier > 1 && ` (${stepClearedToast.multiplier}x combo)`}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {damageToast && (
          <StatusCard role="alert" tone="bad" className="pointer-events-none absolute inset-x-3 top-3 z-40 mx-auto w-fit shadow-2">
            {damageToast}
          </StatusCard>
        )}

        <OutOfHeartsModal
          open={hydrated && !safeZen && safeHearts === 0 && !finished}
          contextLabel={lesson.isBoss ? 'Boss Battle' : 'Lesson'}
        />

        {finished && (
          <div className="fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-canvas/80 p-4">
            <motion.section
              aria-label="Lesson complete"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="ui-floating ui-modal relative m-auto w-full max-w-md p-6 text-center sm:p-7"
            >
              <RewardBurst />
              <span className="mx-auto grid size-14 place-items-center rounded-card bg-warn-soft text-warn">
                <Trophy className="size-7" aria-hidden />
              </span>
              <div className="ui-eyebrow mt-4">{lesson.isBoss ? 'Boss defeated' : 'Lesson complete'}</div>
              <h2 className="ui-display mt-1">{lesson.title}</h2>

              <dl className="my-5 grid grid-cols-2 divide-x divide-line-subtle border-y border-line-subtle py-3">
                <div className="flex flex-col-reverse">
                  <dt className="text-[13px] text-ink-3">XP earned</dt>
                  <dd className="ui-num text-xl font-bold text-ink">+<CountUp to={sessionXpRef.current} /></dd>
                </div>
                <div className="flex flex-col-reverse">
                  <dt className="text-[13px] text-ink-3">Challenges</dt>
                  <dd className="ui-num text-xl font-bold text-ink">{totalChallenges}/{totalChallenges}</dd>
                </div>
              </dl>

              {mode === 'studio' && (
                <p className="ui-body mb-5">
                  {bonusPaid
                    ? `Studio bonus: +${bonusPaid} XP is included.`
                    : runHelpedRef.current && !useGameStore.getState().studioBonusIds.includes(lessonId)
                      ? `Finish a run without help or skips to earn the +${studioBonus} XP studio bonus.`
                      : 'You already earned the studio bonus for this lesson.'}
                </p>
              )}

              <div className="flex flex-col gap-2.5">
                {nextLesson && (
                  <ButtonLink
                    href={`/lesson/${nextLesson.id}${mode === 'studio' && hasTwoModes(nextLesson.id) ? '?mode=studio' : ''}`}
                    variant="primary"
                    size="lg"
                  >
                    Next lesson
                  </ButtonLink>
                )}
                {mode === 'guided' && twoModes && !useGameStore.getState().studioBonusIds.includes(lessonId) && (
                  <Button size="lg" onClick={() => switchMode('studio')}>Try the studio build for +{studioBonus} bonus XP</Button>
                )}
                <ButtonLink href="/" size="lg" variant="ghost">Skill Tree</ButtonLink>
              </div>
            </motion.section>
          </div>
        )}
      </div>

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
