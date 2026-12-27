import {useReport} from "@/components/lesson/liveFeed";
import {tip} from "@/data/lessons/liveCoach";
import {ArrowLeft,Play} from 'lucide-react';
import {Button} from '@/components/ui/Button';
import {Meter} from '@/components/ui/Progress';
import {StatusCard} from '@/components/ui/Status';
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
  if(level.won)return tip(i,'Every crystal collected. Finish your project.','finish');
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
 return <div role="dialog" aria-label="Play your game" className="absolute inset-0 z-50 overflow-y-auto bg-canvas">
 <section className="mx-auto w-full min-w-0 max-w-3xl space-y-4 p-4 sm:p-6">
  <header className="flex items-center justify-between gap-3">
   <h2 className="ui-title-lg">{editing?'Course designer':'Playtest · '+level.detail}</h2>
   <Button size="sm" variant="ghost" icon={<ArrowLeft aria-hidden/>} onClick={close}>Edit graph</Button>
  </header>
  <CourseStage map={map} lanes={advanced?lanes:map.split('').map(()=>0)} advanced={advanced} index={level.position} lane={level.lane} jump={['runner_jump','runner_dash'].includes(log.at(-1)?.message??'')} gems={level.gems} won={level.won} variant={ice&&dash?5:ice?4:dash?3:advanced?(brief.length===8?3:brief.length===9?4:5):(brief.length-7)/2}/>
  {editing?<div className="space-y-4">
    <div className="space-y-1">
     <p className="max-w-[68ch] text-ink-2">Choose each tile to cycle between ground, crystal and gap. Place {need('*')} crystals and {need('~')} gaps. {dash?'Place both gaps together. Dash across with D.':'Keep gaps apart.'} {ice&&'Place one slide pad. Landing on it moves you one tile forward.'} {advanced&&<>Place {need('#')} walls. Set lanes below. Q changes lanes before a wall or pickup.</>}</p>
     <p className="text-[13px] text-ink-3">{dash?'Required dash:':'Optional graph upgrades:'} Input Dash → Dash three tiles (D) · Input Back → Step backward (Left)</p>
    </div>
    <div className="space-y-1.5">
     <div className="grid auto-cols-fr grid-flow-col gap-1 sm:gap-1.5">{[...map].map((t,i)=><button type="button" data-guide={"tile-"+i} data-tile={t} key={i} disabled={t==='S'||t==='F'} className="course-pick"
      onClick={()=>setMap(map.slice(0,i)+(t==='.'?'*':t==='*'?'~':advanced&&t==='~'?'#':ice&&t==='#'?'>':'.')+map.slice(i+1))}>{t==='.'?'Floor':t==='*'?'Gem':t==='~'?'Gap':t==='#'?'Wall':t==='>'?'Slide':t}</button>)}</div>
     {advanced&&<div className="grid auto-cols-fr grid-flow-col gap-1 sm:gap-1.5">{[...map].map((t,i)=><button type="button" className="ui-num min-h-8 rounded-lg text-xs font-semibold text-accent-text enabled:hover:bg-surface-2 disabled:text-ink-3" key={i} disabled={!['*','#'].includes(t)} aria-label={['*','#'].includes(t)?'Lane of tile '+(i+1)+': '+(lanes[i]?'B':'A'):'Tile '+(i+1)+' has no lane'} onClick={()=>setLanes(lanes.map((l,j)=>i===j?1-l:l))}>{['*','#'].includes(t)?lanes[i]?'B':'A':'·'}</button>)}</div>}
    </div>
    {ready && <StatusCard role="status" tone={par?'ok':'warn'}>{par?'Playable. Best possible run: '+par.length+' actions.':'No route with these controls. Move a barrier or gem, or rewire the controls.'}</StatusCard>}
    <div className="flex flex-wrap gap-2">
     <Button variant="primary" className="min-h-10" icon={<Play aria-hidden/>} data-guide="start" disabled={!ready||!par} onClick={()=>edit(false)}>Start playtest</Button>
     <Button className="min-h-10" onClick={()=>{setMap(brief);setLanes(Array.from(brief,t=>t==='#'?1:0))}}>Load example layout</Button>
    </div>
  </div>:<>
  <div className="flex flex-wrap gap-1.5">
   {Object.entries({ArrowRight:['Right','Step'],Space:['Space','Leap'],KeyE:['E','Collect'],...(bindings.KeyD?{KeyD:['D','Dash']}:{}),...(bindings.ArrowLeft?{ArrowLeft:['Left','Back']}:{}),...(advanced?{KeyQ:['Q','Lane '+(level.lane?'B':'A')]}: {})}).map(([key,[cap,label]])=><Button data-guide={key} key={key} className="min-h-10" disabled={ended} onClick={()=>action(key)}><kbd className="ui-kbd">{cap}</kbd> {label}</Button>)}
   <Button variant="ghost" className="min-h-10" data-guide="back" disabled={!log.length} onClick={()=>setLog(old=>old.slice(0,-1))}><kbd className="ui-kbd">Z</kbd> Undo</Button>
   <Button variant="ghost" className="min-h-10" onClick={()=>setLog([])}><kbd className="ui-kbd">R</kbd> Restart</Button>
   <Button variant="ghost" className="min-h-10" onClick={()=>{setLog([]);edit(true)}}>Edit tiles</Button>
   {level.won&&<Button variant="primary" className="min-h-10" data-guide="finish" onClick={()=>win(log)}>Finish project</Button>}
  </div>
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
    <Meter label="Course progress" className="w-40" max={map.length-1} value={Math.min(level.position,map.length-1)}/>
    <strong className="tabular-nums text-ink">{level.won && log.length===par?.length?'Perfect route':'Target: '+par?.length+' actions'}</strong>
    {!level.won&&<Button size="sm" variant="ghost" aria-pressed={hint} onClick={()=>showHint(!hint)}>{hint?'Hide route hint':'Route hint'}</Button>}
    {hint&&!level.won&&<span role="status" className="text-ink-2 tabular-nums">{route?.length?'Next: '+route[0].replace('Key','')+', '+route.length+' remaining':'Undo a move to get back on track.'}</span>}
  </div>
  <p className="text-[13px] text-ink-3 tabular-nums">{log.length} actions · {level.gems.size} crystals remaining · {log.at(-1)?.message??'Ready'}</p></>}
 </section></div>
}
