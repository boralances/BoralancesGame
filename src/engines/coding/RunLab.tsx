import {useReport} from "@/components/lesson/liveFeed";
import {codeAdvice} from "@/data/lessons/liveCoach";
import Coach from './Coach';
import React,{useEffect,useImperativeHandle,useRef,useState} from 'react';
import {ChevronDown,CircleCheck,CircleDashed,CircleX,Play,Square} from 'lucide-react';
import {execute,usesWasm,type RunError,type Runtime} from '@/lib/codeRunner';
import {explainError,parseDiagnostics,splitRunError,type Diagnostic} from '@/lib/diagnostics';
import {CODE_CHANGED,ErrorPanel} from '@/components/ide/ErrorPanel';
import {IDLE,RunStatusPill,type RunState} from '@/components/ide/RunStatus';
import {useGameStore} from '@/store/useGameStore';
import {playCompileStart,playError,playTestResults} from '@/lib/audio';
import type {CodingInitialFile} from './types';

const SITE_TIMEOUT_MS=8000;

/**
 * Adds the test calls below the learner's code. With a `mark`, every result is printed on a line that starts
 * with that random word, so output from the learner's own print lines cannot be taken for a result.
 */
export function makeProgram(lang:Runtime,code:string,calls:string[],mark=''){
 const show=(call:string,i:number)=>{
  const tag='"'+mark+'R'+i;
  if(lang==='python')return 'print('+tag+'", '+call+')';
  if(lang==='go')return 'fmt.Println('+tag+'", '+call+')';
  if(lang!=='cpp')return 'console.log('+tag+'", '+call+');';
  // cout prints left to right, so the call has to finish before the tag is written.
  const type=code.match(new RegExp('\\b(int|long|float|double|bool|char)\\s+'+call.split('(')[0]+'\\s*\\('));
  return type?'{ '+type[1]+' kcValue = '+call+'; cout << '+tag+' " << kcValue << endl; }':'cout << '+tag+' " << '+call+' << endl;';
 };
 const begin=lang==='python'?'print("'+mark+'S")':lang==='cpp'?'cout << "'+mark+'S" << endl;':lang==='go'?'fmt.Println("'+mark+'S")':'console.log("'+mark+'S");';
 const lines=mark?[begin,...calls.map(show)].join('\n'):calls.map(call=>lang==='python'?'print('+call+')':lang==='cpp'?'cout << '+call+' << endl;':lang==='go'?'fmt.Println('+call+')':'console.log('+call+');').join('\n');
 if(lang==='cpp')return '#include <iostream>\nusing namespace std;\n'+code+'\nint main(){\n'+lines+'\nreturn 0;\n}';
 if(lang==='go')return 'package main\nimport "fmt"\n'+code+'\nfunc main(){\n'+lines+'\n}';
 return code+'\n'+lines;
}
function assess(site:number){
 const q=(s:string)=>document.querySelector(s) as HTMLInputElement|null;
 const requireCheck=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
 try{
  requireCheck(q('h1')?.textContent?.trim(),'Add a page heading.');
  requireCheck(q('style')?.textContent?.trim(),'Include embedded CSS.');
  if(site===0){
   for(const s of ['title','header','nav a[href="#work"]','main','section#work','footer'])requireCheck(q(s),'Missing '+s);
   requireCheck(document.querySelectorAll('#work article').length>=3,'Add three project articles.');
   requireCheck(getComputedStyle(q('#work')!).display==='grid'&&/@media|auto-fit|auto-fill/.test(q('style')!.textContent!),'Make #work a responsive grid.');
  }
  if(site===1){
   const input=q('#qty');
   requireCheck(input?.type==='number'&&input.labels?.length&&q('#buy')&&q('#total'),'Add a labeled number field, purchase button and total.');
   for(const n of [3,7,-1]){
    input!.value=String(n);input!.dispatchEvent(new Event('input',{bubbles:true}));q('#buy')!.click();
    requireCheck(q('#total')!.textContent?.trim()===String(Math.max(n,0)*12),'Check the total for quantity '+n);
   }
  }
  if(site===2){
   requireCheck(q('#task')&&q('#add')&&q('#tasks'),'Check task input, button and list IDs.');
   const add=(s:string)=>{q('#task')!.value=s;q('#add')!.click()};
   add('Read');add('Ship');add('   ');
   const items=document.querySelectorAll<HTMLLIElement>('#tasks li');
   requireCheck(items.length===2&&items[0].textContent?.trim()==='Read'&&items[1].textContent?.trim()==='Ship','Add two tasks and ignore whitespace.');
   items[0].click();requireCheck(document.querySelectorAll('#tasks li').length===1&&q('#tasks li')?.textContent?.trim()==='Ship','Click to remove a single item.');
  }
  if(site>=3){
    requireCheck(q('header')&&q('main')&&q('footer'),'Add header, main and footer landmarks.');
    requireCheck(/@media|auto-fit|auto-fill/.test(q('style')!.textContent!),'Add responsive styles.');
    const click=(id:string)=>{requireCheck(q(id),'Missing '+id);q(id)!.click()};
    const total=(expected:string)=>requireCheck(q('#total')?.textContent?.trim()===expected,'Expected #total to read '+expected);
    const shown=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s)).filter(e=>{
      if(getComputedStyle(e).visibility!=='visible')return false;
      for(let node:HTMLElement|null=e;node;node=node.parentElement){
        if(node.hidden||getComputedStyle(node).display==='none')return false;
      }
      return true;
    });
    const fill=(id:string,v:string)=>{
     const field=q(id);requireCheck(field?.labels?.length,'Label '+id);
     field!.value=v;field!.dispatchEvent(new Event('input',{bubbles:true}));
    };
    if(site===3){
      requireCheck(shown('article').length>=3,'Show three product cards.');
      click('#tea');total('4');click('#mug');click('#bag');total('31');click('#reset');total('0');
    }else if(site===4){
      for(const [word,count] of [['APPLE',2],['soup',1],['zzz',0],['',3]] as const){
       fill('#search',word);const cards=shown('article');
       requireCheck(cards.length===count&&cards.every(c=>(c.textContent??'').toLowerCase().includes(word.toLowerCase())),'Check search for '+(word||'empty input'));
      }
    }else if(site===5){
      requireCheck(q('section'),'Add a destination section.');
      for(const [n,g,cost] of [['2','3','270'],['4','1','180'],['0','1','Invalid'],['1','-2','Invalid']]){
       fill('#nights',n);fill('#guests',g);click('#quote');total(cost);
      }
    }else if(site===6){
      const figures=document.querySelectorAll('figure');
      requireCheck(figures.length===3&&q('figure svg'),'Include three figures and SVG artwork.');
      for(const [id,i] of [['',0],['#prev',2],['#next',0],['#next',1]] as const){
       if(id)click(id);const visible=shown('figure');
       requireCheck(visible.length===1&&visible[0]===figures[i],'Expected figure '+(i+1)+' alone.');
      }
    }else if(site===7){
      for(const [i,n] of [[0,0],[1,1],[2,2],[3,3],[3,0]]){
        if(i)click('#q'+i);const open=shown('#a1,#a2,#a3');
        requireCheck(n?open.length===1&&open[0].id==='a'+n:!open.length,'Check open panels after question '+i);
      }
    }
  }
  parent.postMessage({kind:'site-check',passed:true},'*');
 }catch(e){parent.postMessage({kind:'site-check',error:String(e)},'*')}
}
const soundOn=()=>useGameStore.getState().soundEnabled;
/** Lines that makeProgram puts above the learner's code. */
const linesAbove=(lang:Runtime)=>lang==='cpp'||lang==='go'?2:0;

