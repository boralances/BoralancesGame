'use client';

import React,{useEffect,useRef,useState} from 'react';
import {MousePointerClick, RotateCcw, Activity} from 'lucide-react';
import {clickReward,clickRhythm} from '@/lib/aim';
import {playKeyClick,playLessonComplete} from '@/lib/audio';
import {useGameStore} from '@/store/useGameStore';

type Score = {seconds:number; clicks:number; when:number};
const key = 'keycraft.cps.v1';
const rate = (r:Score)=>r.clicks/r.seconds;

/** Clicks closer together than this keep the combo alive. */
const COMBO_GAP_MS = 260;
const FULL_GLOW = 40;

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
  return <div className="space-y-6">
    <div>
      <div className="flex gap-1">{[1,5,10,15,30].map(n=><button className="studio-tool" key={n} aria-pressed={seconds===n} disabled={phase==='running'} onClick={()=>reset(n)}>{n}s</button>)}</div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
      {[['Time left',(seconds-elapsed).toFixed(2)+'s'],['Clicks',count],['Average CPS',(count/Math.max(phase==='done'?seconds:elapsed,1)).toFixed(2)],['Rhythm',rhythm?rhythm.steadiness+'% even':'–'],['Personal best',best.toFixed(2)]].map(([label,value])=>
        <div key={label} className="duo-card p-4"><div className="text-xs text-slate-300">{label}</div><div className="text-xl sm:text-2xl font-bold tabular-nums mt-1">{value}</div></div>)}
    </div>
    <button className="cps-pad" style={{'--combo':Math.min(1,combo/FULL_GLOW)} as React.CSSProperties} disabled={phase==='done'}
      onPointerDown={e=>{if(e.isPrimary && e.button===0) hit()}}
      onClick={e=>{if(e.detail===0) hit()}}
      onKeyDown={e=>{if(e.repeat)e.preventDefault()}}>
      <MousePointerClick size={42}/>
      <span className="text-2xl font-extrabold" aria-live="polite">{phase==='ready'?'Click to begin':phase==='running'?'Keep clicking':(count/seconds).toFixed(2)+' CPS'}</span>
      <span className="text-sm h-5">{phase==='running'&&combo>4?combo+' in a row':phase==='done'&&reward?.xp?`+${reward.xp} XP${reward.gems?`, +${reward.gems} gems`:''}`:''}</span>
      <span className="absolute bottom-0 left-0 h-1 bg-cyan-300" style={{width:100*elapsed/seconds+'%'}}/>
    </button>
    <div className="flex justify-between items-center">
      <h2 className="flex items-center gap-2 font-bold"><Activity className="text-cyan-300" size={18}/> Clicks by second</h2>
      <button className="studio-tool flex items-center gap-2" onClick={()=>reset(seconds)}><RotateCcw size={14}/>{phase==='done'?'Try again':'Reset'}</button>
    </div>
    <div className="flex items-end gap-1 h-28 border-b border-white/20">
      {Array.from({length:seconds},(_,i)=><div key={i} className="flex-1 flex justify-center h-full items-end">
        <div className="w-full max-w-20 rounded-t bg-gradient-to-t from-sky-600 to-cyan-300 relative" style={{height:(bins.current[i]??0)/peak*80+'%'}}>
          <span className="absolute -top-5 w-full text-center tabular-nums text-xs">{bins.current[i]??0}</span>
        </div></div>)}
    </div>
    <h2 className="font-bold">Recent {seconds}s runs</h2>
    {!saved&&<p>Local history is unavailable.</p>}
    {!runs.length&&<p className="text-sm text-slate-400">Finish a round to record your first score.</p>}
    {runs.slice(0,5).map(r=><div key={r.when} className="flex justify-between border-b border-white/10 pb-3 text-sm">
      <span>{new Date(r.when).toLocaleTimeString()}</span><span>{r.clicks} clicks</span><b className="text-cyan-300">{rate(r).toFixed(2)} CPS</b></div>)}
  </div>
}
