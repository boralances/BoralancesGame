'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleCheck,
  CircleX,
  Infinity as InfinityIcon,
  LogOut,
  RotateCcw,
  SearchCode,
  Shapes,
  Timer,
} from 'lucide-react';
import {
  CPU_COUNT,
  getCPU,
  traceComputeProgram,
  type ComputeDir,
  type TileColor,
} from '@/data/computeItLevels';
import { Button } from '@/components/ui/Button';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { StatusCard } from '@/components/ui/Status';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { CpuLibrary } from './CpuLibrary';

const TILE_STYLES: Record<TileColor, string> = {
  slate: 'bg-surface-2 border-line-subtle',
  pink: 'bg-pink-500/35 border-pink-400/70',
  cyan: 'bg-cyan-500/35 border-cyan-400/70',
  gold: 'bg-amber-400/35 border-amber-300/75',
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
      {symbols && <ColorGlyph color={color} className="w-2.5 h-2.5 text-canvas" />}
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

const PAD: { dir: ComputeDir; icon: ReactNode; place: string }[] = [
  { dir: 'up', icon: <ArrowUp />, place: 'col-start-2' },
  { dir: 'left', icon: <ArrowLeft />, place: 'col-start-1 row-start-2' },
  { dir: 'down', icon: <ArrowDown />, place: 'row-start-2' },
  { dir: 'right', icon: <ArrowRight />, place: 'row-start-2' },
];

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
        setWrongMsg('Wrong move. The CPU is back at the start.');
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

  const raceLive = race !== null && !race.end;
  const best = race ? records[race.key] : undefined;

  return (
    <main className="ui-page space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={raceLive || won ? 'secondary' : 'primary'} className="max-sm:min-h-10" icon={<Timer />} title="Clear five levels against the clock" onClick={(e) => { blurOnClick(e); raceStart(true); }}>Daily 5</Button>
          <Button className="max-sm:min-h-10" icon={<InfinityIcon />} title="Clear levels until the first wrong move" onClick={(e) => { blurOnClick(e); raceStart(false); }}>Endless</Button>
          {race && <Button variant="ghost" className="max-sm:min-h-10" icon={<LogOut />} onClick={(e) => { blurOnClick(e); setRace(null); resetLevel(); }}>Exit run</Button>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {race ? (
            <dl aria-label="Run" className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:mr-3">
              <RunStat label={race.end ? 'Finished' : 'Time'}><RaceClock start={race.start} end={race.end} /></RunStat>
              <RunStat label="Cleared">{race.count}{race.key !== 'endless' && ' / 5'}</RunStat>
              <RunStat label="Streak">×{1 + Math.floor(race.combo / 5)}</RunStat>
              <RunStat label="Accuracy">{Math.round((100 * race.good) / (race.total || 1))}%</RunStat>
              {best != null && <RunStat label="Best">{race.key === 'endless' ? `${-best} levels` : `${(best / 1000).toFixed(3)} s`}</RunStat>}
            </dl>
          ) : (
            <SegmentedTabs
              kind="filter"
              label="Mode"
              value={guidedMode ? 'debugger' : 'authentic'}
              onChange={(mode) => setGuidedMode(mode === 'debugger')}
              items={[
                { id: 'authentic', label: 'Authentic', title: 'Follow the program without line hints' },
                { id: 'debugger', label: 'Step debugger', title: 'Point at the line that runs next' },
              ]}
            />
          )}
          <Button
            className="max-sm:min-h-10"
            icon={<Shapes />}
            aria-pressed={symbols}
            title="Show a shape on every colour"
            onClick={(e) => {
              blurOnClick(e);
              toggleCpuSymbols();
            }}
          >
            <span className="max-sm:sr-only">Symbols</span>
          </Button>
          <Button
            className="max-sm:min-h-10"
            icon={<RotateCcw />}
            onClick={(e) => {
              blurOnClick(e);
              resetLevel();
            }}
          >
            <span className="max-sm:sr-only">Reset</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="ui-card min-w-0 p-5 flex flex-col gap-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="ui-eyebrow">Level {level.id}, {level.tier}</p>
              <h2 className="ui-title mt-1">{level.title}</h2>
            </div>
            <span className="ui-micro shrink-0">Step {Math.min(stepIdx + 1, trace.length)} / {trace.length}</span>
          </div>

          <div
            ref={programRef}
            tabIndex={0}
            role="region"
            aria-label="Program"
            className="ui-well relative max-h-[34vh] lg:max-h-none lg:h-0 lg:min-h-72 lg:grow overflow-auto p-3 font-mono text-sm space-y-0.5"
          >
            {activeBar && (
              <div
                aria-hidden="true"
                data-active-line
                className={`pointer-events-none absolute inset-x-3 top-0 !m-0 rounded-md bg-warn-soft shadow-[inset_3px_0_0_var(--warn)] ${still ? '' : 'cpu-line-glide'}`}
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
                  style={{ paddingLeft: `${line.indent * 18 + 12}px` }}
                  className={`relative py-1.5 pr-3 rounded-md flex items-center justify-between gap-3 ${
                    isFault ? 'bg-bad-soft shadow-[inset_3px_0_0_var(--bad)] text-ink font-bold' : isActive ? 'text-ink font-bold' : 'text-ink-2'
                  }`}
                >
                  {renderCodeText(line.text, symbols)}
                  {(isActive || isFault) && (
                    <span className={`flex shrink-0 items-center gap-1 text-[11px] font-bold ${isFault ? 'text-bad' : 'text-warn'}`}>
                      <ArrowLeft className="size-3" aria-hidden="true" /> {isFault ? 'Fault' : 'Next'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section ref={boardRef} aria-label="Board" className="ui-card relative p-5 flex flex-col items-center gap-4 lg:col-span-7">
          <div data-fault-wash aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] bg-bad/20 opacity-0 ring-2 ring-bad" />
          <div className="ui-well w-full p-4 flex flex-col items-center gap-4">
            <div
              className="relative grid w-full max-w-[min(26rem,50vh)] aspect-square"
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
                <div className="w-[55%] aspect-square rounded-full bg-white border-4 border-accent flex items-center justify-center">
                  {/* The orb covers its tile, so it carries that tile's symbol. */}
                  {symbols && hereColor !== 'slate' && <ColorGlyph color={hereColor} className="w-[70%] h-[70%] text-canvas" />}
                </div>
              </div>
              {level.colors.map((row, y) =>
                row.map((col, x) => {
                  const isHere = pos.x === x && pos.y === y;
                  const visited = trail.includes(`${x},${y}`);
                  return (
                    <div key={`${x}-${y}`} className={`relative rounded-control border flex items-center justify-center ${TILE_STYLES[col]}`}>
                      {symbols && col !== 'slate' && !isHere && <ColorGlyph color={col} className={`w-[38%] h-[38%] ${GLYPH_TINTS[col]}`} />}
                      {visited && !isHere && (
                        <span
                          className={
                            symbols && col !== 'slate'
                              ? 'absolute right-1 bottom-1 w-1.5 h-1.5 rounded-full bg-white/80'
                              : 'w-2.5 h-2.5 rounded-full bg-white/35'
                          }
                        />
                      )}
                      {isHere && stepIdx > 0 && !still && <span key={stepIdx} aria-hidden="true" className="cpu-ripple" />}
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex items-center gap-5 text-[13px] text-ink-2">
              {(['pink', 'cyan', 'gold'] as const).map((color) => (
                <span key={color} className="flex items-center gap-1.5">
                  <ColorSwatch color={color} symbols={symbols} /> {color}
                </span>
              ))}
            </div>
          </div>

          <div className="grid w-full items-center gap-x-6 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div role="group" aria-label="Move" className="mx-auto grid grid-cols-3 gap-1.5">
              {PAD.map(({ dir, icon, place }) => (
                <Button key={dir} aria-label={`Move ${dir}`} className={`w-13 min-h-11 !px-0 ${place}`} icon={icon} onClick={(e) => { blurOnClick(e); handleMove(dir); }} />
              ))}
            </div>
            <div className="min-w-0 sm:min-h-24 flex flex-col justify-center">
              <div role="status">
                {won && (
                  <StatusCard tone="ok" icon={<CircleCheck />} className="relative">
                    <RewardBurst />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-ink">Program executed</p>
                        <p className="tabular-nums">+<CountUp to={won.earnedXp} /> XP, +<CountUp to={won.earnedGems} /> gems</p>
                      </div>
                      {levelIdx < CPU_COUNT - 1 ? (
                        <Button
                          variant="primary"
                          className="min-h-10"
                          onClick={(e) => {
                            blurOnClick(e);
                            setLevelIdx((i) => i + 1);
                          }}
                        >
                          Next level (Enter) <ArrowRight />
                        </Button>
                      ) : (
                        <p>That was the last level. Pick any other one from the library below.</p>
                      )}
                    </div>
                  </StatusCard>
                )}
              </div>
              {won ? null : wrongMsg ? (
                <StatusCard role="alert" tone="bad" icon={<CircleX />}>
                  <p>{wrongMsg}</p>
                  {canInspect && faultShown && (
                    <p className="mt-1">Step {fault.failedStep + 1}: you pressed {fault.pressedDir}, but this line expected {fault.expectedDir}.</p>
                  )}
                  {canInspect && !faultLit && (
                    <Button
                      size="sm"
                      className="mt-2 max-sm:min-h-10"
                      icon={<SearchCode />}
                      onClick={(e) => {
                        blurOnClick(e);
                        highlightFault();
                      }}
                    >
                      Highlight fault line
                    </Button>
                  )}
                </StatusCard>
              ) : (
                <p className="ui-body max-sm:text-center">
                  {guidedMode ? <>Loops and variables now: <span className="ui-num text-ink">{trace[stepIdx]?.memory || 'none'}</span></> : <>Move with the arrow keys or <kbd className="ui-kbd">W</kbd> <kbd className="ui-kbd">A</kbd> <kbd className="ui-kbd">S</kbd> <kbd className="ui-kbd">D</kbd>. A wrong move sends you back to the start.</>}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      <CpuLibrary levelIdx={levelIdx} done={safeDone} select={selectLevel} />
    </main>
  );
}

function RunStat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-[13px] text-ink-3">{label}</dt>
      <dd className="ui-num text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}

function RaceClock({ start, end }: { start: number; end: number }) {
  const [now, setNow] = useState(start);
  useEffect(() => {
    if (end) return;
    const timer = setInterval(() => setNow(performance.now()), 32);
    return () => clearInterval(timer);
  }, [start, end]);
  return <>{((end || Math.max(0, now - start)) / 1000).toFixed(3)} s</>;
}