interface CaseResult{label:string;expected:string;actual?:string;ms?:number}
interface Report{cases:CaseResult[];stdout:string;error?:{message:string;hint:string;raw:string;at?:Diagnostic;noLine?:string}}
type Case={label:string;expected:number};
const passed=(c:CaseResult)=>c.actual===c.expected;

/** Splits marked output into results and the learner's own output. The worker wrote a time after every mark. */
function readResults(text:string,mark:string,cases:Case[]):Pick<Report,'cases'|'stdout'>{
 const results:CaseResult[]=cases.map(c=>({label:c.label,expected:String(c.expected)}));
 let stdout='',from=0,before=0;
 for(const found of text.matchAll(new RegExp(mark+'([\\d.]+)\\|(?:S|R(\\d+) ?)','g'))){
  stdout+=text.slice(from,found.index);
  const start=found.index+found[0].length;
  const newline=text.indexOf('\n',start);
  const end=newline<0?text.length:newline;
  const time=Number(found[1]);
  const result=found[2]===undefined?undefined:results[Number(found[2])];
  if(result){result.actual=text.slice(start,end).trim();result.ms=Math.max(0,time-before)}
  before=time;from=end+1;
 }
 return {cases:results,stdout:stdout+text.slice(from)};
}
const duration=(ms:number)=>ms<0.1?'<0.1 ms':ms<10?ms.toFixed(1)+' ms':Math.round(ms)+' ms';

