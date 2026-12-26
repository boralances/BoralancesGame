'use client';

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Gem,
  RotateCcw,
  SearchCode,
  Shapes,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  CPU_COUNT,
  cpuMeta,
  cpuTiers,
  getCPU,
  traceComputeProgram,
  type ComputeDir,
  type TileColor,
} from '@/data/computeItLevels';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const TILE_STYLES: Record<TileColor, string> = {
  slate: 'bg-slate-800/80 border-white/10',
  pink: 'bg-pink-500/35 border-pink-400/70 shadow-[inset_0_0_16px_rgba(236,72,153,0.35)]',
  cyan: 'bg-cyan-500/35 border-cyan-400/70 shadow-[inset_0_0_16px_rgba(34,211,238,0.35)]',
  gold: 'bg-amber-400/35 border-amber-300/75 shadow-[inset_0_0_16px_rgba(251,191,36,0.35)]',
};

type SymbolColor = Exclude<TileColor, 'slate'>;

const SWATCH_STYLES: Record<SymbolColor, string> = {
  pink: 'bg-pink-400 border-pink-200',
  cyan: 'bg-cyan-400 border-cyan-200',
  gold: 'bg-amber-400 border-amber-200',
};

const GLYPH_TINTS: Record<SymbolColor, string> = {
  pink: 'text-pink-100',
  cyan: 'text-cyan-100',
  gold: 'text-amber-100',
};

/** Shape that stands for a colour: diamond = pink, circle = cyan, triangle = gold. */
function ColorGlyph({ color, className }: { color: SymbolColor; className: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" className={className}>
      {color === 'pink' && <path d="M6 0.5 11.5 6 6 11.5 0.5 6Z" />}
      {color === 'cyan' && <circle cx="6" cy="6" r="5" />}
      {color === 'gold' && <path d="M6 1 11.5 11H0.5Z" />}
    </svg>
  );
}

function ColorSwatch({ color, symbols }: { color: SymbolColor; symbols: boolean }) {
  return (
    <span
      className={`inline-flex items-center justify-center w-4 h-4 rounded-[4px] border shrink-0 ${SWATCH_STYLES[color]}`}
      title={color}
    >
      {symbols && <ColorGlyph color={color} className="w-2.5 h-2.5 text-slate-950" />}
    </span>
  );
}

function renderCodeText(text: string, symbols: boolean) {
  const match = text.match(/^(else if not |else if |if not |if |while not |while )(pink|cyan|gold)(:)$/);
  if (!match) return <span>{text}</span>;
  const [, prefix, color, suffix] = match;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{prefix.trimEnd()}</span>
      <ColorSwatch color={color as SymbolColor} symbols={symbols} />
      <span>
        {color}
        {suffix}
      </span>
    </span>
  );
}

/** Where the player's trace left the program. */
interface Fault {
  failedStep: number;
  failedLineId: number;
  expectedDir: ComputeDir;
  pressedDir: ComputeDir;
}

const NO_LEVELS: number[] = [];

