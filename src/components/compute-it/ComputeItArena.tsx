'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Cpu,
  Gem,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  COMPUTE_IT_LEVELS,CPU_COUNT,getCPU,cpuTiers,cpuMeta,
  traceComputeProgram,
  type ComputeDir,
  type TileColor,
} from '@/data/computeItLevels';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const TILE_STYLES: Record<TileColor, string> = {
  slate: 'bg-slate-800/80 border-white/10',
  pink: 'bg-pink-500/35 border-pink-400/70 shadow-[inset_0_0_16px_rgba(236,72,153,0.35)]',
  cyan: 'bg-cyan-500/35 border-cyan-400/70 shadow-[inset_0_0_16px_rgba(34,211,238,0.35)]',
  gold: 'bg-amber-400/35 border-amber-300/75 shadow-[inset_0_0_16px_rgba(251,191,36,0.35)]',
};

const SWATCH_STYLES: Record<Exclude<TileColor, 'slate'>, string> = {
  pink: 'bg-pink-400 border-pink-200',
  cyan: 'bg-cyan-400 border-cyan-200',
  gold: 'bg-amber-400 border-amber-200',
};

function renderCodeText(text: string) {
  const match = text.match(/^(else if not |else if |if not |if |while not |while )(pink|cyan|gold)(:)$/);
  if (!match) return <span>{text}</span>;
  const [, prefix, color, suffix] = match;
  const swatch = SWATCH_STYLES[color as Exclude<TileColor, 'slate'>];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{prefix.trimEnd()}</span>
      <span
        className={`inline-block w-3.5 h-3.5 rounded-[4px] border ${swatch} shrink-0`}
        title={color}
      />
      <span>
        {color}
        {suffix}
      </span>
    </span>
  );
}