export interface RunLabHandle{run:()=>void}
interface RunLabProps{
 file:CodingInitialFile;
 code:string;
 pass:()=>void;
 /** Run errors to underline. Empty when a run starts or succeeds. */
 onDiagnostics:(items:Diagnostic[])=>void;
 onJump:(item:Diagnostic)=>void;
 ref?:React.Ref<RunLabHandle>;
}
export default function RunLab({file,code,pass,onDiagnostics,onJump,ref}:RunLabProps){
 const [message,setMessage]=useState('Write your program, then run it to see results.');
 const [solved,setSolved]=useState(false);
 useEffect(()=>{setSolved(false)},[code]);
 const [runState,setRunState]=useState<RunState>(IDLE);
 const busy=runState.phase==='running';
 const [preview,show]=useState<{source:string;check:boolean;id:number}>();
 const frame=useRef<HTMLIFrameElement>(null);
 const job=useRef<AbortController|null>(null);
 const website=file.language==='html';
 const [report,setReport]=useState<Report>();
 const [reported,setReported]=useState('');
 const [open,setOpen]=useState(false);
 const complete=()=>{setSolved(true);pass()};
 const finish=(start:number)=>setRunState({phase:'finished',ms:Math.round(performance.now()-start)});

 /** Ends the current run at once. Clearing the ref makes its late result a no-op. */
 const stop=(reason:string)=>{
  job.current?.abort();
  job.current=null;
  if(website)show(undefined);
  setRunState({phase:'stopped'});
  setMessage(reason);
 };
 useEffect(()=>()=>job.current?.abort(),[]);

 // A result for old code must not count, so an edit ends whatever is still running.
 const busyRef=useRef(busy);busyRef.current=busy;
 useEffect(()=>{
  if(busyRef.current)stop('Stopped because the code changed. Run again to check the current version.');
 },[code]);

 // A page with an endless loop or an unclosed tag never reports back.
 useEffect(()=>{
  if(!website||!busy)return;
  const timer=setTimeout(()=>{
   show(undefined);
   setRunState({phase:'failed'});
   setMessage('The page did not finish loading. Check for an endless loop or an unclosed tag.');
  },SITE_TIMEOUT_MS);
  return ()=>clearTimeout(timer);
 },[website,busy,preview]);
 React.useLayoutEffect(()=>{
  const receive=(e:MessageEvent)=>{
   if(!preview?.check||preview.source!==code||e.source!==frame.current?.contentWindow||e.data?.kind!=='site-check')return;
   finish(preview.id);
   playTestResults(soundOn(),e.data.passed?1:0,1);
   if(e.data.passed){setMessage('Browser checks passed');complete()}else setMessage(String(e.data.error));
  };
  window.addEventListener('message',receive);
  return ()=>window.removeEventListener('message',receive);
 },[pass,preview,code]);
 const [submitted,submit]=useState<string>();
 useEffect(()=>submit(undefined),[code]);
 useReport('coding',(c,steps)=>{
   const current=report&&reported===code?report:undefined;
   const observation=code.split('\n').filter(line=>line.trim()).length+' nonempty lines / '+
     (busy?'Running':current?.error?current.error.message:current?.cases.length?current.cases.filter(passed).length+' of '+current.cases.length+' checks passed':current?'Ran successfully':report?'Edited since last run':'Ready to run');
   return {...codeAdvice(code,submitted===code?message:'',solved,busy,c,steps),observation};
 },[code,submitted,message,solved,busy,report,reported]);
 const run=async(check:boolean)=>{
   submit(check?code:undefined);
   job.current?.abort();
   playCompileStart(soundOn());
   onDiagnostics([]);
   setReport(undefined);
   setReported(code);
   setRunState({phase:'running',wasm:!website&&usesWasm(file.language as Runtime)});
   if(website){
    const checking=check&&file.site!==undefined;
    show({source:code,check:checking,id:performance.now()});
    setMessage(checking?'Checking your page…':'Loading preview…');
    return;
   }
   const cases:Case[]|undefined=file.runCases??file.test?.('').map(({label,expected})=>({label,expected}));
   const ctrl=new AbortController();job.current=ctrl;setMessage('Running…');
   const lang=file.language as Runtime;
   const mark=cases?'kc'+crypto.getRandomValues(new Uint32Array(2)).join('x')+':':'';
   const program=cases?makeProgram(lang,code,cases.map(c=>c.label),mark):code;
   const start=performance.now();
   try{
    const text=await execute(lang,program,file.stdin ?? '',ctrl.signal,mark);
    if(job.current!==ctrl)return;
    finish(start);
    setOpen(true);
    if(!cases){
      if(file.output===undefined){setReport({cases:[],stdout:text});setMessage(text||'No output.');return}
      const row={label:'Program output',expected:file.output,actual:text.trim()};
      setReport({cases:[row],stdout:''});
      playTestResults(soundOn(),passed(row)?1:0,1);
      if(passed(row)){setMessage('Output matched');complete()}
      else setMessage('Your output\n'+(text||'(empty)')+'\nExpected\n'+file.output);
      return;
    }
    const result=readResults(text,mark,cases);
    setReport(result);
    const failure=result.cases.find(c=>!passed(c));
    const score=result.cases.filter(passed).length;
    playTestResults(soundOn(),score,cases.length);
    setMessage((failure?'Check '+failure.label+' first. Your function returned '+(failure.actual||'nothing')+', expected '+failure.expected+'.\n':'')+score+' / '+cases.length+' passed');
    if(!failure)complete();
   }catch(e){
     if(job.current!==ctrl)return;
     playError(soundOn());
     const {stdout,report:raw}=splitRunError(lang,e as RunError);
     const offset=cases?linesAbove(lang):0;
     const {message:reason,hint}=explainError(lang,raw);
     const [at]=parseDiagnostics(lang,raw,code,offset);
     // A place in the program but not in the learner's part of it is one of the added test calls.
     const inTest=!at&&program!==code&&parseDiagnostics(lang,raw,program).length>0;
     setRunState({phase:'failed'});
     setOpen(true);
     setReport({...(cases?readResults(stdout,mark,cases):{cases:[],stdout}),error:{message:at?.message??reason,hint:at?.hint??hint,raw:cases?raw.replace(new RegExp(mark+'[\\d.]*\\|?','g'),''):raw,at,noLine:inTest?'This happened when a test called your function, not on a line of your code.':undefined}});
     if(at)onDiagnostics([at]);
     setMessage((at?'Line '+at.line+' · ':'')+(at?.message??reason)+(hint?'\n'+(at?.hint??hint):''));
   }
   if(job.current===ctrl)job.current=null;
 };
 useImperativeHandle(ref,()=>({run:()=>{run(!website||file.site!==undefined)}}));
 const stale=report&&reported!==code;
 const score=report?.cases.filter(passed).length??0;
 const caseCount=report?.cases.length??0;
 return <div className="shrink-0 bg-slate-900 border-b border-white/10 p-2 flex flex-wrap items-start gap-2">
  <Coach file={file} code={code}/>
  <button
   data-guide="run"
   className="kc-run-lesson inline-flex items-center gap-1.5"
   style={busy?{background:'#e11d48',color:'#fff',boxShadow:'0 4px #881337'}:undefined}
   title={busy?'Stop':'Ctrl + Enter or F5'}
   onClick={()=>busy?stop('Stopped.'):run(!website||file.site!==undefined)}
  >
   {busy?<Square className="w-3.5 h-3.5 fill-current"/>:!solved&&<Play className="w-3.5 h-3.5 fill-current"/>}
   {busy?'Stop':solved?'Passed':website?file.site===undefined?'Preview':'Check website':'Run code'}
  </button>
  <RunStatusPill state={runState}/>
  {website&&file.site!==undefined&&<button className="studio-tool" disabled={busy} onClick={()=>run(false)}>Preview</button>}
  <button className="studio-tool" disabled={!code} onClick={()=>{
    const a=document.createElement('a');a.download=file.filename;
    a.href=URL.createObjectURL(new Blob([code],{type:website?'text/html':'text/plain'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }}>Download</button>
  <p role="status" className="text-xs text-teal-100 whitespace-pre-wrap break-words flex-1 max-h-28 overflow-auto self-center" style={{minWidth:'min(100%,14rem)'}}>{report?.error?'The program stopped with an error.':report?caseCount?score+' / '+caseCount+' passed':'Finished.':message}</p>
  {report&&<div data-test-explorer="" className="w-full rounded-lg border border-white/10 bg-slate-950 text-xs">
   <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="w-full flex items-center gap-2 px-3 py-2 text-left font-semibold text-slate-100">
    <ChevronDown aria-hidden="true" className={'w-4 h-4 shrink-0 '+(open?'':'-rotate-90')}/>
    {caseCount?'Tests · '+score+' / '+caseCount+' passed':'Results'}
    {stale&&<span className="ml-auto font-normal text-amber-200">Code changed since this run</span>}
   </button>
   {open&&<div tabIndex={0} role="group" aria-label="Run results" className="max-h-[30vh] overflow-auto px-3 pb-3 space-y-2">
    {report.error&&<ErrorPanel message={report.error.message} hint={report.error.hint} raw={report.error.raw} line={stale?undefined:report.error.at?.line} noLine={stale&&report.error.at?CODE_CHANGED:report.error.noLine} onJump={()=>{
     // On a phone the open list leaves the editor only a few lines.
     if(window.innerWidth<768)setOpen(false);
     onJump(report.error!.at!);
    }}/>}
    {caseCount>0&&<ul className="divide-y divide-white/10">
     {report.cases.map(c=>{
      const ok=passed(c),ran=c.actual!==undefined;
      const Icon=ok?CircleCheck:ran?CircleX:CircleDashed;
      return <li key={c.label} data-case={ok?'pass':ran?'fail':'not-run'} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-1.5 font-mono">
       <Icon role="img" aria-label={ok?'Passed':ran?'Failed':'Not run'} className={'w-4 h-4 mt-0.5 shrink-0 '+(ok?'text-emerald-300':ran?'text-rose-300':'text-slate-300')}/>
       <span className="flex-1 min-w-[9rem] break-words text-slate-100">{c.label}</span>
       <span className="min-w-0 whitespace-pre-wrap break-words text-slate-200"><span className="text-slate-400">expected </span>{c.expected}</span>
       <span className={'min-w-0 whitespace-pre-wrap break-words '+(ok?'text-emerald-200':'text-rose-200')}><span className="text-slate-400">actual </span>{ran?c.actual||'(empty)':'no result'}</span>
       {c.ms!==undefined&&<span className="ml-auto text-slate-300">{duration(c.ms)}</span>}
      </li>})}
    </ul>}
    {(report.stdout.trim()||!caseCount&&!report.error)&&<section aria-label="Program output">
     <h3 className="font-semibold text-slate-300 mb-1">Output</h3>
     <pre className="whitespace-pre-wrap break-words text-teal-100">{report.stdout.trimEnd()||'(no output)'}</pre>
    </section>}
   </div>}
  </div>}
  {preview&&<div className="w-full relative">
   <button className="studio-tool absolute top-1 right-1" onClick={()=>busy?stop('Stopped.'):show(undefined)}>Close preview</button>
   <iframe ref={frame} onLoad={()=>{
    if(preview.check||!busy)return;
    finish(preview.id);
    setMessage('Preview refreshed.');
   }} title="Website preview" key={preview.id} sandbox="allow-scripts" className="w-full bg-white h-[26vh] resize-y" srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">'+preview.source+(preview.check?'<script>window.addEventListener("load",()=>('+assess.toString()+')('+file.site+'))</script>':'')}/>
  </div>}
 </div>
}