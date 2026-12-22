import CourseStage from './CourseStage';
import React,{useEffect,useState} from 'react';
import {playCourse} from './runner';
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
 const ended=level.won||!['Reach the flag','Collect all crystals'].includes(level.detail)||(level.position>=map.length-1&&!bindings.ArrowLeft);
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
    <div className="flex gap-1">{[...map].map((t,i)=><button className="studio-tool flex-1 min-w-0" key={i} disabled={t==='S'||t==='F'}
      onClick={()=>setMap(map.slice(0,i)+(t==='.'?'*':t==='*'?'~':advanced&&t==='~'?'#':ice&&t==='#'?'>':'.')+map.slice(i+1))}>{t==='.'?'Floor':t==='*'?'Gem':t==='~'?'Gap':t==='#'?'Wall':t==='>'?'Slide':t}</button>)}</div>
    {advanced&&<div className="flex gap-1">{[...map].map((t,i)=><button className="flex-1 text-xs text-teal-300" key={i} disabled={!['*','#'].includes(t)} onClick={()=>setLanes(lanes.map((l,j)=>i===j?1-l:l))}>{['*','#'].includes(t)?lanes[i]?'B':'A':'·'}</button>)}</div>}
    <button disabled={!ready} className="studio-tool disabled:opacity-50" onClick={()=>edit(false)}>Start playtest</button>
  </div>:<>
  <div className="flex flex-wrap gap-2">
   <button className="studio-tool" onClick={()=>{setLog([]);edit(true)}}>Edit tiles</button>
   {Object.entries({ArrowRight:'Right · Step',Space:'Space · Leap',KeyE:'E · Collect',...(bindings.KeyD?{KeyD:'D · Dash'}:{}),...(bindings.ArrowLeft?{ArrowLeft:'Left · Back'}:{}),...(advanced?{KeyQ:'Q · Lane '+(level.lane?'B':'A')}: {})}).map(([key,label])=><button key={key} className="studio-tool" disabled={ended} onClick={()=>action(key)}>{label}</button>)}
   <button className="studio-tool" disabled={!log.length} onClick={()=>setLog(old=>old.slice(0,-1))}>Z · Undo</button>
   <button className="studio-tool" onClick={()=>setLog([])}>R · Restart</button>
   {level.won&&<button className="studio-tool" onClick={()=>win(log)}>Finish project</button>}
  </div>
  <p className="text-sm text-slate-200">{log.length} actions · Crystals remaining · {level.gems.size} · {log.at(-1)?.message??'Ready'}</p></>}
 </section></div>
}