import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { World3DLevel, WorldAction } from '@/data/world3dLevels';
import { AIR_SECONDS, FAST_AIR_SECONDS } from '@/engines/world3d/airTime';
import { simulateRun, type SimFrame } from '@/engines/world3d/commandCompiler';
import { exerciseError } from '@/engines/world3d/exercises';
import { crashReport } from '@/engines/world3d/questInfo';
import {
  playError, playGemCollect, playHeroJump, playHeroLand, playKeyClick, playLessonComplete, playPortalWarp, playSwitchActivate,
} from '@/lib/audio';
import { useGameStore } from '@/store/useGameStore';
import type { HeroCompile } from './heroCode';

/** One compiled run: every frame is known up front, so playback and scrubbing share it. */
interface QuestRun {
  sim: ReturnType<typeof simulateRun>;
  actions: WorldAction[];
  sources?: number[];
  /** Identifies the program that was compiled; the run is stale once it differs. */
  signature: string;
}

export interface Victory {
  stars: 1 | 2 | 3;
  earnedXp: number;
  earnedGems: number;
}

interface QuestRunOptions {
  level: World3DLevel;
  exercise: number;
  compiled: HeroCompile;
  signature: string;
  sound: boolean;
  /** False while there are no hearts left. */
  allowed: boolean;
  onWin: (actions: number) => void;
}

const READY = 'Hero ready. Build your program and run it.';
const LOOKING: WorldAction[] = ['survey', 'faceGem', 'faceGoal', 'scan', 'safeMove', 'jumpGap'];
const tileKey = (f: { x: number; z: number }) => f.x + ',' + f.z;