export function ComputeItArena() {
  const hydrated = useHydrated();
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const computeItCompleted = useGameStore((s) => s.computeItCompleted);
  const recordComputeItWin = useGameStore((s) => s.recordComputeItWin);

  const safeSound = hydrated ? soundEnabled : true;
  const safeDone = hydrated ? computeItCompleted ?? [] : [];

  const [levelIdx, setLevelIdx] = useState(0);
  const level=useMemo(()=>getCPU(levelIdx+1),[levelIdx]);
  const trace = useMemo(() => traceComputeProgram(level), [level]);

  const [stepIdx, setStepIdx] = useState(0);
  const [pos, setPos] = useState(level.start);
  const [trail, setTrail] = useState<string[]>([`${level.start.x},${level.start.y}`]);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [errorFlash, setErrorFlash] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [won, setWon] = useState<{ earnedXp: number; earnedGems: number } | null>(null);

  const resetLevel = useCallback(() => {
    setStepIdx(0);
    setPos(level.start);
    setTrail([`${level.start.x},${level.start.y}`]);
    setWrongMsg(null);
    setWon(null);
  }, [level.start]);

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
        setWrongMsg('Wrong move! CPU reset to start — trace the code carefully.');
        setErrorFlash(true);
        setTimeout(() => setErrorFlash(false), 350);
        setStepIdx(0);
        setPos(level.start);
        setTrail([`${level.start.x},${level.start.y}`]);
      }
    },
    [race,won, trace, stepIdx, safeSound, recordComputeItWin, level.id, level.start]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (won && e.key === 'Enter') {
        e.preventDefault();
        if (levelIdx < COMPUTE_IT_LEVELS.length - 1) setLevelIdx((i) => i + 1);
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

  const activeLineId = trace[stepIdx]?.lineId ?? -1;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2 rounded-xl bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
              <Cpu className="w-6 h-6 text-violet-400" />
              Compute It! — You Are The CPU
            </h1>
            <p className="text-xs text-slate-300">
              Trace the code and press <strong>Arrow Keys</strong> (or <strong>WASD</strong>) to execute each line!
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-3 py-1.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 font-bold">
            {safeDone.length} / {COMPUTE_IT_LEVELS.length} Cleared
          </span>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              if(!race)setGuidedMode((v) => !v);
            }}
            className={`studio-tool ${guidedMode ? 'border-amber-400/60 text-amber-200' : ''}`}
            title="Toggle between Authentic Toxicode mode and Guided line pointer"
          >
            {guidedMode ? 'Step debugger' : 'Authentic'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              resetLevel();
            }}
            className="studio-tool flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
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

            <div className="max-h-[40vh] overflow-auto rounded-xl bg-[#080d1a] border border-white/10 p-4 font-mono text-sm space-y-1">
              {level.codeLines.map((line, idx) => {
                const isActive = guidedMode && !won && line.lineId === activeLineId;
                return (
                  <div
                    key={`${line.lineId}-${idx}`} ref={isActive?el=>{if(el?.parentElement){const parent=el.parentElement;parent.scrollTop+=el.getBoundingClientRect().top-parent.getBoundingClientRect().top-parent.clientHeight/2}}:undefined}
                    style={{ paddingLeft: `${line.indent * 18 + 10}px` }}
                    className={`py-1.5 pr-3 rounded-lg transition flex items-center justify-between ${
                      isActive
                        ? 'bg-amber-400/20 border-l-4 border-amber-400 text-amber-100 font-bold'
                        : 'text-slate-300'
                    }`}
                  >
                    {renderCodeText(line.text)}
                    {isActive && <span className="text-[10px] text-amber-300">◀ EXEC</span>}
                  </div>
                );
              })}
            </div>

            {wrongMsg && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-200">
                {wrongMsg}
              </div>
            )}

            {won && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-emerald-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Program Executed!
                  </span>
                  <span className="text-xs font-mono text-amber-200 flex items-center gap-2">
                    <span className="flex items-center gap-0.5"><Zap className="w-3.5 h-3.5" />+{won.earnedXp} XP</span>
                    <span className="flex items-center gap-0.5"><Gem className="w-3.5 h-3.5 text-sky-300" />+{won.earnedGems}</span>
                  </span>
                </div>
                {levelIdx < COMPUTE_IT_LEVELS.length - 1 && (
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
          className={`lg:col-span-7 duo-card p-6 flex flex-col items-center justify-center gap-4 transition ${
            errorFlash ? 'cpu-fault ring-2 ring-rose-500 border-rose-400/80' : ''
          }`}
        >
          <div
            className="relative grid gap-2 w-full max-w-md aspect-square"
            style={{ gridTemplateColumns: `repeat(${level.gridSize}, minmax(0, 1fr))` }}
          >
            <div className="absolute z-10 rounded-full bg-white shadow-[0_0_22px_white] border-4 border-violet-300 pointer-events-none" style={{width:55/level.gridSize+'%',aspectRatio:'1',transition:'left .14s,top .14s',left:'calc('+((pos.x+.5)*100/level.gridSize)+'% + '+((pos.x+.5)*8/level.gridSize-4)+'px)',top:'calc('+((pos.y+.5)*100/level.gridSize)+'% + '+((pos.y+.5)*8/level.gridSize-4)+'px)',transform:'translate(-50%,-50%)'}}/>
            {level.colors.map((row, y) =>
              row.map((col, x) => {
                const isHere = pos.x === x && pos.y === y;
                const visited = trail.includes(`${x},${y}`);
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`relative rounded-2xl border-2 flex items-center justify-center transition ${TILE_STYLES[col]}`}
                  >
                    {visited && !isHere && (
                      <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
                    )}
                    {isHere && <span key={stepIdx} className="cpu-glow"/>}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-slate-300">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-pink-500/60" /> pink</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-cyan-500/60" /> cyan</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-400/60" /> gold</span>
          </div>
        </div>
      </div>

      <CpuLibrary levelIdx={levelIdx} done={safeDone} select={idx=>{setRace(null);resetLevel();setLevelIdx(idx)}}/>
    </div>
  );
}
function CpuLibrary({levelIdx,done,select}:{levelIdx:number;done:number[];select:(idx:number)=>void}){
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
}

function RaceClock({start,end}:{start:number;end:number}){
 const [now,tick]=useState(start);
 useEffect(()=>{if(end)return;const timer=setInterval(()=>tick(performance.now()),32);return ()=>clearInterval(timer)},[start,end]);
 return <strong className="tabular-nums">{end?'Finished · ':''}{((end||Math.max(0,now-start))/1000).toFixed(3)} s</strong>
}
