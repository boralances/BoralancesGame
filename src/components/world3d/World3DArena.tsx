'use client';
import {useReport} from "@/components/lesson/liveFeed";
import {questAdvice} from "@/data/lessons/liveCoach";

import {StepCoach} from '@/components/lesson/StepCoach';
import {commandLabel} from '@/engines/world3d/commands';
import Sprout from '@/components/icons/Sprout';
import {routeCues,routePlan} from '@/data/lessons/coachSteps';
import {heading,sense} from '@/engines/world3d/skills';
import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Navigation2,
  Play,
  Puzzle,
  Gem,
  RotateCcw,
  Skull,
  Sparkles,
  Star,
  Trophy,
  Workflow,
  Zap,
} from 'lucide-react';
import {
  getWorld3DLevel,
  WORLD3D_TOTAL_LEVELS,
  type Direction,
  type WorldAction,
} from '@/data/world3dLevels';
import {
  compileBlocks,
  compileJavaScript,
  compilePython,
  simulateRun,
  type BlockInstruction,
} from '@/engines/world3d/commandCompiler';
import { useGameStore, useHydrated, type World3DMode } from '@/store/useGameStore';
import { AIR_SECONDS, FAST_AIR_SECONDS } from '@/engines/world3d/airTime';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import {
  playError,
  playGemCollect,
  playHeroJump,
  playHeroLand,
  playKeyClick,
  playLessonComplete,
  playPortalWarp,
  playStepSuccess,
  playSwitchActivate,
} from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { translateBlocks, type CodeLanguage } from '@/engines/world3d/blockProgram';
import { FACING_NAMES, crashReport } from '@/engines/world3d/questInfo';
import { BlockList } from './BlockList';
import { LevelCommandBar } from './LevelCommandBar';
import { RunTimeline } from './RunTimeline';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import type { AtmosphereMood, CameraMode } from '@/engines/world3d/World3DViewport';

const World3DViewport = dynamic(
  () => import('@/engines/world3d/World3DViewport').then((m) => m.World3DViewport),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#090e1c] text-xs font-mono text-sky-300">
        Loading 3D World Engine...
      </div>
    ),
  }
);

const World3DBlueprintEditor = dynamic(
  () => import('@/engines/world3d/World3DBlueprintEditor').then((m) => m.World3DBlueprintEditor),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#090e1c] text-xs font-mono text-sky-300">
        Loading Blueprint Graph...
      </div>
    ),
  }
);


/** One line of hero code for a command. */
const codeFor = (type: WorldAction, language: CodeLanguage) => translateBlocks([{ id: '', type }], language).trimEnd();



/** One compiled run: every frame is known up front, so playback and scrubbing share it. */
interface QuestRun {
  sim: ReturnType<typeof simulateRun>;
  actions: WorldAction[];
  sources?: number[];
  /** Identifies the program that was compiled; the run is stale once it differs. */
  signature: string;
}

