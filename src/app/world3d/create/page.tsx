'use client';
import {skills,skillInfo} from '@/engines/world3d/skills';
import {useGameStore,useHydrated} from '@/store/useGameStore';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useMemo,useState,useEffect} from 'react';
import {customQuest} from '@/data/customQuest';
import {simulateRun} from '@/engines/world3d/commandCompiler';
import type {WorldAction} from '@/data/world3dLevels';
import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
const View=dynamic(()=>import('@/engines/world3d/World3DViewport').then(m=>m.World3DViewport),{ssr:false});
const brushes:Record<string,string>={'@':'Start','G':'Goal','.':'Floor','W':'Wall','_':'Gap','~':'Water','*':'Gem','S':'Switch','B':'Bridge','A':'Warp in','E':'Warp out',' ':'Void'};
const start=['.......','..WW...','.......','@.*S.BG','.......','....~~.','.......'].join('');
const actions:WorldAction[]=['move','turnLeft','turnRight','jump','collect','safeMove','jumpGap','scan',...skills.map(row=>row[0])];
export default function Builder(){
 const hydrated=useHydrated(),saved=useGameStore(s=>s.savedMaps),[name,setName]=useState('');
 useEffect(()=>{if(!hydrated)return;const key=new URLSearchParams(location.search||location.hash.split('?')[1]).get('map');if(key&&Object.hasOwn(saved,key)){paint(saved[key]);setName(key)}},[hydrated]);
 const [map,paint]=useState(start),[brush,pick]=useState('*'),[code,share]=useState(''),[error,warn]=useState('');
 const [program,write]=useState<WorldAction[]>([]),[frame,seek]=useState(-1);
 const level=useMemo(()=>{try{return customQuest(map)}catch{return null}},[map]);
 const sim=useMemo(()=>level&&simulateRun(level,program),[level,program]);
 const f=sim?.frames[Math.max(0,frame)];
 useEffect(()=>{if(!sim||frame<0||frame>=sim.frames.length-1)return;const id=setTimeout(()=>seek(frame+1),370);return ()=>clearTimeout(id)},[frame,sim]);
 function draw(i:number){
 if(map[i]===brush)return;
 const a=[...map];
 if('@G'.includes(a[i]))return;
 if('@GAE'.includes(brush)&&a.includes(brush))a[a.indexOf(brush)]='.';
 a[i]=brush;paint(a.join(''));seek(-1);warn('');share('');
 }
 return <main className="max-w-7xl mx-auto p-5">
 <Link href="/world3d" className="text-cyan-200">← World Quest</Link>
 <h1 className="text-3xl font-black my-5">Level builder</h1>
 <section className="grid lg:grid-cols-[360px_1fr] gap-5">
 <div className="studio-panel bg-slate-900 p-4 space-y-4">
 <div className="flex flex-wrap gap-1">{Object.entries(brushes).map(([t,label])=><button key={t} className="studio-tool aria-pressed:text-cyan-300" aria-pressed={t===brush} onClick={()=>pick(t)}>{label}</button>)}</div>
 <div className="grid grid-cols-7 gap-1">{[...map].map((t,i)=><button key={i} aria-label={brushes[t]+' '+(i%7+1)+','+(Math.floor(i/7)+1)} onClick={()=>draw(i)} onPointerEnter={e=>{if(e.buttons===1)draw(i)}} className="aspect-square rounded-md font-mono font-bold" style={{background:({'.':'#334155',' ':'#040817','~':'#0369a1','W':'#823455','G':'#047857','_':'#111827'} as Record<string,string>)[t]??'#4338ca'}}>{t==='*'?<StudioIcon name="gem"/>:t==='@'?'→':t}</button>)}</div>
 <p className="text-xs text-slate-300">Paint by dragging. Place Start or Goal again to move it. Activate all switches to raise bridges.</p>
 <input className="w-full bg-black/40 rounded p-2 font-mono" aria-label="Level code" placeholder="Paste a level code" value={code} onFocus={e=>e.target.select()} onChange={e=>share(e.target.value)}/>
 <div className="flex gap-2"><button disabled={!level} className="studio-tool" onClick={()=>{const v='KC1-'+btoa(map);share(v);navigator.clipboard?.writeText(v).catch(()=>warn('Copy the selected code manually.'))}}>Share code</button>
 <button className="studio-tool" onClick={()=>{try{if(!code.startsWith('KC1-')||code.length>100)throw Error();const m=atob(code.slice(4));customQuest(m);paint(m);warn('');seek(-1);write([])}catch{warn('Invalid level code')}}}>Import</button></div>
 <div className="catalog-bar"><input placeholder="Level name" maxLength={48} aria-label="Level name" value={name} onChange={e=>setName(e.target.value)}/><button disabled={!level||!name.trim()} onClick={()=>{useGameStore.getState().saveMap(name.trim(),map);warn('Saved in your portfolio.')}}>{hydrated&&Object.hasOwn(saved,name.trim())?'Update':'Save'}</button></div>
 <Link className="text-sm text-cyan-300" href="/portfolio">View saved levels ↗</Link>
 <p role="status">{error}</p></div>
 <div className="studio-panel bg-slate-900 p-4 space-y-3 min-w-0">
 <div className="h-[45vh] rounded-xl overflow-hidden">{level&&f?<View level={level} heroX={f.x} heroZ={f.z} heroDir={f.dir} jumping={f.jumping} bridgeActive={f.bridgeActive} won={f.status==='win'} collectedSig={f.collectedKeys.join('|')}/>:<p>Place both Warp in and Warp out.</p>}</div>
 <div className="flex flex-wrap gap-2">{actions.map(a=><button key={a} title={skillInfo.get(a)?.[3]} className="studio-tool" onClick={()=>{seek(-1);write([...program,a].slice(0,100))}}>+ {a}</button>)}</div>
 <div className="font-mono text-sm max-h-32 overflow-auto">{program.map((a,i)=><button key={i} title="Remove" className={'p-1 '+(frame===i+1?'bg-cyan-800':'')} onClick={()=>{seek(-1);write(program.filter((_,j)=>j!==i))}}>{i+1}. {a}</button>)}</div>
 <button disabled={!level||!program.length} className="rounded-xl bg-cyan-300 text-black font-bold p-3 mr-3" onClick={()=>seek(0)}>Test play</button>
 <button className="studio-tool" onClick={()=>{write([]);seek(-1)}}>Clear</button>
 <p aria-live="polite"><StudioText text={f?.log??''}/></p></div></section></main>
}