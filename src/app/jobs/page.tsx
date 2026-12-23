'use client';
import {StepCoach} from '@/components/lesson/StepCoach';
import {lessonCues} from '@/data/lessons/coachSteps';
import Link from 'next/link';
import {useState,useCallback,useMemo} from 'react';
import {StudioIcon} from '@/components/icons/StudioIcons';
import {SandboxHost} from '@/components/lesson/SandboxHost';
import {useGameStore,useHydrated} from '@/store/useGameStore';
import {board,tiers,career} from '@/data/jobs';
import {modelChecks} from '@/data/lessons/workshops';
import type {BlueprintGraphState} from '@/engines/blueprints/types';
import type {BlenderSceneState} from '@/engines/blender/types';
import type {CodingEditorState} from '@/engines/coding/types';

const tracks=['3D design','Gameplay','Engineering'];
export default function Jobs(){
 const hydrated=useHydrated(),completed=useGameStore(s=>s.completedJobs);
 const done=hydrated?completed:[];
 const [filter,setFilter]=useState(0),[index,select]=useState(-1);
 const [query,search]=useState(''),[difficulty,choose]=useState(''),[page,go]=useState(0);
 const rows=useMemo(()=>board.filter(c=>c.group===filter&&(!difficulty||tiers[c.tier]===difficulty)&&(!query.trim()||(/^\d+$/.test(query.trim())?c.number===+query:(c.title+' '+c.language+' '+c.client).toLowerCase().includes(query.trim().toLowerCase())))),[filter,query,difficulty]);
 const job=useMemo(()=>board[index]?.open(),[index]),level=(board[index]?.tier??0)+1;
 const [qa,setQA]=useState<[string,boolean][]>([]);
 const [ms,setMs]=useState('');
 const graph=useCallback((s:BlueprintGraphState)=>setQA(s.testResults?.map(r=>[r.detail,r.passed])??[]),[]);
 const scene=useCallback((s:BlenderSceneState)=>{if(job.track==='blender')setQA(modelChecks(s,job.initialScene!.guide!))},[job]);
 const code=useCallback((s:CodingEditorState)=>{
 if(job.track!=='coding')return;
 const start=performance.now();
 setQA(job.initialFile.test!(s.code).map(r=>[r.label+' → '+(Number.isNaN(r.value)?'Check syntax':r.value)+' / expected '+r.expected,r.expected===r.value]));
 setMs((performance.now()-start).toFixed(2)+' ms');
 },[job]);
 const passed=qa.length>0&&qa.every(([,ok])=>ok);
 if(job)return <main className="min-h-dvh lg:h-dvh flex flex-col lg:flex-row bg-[#080f1e]">
 <aside className="lg:w-80 p-5 space-y-4 lg:overflow-auto border-r border-slate-700">
 <button className="studio-tool" onClick={()=>select(-1)}>← Contracts</button>
 <p className="text-xs text-cyan-300 font-mono">{board[index].client} / {tiers[level-1]}</p>
 <h1 className="font-bold text-2xl">{job.title}</h1><StepCoach challenge={job} key={job.id} compact track={job.track} steps={lessonCues(job)} brief={job.instruction}/>
 <div className="text-xs text-slate-300">{job.hint}</div>
 <h2 className="font-bold">Client QA · {ms}</h2>
 <div aria-live="polite" className="space-y-2 text-sm">{qa.length?qa.map(([label,ok],i)=><p className={ok?'text-emerald-300':'text-rose-200'} key={i}>{ok?'✓':'×'} {label}</p>):job.track==='blueprints'?'Compile & Play to test the ticket.':'Edit the project to run checks.'}</div>
 <button className="rounded-xl bg-cyan-300 text-slate-950 font-bold p-3 disabled:opacity-60" disabled={!passed||done.includes(job.id)} onClick={()=>useGameStore.getState().claimJob(job.id,level)}>{done.includes(job.id)?'Paid':'Deliver · '+125*level+' XP + '+25*level+' gems'}</button>
 </aside>
 <div className="min-w-0 lg:flex-1 h-[85dvh] lg:h-full"><SandboxHost key={job.id} track={job.track}
 blenderInitial={job.track==='blender'?job.initialScene:undefined} onBlenderState={scene}
 blueprintInitialNodes={job.track==='blueprints'?job.initialNodes:undefined}
 blueprintInitialEdges={job.track==='blueprints'?job.initialEdges:undefined}
 blueprintTestSpecs={job.track==='blueprints'?job.testSpecs:undefined} onBlueprintState={graph}
 codingInitialFile={job.track==='coding'?job.initialFile:undefined} onCodingState={code}/></div></main>;
 return <main className="max-w-6xl mx-auto px-5 py-10 space-y-7">
 <Link href="/" className="text-sky-200">← Studio</Link><Link className="ml-6 text-cyan-200" href="/portfolio">My portfolio ↗</Link>
 <header className="rounded-3xl border border-sky-400/25 bg-gradient-to-br from-sky-950 to-slate-950 p-8 mt-6">
 <div className="text-cyan-200 uppercase tracking-widest text-xs font-bold">Career / {career(done.length)}</div>
 <h1 className="text-4xl font-black my-4"><StudioIcon name="job"/> Studio jobs</h1>
 <p>{done.length} / {board.length} delivered · {done.length*10} client reputation</p>
 <progress aria-label="Contracts delivered" className="mt-4 w-full accent-cyan-400 h-2" max={board.length} value={done.length}/></header>
 <nav className="flex flex-wrap gap-2">{tracks.map((t,i)=><button aria-pressed={i===filter} className="rounded-xl border border-slate-600 px-4 py-2 aria-pressed:bg-cyan-300 aria-pressed:text-black font-bold" key={t} onClick={()=>{setFilter(i);go(0);search("")}}>{t}</button>)}</nav>
 <div className="catalog-bar"><input placeholder="Search title, language, client or number" aria-label="Search jobs" value={query} onChange={e=>{search(e.target.value);go(0)}}/><select aria-label="Difficulty" value={difficulty} onChange={e=>{choose(e.target.value);go(0)}}><option value="">All difficulties</option>{tiers.map(t=><option key={t}>{t}</option>)}</select>
 <span>{rows.length} jobs</span><button disabled={!page} onClick={()=>go(page-1)}>Previous</button>{page+1} / {Math.max(1,Math.ceil(rows.length/12))}<button disabled={(page+1)*12>=rows.length} onClick={()=>go(page+1)}>Next</button></div>
 <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{rows.slice(page*12,page*12+12).map(row=>{const i=row.i,c=row.open();return <button key={c.id} onClick={()=>{setQA([]);setMs('');select(i)}} className="studio-panel text-left flex flex-col items-start gap-3 p-5 bg-slate-900 hover:border-sky-400">
 <span className="text-xs uppercase tracking-wider text-sky-200">{row.number} · {row.client} / {tiers[row.tier]}</span>
 <strong className="text-lg">{c.title}</strong>
 <span className="text-sm text-slate-300 line-clamp-3">{c.track==='coding'?c.initialFile.language+' · ':''}{c.instruction}</span>
 <span className="mt-auto text-sm font-semibold text-amber-200">{done.includes(c.id)?'✓ Delivered':<><StudioIcon name="bolt"/> {125*(row.tier+1)} XP　<StudioIcon name="gem"/> {25*(row.tier+1)}　↗</>}</span></button>})}</section></main>
}