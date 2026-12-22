'use client';

import {LanguageLogo} from '@/components/icons/LanguageLogo';
import {examples} from '@/data/runtimeExamples';
import React, { useMemo, useEffect, useRef, useState } from 'react';

import Editor, { type Monaco } from '@monaco-editor/react';
import {
  ArrowLeft,
  Code2,
  Eye,
  FileCode2,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { execute } from '@/lib/codeRunner';
import { type CodingLanguage } from '@/store/useGameStore';
const blurOnClick=(e:React.MouseEvent<HTMLButtonElement>)=>e.currentTarget.blur();


interface IdeFile {
  name: string;
  monacoLang: string;
  content: string;
}

const STARTER_PROJECTS: Record<CodingLanguage, IdeFile[]> = {
  web: [
    {
      name: 'index.html',
      monacoLang: 'html',
      content: `<div class="card">
  <h1>KeyCraft Web IDE</h1>
  <p>Edit HTML, CSS, and JS — click Run to preview live!</p>
  <button id="boostBtn">Boost XP (+25)</button>
  <div id="score">XP: 0</div>
</div>`,
    },
    {
      name: 'style.css',
      monacoLang: 'css',
      content: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #162447, #070a14);
  font-family: system-ui, sans-serif;
  color: #f8fafc;
}
.card {
  padding: 28px 34px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.4);
  text-align: center;
  backdrop-filter: blur(14px);
}
button {
  margin-top: 12px;
  padding: 10px 20px;
  border-radius: 12px;
  border: none;
  background: linear-gradient(180deg, #38bdf8, #0284c7);
  color: #041927;
  font-weight: 800;
  cursor: pointer;
}
#score {
  margin-top: 14px;
  font-weight: 700;
  color: #34d399;
}`,
    },
    {
      name: 'app.js',
      monacoLang: 'javascript',
      content: `let xp = 0;
const btn = document.getElementById('boostBtn');
const score = document.getElementById('score');

btn.addEventListener('click', () => {
  xp += 25;
  score.textContent = 'XP: ' + xp;
});
console.log('Web App Initialized!');`,
    },
  ],
  python: [
    {
      name: 'main.py',
      monacoLang: 'python',
      content: `# KeyCraft Python IDE
hero = "Nova"
power = 45
bonus = power * 2

print(f"Hero {hero} ready with {bonus} power!")
for wave in range(1, 4):
    print(f"Clearing wave {wave}...")`,
    },
  ],
  go: [
    {
      name: 'main.go',
      monacoLang: 'go',
      content: `package main

import "fmt"

func main() {
    studio := "KeyCraft Go IDE"
    workers := 4
    fmt.Println("Booting", studio)
    fmt.Println("Active workers:", workers)
}`,
    },
  ],
  cpp: [
    {
      name: 'HeroActor.cpp',
      monacoLang: 'cpp',
      content: `#include <iostream>

int main() {
    int health = 100;
    int shield = 50;
    int total = health + shield;
    std::cout << "Hero Total Defense: " << total << std::endl;
    return 0;
}`,
    },
  ],
};

const LANG_TABS: Array<{ id: CodingLanguage; label: string }> = [
  { id: 'web', label: 'HTML / CSS / JS' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'cpp', label: 'C++' },
];

export default function KeyCraftIde() {
  const [checks,setChecks]=useState<string[]>([]);
  const [checking,setChecking]=useState(false);
  async function verifyOffline(){
    setChecking(true);setChecks([]);
    const n=11+Math.floor(Math.random()*70);
    const programs=[
      ['python','print(sum(range('+n+' + 1)))'],
      ['go','package main\nimport "fmt"\nfunc main(){ total := 0; for i := 1; i <= '+n+'; i++ { total += i }; fmt.Println(total) }'],
      ['cpp','#include <iostream>\nint main(){int sum=0; for(int i=1;i<='+n+';i++){sum+=i;} std::cout << sum; return 0;}']
    ] as const;
    try{
      for(const [lang,source] of programs){
        const name={python:'Python',go:'Go',cpp:'C++'}[lang];
        try{
          const actual=(await execute(lang,source)).trim();
          const expected=n*(n+1)/2;
          setChecks(prev=>[...prev,name+' · '+(actual===String(expected)?'Passed':'Expected '+expected)+' · Sum 1–'+n+' = '+actual]);
        }catch(e){setChecks(prev=>[...prev,name+' · '+String(e)])}
      }
    }finally{setChecking(false)}
  }
  const [library,openLibrary]=useState(false);
  const [sample,selectSample]=useState(0);
  const exampleRun=useRef(0);
  const [demo,setDemo]=useState('');
  const [lang,setLang]=useState<CodingLanguage>('web');
  const [plain,setPlain]=useState(!('monaco' in window));
  const [filesByLang, setFilesByLang] = useState<Record<CodingLanguage, IdeFile[]>>(() => ({
    web: STARTER_PROJECTS.web.map((f) => ({ ...f })),
    python: STARTER_PROJECTS.python.map((f) => ({ ...f })),
    go: STARTER_PROJECTS.go.map((f) => ({ ...f })),
    cpp: STARTER_PROJECTS.cpp.map((f) => ({ ...f })),
  }));
  const [focus,setFocus] = useState(false);
  const [wrap,setWrap] = useState(true);
  const [mini,setMini] = useState(false);
  const run=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  const [stdin,setInput]=useState('');
  useEffect(()=>()=>run.current?.abort(),[]);
  const [ready,setReady] = useState(false);
  const [saved,setSaved] = useState(false);
  const [cursor,setCursor] = useState({lineNumber:1,column:1});
  const draftKey='keycraft.ide.files.v1';
  useEffect(()=>{
    try {
      const data=JSON.parse(localStorage.getItem(draftKey)??'null');
      if(data) setFilesByLang(prev=>{
        const copy={...prev};
        for(const {id} of LANG_TABS) copy[id]=prev[id].map(f=>{
          const content=data[id]?.find?.((item:IdeFile)=>item.name===f.name)?.content;
          return typeof content==="string"&&!(id==="cpp"&&content===f.content.replace("    return 0;",'    UE_LOG(LogTemp, Warning, TEXT("Unreal C++ Actor Ready!"));\n    return 0;'))?{...f,content}:f;
        });
        return copy;
      });
    } catch {}
    setReady(true);
  },[]);
  useEffect(()=>{
    if(!ready) return;
    try { localStorage.setItem(draftKey,JSON.stringify(filesByLang));setSaved(true) }
    catch { setSaved(false) }
  },[filesByLang,ready]);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [logs, setLogs] = useState<string[]>(['Ready. Click Run ▶ to execute your code.']);
  const [runError, setRunError] = useState<string | null>(null);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [preview,setPreview]=useState<{html:string;start:number}|null>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  useEffect(()=>{
    function receive(e:MessageEvent){
      if(!preview || e.source!==frame.current?.contentWindow || e.data?.channel!=='ide-output') return;
      if(e.data.kind==='ready') setLastDurationMs(Math.round(performance.now()-preview.start));
      else if(typeof e.data.text==='string'){
        const line=e.data.text.slice(0,5000);
        if(e.data.kind==='error') setRunError(line);
        else setLogs(old=>[...old.slice(-199),line]);
      }
    }
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[preview]);

  const files = filesByLang[lang];
  const activeFile = files[activeFileIdx] ?? files[0];

  const webSrcDoc = useMemo(() => {
    const webFiles = filesByLang.web;
    const html = webFiles.find((f) => f.name.endsWith('.html'))?.content ?? '';
    const css = webFiles.find((f) => f.name.endsWith('.css'))?.content ?? '';
    const js = webFiles.find((f) => f.name.endsWith('.js'))?.content ?? '';
    const hook = function(){
      const send=(kind:string,...args:unknown[])=>{
        const text=args.map(v=>{
          try{return typeof v==='object'?JSON.stringify(v):String(v)}catch{return '[object]'}
        }).join(' ');
        parent.postMessage({channel:'ide-output',kind,text},'*');
      };
      console.log=(...a)=>send('log',...a);
      console.warn=(...a)=>send('log','[warn]',...a);
      console.error=(...a)=>send('error',...a);
      window.onerror=(message,_url,line)=>send('error',message,'at line',line);
      window.onunhandledrejection=e=>send('error',String(e.reason));
      window.onload=()=>send('ready');
    };
    const encode=(text:string)=>JSON.stringify(text).replaceAll('<','\\u003c');
    return '<!doctype html><meta charset="utf-8"><script>('+hook.toString()+')();</script>'+
      '<style>'+css+'</style><body>'+html+
      '<script>{const s=document.createElement("script");s.textContent='+encode(js)+';document.body.append(s)}</script>';
  }, [filesByLang.web]);

  const handleBeforeMount = (monaco: Monaco) => {
    monaco.editor.defineTheme('keycraft-studio-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'keyword', foreground: '38bdf8', fontStyle: 'bold' },
        { token: 'string', foreground: '34d399' },
        { token: 'number', foreground: 'fb923c' },
      ],
      colors: {
        'editor.background': '#0b1020',
        'editor.foreground': '#e2e8f0',
        'editorLineNumber.activeForeground': '#38bdf8',
      },
    });
  };

  const handleSwitchLang = (next: CodingLanguage) => {
    run.current?.abort();setLastDurationMs(null);selectSample(0);exampleRun.current++;setDemo('');setLang(next);
    setPreview(null);
    setActiveFileIdx(0);
    setRunError(null);
    setLogs([`Switched to ${next.toUpperCase()}. Click Run ▶ to execute.`]);
  };

  const handleRun = async () => {
    setFocus(false);run.current?.abort();

    setRunError(null);
    if (lang === 'web') {
      setLastDurationMs(null);
      setLogs(['Running in isolated preview...']);
      setPreview({html:webSrcDoc,start:performance.now()});
      return;
    }
    const controller=new AbortController();
    run.current=controller;setBusy(true);setLogs(['Starting runtime…']);setLastDurationMs(null);
    const start=performance.now();
    try {
      const result=await execute(lang,activeFile.content,stdin,controller.signal);
      if(!controller.signal.aborted)setLogs(result.trimEnd()?result.trimEnd().split('\n'):['Finished without output.']);
    } catch(err){
      if(!controller.signal.aborted){setLogs([]);setRunError(String(err));}
    } finally{
      if(run.current===controller){
        run.current=null;setBusy(false);
        if(!controller.signal.aborted)setLastDurationMs(Math.round(performance.now()-start));
      }
    }
  };

  const runRef=useRef(handleRun);
  runRef.current=handleRun;
  const download=()=>{
    const url=URL.createObjectURL(new Blob([activeFile.content],{type:'text/plain'}));
    const link=document.createElement('a');
    link.download=activeFile.name;
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  };

  const handleReset = () => {
    run.current?.abort();setFilesByLang((prev) => ({
      ...prev,
      [lang]: STARTER_PROJECTS[lang].map((f) => ({ ...f })),
    }));
    setActiveFileIdx(0);
    setRunError(null);
    setPreview(null);setLastDurationMs(null);
    setLogs(['Reset starter template.']);
  };

  return (
    <div className="kc-workbench h-screen w-screen flex flex-col bg-[#070a14] text-slate-100 overflow-hidden">
      {/* Top IDE Toolbar */}
      <header className="shrink-0 px-4 py-2.5 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {(window.parent!==window||location.hash.startsWith("#/ide")) && <a target="_top"
            href={window.parent!==window?"/":"#/"}
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to Studio" aria-label="Back to Studio"
          >
            <ArrowLeft className="w-4 h-4" />
          </a>}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-extrabold">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-none">KeyCraft IDE</div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                {lang==="web"?"Web workspace":({python:"MicroPython · WebAssembly",go:"Yaegi · WebAssembly",cpp:"JSCPP · C++ subset"})[lang]}
              </div>
            </div>
          </div>
        </div>

        {/* Language Switcher */}
        <div className="kc-language">
          {LANG_TABS.map((t) => (
            <button
              key={t.id} aria-pressed={lang===t.id}
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                handleSwitchLang(t.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                lang === t.id
                  ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-100'
                  : 'text-slate-300 hover:text-white border border-transparent'
              }`}
            >
              <LanguageLogo lang={t.id}/>{t.label}
            </button>
          ))}
        </div>

        {/* Run & Reset */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              if(busy){run.current?.abort();setLogs(['Stopped.'])}else handleRun();
            }}
            className="kc-run"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {busy?'Stop':<>Run <kbd>Ctrl ↵</kbd></>}
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              if(window.confirm('Replace all '+lang+' files with starter files?')) handleReset();
            }}
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Reset Starter Files"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="kc-tools">
        <button className="studio-tool" disabled={checking||busy} onClick={verifyOffline}>{checking?'Testing…':'Check runtimes'}</button>
        <button className="studio-tool" aria-pressed={library} onClick={()=>openLibrary(v=>!v)}>Libraries</button>
        <button className="studio-tool" disabled={!("monaco" in window)} aria-pressed={plain} onClick={()=>setPlain(v=>!v)}>Plain text</button>
        <button className="studio-tool" aria-pressed={focus} onClick={()=>setFocus(v=>!v)}>Focus</button>
        <button className="studio-tool" aria-pressed={wrap} onClick={()=>setWrap(v=>!v)}>Wrap</button>
        <button className="studio-tool" aria-pressed={mini} onClick={()=>setMini(v=>!v)}>Minimap</button>
        <button className="studio-tool" onClick={download}>Download file</button>
        <span className="kc-save" data-saved={saved}>{saved?'Saved locally':'Local save unavailable'}</span>
      </div>
      {(checking||checks.length>0)&&<section className="p-3 text-sm bg-slate-900 text-teal-200" aria-live="polite">
        <button className="float-right studio-tool" disabled={checking} onClick={()=>setChecks([])}>Dismiss</button>
        <strong>{window.location.protocol==='file:'?'Local HTML':'Browser'} · {checking?'Testing programs': 'Runtime report'}</strong>
        {checks.map(line=><div className="break-words" key={line}>{line}</div>)}
      </section>}
      {library&&<section className="p-3 bg-slate-900 border-b border-white/10 max-h-[36vh] overflow-auto">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <LanguageLogo lang={lang}/>{examples[lang].map(([name],i)=><button key={name} className="studio-tool" aria-pressed={sample===i} onClick={()=>{selectSample(i);exampleRun.current++;setDemo('')}}>{name}</button>)}
          <button className="studio-tool ml-auto" onClick={()=>openLibrary(false)}>Close</button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs" key={lang+sample}>
          <pre className="rounded-lg bg-slate-950 p-3 whitespace-pre-wrap text-cyan-100 select-text">{examples[lang][sample][2]}</pre>
          <div><strong>{examples[lang][sample][1]}</strong><p className="my-2 text-slate-300">Runs separately. Your files stay unchanged.</p>
            <button className="studio-tool" onClick={async()=>{const ticket=++exampleRun.current;setDemo('Running…');try{const out=await execute(lang==='web'?'javascript':lang,examples[lang][sample][2]);if(ticket===exampleRun.current)setDemo(out)}catch(e){if(ticket===exampleRun.current)setDemo(String(e))}}}>Run example</button>
            <pre className="mt-2 text-teal-200 whitespace-pre-wrap" aria-live="polite">{demo}</pre>
          </div>
        </div>
      </section>}
      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex">
        {/* File Explorer Sidebar */}
        {!focus && <aside className="hidden md:flex w-48 shrink-0 flex-col border-r border-white/10 bg-[#090e1c] p-3 gap-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-2 pb-1">
            Explorer
          </div>
          {files.map((f, idx) => (
            <button
              key={f.name} aria-pressed={idx===activeFileIdx}
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setActiveFileIdx(idx);
              }}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-mono transition ${
                idx === activeFileIdx
                  ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 font-bold'
                  : 'text-slate-300 hover:bg-white/5 border border-transparent'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{f.name}</span>
            </button>
          ))}
        </aside>}

        {/* Editor + Output/Preview Split */}
        <div className={"flex-1 min-w-0 grid grid-cols-1 "+(focus?"":"lg:grid-cols-2 grid-rows-2 lg:grid-rows-1")}>
          {/* Monaco Editor */}
          <div className="flex flex-col min-h-0 border-r border-white/10">
            <div className="kc-file-tabs">
              {files.map((f, idx) => (
                <button
                  key={f.name} aria-pressed={idx===activeFileIdx}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setActiveFileIdx(idx);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-mono transition ${
                    idx === activeFileIdx
                      ? 'bg-[#0b1020] text-emerald-200 border border-emerald-400/40 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.name}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0">
              {plain ? <textarea aria-label="Source editor" spellCheck={false} value={activeFile.content}
                wrap={wrap?'soft':'off'} style={{width:'100%',height:'100%',padding:16,fontFamily:'monospace',background:'#0b1020',color:'#e2e8f0',resize:'none'}}
                onChange={e=>{const content=e.currentTarget.value;setFilesByLang(prev=>({...prev,[lang]:prev[lang].map((f,i)=>i===activeFileIdx?{...f,content}:f)}))}}
                onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();setFocus(false);handleRun()}}}
                onSelect={e=>{const t=e.currentTarget;const lines=t.value.slice(0,t.selectionStart).split('\n');setCursor({lineNumber:lines.length,column:lines.at(-1)!.length+1})}}/> :
              <Editor
                height="100%"
                path={lang+'/'+activeFile.name}
                onMount={(editor,monaco)=>{
                  editor.onDidChangeCursorPosition(e=>setCursor(e.position));
                  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,()=>{
                    setFocus(false);
                    runRef.current();
                  });
                }}
                language={activeFile.monacoLang}
                value={activeFile.content}
                theme="keycraft-studio-dark"
                beforeMount={handleBeforeMount}
                onChange={(val) => {
                  const nextVal = val ?? '';
                  setFilesByLang((prev) => ({
                    ...prev,
                    [lang]: prev[lang].map((item, i) =>
                      i === activeFileIdx ? { ...item, content: nextVal } : item
                    ),
                  }));
                }}
                options={{
                  fontSize: 14, lineHeight: 23, scrollBeyondLastLine:false, lineNumbersMinChars:3,
                  fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
                  minimap: { enabled: mini },
                  wordWrap: wrap?'on':'off',
                  automaticLayout: true,
                  padding: { top: 14, bottom: 14 },
                  tabSize: 2,
                }}
              />}
            </div>
            <div className="flex justify-between gap-2 bg-slate-900 text-cyan-200 px-3 py-2 text-[11px] font-mono">
              <span>Ln {cursor.lineNumber}, Col {cursor.column}</span>
              <span>{activeFile.content.split('\n').length} lines · {activeFile.monacoLang}</span>
            </div>
          </div>

          {/* Right Pane: Live Preview (Web) + Console */}
          <div className={(focus?"hidden":"flex")+" flex-col min-h-0 bg-[#080c17]"}>
            {lang!=='web'&&<label className="block text-xs font-semibold p-3 text-slate-300">Standard input
              <textarea className="block w-full bg-slate-900 font-mono p-2 rounded-lg mt-2" rows={3} value={stdin} placeholder="Optional input, one line per value" onChange={e=>setInput(e.target.value)}/>
            </label>}
            {lang === 'web' && (
              <div className="flex-1 min-h-0 flex flex-col border-b border-white/10">
                <div className="px-3 py-1.5 bg-[#0d1324] border-b border-white/10 flex items-center gap-1.5 text-xs font-semibold text-slate-200 h-10 shrink-0">
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </div>
                {!preview ? <div className="kc-empty">
                  <svg width="114" height="88" viewBox="0 0 114 88" fill="none" aria-hidden="true">
                    <rect x="11" y="8" width="88" height="65" rx="8" fill="#152335" stroke="#43536b"/>
                    <path d="M11 23H99" stroke="#43536b"/>
                    {[20,26,32].map(x=><circle key={x} cx={x} cy="16" r="1.6" fill="#8397b1"/>)}
                    <path d="M24 35H65M24 44H47M24 53H55" stroke="#69819e" strokeWidth="3" strokeLinecap="round"/>
                    <circle cx="83" cy="58" r="20" fill="#103b38" stroke="#55d9b8"/>
                    <path d="M78 49L92 58L78 67Z" fill="#6ce6c4"/>
                  </svg>
                  <strong>Your preview will appear here</strong>
                  <span>Run your project to see the page.</span>
                </div> : <iframe
                  ref={frame}
                  key={preview?.start}
                  title="KeyCraft Live Web Preview"
                  sandbox="allow-scripts"
                  srcDoc={preview.html}
                  className="w-full flex-1 bg-[#070a14]"
                />}
              </div>
            )}

            <div
              className={`${
                lang === 'web' ? 'h-40 shrink-0' : 'flex-1'
              } flex flex-col min-h-0`}
            >
              <div className="px-3 py-1.5 bg-[#0d1324] border-b border-white/10 flex items-center justify-between text-xs font-mono">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5" />
                  Console
                  <span role="status" className={runError?'text-rose-300':busy?'text-amber-200':'text-teal-300'}>{runError?'Error':busy?'Running':lastDurationMs!==null?'Finished':'Ready'}</span>
                  {lastDurationMs !== null && (
                    <span className="text-[10px] text-slate-400 font-normal">
                      ({lastDurationMs}ms)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setLogs([]);
                    setRunError(null);
                  }}
                  className="text-slate-400 hover:text-white transition"
                  title="Clear Console"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1.5">
                {runError && (
                  <div className="whitespace-pre-wrap break-words text-rose-300 bg-rose-500/15 border border-rose-400/40 rounded-lg px-2.5 py-1.5">
                    Error: {runError}
                  </div>
                )}
                {logs.map((line, idx) => (
                  <div key={idx} className="whitespace-pre-wrap break-words text-cyan-100">
                    <span className="text-emerald-400 mr-2">&gt;</span>
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
