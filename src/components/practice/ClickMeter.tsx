'use client';

import React,{useEffect,useRef,useState} from 'react';
import {MousePointerClick, RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/Button';
import {SegmentedTabs} from '@/components/ui/SegmentedTabs';
import {clickReward,clickRhythm} from '@/lib/aim';
import {playKeyClick,playLessonComplete} from '@/lib/audio';
import {useGameStore} from '@/store/useGameStore';
import {StatStrip} from './StatStrip';

type Score = {seconds:number; clicks:number; when:number};
const key = 'keycraft.cps.v1';
const rate = (r:Score)=>r.clicks/r.seconds;

/** Clicks closer together than this keep the combo alive. */
const COMBO_GAP_MS = 260;
const FULL_GLOW = 40;
const DURATIONS = [1,5,10,15,30];

export function ClickMeter(){
  const sound=useGameStore(s=>s.soundEnabled);
  const profile=useGameStore(s=>s.switchProfile);
  const recordPractice=useGameStore(s=>s.recordPractice);
  const times=useRef<number[]>([]);
  const [combo,setCombo]=useState(0);
  const [reward,setReward]=useState<{xp:number;gems:number}|null>(null);
  const [seconds,setSeconds]=useState(5);
  const [phase,setPhase]=useState<'ready'|'running'|'done'>('ready');
  const [elapsed,setElapsed]=useState(0);
  const [history,setHistory]=useState<Score[]>([]);
  const [saved,setSaved]=useState(true);
  const start=useRef<number|null>(null);
  const bins=useRef<number[]>([]);
  const [count,setCount]=useState(0);
  useEffect(()=>{
    try {
      const scores=JSON.parse(localStorage.getItem(key)??'[]');
      if(Array.isArray(scores)) setHistory(scores.filter(s=>s && Number.isFinite(s.clicks) && Number.isFinite(s.when) && s.seconds>0));
    } catch {setSaved(false)}
  },[]);
  useEffect(()=>{
    if(phase!=='running') return;
    const timer=window.setInterval(()=>{
      if(start.current===null) return;
      const t=(performance.now()-start.current)/1000;
      setElapsed(Math.min(t,seconds));
      if(t<seconds) return;
      start.current=null;
      setPhase('done');
      const score={seconds,clicks:bins.current.reduce((a,b)=>a+b,0),when:Date.now()};
      const earned=clickReward(score.clicks,seconds);
      recordPractice(earned.xp,earned.gems,{key:'cps-'+seconds,value:rate(score)});
      setReward(earned);
      setCombo(0);
      playLessonComplete(sound);
      const next=[score,...history].slice(0,200);
      setHistory(next);
      try {localStorage.setItem(key,JSON.stringify(next))} catch {setSaved(false)}
    },25);
    return ()=>clearInterval(timer);
  },[phase,seconds,history,recordPractice,sound]);

  function reset(duration:number){
    start.current=null;
    bins.current=[];
    times.current=[];
    setCombo(0);
    setReward(null);
    setCount(0);
    setElapsed(0);
    setSeconds(duration);
    setPhase('ready');
  }
  function hit(){
    if(phase==='done') return;
    const now=performance.now();
    if(start.current===null){
      start.current=now;
      bins.current=Array(seconds).fill(0);
      setPhase('running');
    }
    const index=Math.floor((now-start.current)/1000);
    if(index>=seconds) return;
    bins.current[index]++;
    const gap=now-(times.current.at(-1)??-Infinity);
    times.current.push(now);
    setCombo(c=>gap<=COMBO_GAP_MS?c+1:1);
    playKeyClick(sound,false,profile);
    setCount(n=>n+1);
  }
  const runs=history.filter(r=>r.seconds===seconds);
  const best=runs.reduce((b,r)=>Math.max(b,rate(r)),0);
  const peak=Math.max(1,...bins.current);
  const rhythm=clickRhythm(times.current);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          kind="filter"
          label="Round length"
          items={DURATIONS.map(n=>({id:String(n),label:n+'s',disabled:phase==='running'}))}
          value={String(seconds)}
          onChange={id=>reset(Number(id))}
        />
        {/* Away from the pad, where the last fast clicks still land. */}
        <Button variant={phase==='done'?'primary':'ghost'} className="max-sm:min-h-10" icon={<RotateCcw aria-hidden="true"/>} disabled={phase==='ready'} onClick={()=>reset(seconds)}>
          {phase==='done'?'Try again':'Reset'}
        </Button>
      </div>
      <StatStrip stats={[
        {label:'Time left',value:(seconds-elapsed).toFixed(2),unit:'s'},
        {label:'Clicks',value:count},
        {label:'Average CPS',value:(count/Math.max(phase==='done'?seconds:elapsed,1)).toFixed(2)},
        {label:'Rhythm',value:rhythm?rhythm.steadiness+'%':'–',unit:rhythm?'even':undefined},
        {label:'Personal best',value:best.toFixed(2)},
      ]}/>
      {phase==='done'?
        <div className="cps-pad" role="status">
          <span className="ui-eyebrow">{seconds}s round finished</span>
          <strong className="ui-num text-5xl font-bold">{(count/seconds).toFixed(2)}<span className="ml-2 text-xl text-ink-2">CPS</span></strong>
          <span className="ui-body tabular-nums">{count} clicks{reward?.xp?`, +${reward.xp} XP${reward.gems?`, +${reward.gems} ${reward.gems===1?'gem':'gems'}`:''}`:''}</span>
        </div>:
        <button type="button" className="cps-pad" style={{'--combo':Math.min(1,combo/FULL_GLOW)} as React.CSSProperties}
          onPointerDown={e=>{if(e.isPrimary && e.button===0) hit()}}
          onClick={e=>{if(e.detail===0) hit()}}
          onKeyDown={e=>{if(e.repeat)e.preventDefault()}}>
          <MousePointerClick className="size-10 text-accent" aria-hidden="true"/>
          <span className="ui-display" aria-live="polite">{phase==='ready'?'Click to begin':'Keep clicking'}</span>
          <span className="ui-body tabular-nums h-6">{phase==='ready'?`${seconds} seconds from your first click`:combo>4?combo+' in a row':''}</span>
          <span className="absolute bottom-0 left-0 h-1 bg-accent" style={{width:100*elapsed/seconds+'%'}}/>
        </button>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="ui-card p-5">
          <h2 className="ui-title">Clicks by second</h2>
          {count===0&&<p className="ui-body mt-2">Each second of a round gets a bar.</p>}
          <div className="mt-4 flex h-32 items-end gap-px border-b border-line sm:gap-1">
            {Array.from({length:seconds},(_,i)=><div key={i} className="flex h-full min-w-0 flex-1 items-end justify-center">
              <div className="relative w-full max-w-20 rounded-t-[4px] bg-accent" style={{height:(bins.current[i]??0)/peak*80+'%'}}>
                <span className={`ui-num absolute -top-5 left-1/2 -translate-x-1/2 text-xs text-ink-2 ${seconds>15?'hidden xl:block':''}`}>{bins.current[i]}</span>
              </div></div>)}
          </div>
          <div className="ui-micro mt-2 flex justify-between"><span>1s</span>{seconds>1&&<span>{seconds}s</span>}</div>
        </section>
        <section className="ui-card p-5">
          <h2 className="ui-title">Recent {seconds}s runs</h2>
          {!saved&&<p className="ui-body mt-2">Local history is unavailable.</p>}
          {!runs.length&&<p className="ui-body mt-2">Finish a round to record your first score.</p>}
          <ul className="mt-2 divide-y divide-line-subtle">
            {runs.slice(0,5).map(r=><li key={r.when} className="ui-num grid grid-cols-3 py-2 text-[13px] text-ink-2">
              <span>{new Date(r.when).toLocaleTimeString()}</span><span className="text-right">{r.clicks} clicks</span><b className="text-right text-ink">{rate(r).toFixed(2)} CPS</b></li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
