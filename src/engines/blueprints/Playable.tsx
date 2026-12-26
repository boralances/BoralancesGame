import {useReport} from "@/components/lesson/liveFeed";
import {tip} from "@/data/lessons/liveCoach";
import CourseStage from './CourseStage';
import React,{useEffect,useState} from 'react';
import {playCourse,courseRoute} from './runner';
import type {BlueprintLogEntry} from './types';

export default function Playable({map:brief,bindings,close,win}:{map:string;bindings:Record<string,string>;close:()=>void;win:(logs:BlueprintLogEntry[])=>void}){
 const [map,setMap]=useState(()=> 'S'+'.'.repeat(brief.length-2)+'F');
 const [editing,edit]=useState(true);
 const need=(tile:string)=>Array.from(brief).filter(t=>t===tile).length;
 const advanced=brief.includes('#');
 const [lanes,setLanes]=useState(()=>Array.from(map,(_,i)=>i%2));
 const dash=brief.includes('~~'),ice=brief.includes('>');
 const ready=['*','~','#','>'].every(t=>Array.from(map).filter(x=>x===t).length===need(t))&&map.includes('~~')===dash;
 const [log,setLog]=useState<BlueprintLogEntry[]>([]);
 const level=playCourse(map,log,advanced?lanes:[]);
 const [hint,showHint]=useState(false);
 const par=React.useMemo(()=>ready?courseRoute(map,advanced?lanes:[],bindings):null,[map,ready,lanes,advanced,bindings]);
 const route=React.useMemo(()=>hint&&!editing?courseRoute(map,advanced?lanes:[],bindings,log):null,[map,advanced,lanes,bindings,hint,editing,log]);
 const ended=level.won||!['Reach the flag','Collect all crystals'].includes(level.detail)||(level.position>=map.length-1&&!bindings.ArrowLeft);
 useReport('course',(_,steps)=>{
  const i=steps.length-1;
  if(editing){
   if(ready && par)return tip(i-1,'Tile counts match. Start your playtest.','start');
   if(ready&&map===brief)return tip(i-1,'Check which key triggers each move. The current controls cannot finish this layout.','start',true);
   const j=Array.from(brief).findIndex((t,k)=>map[k]!==t);
   const labels:Record<string,string>={'.':'Floor','*':'Gem','~':'Gap','#':'Wall','>':'Slide'};
   return tip(i-1,steps[i-1].body+' One layout uses '+labels[brief[j]]+' at tile '+(j+1)+'.','tile-'+j);
  }
  if(level.won)return tip(i,'Every crystal collected. Finish your project!','finish');
  if(ended||level.position===map.length-1)return tip(i,level.detail+'. Undo your last move.','back',true);
  const j=level.position,dist=map.slice(j+1,j+3)==='~~'?3:map[j+1]==='~'?2:1;
  const goal=j+dist;
  if(level.gems.has(j))return advanced&&lanes[j]!==level.lane?tip(i,'Switch lanes to reach this gem.','KeyQ'):tip(i,'Collect the crystal before moving on.','KeyE');
  if(map[goal]==='#'&&lanes[goal]===level.lane)return tip(i,'Switch lanes before the barrier.','KeyQ');
  return tip(i,dist===3?'Dash across both gaps.':dist===2?'Leap over the gap.':'Step forward one tile.',dist===3?'KeyD':dist===2?'Space':'ArrowRight');
 },[map,editing,log,lanes,par]);
 const action=(key:string)=>{
   if(editing||ended||!bindings[key])return;
   setLog(old=>[...old,{id:String(old.length),type:'exec',timestamp:'',message:bindings[key]}]);
 };
 useEffect(()=>{
   function key(e:KeyboardEvent){
    if(!['Escape','ArrowRight','Space','KeyE','KeyR','KeyQ','KeyD','ArrowLeft','KeyZ'].includes(e.code))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.repeat)return;
    if(e.code==='Escape')close();
    else if(e.code==='KeyZ')setLog(old=>old.slice(0,-1));
    else if(e.code==='KeyR')setLog([]);
    else action(e.code);
   }
   window.addEventListener('keydown',key,true);
   return ()=>window.removeEventListener('keydown',key,true);
 });
 return <div role="dialog" aria-label="Play your game" className="absolute inset-0 overflow-y-auto z-50 grid place-items-center bg-slate-950/95">
 <section className="min-w-0 w-full max-w-3xl p-5 space-y-4">
  <header className="flex justify-between items-center text-teal-200"><strong>{editing?'Course designer':'Playtest · '+level.detail}</strong><button className="studio-tool" onClick={close}>Edit graph</button></header>
  <CourseStage map={map} lanes={advanced?lanes:map.split('').map(()=>0)} advanced={advanced} index={level.position} lane={level.lane} jump={['runner_jump','runner_dash'].includes(log.at(-1)?.message??'')} gems={level.gems} won={level.won} variant={ice&&dash?5:ice?4:dash?3:advanced?(brief.length===8?3:brief.length===9?4:5):(brief.length-7)/2}/>
  {editing&&<p className="text-xs text-cyan-200">{dash?'Required dash ·':'Optional graph upgrades ·'} Input Dash → Dash three tiles (D) · Input Back → Step backward (Left)</p>}
  {editing?<div className="space-y-3">
    <p className="text-sm">Choose each tile to cycle between ground, crystal and gap. Place {need('*')} crystals and {need('~')} gaps. {dash?'Place both gaps together. Dash across with D.':'Keep gaps apart.'} {ice&&'Place one slide pad. Landing on it moves you one tile forward.'} {advanced&&<>Place {need('#')} walls. Set lanes below. Q changes lanes before a wall or pickup.</>}</p>
    <div className="flex gap-1">{[...map].map((t,i)=><button className="studio-tool flex-1 min-w-0" data-guide={"tile-"+i} key={i} disabled={t==='S'||t==='F'}
      onClick={()=>setMap(map.slice(0,i)+(t==='.'?'*':t==='*'?'~':advanced&&t==='~'?'#':ice&&t==='#'?'>':'.')+map.slice(i+1))}>{t==='.'?'Floor':t==='*'?'Gem':t==='~'?'Gap':t==='#'?'Wall':t==='>'?'Slide':t}</button>)}</div>
    {advanced&&<div className="flex gap-1">{[...map].map((t,i)=><button className="flex-1 text-xs text-teal-300" key={i} disabled={!['*','#'].includes(t)} onClick={()=>setLanes(lanes.map((l,j)=>i===j?1-l:l))}>{['*','#'].includes(t)?lanes[i]?'B':'A':'·'}</button>)}</div>}
    {ready && <p role="status" className={par?'text-teal-200':'text-amber-200'}>{par?'Playable / Best possible run: '+par.length+' actions':'No route with these controls. Move a barrier or gem, or rewire the controls.'}</p>}
    <button className="studio-tool mr-2" onClick={()=>{setMap(brief);setLanes(Array.from(brief,t=>t==='#'?1:0))}}>Load example layout</button>
    <button data-guide="start" disabled={!ready||!par} className="studio-tool disabled:opacity-50" onClick={()=>edit(false)}>Start playtest</button>
  </div>:<>
  <div className="flex flex-wrap gap-2">
   <button className="studio-tool" onClick={()=>{setLog([]);edit(true)}}>Edit tiles</button>
   {Object.entries({ArrowRight:'Right · Step',Space:'Space · Leap',KeyE:'E · Collect',...(bindings.KeyD?{KeyD:'D · Dash'}:{}),...(bindings.ArrowLeft?{ArrowLeft:'Left · Back'}:{}),...(advanced?{KeyQ:'Q · Lane '+(level.lane?'B':'A')}: {})}).map(([key,label])=><button data-guide={key} key={key} className="studio-tool" disabled={ended} onClick={()=>action(key)}>{label}</button>)}
   <button className="studio-tool" data-guide="back" disabled={!log.length} onClick={()=>setLog(old=>old.slice(0,-1))}>Z · Undo</button>
   <button className="studio-tool" onClick={()=>setLog([])}>R · Restart</button>
   {level.won&&<button className="studio-tool" data-guide="finish" onClick={()=>win(log)}>Finish project</button>}
  </div>
  <div className="flex flex-wrap items-center gap-3 text-sm text-sky-100">
    <progress aria-label="Course progress" max={map.length-1} value={Math.min(level.position,map.length-1)}/>
    <strong>{level.won && log.length===par?.length?'Perfect route!':'Target: '+par?.length+' actions'}</strong>
    {!level.won&&<button className="studio-tool" aria-pressed={hint} onClick={()=>showHint(!hint)}>{hint?'Hide route hint':'Route hint'}</button>}
    {hint&&!level.won&&<span role="status">{route?.length?'Next: '+route[0].replace('Key','')+' / '+route.length+' remaining':'Undo a move to get back on track.'}</span>}
  </div>
  <p className="text-sm text-slate-200">{log.length} actions · Crystals remaining · {level.gems.size} · {log.at(-1)?.message??'Ready'}</p></>}
 </section></div>
}