import {useReport} from "@/components/lesson/liveFeed";
import {codeAdvice} from "@/data/lessons/liveCoach";
import Coach from './Coach';
import React,{useEffect,useRef,useState} from 'react';
import {execute,type Runtime} from '@/lib/codeRunner';
import type {CodingInitialFile} from './types';

export function makeProgram(lang:Runtime,code:string,calls:string[]){
 const lines=calls.map(call=>lang==='python'?'print('+call+')':lang==='cpp'?'cout << '+call+' << endl;':lang==='go'?'fmt.Println('+call+')':'console.log('+call+');').join('\n');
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
export default function RunLab({file,code,pass}:{file:CodingInitialFile;code:string;pass:()=>void}){
 const [message,setMessage]=useState('Write your program, then run it to see results.');
 const [solved,setSolved]=useState(false);
 useEffect(()=>{setSolved(false)},[code]);
 const [busy,setBusy]=useState(false);
 const [preview,show]=useState<{source:string;check:boolean;id:number}>();
 const frame=useRef<HTMLIFrameElement>(null);
 const job=useRef<AbortController|null>(null);
 const website=file.language==='html';
 const complete=()=>{setSolved(true);pass()};
 const draft=useRef(code);draft.current=code;

 useEffect(()=>()=>job.current?.abort(),[code]);
 React.useLayoutEffect(()=>{
  const receive=(e:MessageEvent)=>{
   if(!preview?.check||preview.source!==code||e.source!==frame.current?.contentWindow||e.data?.kind!=='site-check')return;
   if(e.data.passed){setMessage('Browser checks passed');complete()}else setMessage(String(e.data.error));
  };
  window.addEventListener('message',receive);
  return ()=>window.removeEventListener('message',receive);
 },[pass,preview,code]);
 const [submitted,submit]=useState<string>();
 useEffect(()=>submit(undefined),[code]);
 useReport('coding',(c,steps)=>codeAdvice(code,submitted===code?message:'',solved,busy,c,steps),[code,submitted,message,solved,busy]);
 const run=async(check:boolean)=>{
   submit(check?code:undefined);
   if(website){show({source:code,check:check&&file.site!==undefined,id:performance.now()});setMessage(check?'Checking your page…':'Preview refreshed.');return;}
   const cases=file.runCases??file.test?.('').map(({label,expected})=>({label,expected}));
   const ctrl=new AbortController();job.current=ctrl;setBusy(true);setMessage('Running…');
   try{
    const lang=file.language as Runtime;
    const text=await execute(lang,cases?makeProgram(lang,code,cases.map(c=>c.label)):code,'',ctrl.signal);
    if(ctrl.signal.aborted)return;
    if(code!==draft.current){setMessage('Code changed. Run again to check the current version.');return;}
    if(!cases){
      if(file.output===undefined)setMessage(text||'No output.');
      else if(text.trim()===file.output){setMessage('Output matched · '+text);complete()}
      else setMessage('Your output\n'+(text||'(empty)')+'\nExpected\n'+file.output);
      return;
    }
    const values=text.trim().split(/\r?\n/);
    const score=cases.filter((c,i)=>String(c.expected)===values[i]?.trim()).length;
    const ok=score===cases.length&&values.length===score;
    const firstFailure=cases.findIndex((c,i)=>String(c.expected)!==values[i]?.trim());
    const clue=firstFailure<0?'': 'Check '+cases[firstFailure].label+' first. Your function returned '+(values[firstFailure]??'nothing')+', expected '+cases[firstFailure].expected+'.\n';
    setMessage(clue+score+' / '+cases.length+' passed'+(values.length>cases.length?' · Remove extra print statements.':'')+'\n'+cases.map((c,i)=>c.label+' → '+(values[i]??'missing')+' · expected '+c.expected).join('\n'));
    if(ok)complete();
   }catch(e){
     const err=String(e).replace(/^Error: Error: /,'');
     const tip=/indent/i.test(err)?'Indent each nested block by four spaces.':/undefined|not defined|undeclared/i.test(err)?'Check the spelling and case of your function and variable names.':/syntax|unexpected|expected/i.test(err)?'Check the preceding line for an unclosed quote, bracket or missing punctuation.':'';
     setMessage(ctrl.signal.aborted?'Stopped.':tip+'\n'+err)
   }
   finally{setBusy(false)}
 };
 return <div className="shrink-0 bg-slate-900 border-b border-white/10 p-2 flex flex-wrap items-start gap-2">
  <Coach file={file} code={code}/>
  <button data-guide="run" className="kc-run-lesson" onClick={()=>busy?job.current?.abort():run(!website||file.site!==undefined)}>{solved?'Passed':busy?'Stop':website?file.site===undefined?'Preview':'Check website':'Run code'}</button>
  {website&&file.site!==undefined&&<button className="studio-tool" onClick={()=>run(false)}>Preview</button>}
  <button className="studio-tool" disabled={!code} onClick={()=>{
    const a=document.createElement('a');a.download=file.filename;
    a.href=URL.createObjectURL(new Blob([code],{type:website?'text/html':'text/plain'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }}>Download</button>
  <pre aria-live="polite" className="text-xs text-teal-100 whitespace-pre-wrap flex-1 min-w-0 max-h-28 overflow-auto">{message}</pre>
  {preview&&<div className="w-full relative">
   <button className="studio-tool absolute top-1 right-1" onClick={()=>show(undefined)}>Close preview</button>
   <iframe ref={frame} title="Website preview" key={preview.id} sandbox="allow-scripts" className="w-full bg-white h-[26vh] resize-y" srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">'+preview.source+(preview.check?'<script>window.addEventListener("load",()=>('+assess.toString()+')('+file.site+'))</script>':'')}/>
  </div>}
 </div>
}