import {exercises,exerciseLevel,exerciseError} from '@/engines/world3d/exercises';
export function World3DArena({ levelNumber }: { levelNumber: number }) {
  const [exercise,setExercise]=useState(0);
  const level = useMemo(() => exerciseLevel(getWorld3DLevel(levelNumber),exercise), [levelNumber,exercise]);
  const hydrated = useHydrated();

  const world3dMode = useGameStore((s) => s.world3dMode);
  const setWorld3dMode = useGameStore((s) => s.setWorld3dMode);
  const recordWorld3dWin = useGameStore((s) => s.recordWorld3dWin);
  const recordMistake = useGameStore((s) => s.recordMistake);

  const hearts = useGameStore((s) => s.hearts);
  const zenMode = useGameStore((s) => s.zenMode);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const mascotSkin = useGameStore((s) => s.mascotSkin);

  const mode: World3DMode = hydrated ? world3dMode ?? 'blocks' : 'blocks';
  const safeHearts = hydrated ? hearts : 5;
  const safeZen = hydrated ? zenMode : false;
  const safeSound = hydrated ? soundEnabled : true;

  const [heroSkinOverride, setHeroSkinOverride] = useState<string | null>(null);
  const [atmosphereMood, setAtmosphereMood] = useState<AtmosphereMood>('sunny');
  const [cameraMode, setCameraMode] = useState<CameraMode>('iso');
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const activeHeroSkin = heroSkinOverride ?? (hydrated ? mascotSkin || '🦉' : '🦉');

  const [highlight,highlightAt]=useState(-1);
  // Editor states
  const [history,changeHistory]=useState<{past:BlockInstruction[][];now:BlockInstruction[];future:BlockInstruction[][]}>({past:[],now:[],future:[]});
  const blocks=history.now;
  const setBlocks=(update:(prev:BlockInstruction[])=>BlockInstruction[])=>changeHistory(h=>({
    past:[...h.past.slice(-49),h.now],now:update(h.now),future:[]
  }));
  /** Code replaced by the last translation, so it can be brought back. */
  const [translated,setTranslated]=useState<{language:CodeLanguage;replaced:string}|null>(null);
  const addNode=useRef<((type:WorldAction)=>void)|null>(null);
  const [records,setRecords]=useState<number[]>([]);
  const recordKey='quest.records.v1.'+levelNumber;
  useEffect(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(recordKey)??'[]');
      setRecords(Array.isArray(data)?data:[]);
    }catch{setRecords([]);}
  },[recordKey]);
  const [pythonCode, setPythonCode] = useState(level.starterPython);
  const [jsCode, setJsCode] = useState(level.starterJs);
  const [gap,setGap]=useState("");
  const [bpActions, setBpActions] = useState<WorldAction[]>([]);

  // Simulation playback states
  const [heroX, setHeroX] = useState(level.start.x);
  const [heroZ, setHeroZ] = useState(level.start.z);
  const [heroDir, setHeroDir] = useState<Direction>(level.start.dir);
  const [jumping, setJumping] = useState(false);
  const [bridgeActive, setBridgeActive] = useState(false);
  const [collectedKeys, setCollectedKeys] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>(['Hero ready! Build your program and click RUN.']);
  const [running, setRunning] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [victory, setVictory] = useState<{
    stars: 1 | 2 | 3;
    earnedXp: number;
    earnedGems: number;
  } | null>(null);

  const [run,setRun]=useState<QuestRun|null>(null);
  const [frameIndex,setFrameIndex]=useState(0);
  // The victory card can be put aside to replay the winning run.
  const [victoryOpen,setVictoryOpen]=useState(false);
  // Frame on screen, read by the playback timer between renders.
  const cursor=useRef(0);
  const [paused,setPaused]=useState(false);
  const [mapOpen,setMapOpen]=useState(false);
  const [trail,setTrail]=useState<Set<string>>(()=>new Set());
  const advance=useRef<null | (()=>void)>(null);

  useEffect(()=>{
    if(!running || paused) return;
    const timer=setInterval(()=>advance.current?.(), fastMode?160:320);
    return ()=>clearInterval(timer);
  },[running,paused,fastMode]);

  // Watching a finished run again: frames only, no rewards or heart costs.
  const replayStep=useRef<()=>void>(()=>{});
  useEffect(()=>{
    if(!replaying) return;
    const timer=setInterval(()=>replayStep.current(), fastMode?160:320);
    return ()=>clearInterval(timer);
  },[replaying,fastMode]);

  const plan = useMemo(() => routePlan(level,exercise), [level,exercise]);
  const previewCompile = useMemo(() => {
    if (mode === 'blocks') return compileBlocks(blocks);
    if (mode === 'python') return compilePython(pythonCode);
    if (mode === 'js') return compileJavaScript(jsCode);
    return { actions: bpActions };
  }, [mode, blocks, pythonCode, jsCode, bpActions]);

  const signature = useMemo(() => {
    const program =
      mode === 'python' ? pythonCode
      : mode === 'js' ? jsCode
      : mode === 'blocks' ? blocks.map((b) => b.type + '*' + (b.count ?? 1)).join()
      : bpActions.join();
    return mode + ':' + program;
  }, [mode, blocks, pythonCode, jsCode, bpActions]);

  useReport('quest',(_,steps)=>{
    const actions=previewCompile.actions;
    const mismatch=actions.findIndex((a,i)=>a!==plan[i]);
    const observation=previewCompile.error?'Cannot run this version':mismatch>=0?
      'Action '+(mismatch+1)+' is '+commandLabel(actions[mismatch])+(plan[mismatch]?' / Guide uses '+commandLabel(plan[mismatch]):' / Extra action'):
      actions.length+' of '+plan.length+' guide actions matched';
    const advice={...questAdvice(level,exercise,mode,previewCompile,steps),observation};
    if(mode==='blueprints'&&gap)return {...advice,note:'A node is disconnected. Drag the highlighted Out pin to the highlighted In pin.',target:gap,wrong:true};
    return advice;
  },[level,exercise,mode,previewCompile,gap]);
  const resetHero = useCallback(() => {
    setRun(null);highlightAt(-1);
    cursor.current=0;setFrameIndex(0);
    advance.current=null;
    setPaused(false);
    setReplaying(false);
    setScanning(false);
    setTrail(new Set([level.start.x+','+level.start.z]));
    setRunning(false);
    setHeroX(level.start.x);
    setHeroZ(level.start.z);
    setHeroDir(level.start.dir);
    setJumping(false);
    setBridgeActive(false);
    setCollectedKeys([]);
    setErrorBanner(null);
    setVictory(null);
    setVictoryOpen(false);
    setLogs(['Hero reset to start tile.']);
  }, [level.start.dir, level.start.x, level.start.z]);

  useEffect(() => {
    highlightAt(-1);changeHistory({past:[],now:[],future:[]});setTranslated(null);
    setPythonCode(level.starterPython);
    setJsCode(level.starterJs);
    setBpActions([]);
    resetHero();
    return () => { advance.current=null; };
  }, [level, resetHero]);

  // Editing the program makes the compiled run stale.
  useEffect(() => {
    if (!run || run.signature === signature) return;
    if (running) {
      resetHero();
      setLogs(['Program changed. Run it again.']);
    } else {
      setReplaying(false);
      setRun(null);
      highlightAt(-1);
    }
  }, [run, signature, running, resetHero]);

  /** Draws frame k only: no sounds, rewards or heart costs. */
  const showFrame = (target: QuestRun, k: number) => {
    const { frames } = target.sim;
    const frame = frames[k];
    cursor.current = k;
    setFrameIndex(k);
    setHeroX(frame.x);
    setHeroZ(frame.z);
    setHeroDir(frame.dir);
    setJumping(frame.jumping);
    setBridgeActive(frame.bridgeActive);
    setCollectedKeys(frame.collectedKeys);
    setTrail(
      new Set(
        frames
          .slice(0, k + 1)
          .filter((f, i) => i === 0 || f.status === 'moving')
          .map((f) => f.x + ',' + f.z)
      )
    );
    // Frame k is the result of action k - 1; the closing frame has no action.
    const hasAction = k > 0 && k <= target.actions.length;
    highlightAt(hasAction ? target.sources?.[k - 1] ?? k - 1 : -1);
  };

  const scrubTo = (k: number) => {
    if (!run) return;
    const target = Math.max(0, Math.min(run.sim.frames.length - 1, k));
    if (running) setPaused(true);
    setReplaying(false);
    setScanning(false);
    showFrame(run, target);
    setLogs([run.sim.frames[target].log]);
  };

  replayStep.current = () => {
    if (!run || cursor.current >= run.sim.frames.length - 1) {
      setReplaying(false);
      return;
    }
    showFrame(run, cursor.current + 1);
    setLogs([run.sim.frames[cursor.current].log]);
  };

  const replay = () => {
    if (!run) return;
    setVictoryOpen(false);
    if (cursor.current >= run.sim.frames.length - 1) showFrame(run, 0);
    setReplaying(true);
  };

  /** What the hero did between two frames decides the sound. Landing waits for the end of the jump. */
  const playFrameSounds = (from: QuestRun['sim']['frames'][number], to: QuestRun['sim']['frames'][number]) => {
    const travelled = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
    const airtime = fastMode ? FAST_AIR_SECONDS : AIR_SECONDS;
    if (to.jumping && travelled) {
      playHeroJump(safeSound);
      playHeroLand(safeSound, airtime);
    } else if (travelled > 1 && level.tiles[to.z]?.[to.x]?.startsWith('portal')) playPortalWarp(safeSound);
    else playKeyClick(safeSound, false, 'thock');
    if (to.collectedKeys.length > from.collectedKeys.length) playGemCollect(safeSound, to.jumping ? airtime : 0.08);
    if (to.bridgeActive && !from.bridgeActive) playSwitchActivate(safeSound, 0.1);
  };

  const handleRun = (single=false) => {
    if (!safeZen && safeHearts === 0) return;
    resetHero();

    const compiled: { sources?: number[]; actions: WorldAction[]; error?: string } = previewCompile;
    if (compiled.error) {
      playError(safeSound);
      setErrorBanner(compiled.error);
      return;
    }
    if (compiled.actions.length === 0) {
      setErrorBanner('Add at least one command before running!');
      return;
    }

    const violation = exerciseError(exercise, level.optimalSteps, compiled.actions);
    if (violation) {
      setErrorBanner(violation);
      return;
    }

    const sim = simulateRun(level, compiled.actions);
    const next: QuestRun = {
      sim,
      actions: compiled.actions,
      sources: compiled.sources,
      signature,
    };
    const last = sim.frames.length - 1;
    const total = compiled.actions.length;
    setRun(next);
    setRunning(true);
    setLogs(['Running program...']);
    setPaused(single);

    // Ends the run once. Clearing `advance` first means rewards and heart costs cannot repeat.
    const settle = () => {
      advance.current = null;
      setPaused(false);
      setRunning(false);
      setScanning(false);
      if (sim.won) {
        const scores = records.slice();
        scores[exercise] = Math.min(scores[exercise] || Infinity, total);
        setRecords(scores);
        try {
          localStorage.setItem(recordKey, JSON.stringify(scores));
        } catch {
          /* session only */
        }
        playLessonComplete(safeSound);
        const reward = recordWorld3dWin(level.levelNumber, sim.stars, level.isBoss);
        setVictory({ stars: sim.stars, ...reward });
        setVictoryOpen(true);
        return;
      }
      playError(safeSound);
      if (sim.crashed) recordMistake();
    };

    advance.current = () => {
      // Scrubbing can leave the cursor on the last frame of a run that has not ended yet.
      if (cursor.current >= last) {
        settle();
        return;
      }
      const k = cursor.current + 1;
      const act = compiled.actions[k - 1];
      showFrame(next, k);
      setScanning(
        ['survey', 'faceGem', 'faceGoal', 'scan', 'safeMove', 'jumpGap'].includes(act)
      );
      setLogs((prev) => [...prev.slice(-4), sim.frames[k].log]);
      playFrameSounds(sim.frames[k - 1], sim.frames[k]);
      if (k >= last) settle();
    };
    if (single) advance.current();
  };

  // Pro keyboard shortcuts: Ctrl/Cmd+Enter to Run/Pause, Alt+R to Reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (running) setPaused((v) => !v);
        else handleRun();
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        resetHero();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const language: CodeLanguage | null = mode === 'python' || mode === 'js' ? mode : null;
  const setCode = language === 'python' ? setPythonCode : setJsCode;
  const appendCode = (snippet: string) => setCode((c) => (c.trim() ? c.trimEnd() + '\n' : '') + snippet + '\n');

  const addCommand = (type: WorldAction) => {
    playKeyClick(safeSound, false, 'thock');
    if (language) appendCode(codeFor(type, language));
    else if (mode === 'blueprints') addNode.current?.(type);
    else setBlocks((prev) => [...prev, { id: `blk-${Date.now()}-${Math.random()}`, type, count: 1 }]);
  };

  const translate = (to: CodeLanguage) => {
    const code = translateBlocks(blocks, to);
    if (!code) return;
    const old = to === 'python' ? pythonCode : jsCode;
    (to === 'python' ? setPythonCode : setJsCode)(code);
    setTranslated({ language: to, replaced: old.trim() && old !== code ? old : '' });
    setErrorBanner(null);
    setWorld3dMode(to);
  };

  const lastFrame = run ? run.sim.frames.length - 1 : 0;
  const onLastFrame = !!run && frameIndex === lastFrame;
  const crash = useMemo(() => (run ? crashReport(level, run.sim) : null), [level, run]);
  const shownCrash = onLastFrame ? crash : null;
  const stopped = onLastFrame && !crash && !run.sim.won;
  const facing = FACING_NAMES[heroDir];
  const victoryDialog = useDialogFocus<HTMLDivElement>(!!victory && victoryOpen, () => setVictoryOpen(false));

  return (
    <div className="quest-room h-dvh w-screen flex flex-col overflow-hidden text-slate-100">
      {/* Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-4 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/world3d"
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to 3D World Quest" aria-label="Back to 3D World Quest"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2.5 truncate">
            <span className="text-sm sm:text-base font-extrabold text-white truncate">
              <span className="block uppercase tracking-widest text-[10px] text-teal-300">{level.world.name} · Quest Studio</span>{level.title}
            </span>
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-white/[0.06] text-[11px] font-mono text-slate-300 shrink-0">
              {level.levelNumber} / {WORLD3D_TOTAL_LEVELS}
            </span>
            {level.isBoss && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-[11px] font-extrabold text-rose-100 flex items-center gap-1 shrink-0">
                <Skull className="w-3 h-3" /> BOSS
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            {level.levelNumber > 1 && (
              <Link
                href={`/world3d/${level.levelNumber - 1}`}
                className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300"
                title="Previous Level" aria-label="Previous level"
              >
                <ChevronLeft className="w-4 h-4" />
              </Link>
            )}
            {level.levelNumber < WORLD3D_TOTAL_LEVELS && (
              <Link
                href={`/world3d/${level.levelNumber + 1}`}
                className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300"
                title="Next Level" aria-label="Next level"
              >
                <ChevronRight className="w-4 h-4" />
              </Link>
            )}
          </div>

          <HeartsPill compact />
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="quest-workspace flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: 3D Viewport + Console */}
        <div className="lg:col-span-7 relative flex flex-col min-h-[300px] border-b lg:border-b-0 lg:border-r border-white/10">
          <div className="flex-1 relative min-h-0">
            <SandboxErrorBoundary label="3D Quest viewport">
            <World3DViewport fast={fastMode} bump={!!shownCrash}
              faultSig={shownCrash ? shownCrash.x + ',' + shownCrash.z : ''}
              level={level}
              heroX={heroX}
              heroZ={heroZ}
              heroDir={heroDir}
              jumping={jumping}
              bridgeActive={bridgeActive}
              won={onLastFrame && !!run?.sim.won}
              collectedSig={collectedKeys.join('|')}
              trailSig={Array.from(trail).join('|')}
              scanning={scanning}
              cameraMode={cameraMode}
              heroSkin={activeHeroSkin}
              atmosphereMood={atmosphereMood}
            />
            </SandboxErrorBoundary>

            <div className="absolute left-3 top-3 z-10 flex flex-col items-start gap-2 pointer-events-none [&>*]:pointer-events-auto">
              <div className="flex flex-wrap gap-1.5 mr-36">
              <span className="studio-tool flex items-center gap-1.5 whitespace-nowrap">
                {/* The needle points the way the hero faces on the map, north up. */}
                <Navigation2 aria-hidden="true" className="w-3.5 h-3.5 fill-current text-amber-300 transition-transform duration-200" style={{transform:'rotate('+heroDir*90+'deg)'}}/>
                Facing {facing}
              </span>
              <button type="button" className="studio-tool whitespace-nowrap" aria-expanded={mapOpen} aria-pressed={mapOpen} onClick={()=>setMapOpen(v=>!v)}>
                Map {heroX}, {heroZ}
              </button>
              </div>
              {scanning&&<div className="rounded-xl p-2 bg-slate-950/95 border border-cyan-300/40 text-xs font-mono">
                {['Ahead','Right','Behind','Left'].map((label,i)=>{const v=sense(level,heroX,heroZ,heading(heroDir,i),bridgeActive);return <div key={label} className="flex justify-between gap-4">{label}<b className={v.open?'text-emerald-300':'text-amber-300'}>{v.tile}</b></div>})}
              </div>}
              {mapOpen && <div className="rounded-xl bg-slate-950/95 border border-white/15 p-2 shadow-2xl">
                <div className="grid gap-px w-36" style={{gridTemplateColumns:'repeat('+level.gridSize+',1fr)'}}>
                  {level.tiles.map((row,z)=>row.map((tile,x)=>{
                    const key=x+','+z;
                    const gem=!collectedKeys.includes(key)&&level.gems.some(g=>g.x===x&&g.z===z);
                    const hero=heroX===x&&heroZ===z;
                    const goal=level.goal.x===x&&level.goal.z===z;
                    const blocked=['gap','void','water'].includes(tile)||(tile==='bridge'&&!bridgeActive);
                    return <span key={key} title={key+' · '+tile} className="aspect-square grid place-items-center rounded-sm text-[10px] leading-none font-bold"
                      style={{background:hero?'#0369a1':goal?'#047857':tile==='wall'?'#881337':blocked?'#020617':trail.has(key)?'#155e75':'#334155'}}>
                      <StudioText text={String(hero?['↑','→','↓','←'][heroDir]:gem?'💎':goal?'⚑':tile==='switch'?'S':tile.startsWith('portal')?'◎':trail.has(key)?'·':'')}/>
                    </span>;
                  }))}
                </div>
                <div className="text-[10px] text-slate-300 mt-2">Cyan trail · Red walls · <StudioIcon name="⚑"/> Goal</div>
              </div>}
            </div>
            {/* Single Clean Collapsible Hero & Atmosphere Pill (keeps 3D island unobstructed) */}
            <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setSceneMenuOpen((v) => !v);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-slate-950/75 hover:bg-slate-950/90 backdrop-blur-md border border-white/15 text-xs font-bold text-white shadow-lg flex items-center gap-2 transition"
              >
                <span>
                  {activeHeroSkin === '🤖'
                    ? 'Bot'
                    : activeHeroSkin === '🐉'
                    ? 'Dragon'
                    : activeHeroSkin === '🐱‍🚀'
                    ? 'Astro'
                    : activeHeroSkin === '🧙‍♂️'
                    ? 'Mage'
                    : 'Owl'}
                </span>
                <span className="text-white/30">·</span>
                <span className="capitalize">{atmosphereMood}</span>
                <span className="text-slate-400">{sceneMenuOpen ? '▴' : '▾'}</span>
              </button>

              {sceneMenuOpen && (
                <div className="w-60 p-3 rounded-2xl bg-slate-950/90 backdrop-blur-xl border border-white/15 shadow-2xl space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      3D Hero
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: '🦉', label: 'Owl' },
                          { id: '🤖', label: 'Bot' },
                          { id: '🐉', label: 'Dragon' },
                          { id: '🐱‍🚀', label: 'Astro' },
                          { id: '🧙‍♂️', label: 'Mage' },
                        ] as const
                      ).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={(e) => {
                            blurOnClick(e);
                            setHeroSkinOverride(h.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                            activeHeroSkin === h.id
                              ? 'bg-white text-slate-950'
                              : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
                          }`}
                        >
                          <StudioText text={String(h.label ?? "")}/>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Atmosphere
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'sunny', label: '☀️ Sunny' },
                          { id: 'sunset', label: '🌅 Sunset' },
                          { id: 'mystic', label: '🌙 Mystic' },
                          { id: 'neon', label: '⚡ Cyber' },
                        ] as Array<{ id: AtmosphereMood; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={(e) => {
                            blurOnClick(e);
                            setAtmosphereMood(m.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                            atmosphereMood === m.id
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
                          }`}
                        >
                          <StudioText text={m.label}/>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Camera View
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'iso', label: 'Iso' },
                          { id: 'follow', label: 'Follow' },
                          { id: 'top', label: 'Top' },
                        ] as Array<{ id: CameraMode; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={(e) => {
                            blurOnClick(e);
                            setCameraMode(c.id);
                          }}
                          className={`px-2 py-1 rounded-lg text-xs font-bold transition ${
                            cameraMode === c.id
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
                          }`}
                        >
                          <StudioText text={c.label}/>
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setCameraMode('iso');
                      setAtmosphereMood('sunny');
                    }}
                    className="w-full py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-xs font-bold text-slate-200 transition"
                  >
                    Reset View
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* What just happened. A crash names its cause here, next to the pulsing tile. */}
          <div
            role={shownCrash ? 'alert' : undefined}
            className={`shrink-0 min-h-[3.25rem] px-4 py-1.5 border-t text-sm font-medium flex items-center gap-3 ${
              shownCrash ? 'bg-[#421624] border-rose-400/40 text-rose-50' : stopped ? 'bg-[#382a10] border-amber-300/40 text-amber-50' : 'bg-[#090e1b] border-white/10 text-slate-100'
            }`}
          >
            <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${shownCrash ? 'bg-rose-400' : stopped ? 'bg-amber-300' : running && !paused ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
            <div className="min-w-0 flex-1 leading-snug">
              <div className={shownCrash || stopped ? '' : 'truncate'}>
                <StudioText text={shownCrash ? shownCrash.title : logs[logs.length - 1] ?? ''}/>
              </div>
              <div className={`text-xs font-normal ${shownCrash ? 'text-rose-100' : stopped ? 'text-amber-100' : 'text-slate-300'}`}>
                {shownCrash ? shownCrash.hint : stopped ? 'Nothing lost. Add the missing steps and run again.' : 'Drag to orbit. Point at or tap a tile to inspect it.'}
              </div>
            </div>
            {shownCrash && !safeZen && <span className="shrink-0 text-xs flex items-center gap-1"><StudioIcon name="heart"/> -1</span>}
          </div>

          <RunTimeline
            last={lastFrame}
            index={frameIndex}
            playing={replaying || (running && !paused)}
            fast={fastMode}
            onSeek={scrubTo}
            onPlay={() => {
              if (running) setPaused((v) => !v);
              else if (replaying) setReplaying(false);
              else replay();
            }}
            onSpeed={() => setFastMode((v) => !v)}
            onResults={victory && run ? () => { scrubTo(lastFrame); setVictoryOpen(true); } : undefined}
          />
        </div>

        {/* Right: Clean 4-Mode Coding Panel */}
        <div className="quest-program lg:col-span-5 flex flex-col min-h-0 bg-[#101826] p-3 gap-2 overflow-y-auto min-w-0">
          {/* Calm Objective Strip */}
          <div className="quest-choices rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium text-slate-100 leading-snug flex-1 min-w-[220px]">
              <span className="flex flex-wrap gap-1">{exercises.map((label,i)=><button key={label} disabled={running} aria-pressed={exercise===i}
                className={'rounded-lg px-2 py-1 text-xs font-bold '+(exercise===i?'bg-cyan-300 text-slate-950':'bg-slate-800 text-slate-100')}
                onClick={()=>{
                  if(i===exercise)return;
                  if((blocks.length||pythonCode.trim()||jsCode.trim()||bpActions.length)&&!window.confirm('Switch exercise and clear the current programs?'))return;
                  setExercise(i);
                }} type="button" title={records[i]?"Best run · "+records[i]+" actions":"No completed run yet"}>{label}{records[i]?" ✓":""}</button>)}</span>
              {!!records[exercise]&&<div className="mt-1 text-xs text-teal-200">Personal best · {records[exercise]} actions</div>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                title={previewCompile.error ? previewCompile.error : 'Compiled actions vs 3-star optimal'}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono ${
                  previewCompile.error
                    ? 'bg-rose-500/20 text-rose-200'
                    : previewCompile.actions.length > 0 && previewCompile.actions.length <= level.optimalSteps + 1
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-white/[0.06] text-slate-300'
                }`}
              >
                {previewCompile.error
                  ? 'Check syntax'
                  : `${previewCompile.actions.length}/${level.optimalSteps} actions`}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 text-xs font-mono font-bold text-amber-200">
                <StudioIcon name="💎"/> {collectedKeys.length}/{level.gems.length}
              </span>
            </div>
          </div>

          <button type="button" className="self-start text-sm text-teal-200 underline underline-offset-4 py-1"
            onClick={() => {
              const panel = document.getElementById('level-commands');
              panel?.focus({preventScroll:true});
              panel?.scrollIntoView({block:'start'});
            }}>Jump to commands ↓</button>
          <StepCoach compact key={levelNumber+'-'+exercise+'-'+mode} track="quest" steps={routeCues(level,exercise,mode)} brief={level.conceptTip}/>
          {/* Clean Segmented 4-Mode Switcher */}
          <div className="quest-modes grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#070b16] border border-white/10 text-xs font-bold">
            {(
              [
                { id: 'blocks', label: 'Blocks', icon: <Puzzle className="w-3.5 h-3.5" /> },
                { id: 'python', label: 'Python', icon: <Code2 className="w-3.5 h-3.5" /> },
                { id: 'js', label: 'JS', icon: <Cpu className="w-3.5 h-3.5" /> },
                { id: 'blueprints', label: 'Blueprints', icon: <Workflow className="w-3.5 h-3.5" /> },
              ] as Array<{ id: World3DMode; label: string; icon: React.ReactNode }>
            ).map((tab) => (
              <button
                key={tab.id} disabled={running}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setWorld3dMode(tab.id);
                  setErrorBanner(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1 transition ${
                  mode === tab.id
                    ? 'bg-[#58CC02] text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <LevelCommandBar
            disabled={running}
            plan={plan}
            actions={previewCompile.error ? [] : previewCompile.actions}
            onAdd={addCommand}
            onRepeat={language ? type => appendCode(translateBlocks([{id:'pair',type,count:2}], language)) : undefined}
          />
          {errorBanner && (
            <div role="alert" className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-200">
              <div className="flex items-center gap-2"><Sprout size={40} mood="care"/><StudioText text={String(errorBanner ?? "")}/></div>
            </div>
          )}

          {/* Mode Body */}
          <div className="flex-1 min-h-[320px] flex flex-col gap-2">
            {mode === 'blocks' && (
              <>
                <div className="flex flex-wrap gap-1.5 items-center text-xs">
                  <button type="button" disabled={!history.past.length||running} className="studio-tool disabled:opacity-40" onClick={()=>changeHistory(h=>({now:h.past.at(-1)!,past:h.past.slice(0,-1),future:[h.now,...h.future]}))}>Undo</button>
                  <button type="button" disabled={!history.future.length||running} className="studio-tool disabled:opacity-40" onClick={()=>changeHistory(h=>({now:h.future[0],past:[...h.past,h.now],future:h.future.slice(1)}))}>Redo</button>
                  <button type="button" disabled={!blocks.length||running} className="studio-tool disabled:opacity-40" onClick={()=>setBlocks(()=>[])}>Clear</button>
                  <span role="group" aria-label="Translate blocks" className="ml-auto flex items-center gap-1.5">
                    <span className="text-slate-300">Translate to</span>
                    {(['python','js'] as const).map((to)=>(
                      <button key={to} type="button" disabled={!blocks.length||running||!!previewCompile.error} className="studio-tool disabled:opacity-40" onClick={()=>translate(to)}>
                        {to==='python'?'Python':'JS'}
                      </button>
                    ))}
                  </span>
                </div>
                <div className="flex-1 rounded-2xl bg-black/35 border border-white/10 p-2 min-h-[122px] lg:overflow-y-auto">
                  {blocks.length === 0 ? (
                    <div className="h-full min-h-24 flex items-center justify-center text-sm text-slate-300 text-center px-4">
                      Choose a command above to begin. Use Step to try one action at a time.
                    </div>
                  ) : (
                    <BlockList blocks={blocks} activeIndex={highlight} failed={!!shownCrash} onChange={setBlocks} />
                  )}
                </div>
              </>
            )}

            {(mode === 'python' || mode === 'js') && (
              <>
                <div className="flex items-center gap-1.5">
                <div role="status" className="flex-1 min-w-0 text-xs text-slate-300">
                  {translated?.language === mode ? <>
                    Translated from your blocks. It runs the same actions.{' '}
                    {translated.replaced && <button type="button" disabled={running} className="underline text-cyan-200" onClick={()=>{setCode(translated.replaced);setTranslated(null)}}>Bring back my old code</button>}
                  </> : 'Commands above are added at the end.'}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    const text = mode === 'python' ? pythonCode : jsCode;
                    navigator.clipboard?.writeText(text).catch(() => {});
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1500);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-xs font-mono font-bold text-cyan-200 hover:bg-cyan-500/30 transition"
                >
                  {copiedCode ? 'Copied!' : 'Copy'}
                </button>
                </div>
                <div className="flex-1 min-h-[220px] flex rounded-xl bg-[#080d1a] border border-white/10 focus-within:border-cyan-400/60 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="overflow-hidden select-none py-3.5 px-3 bg-[#080d1a] border-r border-white/10 text-right font-mono text-[15px] leading-7 text-slate-400"
                  >
                    {(mode === 'python' ? pythonCode : jsCode)
                      .split('\n')
                      .map((_, idx) => (
                        <div key={idx} className={highlight===idx+1?"bg-cyan-300 text-black":""}>{idx + 1}</div>
                      ))}
                  </div>
                  <textarea data-guide="program" aria-label={mode === 'python' ? 'Python program' : 'JavaScript program'}
                    wrap="off" onScroll={e=>{if(e.currentTarget.previousElementSibling)e.currentTarget.previousElementSibling.scrollTop=e.currentTarget.scrollTop}}
                    style={highlight>0?{backgroundImage:'linear-gradient(#164e63,#164e63)',backgroundSize:'100% 28px',backgroundRepeat:'no-repeat',backgroundAttachment:'local',backgroundPosition:'0 '+(14+(highlight-1)*28)+'px'}:{}}
                    value={mode === 'python' ? pythonCode : jsCode}
                    onChange={(e) =>
                      mode === 'python' ? setPythonCode(e.target.value) : setJsCode(e.target.value)
                    }
                    spellCheck={false}
                    className="flex-1 w-full bg-transparent p-3.5 font-mono text-[15px] leading-7 text-slate-100 focus:outline-none resize-none"
                  />
                </div>
              </>
            )}

            {mode === 'blueprints' && (
              <World3DBlueprintEditor key={levelNumber+"-"+exercise} activeIndex={highlight}
                onGap={setGap} onActionsChange={setBpActions} addRef={addNode}
              />
            )}
          </div>

          {/* Action Bar */}
          <div className="sticky bottom-0 z-20 bg-[#101826] shrink-0 flex flex-wrap items-center gap-2 py-2 border-t border-white/10">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                if(running) setPaused(v=>!v); else handleRun();
              }}
              data-guide="quest-run" className="duo-btn duo-btn-green flex-1 py-2.5 text-sm flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              {running ? paused ? 'Resume' : 'Pause' : 'Run code'}
            </button>
            <button className="studio-tool" disabled={running&&!paused}
              onClick={()=>running ? advance.current?.() : handleRun(true)}>
              {paused && run && frameIndex >= Math.min(run.actions.length, run.sim.frames.length - 1) ? 'Finish' : 'Step'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                resetHero();
              }}
              className="px-3.5 py-2.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>

          </div>
        </div>
      </div>

      {/* Victory Modal */}
      {victory && victoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div ref={victoryDialog} role="dialog" aria-modal="true" aria-label="Level cleared" tabIndex={-1} className="relative duo-card max-w-md w-full p-7 text-center space-y-5 border-amber-400/50 bg-[#0c1224]/95 shadow-[0_0_60px_rgba(251,191,36,0.3)]">
            <div className="flex justify-center"><Sprout size={58} happy/></div>
            <RewardBurst />
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 mx-auto flex items-center justify-center text-slate-950 shadow-lg">
              <Trophy className="w-9 h-9" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold flex items-center justify-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                {level.isBoss ? 'You beat the boss!' : `Level #${level.levelNumber} Cleared!`}
              </div>
              <div className="flex items-center justify-center gap-1.5 mt-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-7 h-7 ${
                      s <= victory.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-slate-400">XP Earned</div>
                <div className="text-xl font-extrabold text-amber-300 flex items-center justify-center gap-1">
                  <Zap className="w-4 h-4" /> +<CountUp to={victory.earnedXp} />
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Gems Earned</div>
                <div className="text-xl font-extrabold text-sky-300 flex items-center justify-center gap-1">
                  <Gem className="w-4 h-4" /> +<CountUp to={victory.earnedGems} />
                </div>
              </div>
            </div>
            <button
              type="button"
              className="studio-tool w-full py-2.5"
              onClick={replay}
            >
              Replay this run
            </button>
            {exercise<2&&<button className="w-full py-3 rounded-xl bg-teal-300 text-slate-950 font-bold" onClick={()=>setExercise(exercise+1)}>Try {exercises[exercise+1]} on this map</button>}
            <div className="flex gap-3">
              {level.levelNumber < WORLD3D_TOTAL_LEVELS && (
                <Link
                  href={`/world3d/${level.levelNumber + 1}`}
                  className="duo-btn-green flex-1 py-3 text-sm flex items-center justify-center gap-1.5"
                >
                  Next Level <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <Link
                href="/world3d"
                className="px-4 py-3 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 text-sm font-bold text-slate-200"
              >
                All Worlds
              </Link>
            </div>
          </div>
        </div>
      )}

      <OutOfHeartsModal
        open={hydrated && !safeZen && safeHearts === 0 && !victory}
        contextLabel="3D World Quest"
        onExitHref="/world3d"
      />
    </div>
  );
}