/** Knocks the board sideways and washes it red. Runs on the compositor, without a React render. */
function shakeBoard(board: HTMLElement | null) {
  board?.animate(
    [0, -6, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    { duration: 300, easing: 'ease-out' }
  );
  board
    ?.querySelector('[data-fault-wash]')
    ?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
}

const FAULT_HIGHLIGHT_MS = 6000;
const GRID_GAP_PX = 8;

export function ComputeItArena() {
  const hydrated = useHydrated();
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const computeItCompleted = useGameStore((s) => s.computeItCompleted);
  const recordComputeItWin = useGameStore((s) => s.recordComputeItWin);
  const cpuSymbols = useGameStore((s) => s.cpuSymbols);
  const toggleCpuSymbols = useGameStore((s) => s.toggleCpuSymbols);
  const still = useReducedMotion();

  const safeSound = hydrated ? soundEnabled : true;
  const safeDone = hydrated ? computeItCompleted ?? NO_LEVELS : NO_LEVELS;
  const symbols = hydrated ? cpuSymbols : true;

  const [levelIdx, setLevelIdx] = useState(0);
  const level=useMemo(()=>getCPU(levelIdx+1),[levelIdx]);
  const trace = useMemo(() => traceComputeProgram(level), [level]);

  const [stepIdx, setStepIdx] = useState(0);
  const [pos, setPos] = useState(level.start);
  const [trail, setTrail] = useState<string[]>([`${level.start.x},${level.start.y}`]);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [guidedMode, setGuidedMode] = useState(false);
  const [won, setWon] = useState<{ earnedXp: number; earnedGems: number } | null>(null);

  const [fault, setFault] = useState<Fault | null>(null);
  const [faultShown, setFaultShown] = useState(false);
  const [faultLit, setFaultLit] = useState(false);
  const faultTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const programRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [activeBar, setActiveBar] = useState<{ top: number; height: number } | null>(null);

  const clearFault = useCallback(() => {
    clearTimeout(faultTimer.current);
    setFault(null);
    setFaultShown(false);
    setFaultLit(false);
  }, []);
  useEffect(() => () => clearTimeout(faultTimer.current), []);

  const resetLevel = useCallback(() => {
    clearFault();
    setStepIdx(0);
    setPos(level.start);
    setTrail([`${level.start.x},${level.start.y}`]);
    setWrongMsg(null);
    setWon(null);
  }, [level.start, clearFault]);

  useEffect(() => {
    resetLevel();
  }, [levelIdx, resetLevel]);


  const [race,setRace]=useState<null|{start:number;key:string;count:number;good:number;total:number;end:number;combo:number}>(null);
  const records=useGameStore(s=>s.speedRecords);
  function raceStart(daily:boolean){
    resetLevel();setGuidedMode(false);
    const time=performance.now(),day=Math.floor(Date.now()/86400000);
    setRace({start:time,key:daily?'daily-'+day:'endless',count:0,good:0,total:0,end:0,combo:0});
    setLevelIdx(daily?(day*17)%CPU_COUNT:Math.floor(Math.random()*CPU_COUNT));
  }
  const handleMove = useCallback(
    (dir: ComputeDir) => {
      if (won||race?.end) return;
      const expected = trace[stepIdx];
      if (!expected) return;
      clearFault();

      const correct=dir===expected.expectedDir;
      if(race){
        const clear=correct&&stepIdx+1===trace.length;
        const count=race.count+Number(clear),daily=race.key!=='endless';
        const finish=daily?count===5:!correct;
        const elapsed=Math.round(performance.now()-race.start);
        setRace({...race,count,good:race.good+Number(correct),total:race.total+1,combo:correct?race.combo+1:0,end:finish?elapsed:0});
        if(finish)useGameStore.getState().saveSpeed(race.key,daily?elapsed:-count,Math.round(100*(race.good+Number(correct))/(race.total+1)));
        if(clear){
          recordComputeItWin(level.id);playLessonComplete(safeSound);
          if(!finish)setLevelIdx(i=>(i+37)%CPU_COUNT);
          return;
        }
      }
      if (correct) {
        setWrongMsg(null);
        setPos({ x: expected.toX, y: expected.toY });
        setTrail((prev) => [...prev, `${expected.toX},${expected.toY}`]);
        const nextStep = stepIdx + 1;
        setStepIdx(nextStep);
        if (nextStep >= trace.length) {
          playLessonComplete(safeSound);
          const reward = recordComputeItWin(level.id);
          setWon(reward);
        } else {
          playStepSuccess(safeSound, nextStep);
        }
      } else {
        playError(safeSound);
        setFault({
          failedStep: stepIdx,
          failedLineId: expected.lineId,
          expectedDir: expected.expectedDir,
          pressedDir: dir,
        });
        setWrongMsg('Wrong move! CPU reset to start — trace the code carefully.');
        if (!still) shakeBoard(boardRef.current);
        setStepIdx(0);
        setPos(level.start);
        setTrail([`${level.start.x},${level.start.y}`]);
      }
    },
    [race, won, trace, stepIdx, safeSound, recordComputeItWin, level.id, level.start, still, clearFault]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (won && e.key === 'Enter') {
        e.preventDefault();
        if (levelIdx < CPU_COUNT - 1) setLevelIdx((i) => i + 1);
        return;
      }

      const keyMap: Record<string, ComputeDir> = {
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
      };
      const dir = keyMap[e.key];
      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove, won, levelIdx]);

  // A live race must not reveal the answer; once it has ended the trace is open to inspect.
  const canInspect = fault !== null && !(race && !race.end);
  const activeLineId = guidedMode && !won ? trace[stepIdx]?.lineId ?? -1 : -1;
  const faultLineId = canInspect && faultLit ? fault.failedLineId : -1;
  const focusLineId = faultLineId >= 0 ? faultLineId : activeLineId;

  // Centre the focused line inside the program panel without scrolling the page.
  useEffect(() => {
    const panel = programRef.current;
    const line = panel?.querySelector(`[data-line="${focusLineId}"]`);
    if (!panel || !line) return;
    const offset = line.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    panel.scrollTo({
      top: panel.scrollTop + offset - panel.clientHeight / 2,
      behavior: still ? 'instant' : 'smooth',
    });
  }, [focusLineId, stepIdx, level, still]);

  // Long lines wrap on a phone, so the bar takes the size of the line it lands on.
  useLayoutEffect(() => {
    const panel = programRef.current;
    if (!panel) return;
    const measure = () => {
      const line = panel.querySelector<HTMLElement>(`[data-line="${activeLineId}"]`);
      setActiveBar((prev) => {
        if (!line) return null;
        const next = { top: line.offsetTop, height: line.offsetHeight };
        return prev?.top === next.top && prev.height === next.height ? prev : next;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [activeLineId, level]);

  const selectLevel = useCallback((idx: number) => {
    setRace(null);
    resetLevel();
    setLevelIdx(idx);
  }, [resetLevel]);

  function highlightFault() {
    clearTimeout(faultTimer.current);
    setFaultShown(true);
    setFaultLit(true);
    faultTimer.current = setTimeout(() => setFaultLit(false), FAULT_HIGHLIGHT_MS);
  }

  const hereColor = level.colors[pos.y]?.[pos.x] ?? 'slate';
  const orbOffset = (cell: number) => `calc(${cell} * (100% + ${GRID_GAP_PX}px))`;
  const cellSize = `calc((100% - ${(level.gridSize - 1) * GRID_GAP_PX}px) / ${level.gridSize})`;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
        <span className="px-3 py-1.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 font-bold sm:mr-auto">
          {safeDone.length} / {CPU_COUNT} Cleared
        </span>
        <button
          type="button"
          disabled={!!race}
          onClick={(e) => {
            blurOnClick(e);
            setGuidedMode((v) => !v);
          }}
          className={`studio-tool disabled:opacity-50 ${guidedMode ? 'border-amber-400/60 text-amber-200' : ''}`}
          title="Switch between Authentic mode and the guided line pointer"
        >
          {guidedMode ? 'Step debugger' : 'Authentic'}
        </button>
        <button
          type="button"
          aria-pressed={symbols}
          onClick={(e) => {
            blurOnClick(e);
            toggleCpuSymbols();
          }}
          className="studio-tool flex items-center gap-1.5"
          title="Show a shape on every colour"
        >
          <Shapes className="w-3.5 h-3.5" aria-hidden="true" /> Symbols
        </button>
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            resetLevel();
          }}
          className="studio-tool flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Reset
        </button>
      </div>

      <section className="flex flex-wrap gap-3 items-center text-sm font-mono text-sky-100">
        <button className="studio-tool" onClick={()=>raceStart(true)}>Daily 5</button>
        <button className="studio-tool" onClick={()=>raceStart(false)}>Endless</button>
        {race?<><button className="studio-tool" onClick={()=>{setRace(null);resetLevel()}}>Exit run</button>
        <RaceClock start={race.start} end={race.end}/>
        {race.count} cleared · ×{1+Math.floor(race.combo/5)} streak · {Math.round(100*race.good/(race.total||1))}% accuracy
        {records[race.key]!=null&&<span>Best {race.key==='endless'?-records[race.key]:records[race.key]+' ms'}</span>}</>:guidedMode?trace[stepIdx]?.memory:'Follow the program without line hints.'}
      </section>
      {/* Main Split: Code Program (Left) + Colored Grid (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Program Panel */}
        <div className="lg:col-span-5 duo-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-lg bg-violet-500/20 border border-violet-400/40 text-[11px] font-mono font-bold text-violet-200">
                Level {level.id} · {level.tier}
              </span>
              <span className="text-xs font-mono text-slate-300">
                Step {Math.min(stepIdx + 1, trace.length)} / {trace.length}
              </span>
            </div>

            <div className="text-base font-extrabold text-white">{level.title}</div>

            <div
              ref={programRef}
              className="relative max-h-[40vh] overflow-auto rounded-xl bg-[#080d1a] border border-white/10 p-4 font-mono text-sm space-y-1"
            >
              {activeBar && (
                <div
                  aria-hidden="true"
                  data-active-line
                  className={`pointer-events-none absolute inset-x-4 top-0 !m-0 rounded-lg border-l-4 border-amber-400 bg-amber-400/20 ${still ? '' : 'cpu-line-glide'}`}
                  style={{ height: activeBar.height, transform: `translate3d(0, ${activeBar.top}px, 0)` }}
                />
              )}
              {level.codeLines.map((line, idx) => {
                const isFault = line.lineId === faultLineId;
                const isActive = !isFault && line.lineId === activeLineId;
                return (
                  <div
                    key={`${line.lineId}-${idx}`}
                    data-line={line.lineId}
                    style={{ paddingLeft: `${line.indent * 18 + 10}px` }}
                    className={`relative py-1.5 pr-3 rounded-lg flex items-center justify-between ${
                      isFault
                        ? 'bg-rose-500/25 border-l-4 border-rose-400 text-rose-100 font-bold'
                        : isActive
                        ? 'text-amber-100 font-bold'
                        : 'text-slate-300'
                    }`}
                  >
                    {renderCodeText(line.text, symbols)}
                    {isActive && (
                      <span className="text-[10px] text-amber-300 flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" aria-hidden="true" /> EXEC
                      </span>
                    )}
                    {isFault && (
                      <span className="text-[10px] text-rose-200 flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" aria-hidden="true" /> FAULT
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {wrongMsg && (
              <div
                role="alert"
                className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-200 space-y-2"
              >
                <p>{wrongMsg}</p>
                {canInspect && (
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      highlightFault();
                    }}
                    className="studio-tool flex items-center gap-1.5"
                  >
                    <SearchCode className="w-3.5 h-3.5" aria-hidden="true" /> Highlight fault line
                  </button>
                )}
                {canInspect && faultShown && (
                  <p>
                    Step {fault.failedStep + 1}: you pressed {fault.pressedDir}, but this line
                    expected {fault.expectedDir}.
                  </p>
                )}
              </div>
            )}

            {won && (
              <div className="relative p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/50 space-y-3">
                <RewardBurst />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-emerald-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Program Executed!
                  </span>
                  <span className="text-xs font-mono text-amber-200 flex items-center gap-2">
                    <span className="flex items-center gap-0.5"><Zap className="w-3.5 h-3.5" />+<CountUp to={won.earnedXp} /> XP</span>
                    <span className="flex items-center gap-0.5"><Gem className="w-3.5 h-3.5 text-sky-300" />+<CountUp to={won.earnedGems} /></span>
                  </span>
                </div>
                {levelIdx === CPU_COUNT - 1 && (
                  <p className="text-sm text-emerald-100">That was the last level. Pick any other one from the library below.</p>
                )}
                {levelIdx < CPU_COUNT - 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setLevelIdx((i) => i + 1);
                    }}
                    className="duo-btn duo-btn-green w-full py-2.5 text-sm"
                  >
                    Next Level (Enter) →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Clickable D-Pad for mouse/touch */}
          <div className="pt-2 border-t border-white/10 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => { blurOnClick(e); handleMove('up'); }}
              className="studio-tool w-12 h-10 flex items-center justify-center"
              aria-label="Move up"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('left'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move left"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('down'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => { blurOnClick(e); handleMove('right'); }}
                className="studio-tool w-12 h-10 flex items-center justify-center"
                aria-label="Move right"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Colored Grid Board */}
        <div
          ref={boardRef}
          className="relative lg:col-span-7 duo-card p-6 flex flex-col items-center justify-center gap-4"
        >
          <div
            data-fault-wash
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] bg-rose-500/20 opacity-0 ring-2 ring-rose-500"
          />
          <div
            className="relative grid w-full max-w-md aspect-square"
            style={{
              gap: GRID_GAP_PX,
              gridTemplateColumns: `repeat(${level.gridSize}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${level.gridSize}, minmax(0, 1fr))`,
            }}
          >
            {/* The wrapper is exactly one cell, so 100% + gap in the transform is one step. */}
            <div
              className="absolute left-0 top-0 z-10 flex items-center justify-center pointer-events-none"
              style={{
                width: cellSize,
                height: cellSize,
                transform: `translate3d(${orbOffset(pos.x)}, ${orbOffset(pos.y)}, 0)`,
                transition: still ? 'none' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div className="w-[55%] aspect-square rounded-full bg-white shadow-[0_0_22px_white] border-4 border-violet-300 flex items-center justify-center">
                {/* The orb covers its tile, so it carries that tile's symbol. */}
                {symbols && hereColor !== 'slate' && (
                  <ColorGlyph color={hereColor} className="w-[70%] h-[70%] text-slate-900" />
                )}
              </div>
            </div>
            {level.colors.map((row, y) =>
              row.map((col, x) => {
                const isHere = pos.x === x && pos.y === y;
                const visited = trail.includes(`${x},${y}`);
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`relative rounded-2xl border-2 flex items-center justify-center ${TILE_STYLES[col]}`}
                  >
                    {symbols && col !== 'slate' && !isHere && (
                      <ColorGlyph color={col} className={`w-[38%] h-[38%] ${GLYPH_TINTS[col]}`} />
                    )}
                    {visited && !isHere && (
                      <span
                        className={
                          symbols && col !== 'slate'
                            ? 'absolute right-1 bottom-1 w-1.5 h-1.5 rounded-full bg-white/80'
                            : 'w-2.5 h-2.5 rounded-full bg-white/35'
                        }
                      />
                    )}
                    {isHere && stepIdx > 0 && !still && (
                      <span key={stepIdx} aria-hidden="true" className="cpu-ripple" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-slate-300">
            {(['pink', 'cyan', 'gold'] as const).map((color) => (
              <span key={color} className="flex items-center gap-1.5">
                <ColorSwatch color={color} symbols={symbols} /> {color}
              </span>
            ))}
          </div>
        </div>
      </div>

      <CpuLibrary levelIdx={levelIdx} done={safeDone} select={selectLevel}/>
    </div>
  );
}
/** Memoised: its fifty buttons must not re-render on every move. */
const CpuLibrary=memo(function CpuLibrary({levelIdx,done,select}:{levelIdx:number;done:number[];select:(idx:number)=>void}){
 const [q,search]=useState(''),[tier,choose]=useState(Math.floor(levelIdx/50));
 useEffect(()=>{choose(Math.floor(levelIdx/50));search('')},[levelIdx]);
 const results=useMemo(()=>Array.from({length:CPU_COUNT},(_,i)=>cpuMeta(i+1)).filter(l=>q.trim()?(/^\d+$/.test(q.trim())?l.id===+q:l.title.toLowerCase().includes(q.toLowerCase())):l.tier===cpuTiers[tier]),[q,tier]);
 const [page,go]=useState(0);
 useEffect(()=>go(0),[q,tier,levelIdx]);
 return <section className="duo-card p-5 space-y-4"><div className="catalog-bar">
 <strong>CPU library · {CPU_COUNT}</strong>
 <input aria-label="Find CPU level" placeholder="Jump to number or find title" value={q} onChange={e=>search(e.target.value)}/>
 <select aria-label="CPU tier" value={tier} onChange={e=>{choose(+e.target.value);search('')}}>{cpuTiers.map((name,i)=><option key={name} value={i}>{i*50+1}–{i*50+50} · {name}</option>)}</select>
 {results.length>50&&<><button disabled={!page} onClick={()=>go(page-1)}>Previous</button><button disabled={(page+1)*50>=results.length} onClick={()=>go(page+1)}>Next</button></>}
 </div>
 <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">{results.slice(page*50,page*50+50).map(l=><button key={l.id} title={l.title} onClick={()=>select(l.id-1)} className={'rounded-lg py-2 text-sm border '+(l.id===levelIdx+1?'bg-violet-600 border-violet-300':done.includes(l.id)?'border-emerald-500 text-emerald-200':l.id%25===0?'border-amber-400 text-amber-200':'bg-slate-800 border-slate-600')}>{done.includes(l.id)&&<Check className="inline w-3"/>}{l.id}</button>)}</div>{!results.length&&'No matching levels'}</section>
});

function RaceClock({start,end}:{start:number;end:number}){
 const [now,tick]=useState(start);
 useEffect(()=>{if(end)return;const timer=setInterval(()=>tick(performance.now()),32);return ()=>clearInterval(timer)},[start,end]);
 return <strong className="tabular-nums">{end?'Finished · ':''}{((end||Math.max(0,now-start))/1000).toFixed(3)} s</strong>
}
