'use client';

import {LanguageLogo} from '@/components/icons/LanguageLogo';
import {examples} from '@/data/runtimeExamples';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import {
  ArrowLeft,
  Bug,
  Check,
  ChevronDown,
  Code2,
  Download,
  Eye,
  FileCode2,
  GitBranch,
  GitCompare,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Square,
  Terminal,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { execute, usesWasm, type RunError } from '@/lib/codeRunner';
import { explainError, parseDiagnostics, splitRunError, type Diagnostic } from '@/lib/diagnostics';
import { CompareEditor } from '@/components/ide/CompareEditor';
import { CODE_CHANGED, ErrorPanel } from '@/components/ide/ErrorPanel';
import { DebugPanel, DebugStyles } from '@/components/ide/DebugPanel';
import { GitTerminal } from '@/components/ide/GitTerminal';
import { jumpTo, setRunMarkers } from '@/components/ide/markers';
import { IDLE, RunStatusPill, type RunState } from '@/components/ide/RunStatus';
import { useDebugger } from '@/components/ide/useDebugger';
import { useGit } from '@/components/ide/useGit';
import type { Tree } from '@/components/ide/virtualGit';
import {
  addHandoff,
  cloneWorkspace,
  completeName,
  isFull,
  loadWorkspace,
  makeFile,
  MAX_FILES,
  nameProblem,
  saveWorkspace,
  takeHandoff,
  type IdeFile,
  type Workspace,
} from '@/components/ide/workspace';
import { type CodingLanguage } from '@/store/useGameStore';
import { playCompileStart, playError, playTestResults, setMasterVolume } from '@/lib/audio';
import { savedSound } from '@/components/ide/savedSound';
const blurOnClick=(e:React.MouseEvent<HTMLButtonElement>)=>e.currentTarget.blur();


const AUTOSAVE_DELAY_MS = 400;

const STARTER_PROJECTS: Workspace = {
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

/** Code that waits for standard input, so an empty input box can be pointed out before the run. */
const READS_INPUT: Partial<Record<CodingLanguage, RegExp>> = {
  python: /\binput\s*\(|sys\.stdin/,
  go: /\bfmt\.F?[Ss]can|os\.Stdin/,
  cpp: /\bcin\b/,
};

/** `?lang=python` on this page, in the offline file's hash, or on the site page that frames this one. */
function requestedLanguage(): CodingLanguage | undefined {
  const queries = [window.location.search, window.location.hash.split('?')[1]];
  try {
    if (window.parent !== window) queries.push(window.parent.location.search);
  } catch {
    // Framed by another site, which has nothing to ask for.
  }
  const wanted = queries.map((query) => new URLSearchParams(query).get('lang')?.toLowerCase()).find(Boolean);
  if (wanted === 'html' || wanted === 'css' || wanted === 'javascript') return 'web';
  return LANG_TABS.find((tab) => tab.id === wanted)?.id;
}

interface Failure {
  message: string;
  hint: string;
  raw: string;
  file: string;
  at?: Diagnostic;
  noLine?: string;
}

/** One page from the open HTML tab (or the first one) and every CSS and JS tab, in tab order. */
function buildPage(files: IdeFile[], active: IdeFile): string {
  const ending = (end: string) => files.filter((file) => file.name.toLowerCase().endsWith(end));
  const page = ending('.html').includes(active) ? active : ending('.html')[0];
  const hook = function () {
    const send = (kind: string, args: unknown[], at?: object) => {
      const text = args.map((v) => {
        try { return typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { return '[object]'; }
      }).join(' ');
      parent.postMessage({ channel: 'ide-output', kind, text, ...at }, '*');
    };
    console.log = (...a) => send('log', a);
    console.warn = (...a) => send('log', ['[warn]', ...a]);
    console.error = (...a) => send('log', ['[error]', ...a]);
    window.onerror = (message, file, line, column) => send('crash', [message], { file, line, column });
    window.onunhandledrejection = (e) => {
      const place = /([\w.-]+\.js):(\d+):(\d+)/.exec(String(e.reason?.stack));
      send('crash', [String(e.reason)], place ? { file: place[1], line: +place[2], column: +place[3] } : {});
    };
    window.onload = () => send('ready', []);
  };
  // sourceURL makes the browser report errors with the tab's name and its own line numbers.
  const scripts = ending('.js').map((file) => JSON.stringify(`${file.content}\n//# sourceURL=${file.name}`).replaceAll('<', '\\u003c'));
  return '<!doctype html><meta charset="utf-8"><script>(' + hook.toString() + ')();</script>' +
    '<style>' + ending('.css').map((file) => file.content).join('\n') + '</style><body>' + (page?.content ?? '') +
    '<script>for(const code of [' + scripts.join(',') + ']){const s=document.createElement("script");s.textContent=code;document.body.append(s)}</script>';
}

function SaveBadge({ state }: { state: 'saving' | 'saved' | 'failed' }) {
  if (state === 'failed') {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 text-rose-300">
        <TriangleAlert className="w-3.5 h-3.5 shrink-0" />
        Not saved: browser storage is full or blocked. Download your code to keep it.
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {state === 'saved' ? <>Autosaved <Check className="w-3.5 h-3.5 text-emerald-400" /></> : 'Saving…'}
    </span>
  );
}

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
  const [filesByLang, setFilesByLang] = useState<Workspace>(() => cloneWorkspace(STARTER_PROJECTS));
  const [focus,setFocus] = useState(false);
  const [wrap,setWrap] = useState(true);
  const [mini,setMini] = useState(false);
  const run=useRef<AbortController|null>(null);
  const [runState, setRunState] = useState<RunState>(IDLE);
  const [prompt, setPrompt] = useState<{lines:string; label:string} | null>(null);
  const busy = runState.phase === 'running' || runState.phase === 'input';
  /** Ends the current run at once. Clearing the ref makes its late result a no-op. */
  const endRun = (next: RunState) => {
    setPrompt(null);
    run.current?.abort();
    run.current = null;
    setRunState(next);
  };
  const [comparing, setComparing] = useState(false);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const plainRef = useRef<HTMLTextAreaElement>(null);
  const [stdin,setInput]=useState('');
  const [inputOpen, setInputOpen] = useState(false);
  useEffect(()=>()=>run.current?.abort(),[]);
  const [cursor,setCursor] = useState({lineNumber:1,column:1});
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'failed'>('saving');
  const latestFiles = useRef(filesByLang);
  latestFiles.current = filesByLang;
  // The object most recently written or loaded; any other object is an unsaved edit.
  const savedFiles = useRef(filesByLang);
  // The starter shown before saved work loads is not an edit.
  const initialFiles = useRef(filesByLang);

  const flushSave = useCallback(() => {
    if (savedFiles.current === latestFiles.current) return;
    const files = latestFiles.current;
    const ok = saveWorkspace(files);
    if (ok) savedFiles.current = files;
    setSaveState(ok ? 'saved' : 'failed');
  }, []);

  useEffect(() => {
    let restored = loadWorkspace(STARTER_PROJECTS);
    const handoff = takeHandoff();
    if (handoff) {
      const added = addHandoff(restored, handoff);
      restored = added.files;
      setLang(handoff.lang);
      setActiveFileIdx(added.index);
      setLogs([`Opened ${restored[handoff.lang][added.index].name} from the Studio.`]);
    } else {
      const wanted = requestedLanguage();
      if (wanted) setLang(wanted);
    }
    savedFiles.current = restored;
    setFilesByLang(restored);
    // Writing straight away imports old drafts and proves that storage works.
    setSaveState(saveWorkspace(restored) ? 'saved' : 'failed');
  }, []);

  useEffect(() => {
    if (savedFiles.current === filesByLang || initialFiles.current === filesByLang) return;
    setSaveState('saving');
    const timer = setTimeout(flushSave, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [filesByLang, flushSave]);

  useEffect(() => {
    window.addEventListener('pagehide', flushSave);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      flushSave();
    };
  }, [flushSave]);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [logs, setLogs] = useState<string[]>(['Ready. Click Run to execute your code.']);
  const [runError, setRunError] = useState<Failure | null>(null);
  const [naming, setNaming] = useState<{ mode: 'new' | 'rename'; value: string; problem: string | null } | null>(null);
  const [jump, setJump] = useState<Diagnostic | null>(null);
  const [preview,setPreview]=useState<{html:string;start:number;files:IdeFile[]}|null>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  useEffect(()=>{
    function receive(e:MessageEvent){
      if(!preview || e.source!==frame.current?.contentWindow || e.data?.channel!=='ide-output') return;
      if (e.data.kind === 'ready') {
        const ms = Math.round(performance.now() - preview.start);
        // A page that already threw stays marked as failed.
        setRunState((state) => (state.phase === 'running' ? { phase: 'finished', ms } : state));
      } else if(typeof e.data.text==='string'){
        const line=e.data.text.slice(0,5000);
        if (e.data.kind === 'crash') {
          const message = line.replace(/^Uncaught (\(in promise\) )?/, '').replace("Failed to execute 'append' on 'Element': ", '');
          const source = preview.files.find((file) => file.name === e.data.file);
          const place = `${Number(e.data.line)}:${Number(e.data.column)}`;
          const [at] = source ? parseDiagnostics('javascript', `${message}\n    at (program:${place})`, source.content) : [];
          setRunState({ phase: 'failed' });
          // The first error is usually the cause of the others.
          setRunError((first) => first ?? {
            ...explainError('javascript', message),
            raw: message,
            file: source?.name ?? '',
            at,
            noLine: source ? undefined : 'The error is in a script inside the HTML, so there is no tab line to show.',
          });
        }
        else setLogs(old=>[...old.slice(-199),line]);
      }
    }
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[preview]);

  const [rightTab, setRightTab] = useState<'output' | 'git'>('output');
  const project = filesByLang[lang];
  const git = useGit({
    id: lang,
    files: useMemo<Tree>(() => new Map(project.map((file) => [file.name, file.content])), [project]),
    rules: useMemo(() => ({ maxFiles: MAX_FILES, nameProblem: (name: string, others: string[]) => nameProblem(lang, name, others) }), [lang]),
    replaceFiles: (tree) => {
      const kept = project.filter((file) => tree.has(file.name)).map((file) => {
        const content = tree.get(file.name)!;
        return content === file.content ? file : { ...file, content };
      });
      const added = [...tree].filter(([name]) => !project.some((file) => file.name === name)).map(([name, content]) => makeFile(lang, name, content));
      const next = [...kept, ...added];
      setFilesByLang((prev) => ({ ...prev, [lang]: next }));
      setActiveFileIdx(Math.max(0, next.findIndex((file) => file.name === activeFile.name)));
      setRunError((error) => (error?.at ? { ...error, at: undefined, noLine: CODE_CHANGED } : error));
      if (!tree.has(activeFile.name)) setComparing(false);
      setNaming(null);
    },
  });
  /** A Git mission shows its own files in the editor. The project waits unchanged underneath. */
  const practice = git.practice?.world.files;
  const files = useMemo<IdeFile[]>(
    () => (practice ? [...practice].map(([name, content]) => ({ name, content, monacoLang: 'plaintext' })) : project),
    [practice, project]
  );
  const activeFile = files[activeFileIdx] ?? files[0];
  const folder = practice ? 'practice' : lang;
  const debug = useDebugger({
    id: folder + '/' + activeFile.name,
    language: activeFile.monacoLang,
    code: activeFile.content,
    stdin: lang === 'web' ? '' : stdin,
    terminal: lang === 'python',
  });
  const startDebug = () => {
    endRun(IDLE);
    setRunError(null);
    setComparing(false);
    setFocus(false);
    setRightTab('output');
    void debug.start();
  };
  const openPractice = (id: string | null, fresh?: boolean) => {
    endRun(IDLE);
    setComparing(false);
    setNaming(null);
    if (id) git.openPractice(id, fresh);
    else git.closePractice();
    setActiveFileIdx(0);
  };

  useEffect(() => {
    if (run.current || prompt) endRun(IDLE);
  }, [lang,activeFile.name,activeFile.content]);

  const starter = practice ? undefined : STARTER_PROJECTS[lang].find((file) => file.name === activeFile.name);

  const changeContent = (content: string) => {
    if (practice) return git.editPractice(activeFile.name, content);
    setFilesByLang((prev) => ({
      ...prev,
      [lang]: prev[lang].map((file, i) => (i === activeFileIdx ? { ...file, content } : file)),
    }));
    // The reported line may have moved, so the underline and the jump go away until the next run.
    setRunError((error) => (error?.at ? { ...error, at: undefined, noLine: CODE_CHANGED } : error));
  };

  const openFile = (index: number) => {
    setActiveFileIdx(index);
    setNaming(null);
    if (!STARTER_PROJECTS[lang].some((file) => file.name === files[index]?.name)) setComparing(false);
  };

  const submitName = () => {
    if (!naming) return;
    const name = completeName(lang, naming.value);
    const renaming = naming.mode === 'rename';
    if (renaming && name === activeFile.name) return setNaming(null);
    const others = files.filter((file) => !renaming || file !== activeFile).map((file) => file.name);
    const problem = nameProblem(lang, name, others);
    if (problem) return setNaming({ ...naming, problem });
    const next = renaming
      ? files.map((file) => (file === activeFile ? makeFile(lang, name, file.content) : file))
      : [...files, makeFile(lang, name)];
    setFilesByLang((prev) => ({ ...prev, [lang]: next }));
    setRunError((error) => (error && renaming && error.file === activeFile.name ? { ...error, file: name } : error));
    if (renaming) debug.renameFile(lang + '/' + activeFile.name, lang + '/' + name);
    if (!renaming) setActiveFileIdx(next.length - 1);
    setComparing(false);
    setNaming(null);
  };

  const deleteFile = () => {
    if (!window.confirm(`Delete ${activeFile.name}? Its code cannot be recovered.`)) return;
    setFilesByLang((prev) => ({ ...prev, [lang]: prev[lang].filter((_, i) => i !== activeFileIdx) }));
    setActiveFileIdx(Math.max(0, activeFileIdx - 1));
    debug.renameFile(lang + '/' + activeFile.name, null);
    setRunError((error) => (error?.file === activeFile.name ? null : error));
    setComparing(false);
    setNaming(null);
  };

  // Monaco keeps a model per path. Without this, a new file would inherit the text of a deleted one.
  const modelPaths = useRef<string[]>([]);
  useEffect(() => {
    const texts = new Map(Object.entries(filesByLang).flatMap(([id, list]) => list.map((file) => [id + '/' + file.name, file.content] as const)));
    for (const [name, content] of practice ?? []) texts.set('practice/' + name, content);
    const monaco = monacoRef.current;
    for (const path of modelPaths.current) {
      const model = monaco?.editor.getModel(monaco.Uri.parse(path));
      if (!texts.has(path)) model?.dispose();
      // The editor updates the open file itself. A Git command can change the others too.
      else if (model && model !== editorRef.current?.getModel() && model.getValue() !== texts.get(path)) model.setValue(texts.get(path)!);
    }
    modelPaths.current = [...texts.keys()];
  }, [filesByLang, practice]);

  const marked = runError?.file === activeFile.name ? runError.at : undefined;
  const showMarkers = () => {
    const model = editorRef.current?.getModel();
    if (monacoRef.current && model) setRunMarkers(monacoRef.current, model, marked ? [marked] : []);
  };
  useEffect(showMarkers, [marked, lang, activeFile.name, plain]);

  const handleJump = () => {
    if (!runError?.at) return;
    const index = files.findIndex((file) => file.name === runError.file);
    if (index >= 0) setActiveFileIdx(index);
    setComparing(false);
    setJump({ ...runError.at });
  };
  // Runs after the right tab is open and the diff is gone.
  useEffect(() => {
    if (!jump) return;
    const area = plainRef.current;
    if (area) {
      const start = area.value.split('\n').slice(0, jump.line - 1).join('\n').length + (jump.line > 1 ? 1 : 0) + jump.column - 1;
      area.focus();
      area.setSelectionRange(start, start);
    } else if (editorRef.current) jumpTo(editorRef.current, jump);
    setJump(null);
  }, [jump]);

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
    endRun(IDLE);git.closePractice();setComparing(false);setNaming(null);selectSample(0);exampleRun.current++;setDemo('');setLang(next);
    setPreview(null);
    setActiveFileIdx(0);
    setRunError(null);
    setLogs([`Switched to ${next.toUpperCase()}. Click Run to execute.`]);
  };

  const handleRun = async (lines = stdin) => {
    if (practice) return;
    debug.stop();
    setRightTab('output');
    setFocus(false);
    const { soundEnabled, volume } = savedSound();
    setMasterVolume(volume);
    playCompileStart(soundEnabled);
    endRun({ phase: 'running', wasm: lang !== 'web' && usesWasm(lang) });
    setRunError(null);
    if (lang === 'web') {
      setLogs(['Running in isolated preview...']);
      setPreview({html:buildPage(files,activeFile),start:performance.now(),files});
      return;
    }
    const controller=new AbortController();
    run.current=controller;setLogs(['Starting runtime…']);
    const start=performance.now();
    try {
      const result = await execute(lang, activeFile.content, lines, controller.signal, '', lang === 'python');
      if (run.current !== controller) return;
      const output = result.trimEnd();
      setLogs(output ? output.split('\n') : ['Finished without output.']);
      setRunState({ phase: 'finished', ms: Math.round(performance.now() - start) });
      playTestResults(soundEnabled, 1, 1);
    } catch (err) {
      if (run.current !== controller) return;
      const { stdout, report } = splitRunError(lang, err as RunError);
      if (lang === 'python' && /EOFError: no more input\s*$/.test(report)) {
        const output = stdout.split('\n');
        const label = output.pop() || 'Enter a value';
        setLogs(output);
        setPrompt({ lines, label });
        setInputOpen(false);
        setRunState({phase:'input'});
        run.current = null;
        return;
      }
      playError(soundEnabled);
      const [at] = parseDiagnostics(lang, report, activeFile.content);
      setLogs(stdout.trimEnd() ? stdout.trimEnd().split('\n') : []);
      setRunError({ ...explainError(lang, report), ...(at && { message: at.message, hint: at.hint }), raw: report, file: activeFile.name, at });
      setRunState({ phase: 'failed' });
    }
    run.current = null;
  };

  const handleStop = () => {
    endRun({ phase: 'stopped' });
    if (lang === 'web') setPreview(null);
    setLogs(['Stopped.']);
  };

  /** Capture phase, so Monaco does not also insert a line. F5 still reloads when focus is outside the IDE. */
  const handleRunKeys = (e: React.KeyboardEvent) => {
    if (e.key === 'F5' && !debug.active && debug.breakpoints.length && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) startDebug();
      return;
    }
    if (debug.handleKey(e, cursor.lineNumber)) return;
    const wanted = e.key === 'F5' ? !e.ctrlKey && !e.metaKey && !e.shiftKey : e.key === 'Enter' && (e.ctrlKey || e.metaKey);
    if (!wanted || prompt) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) handleRun();
  };
  const downloadFiles = () => {
    files.forEach((file, index) => {
      // Browsers drop downloads that start in the same instant.
      setTimeout(() => {
        const url = URL.createObjectURL(new Blob([file.content], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.download = file.name;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }, index * 200);
    });
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    debug.attach(editor, monaco);
    showMarkers();
    editor.onDidDispose(() => {
      if (editorRef.current === editor) editorRef.current = null;
    });
    editor.onDidChangeCursorPosition((e) => setCursor(e.position));
  };

  const toggleCompare = () => {
    if (comparing) requestAnimationFrame(() => editorRef.current?.focus());
    setComparing(!comparing);
  };

  const starterNames = STARTER_PROJECTS[lang].map((file) => file.name);
  const extraFiles = files.filter((file) => !starterNames.includes(file.name));
  const handleReset = () => {
    endRun(IDLE);
    setComparing(false);
    setFilesByLang((prev) => ({ ...prev, [lang]: [...cloneWorkspace(STARTER_PROJECTS)[lang], ...extraFiles] }));
    setActiveFileIdx(0);
    setRunError(null);
    setPreview(null);
    setNaming(null);
    setLogs(['Reset starter template.']);
  };

  const inputLines = stdin ? stdin.replace(/\n$/, '').split('\n').length : 0;
  const needsInput = !stdin && Boolean(READS_INPUT[lang]?.test(activeFile.content));

  return (
    <div className="kc-workbench h-screen w-full flex flex-col bg-[#070a14] text-slate-100 overflow-hidden" onKeyDownCapture={handleRunKeys}>
      <DebugStyles />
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

        {/* Run status, Run / Stop */}
        <div className="flex items-center gap-2">
          <RunStatusPill state={runState} />
          <button
            type="button"
            className="studio-tool inline-flex items-center gap-1.5 disabled:opacity-40"
            disabled={!debug.available || busy}
            aria-pressed={debug.active}
            title={debug.available ? 'Run line by line and watch the variables. F9 sets a breakpoint.' : 'Open a JavaScript or Python file to debug it'}
            onClick={(e) => {
              blurOnClick(e);
              if (debug.active) debug.stop();
              else startDebug();
            }}
          >
            <Bug className="w-3.5 h-3.5" aria-hidden="true" /> {debug.active ? 'Stop Debug' : 'Step Debug'}
          </button>
          <button
            type="button"
            disabled={Boolean(practice)}
            title={practice ? 'Practice files are plain text' : undefined}
            onClick={(e) => {
              blurOnClick(e);
              if (busy) handleStop();
              else handleRun();
            }}
            className="kc-run disabled:opacity-40"
            style={busy ? { background: '#e11d48', color: '#fff' } : undefined}
          >
            {busy ? (
              <><Square className="w-3.5 h-3.5 fill-current" /> Stop</>
            ) : (
              <><Play className="w-3.5 h-3.5 fill-current" /> Run <kbd>Ctrl ↵</kbd></>
            )}
          </button>
        </div>
      </header>

      <div className="kc-tools">
        <button
          className="studio-tool inline-flex items-center gap-1.5"
          disabled={!('monaco' in window) || !starter}
          title={starter ? undefined : 'This file has no starter version'}
          aria-pressed={comparing}
          onClick={toggleCompare}
        >
          <GitCompare className="w-3.5 h-3.5" /> {comparing ? 'Back to editing' : 'Compare with Starter'}
        </button>
        <button
          className="studio-tool inline-flex items-center gap-1.5"
          aria-pressed={rightTab === 'git' && !focus}
          onClick={() => {
            setFocus(false);
            setRightTab(rightTab === 'git' && !focus ? 'output' : 'git');
          }}
        >
          <GitBranch className="w-3.5 h-3.5" /> Terminal / Git
        </button>
        <button className="studio-tool inline-flex items-center gap-1.5" onClick={downloadFiles}>
          <Download className="w-3.5 h-3.5" />
          {files.length > 1 ? `Download ${files.length} Files` : 'Download File'}
        </button>
        <button
          className="studio-tool inline-flex items-center gap-1.5"
          disabled={Boolean(practice)}
          onClick={() => {
            const kept = extraFiles.length ? ` ${extraFiles.map((f) => f.name).join(', ')} will stay.` : '';
            if (window.confirm(`Reset ${starterNames.join(', ')} to the starter template? Your code in ${starterNames.length > 1 ? 'these files' : 'this file'} will be replaced.${kept}`)) {
              handleReset();
            }
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset to Starter Template
        </button>
        <button className="studio-tool" disabled={checking||busy} onClick={verifyOffline}>{checking?'Testing…':'Check runtimes'}</button>
        <button className="studio-tool" aria-pressed={library} onClick={()=>openLibrary(v=>!v)}>Libraries</button>
        <button className="studio-tool" disabled={!("monaco" in window)} aria-pressed={plain} onClick={()=>setPlain(v=>!v)}>Plain text</button>
        <button className="studio-tool" aria-pressed={focus} onClick={()=>setFocus(v=>!v)}>Focus</button>
        <button className="studio-tool" aria-pressed={wrap} onClick={()=>setWrap(v=>!v)}>Wrap</button>
        <button className="studio-tool" aria-pressed={mini} onClick={()=>setMini(v=>!v)}>Minimap</button>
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
                openFile(idx);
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
        <div className={"flex-1 min-w-0 grid grid-cols-1 "+(focus?"":"lg:grid-cols-2 lg:grid-rows-1 "+(debug.active||rightTab==='git'?"grid-rows-[minmax(0,2fr)_minmax(0,3fr)]":"grid-rows-2"))}>
          {/* Monaco Editor */}
          <div className="flex flex-col min-h-0 border-r border-white/10">
            <div className="kc-file-tabs">
              {files.map((f, idx) => (
                <button
                  key={f.name} aria-pressed={idx===activeFileIdx}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    openFile(idx);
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
              <button
                type="button"
                className="inline-flex items-center gap-1 px-3"
                disabled={isFull(files) || Boolean(practice)}
                title={practice ? 'Use the terminal to add practice files' : isFull(files) ? 'This workspace is full' : undefined}
                onClick={() => setNaming({ mode: 'new', value: '', problem: null })}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> New file
              </button>
              <button
                type="button"
                className="ml-auto px-3 disabled:opacity-40"
                disabled={Boolean(practice)}
                aria-label={'Rename ' + activeFile.name}
                title={'Rename ' + activeFile.name}
                onClick={() => setNaming({ mode: 'rename', value: activeFile.name, problem: null })}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="px-3 disabled:opacity-40"
                disabled={files.length === 1 || Boolean(practice)}
                aria-label={'Delete ' + activeFile.name}
                title={files.length === 1 ? 'The last file cannot be deleted' : 'Delete ' + activeFile.name}
                onClick={deleteFile}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {naming && (
              <form
                className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-900 border-b border-white/10 text-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitName();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setNaming(null);
                }}
              >
                <label className="flex flex-1 min-w-0 items-center gap-2 text-slate-200">
                  <span className="shrink-0">{naming.mode === 'new' ? 'New file' : 'New name'}</span>
                  <input
                    autoFocus
                    key={naming.mode}
                    className="flex-1 min-w-0 rounded-md border border-white/15 bg-slate-950 px-2 py-1 font-mono text-slate-100"
                    value={naming.value}
                    placeholder={{ web: 'menu.js', python: 'helpers.py', go: 'extra.go', cpp: 'extra.cpp' }[lang]}
                    aria-invalid={Boolean(naming.problem)}
                    aria-describedby={naming.problem ? 'file-name-problem' : undefined}
                    onChange={(e) => setNaming({ ...naming, value: e.target.value, problem: null })}
                  />
                </label>
                <button type="submit" className="studio-tool">{naming.mode === 'new' ? 'Create' : 'Rename'}</button>
                <button type="button" className="studio-tool" onClick={() => setNaming(null)}>Cancel</button>
                {naming.problem && <p id="file-name-problem" role="alert" className="w-full text-rose-300">{naming.problem}</p>}
              </form>
            )}
            {practice && (
              <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-1.5 bg-amber-950 border-b border-amber-400/30 text-[11px] text-amber-100">
                <span className="flex-1 min-w-0">Practice files for the Git terminal. Your project is not touched.</span>
                <button type="button" className="studio-tool" onClick={() => openPractice(null)}>Back to your project</button>
              </div>
            )}
            {debug.notice && <p role="status" className="shrink-0 px-3 py-1 bg-amber-950 border-b border-amber-400/30 text-[11px] text-amber-100">{debug.notice}</p>}
            {files.length > 1 && !practice && (
              <p className="shrink-0 px-3 py-1 bg-slate-900 border-b border-white/10 text-[11px] text-slate-300">
                {lang === 'web'
                  ? 'Run builds one page: the open HTML file (or the first), plus every CSS and JS file in tab order.'
                  : `Run executes only the open file, ${activeFile.name}. Files here cannot import each other.`}
              </p>
            )}
            <div className="flex-1 min-h-0 relative">
              {/* The editor stays mounted under the diff, which keeps its cursor, scroll and undo history. */}
              {comparing && starter && (
                <div className="absolute inset-0 z-10">
                  <CompareEditor
                    key={lang + '/' + activeFile.name}
                    original={starter.content}
                    modified={activeFile.content}
                    language={activeFile.monacoLang}
                    fontSize={14}
                    wordWrap={wrap}
                    beforeMount={handleBeforeMount}
                  />
                </div>
              )}
              <div className="h-full" style={{ visibility: comparing ? 'hidden' : 'visible' }}>
              {plain ? <textarea ref={plainRef} data-source-editor="" aria-label="Source editor" spellCheck={false} value={activeFile.content}
                wrap={wrap?'soft':'off'} style={{width:'100%',height:'100%',padding:16,fontFamily:'monospace',background:'#0b1020',color:'#e2e8f0',resize:'none'}}
                onChange={e=>changeContent(e.currentTarget.value)}
                onSelect={e=>{const t=e.currentTarget;const lines=t.value.slice(0,t.selectionStart).split('\n');setCursor({lineNumber:lines.length,column:lines.at(-1)!.length+1})}}/> :
              <Editor
                height="100%"
                path={folder+'/'+activeFile.name}
                onMount={handleEditorMount}
                language={activeFile.monacoLang}
                value={activeFile.content}
                theme="keycraft-studio-dark"
                beforeMount={handleBeforeMount}
                onChange={(val) => changeContent(val ?? '')}
                options={{
                  fontSize: 14, lineHeight: 23, scrollBeyondLastLine:false, lineNumbersMinChars:3, glyphMargin: debug.available,
                  fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
                  minimap: { enabled: mini },
                  wordWrap: wrap?'on':'off',
                  automaticLayout: true,
                  padding: { top: 14, bottom: 14 },
                  tabSize: 2,
                }}
              />}
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2 bg-slate-900 text-cyan-200 px-3 py-2 text-[11px] font-mono">
              <span>Ln {cursor.lineNumber}, Col {cursor.column}</span>
              <SaveBadge state={saveState} />
              <span>{activeFile.content.split('\n').length} lines · {activeFile.monacoLang}</span>
            </div>
          </div>

          {/* Right Pane: Live Preview (Web) + Console */}
          <div className={(focus?"hidden":"flex")+" flex-col min-h-0 bg-[#080c17]"}>
            <div className="kc-file-tabs" role="group" aria-label="Right panel">
              <button type="button" aria-pressed={rightTab === 'output'} className="inline-flex items-center gap-1.5" onClick={() => setRightTab('output')}>
                {debug.active ? <Bug className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />} {debug.active ? 'Step Debug' : 'Output'}
              </button>
              <button type="button" aria-pressed={rightTab === 'git'} className="inline-flex items-center gap-1.5" onClick={() => setRightTab('git')}>
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" /> Terminal / Git
              </button>
            </div>
            {rightTab === 'git' && <div className="flex-1 min-h-0"><GitTerminal git={git} onPractice={openPractice} /></div>}
            {rightTab === 'output' && debug.active && (
              <div className="flex-1 min-h-0">
                <DebugPanel
                  debug={debug}
                  language={activeFile.monacoLang}
                  code={activeFile.content}
                  cursorLine={cursor.lineNumber}
                  onJump={(line) => setJump({ line, column: 1, message: '', hint: '' })}
                />
              </div>
            )}
            {/* Hidden, not removed: a running preview keeps its state while another panel is open. */}
            <div className={(rightTab === 'output' && !debug.active ? 'flex' : 'hidden') + ' flex-1 min-h-0 flex-col'}>
            {lang !== 'web' && (
              <div className="shrink-0 border-b border-white/10 bg-[#0d1324] text-xs">
                <button
                  type="button"
                  aria-expanded={inputOpen}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left font-semibold text-slate-200"
                  onClick={() => setInputOpen((v) => !v)}
                >
                  <ChevronDown className={'w-3.5 h-3.5 shrink-0 ' + (inputOpen ? '' : '-rotate-90')} aria-hidden="true" />
                  Standard input
                  <span className={'ml-auto font-normal ' + (needsInput ? 'text-amber-200' : 'text-slate-300')}>
                    {needsInput ? 'This program reads input' : inputLines ? `${inputLines} ${inputLines === 1 ? 'line' : 'lines'} ready` : 'Empty'}
                  </span>
                </button>
                {inputOpen && (
                  <div className="px-3 pb-3">
                    <textarea
                      aria-label="Standard input"
                      className="block w-full bg-slate-900 border border-white/10 font-mono p-2 rounded-lg"
                      rows={3}
                      value={stdin}
                      placeholder="One line per value"
                      onChange={(e) => setInput(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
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
              {prompt && <form className="shrink-0 bg-cyan-950/50 border-b border-cyan-400/30 p-3 space-y-2"
                onSubmit={event=>{
                  event.preventDefault();
                  const answer = String(new FormData(event.currentTarget).get('answer') ?? '');
                  const prefix = prompt.lines && !prompt.lines.endsWith('\n') ? prompt.lines+'\n' : prompt.lines;
                  void handleRun(prefix+answer+'\n');
                }}>
                <label htmlFor="python-answer" className="block text-cyan-100 font-mono break-words max-h-20 overflow-auto">{prompt.label}</label>
                <div className="flex gap-2">
                  <input id="python-answer" autoFocus autoComplete="off" spellCheck={false} name="answer"
                    placeholder="Type a value" className="min-w-0 flex-1 rounded-lg border border-cyan-400/60 bg-slate-950 px-3 py-2 text-base text-white"/>
                  <button type="submit" className="rounded-lg bg-cyan-200 text-slate-950 px-3 font-semibold">Enter</button>
                </div>
                <p className="text-xs text-slate-300">Enter reruns Python with your answers. Stop cancels.</p>
              </form>}
              <div className="flex-1 overflow-y-auto p-3 font-mono text-sm space-y-1.5">
                {runError && (
                  <ErrorPanel
                    message={runError.message}
                    hint={runError.hint}
                    raw={runError.raw}
                    line={runError.at?.line}
                    fileName={files.length > 1 ? runError.file : undefined}
                    noLine={runError.noLine}
                    onJump={handleJump}
                  />
                )}
                {logs.map((line, idx) => (
                  <div key={idx} className={'whitespace-pre-wrap break-words ' + (line.startsWith('[error]') ? 'text-rose-300' : 'text-cyan-100')}>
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
    </div>
  );
}