/** Runs, steps, pauses, scrubs and replays a program. A run pays out or costs a heart exactly once. */
export function useQuestRun({ level, exercise, compiled, signature, sound, allowed, onWin }: QuestRunOptions) {
  const recordWorld3dWin = useGameStore((s) => s.recordWorld3dWin);
  const recordMistake = useGameStore((s) => s.recordMistake);

  const [run, setRun] = useState<QuestRun | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [fast, setFast] = useState(false);
  const [message, setMessage] = useState(READY);
  // An error belongs to the program it was found in, so an edit hides it.
  const [found, setFound] = useState<{ text: string; line?: number; signature: string } | null>(null);
  const problem = found?.signature === signature ? found : null;
  const [victory, setVictory] = useState<Victory | null>(null);
  // The victory card can be put aside to replay the winning run.
  const [victoryOpen, setVictoryOpen] = useState(false);
  // Frame on screen, read by the playback timer between renders.
  const cursor = useRef(0);
  const advance = useRef<(() => void) | null>(null);
  const replayStep = useRef<() => void>(() => {});

  const delay = fast ? 160 : 320;
  useEffect(() => {
    if (!running || paused) return;
    const timer = setInterval(() => advance.current?.(), delay);
    return () => clearInterval(timer);
  }, [running, paused, delay]);
  useEffect(() => {
    if (!replaying) return;
    const timer = setInterval(() => replayStep.current(), delay);
    return () => clearInterval(timer);
  }, [replaying, delay]);

  const reset = useCallback((note = 'Hero back at the start.') => {
    advance.current = null;
    cursor.current = 0;
    setRun(null);
    setFrameIndex(0);
    setRunning(false);
    setPaused(false);
    setReplaying(false);
    setFound(null);
    setVictory(null);
    setVictoryOpen(false);
    setMessage(note);
  }, []);

  useEffect(() => {
    reset(READY);
    return () => { advance.current = null; };
  }, [level, reset]);

  // Editing the program makes the compiled run stale.
  useEffect(() => {
    if (!run || run.signature === signature) return;
    if (running) reset('Program changed. Run it again.');
    else {
      setReplaying(false);
      setRun(null);
      setFrameIndex(0);
      cursor.current = 0;
      setMessage('Program changed. Run it again.');
    }
  }, [run, signature, running, reset]);

  /** Draws frame k only: no sounds, rewards or heart costs. */
  const show = (target: QuestRun, k: number) => {
    cursor.current = k;
    setFrameIndex(k);
    if (k > 0) setMessage(target.sim.frames[k].log);
  };

  const seek = (k: number) => {
    if (!run) return;
    const target = Math.max(0, Math.min(run.sim.frames.length - 1, k));
    if (running) setPaused(true);
    setReplaying(false);
    show(run, target);
    setMessage(run.sim.frames[target].log);
  };

  replayStep.current = () => {
    if (!run || cursor.current >= run.sim.frames.length - 1) return setReplaying(false);
    show(run, cursor.current + 1);
  };

  const replay = () => {
    if (!run) return;
    setVictoryOpen(false);
    if (cursor.current >= run.sim.frames.length - 1) show(run, 0);
    setReplaying(true);
  };

  /** What the hero did between two frames decides the sound. Landing waits for the end of the jump. */
  const playFrame = (from: SimFrame, to: SimFrame) => {
    const travelled = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
    const airtime = fast ? FAST_AIR_SECONDS : AIR_SECONDS;
    if (to.jumping && travelled) {
      playHeroJump(sound);
      playHeroLand(sound, airtime);
    } else if (travelled > 1 && level.tiles[to.z]?.[to.x]?.startsWith('portal')) playPortalWarp(sound);
    else playKeyClick(sound, false, 'thock');
    if (to.collectedKeys.length > from.collectedKeys.length) playGemCollect(sound, to.jumping ? airtime : 0.08);
    if (to.bridgeActive && !from.bridgeActive) playSwitchActivate(sound, 0.1);
  };

  const start = (single: boolean) => {
    if (!allowed) return;
    reset();
    const { actions, error, errorLine, sources } = compiled;
    if (error) {
      playError(sound);
      return setFound({ text: error, line: errorLine, signature });
    }
    if (!actions.length) return setFound({ text: 'Add at least one command first.', signature });
    const violation = exerciseError(exercise, level.optimalSteps, actions);
    if (violation) return setFound({ text: violation, signature });

    const sim = simulateRun(level, actions);
    const next: QuestRun = { sim, actions, sources, signature };
    const last = sim.frames.length - 1;
    setRun(next);
    setRunning(true);
    setPaused(single);
    setMessage('Running your program.');

    // Clearing `advance` first means rewards and heart costs cannot repeat.
    const settle = () => {
      advance.current = null;
      setPaused(false);
      setRunning(false);
      if (sim.won) {
        onWin(actions.length);
        playLessonComplete(sound);
        setVictory({ stars: sim.stars, ...recordWorld3dWin(level.levelNumber, sim.stars, level.isBoss) });
        setVictoryOpen(true);
        return;
      }
      playError(sound);
      if (sim.crashed) recordMistake();
    };

    advance.current = () => {
      // Scrubbing can leave the cursor on the last frame of a run that has not ended yet.
      if (cursor.current >= last) return settle();
      const k = cursor.current + 1;
      show(next, k);
      playFrame(sim.frames[k - 1], sim.frames[k]);
      if (k >= last) settle();
    };
    if (single) advance.current();
  };

  const toggle = () => {
    if (running) setPaused((v) => !v);
    else if (replaying) setReplaying(false);
    else start(false);
  };

  const step = () => {
    if (running) return advance.current?.();
    if (run && frameIndex < run.sim.frames.length - 1) return seek(frameIndex + 1);
    start(true);
  };

  const lastFrame = run ? run.sim.frames.length - 1 : 0;
  const onLast = !!run && frameIndex === lastFrame;
  const crash = useMemo(() => (run ? crashReport(level, run.sim) : null), [level, run]);
  const shownCrash = onLast ? crash : null;
  // Frame k is the result of action k - 1; the closing frame has no action.
  const at = run && frameIndex > 0 && frameIndex <= run.actions.length ? frameIndex - 1 : -1;
  const frames = run?.sim.frames;
  const trail = useMemo(
    () => new Set(frames ? frames.slice(0, frameIndex + 1).filter((f, i) => i === 0 || f.status === 'moving').map(tileKey) : [tileKey(level.start)]),
    [frames, frameIndex, level]
  );

  return {
    frame: frames?.[frameIndex] ?? { ...level.start, jumping: false, bridgeActive: false, collectedKeys: [] as string[] },
    trail,
    lastFrame,
    frameIndex,
    state: replaying ? 'replaying' : running ? (paused ? 'paused' : 'running') : 'ready',
    /** Source of the action on screen: a block or node index, or a line number. */
    highlight: at < 0 ? -1 : run!.sources?.[at] ?? at,
    looking: running && at >= 0 && LOOKING.includes(run!.actions[at]),
    finishing: running && paused && !!run && frameIndex >= Math.min(run.actions.length, lastFrame),
    won: onLast && !!run?.sim.won,
    crash: shownCrash,
    stopped: onLast && !crash && !run!.sim.won,
    hasRun: !!run,
    running, fast, message, problem, victory, victoryOpen,
    setFast, setVictoryOpen,
    toggle, step, seek, replay, reset,
  } as const;
}

export type QuestRunView = ReturnType<typeof useQuestRun>;
