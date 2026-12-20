'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useGameStore,useHydrated} from '@/store/useGameStore';
import {byContract,career,tiers} from '@/data/jobs';
import {getLessonById} from '@/data/lessons';
import {StudioIcon} from '@/components/icons/StudioIcons';

const skills=['Coding','3D design','Blueprints','Algorithms','Typing'];
function point(i:number,r:number){
 const angle=(i*72-90)*Math.PI/180;
 return [+(210+r*Math.cos(angle)).toFixed(3),+(170+r*Math.sin(angle)).toFixed(3)];
}
function Radar({scores}:{scores:number[]}){
 const polygon=(r:number)=>skills.map((_,i)=>point(i,r).join(',')).join(' ');
 return <svg viewBox="0 0 420 330" className="w-full max-w-md mx-auto" role="img" aria-label={skills.map((s,i)=>s+' '+scores[i]).join(', ')}>
 <defs><linearGradient id="skill-fill" x2="1" y2="1"><stop stopColor="#5eead4"/><stop offset="1" stopColor="#818cf8"/></linearGradient></defs>
 {[1,2,3,4,5].map(i=><polygon key={i} points={polygon(i*24)} stroke="#405475" fill="none"/>)}
 {skills.map((s,i)=>{const [x,y]=point(i,120),[a,b]=point(i,158);return <g key={s}><line x1={210} y1={170} x2={x} y2={y} stroke="#455676"/><text x={a} y={b} fontSize="14" fontWeight="600" textAnchor="middle" fill="#e2edff">{s}</text></g>})}
 <polygon points={scores.map((v,i)=>point(i,Math.min(120,v*1.2)).join(',')).join(' ')} stroke="#5eead4" strokeWidth="2" fill="url(#skill-fill)" fillOpacity=".38"/>
 {scores.map((v,i)=>{const [x,y]=point(i,Math.min(120,v*1.2));return <circle key={i} cx={x} cy={y} r="4" fill="#99f6e4"/>})}</svg>
}
export default function Portfolio(){
 const hydrated=useHydrated(),s=useGameStore(),[page,go]=useState(0);
 if(!hydrated)return <main className="p-8">Loading portfolio…</main>;
 const jobs=s.completedJobs.flatMap(id=>byContract.get(id)??[]).reverse();
 const lessons=s.completedLessonIds.map(id=>getLessonById(id)?.track);
 const scores=['coding','blender','blueprints'].map(t=>lessons.filter(v=>v===t).length+jobs.filter(j=>j.track===t).length);
 scores.push(s.computeItCompleted.length,Object.values(s.writingPageStars).filter(n=>n>0).length+lessons.filter(t=>t==='writing').length);
 const runs=Object.entries(s.speedRecords).reverse();
 const maps=Object.entries(s.savedMaps);
 const panel='studio-panel bg-[#101a2c] p-5 sm:p-7 space-y-4 min-w-0';
 return <main className="mx-auto max-w-6xl px-5 py-8 space-y-6">
 <nav className="flex gap-5 text-sm text-sky-200"><Link href="/">← Studio</Link><Link href="/jobs">Jobs</Link><Link href="/world3d/create">Level builder</Link></nav>
 <header className="flex flex-wrap gap-5 justify-between items-center">
 <div className="min-w-0"><p className="text-xs tracking-[.18em] text-teal-300 font-bold uppercase">Creator portfolio</p>
 <h1 className="text-4xl font-black my-2 break-words"><StudioIcon name={s.avatarIcon}/> {s.avatarName}</h1>
 <p className="text-slate-300">{s.xp.toLocaleString('en-US')} XP · {jobs.length} contracts · {maps.length} custom levels</p></div>
 <div className="rounded-2xl px-5 py-3 bg-amber-400/10 border border-amber-300/40 text-amber-200 font-bold"><StudioIcon name="trophy"/> {career(jobs.length)}</div></header>
 <section className="grid lg:grid-cols-2 gap-5"><article className={panel}><h2 className="text-xl font-bold">Skill radar</h2>
 <Radar scores={scores}/>
 <div className="flex gap-3 flex-wrap text-sm">{skills.map((label,i)=><span key={label}>{label} <b className="text-teal-200">{scores[i]}</b></span>)}</div>
 <p className="text-xs text-slate-300">Each completed lesson, contract, CPU level or typing page adds one point. Each axis shows up to 100.</p></article>
 <div className="grid gap-5 min-w-0"><article className={panel}><h2 className="text-xl font-bold">Personal bests</h2>
 <p className="text-sm text-slate-300">Practice accuracy · {s.totalAttempts?Math.round(100*s.correctAttempts/s.totalAttempts)+'%':'No attempts yet'}</p>
 <div className="max-h-40 overflow-auto">{runs.map(([key,value])=><div key={key} className="flex justify-between gap-2 py-2 text-sm"><span>{key==='endless'?'Endless':new Date(Number(key.slice(6))*86400000).toISOString().slice(0,10)}</span><strong className="font-mono text-cyan-200">{key==='endless'?-value+' levels':(value/1000).toFixed(3)+' s'}</strong><span>{s.accuracyRecords[key]==null?'—':s.accuracyRecords[key]+'% best'}</span></div>)}</div>
 <Link href="/compute-it" className="text-sky-200">Start a CPU run ↗</Link></article>
 <article className={panel}><h2 className="text-xl font-bold">Custom quests</h2>
 <div className="max-h-48 overflow-auto grid gap-2">{maps.map(([name,cells])=><Link key={name} className="flex items-center gap-3 bg-slate-800 rounded-xl p-3" href={'/world3d/create?map='+encodeURIComponent(name)}><span className="grid grid-cols-7 gap-px shrink-0" aria-hidden>{[...cells].map((c,i)=><i key={i} className="size-1.5" style={{background:c==='@'?'white':c==='G'?'#34d399':c==='*'?'#facc15':c==='.'?'#52718e':c==='W'?'#172134':'#38bdf8'}}/>)}</span><span className="truncate">{name}</span> ↗</Link>)}</div>
 <Link href="/world3d/create" className="text-sky-200">Design a level ↗</Link></article></div></section>
 <article className={panel}><h2 className="text-xl font-bold">Delivered work</h2>
 <p className="text-sm text-slate-300">Simulated clients award five stars for passing every required QA check.</p>
 <div className="grid md:grid-cols-2 gap-3">{jobs.slice(page*8,page*8+8).map(job=><div key={job.id} className="rounded-xl p-4 bg-slate-800"><div className="flex justify-between text-sm text-slate-300">{job.client} · {tiers[job.tier]}<span aria-label="5 stars">{[1,2,3,4,5].map(i=><StudioIcon key={i} name="star"/>)}</span></div><p className="mt-2 font-semibold">{job.title}</p></div>)}</div>
 {!jobs.length?<Link className="text-sky-200" href="/jobs">Choose your first contract ↗</Link>:<div className="catalog-bar"><button disabled={!page} onClick={()=>go(page-1)}>Previous</button><button disabled={(page+1)*8>=jobs.length} onClick={()=>go(page+1)}>Next</button></div>}</article>
 </main>
}