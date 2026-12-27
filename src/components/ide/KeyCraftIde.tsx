'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { ArrowLeft, Bug, Check, Focus, GitBranch, GitCompare, ListChecks, Monitor, Play, Plus, Square, Terminal, Trash2, TriangleAlert, WandSparkles } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { CompareEditor } from '@/components/ide/CompareEditor';
import { ConsolePanel, ProblemsPanel, type Failure, type LogLine } from '@/components/ide/ConsolePanel';
import { CODE_CHANGED, ErrorPanel } from '@/components/ide/ErrorPanel';
import { DebugPanel } from '@/components/ide/DebugPanel';
import { EditorSettings, prefOptions, SettingRow } from '@/components/ide/EditorSettings';
import { GitTerminal } from '@/components/ide/GitTerminal';
import { LivePreview } from '@/components/ide/LivePreview';
import { jumpTo, setRunMarkers } from '@/components/ide/markers';
import { defineStudioTheme, STUDIO_EDITOR_OPTIONS, STUDIO_FONT, STUDIO_THEME } from '@/components/ide/monacoTheme';
import { IDLE, RunStatusPill, type RunState } from '@/components/ide/RunStatus';
import { followSavedLook } from '@/components/ide/savedLook';
import { savedSound } from '@/components/ide/savedSound';
import { ActivityBar, changeCount, DebugSide, Examples, Explorer, FileIcon, GitSide, SideFrame } from '@/components/ide/SidePanels';
import { LANGUAGES, READS_INPUT, requestedLanguage, STARTER_PROJECTS } from '@/components/ide/starters';
import { formatEditor } from '@/components/ide/tidyCode';
import { Tool } from '@/components/ide/Tool';
import { useDebugger } from '@/components/ide/useDebugger';
import { useGit } from '@/components/ide/useGit';
import { useReturnFocus } from '@/components/ide/useReturnFocus';
import { useIdeLayout, useSize, type SidePanel } from '@/components/ide/useIdeLayout';
import type { Tree } from '@/components/ide/virtualGit';
import { buildPage, pageOf } from '@/components/ide/webPage';
import {
  addHandoff, cloneWorkspace, completeName, freeName, isFull, loadWorkspace, makeFile, MAX_FILES, nameProblem, saveWorkspace, takeHandoff,
  type IdeFile, type Workspace,
} from '@/components/ide/workspace';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EmptyState } from '@/components/ui/Status';
import { SplitHandle } from '@/components/ui/SplitHandle';
import { playCompileStart, playError, playTestResults, setMasterVolume } from '@/lib/audio';
import { execute, usesWasm, type RunError } from '@/lib/codeRunner';
import { explainError, parseDiagnostics, splitRunError, type Diagnostic } from '@/lib/diagnostics';
import type { CodingLanguage } from '@/store/useGameStore';

const AUTOSAVE_DELAY_MS = 400;
/** Below this width the dock moves under the editor. */
const SIDE_BY_SIDE = 760;
const MIN_PANE = 300;
const MIN_ROW = 140;

type DockTab = 'preview' | 'output' | 'problems' | 'debug' | 'git';
const SIDE_TITLES: Record<SidePanel, string> = { files: 'Explorer', examples: 'Code examples', debug: 'Step debugger', git: 'Source control' };

const note = (text: string): LogLine[] => [{ kind: 'note', text }];
const printed = (text: string): LogLine[] => text.split('\n').map((line) => ({ kind: 'log', text: line }));

function SaveBadge({ state }: { state: 'saving' | 'saved' | 'failed' }) {
  if (state === 'failed') {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 text-bad">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
        Not saved: browser storage is full or blocked. Download your code to keep it.
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {state === 'saved' ? <>Autosaved <Check className="size-3.5 text-ok" aria-hidden="true" /></> : 'Saving…'}
    </span>
  );
}

export default function KeyCraftIde() {
  const [checks,setChecks]=useState<string[]>([]);
  const [checking,setChecking]=useState(false);
  /** Runs a small sum in every engine and compares it with the known result. */
  async function verifyOffline(){
    setChecking(true);
    setChecks([]);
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
  const [lang,setLang]=useState<CodingLanguage>('web');
  const hasMonaco = 'monaco' in window;
  const [plain, setPlain] = useState(!hasMonaco);
  const [layout, setLayout] = useIdeLayout();
  const [mainRef, main] = useSize<HTMLDivElement>();
  useLayoutEffect(followSavedLook, []);
  const closeOnPhone = () => {
    if (window.innerWidth < 768) setLayout({ side: null });
  };
  const [filesByLang, setFilesByLang] = useState<Workspace>(() => cloneWorkspace(STARTER_PROJECTS));
  const [focus,setFocus] = useState(false);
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
      if (added.index >= 0) {
        setActiveFileIdx(added.index);
        setLogs(note(`Opened ${restored[handoff.lang][added.index].name} from the Studio.`));
      } else {
        setTab('output');
        setLogs(note(`${handoff.name} was not added: this project already has ${MAX_FILES} files. Delete one, then open it again.`));
      }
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
  const [logs, setLogs] = useState<LogLine[]>(() => note('Ready. Select Run to execute your code.'));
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
        else {
          const { kind } = e.data;
          setLogs((old) => [...old.slice(-199), { kind: kind === 'warn' || kind === 'error' ? kind : 'log', text: line }]);
        }
      }
    }
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[preview]);

  const [tab, setTab] = useState<DockTab>('preview');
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
  const workbench = useRef<HTMLDivElement>(null);
  const returnFocus = useReturnFocus(workbench, () => plainRef.current ?? editorRef.current, debug.active);
  const startDebug = () => {
    endRun(IDLE);
    setRunError(null);
    setComparing(false);
    setFocus(false);
    setTab('debug');
    closeOnPhone();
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

  // Text typed quickly comes back from React a moment late. Writing that older text into the editor would eat
  // letters, so only a change from somewhere else (Git, Reset) is applied.
  const echoes = useRef<string[]>([]);
  const applying = useRef(false);
  useEffect(() => {
    const at = echoes.current.indexOf(activeFile.content);
    if (at >= 0) {
      echoes.current.splice(0, at + 1);
      return;
    }
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model || model.getValue() === activeFile.content) return;
    applying.current = true;
    editor.pushUndoStop();
    editor.executeEdits('studio', [{ range: model.getFullModelRange(), text: activeFile.content, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    applying.current = false;
  }, [activeFile.content]);
  useEffect(() => {
    echoes.current = [];
  }, [folder, activeFile.name]);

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
      setCursor({ lineNumber: jump.line, column: jump.column });
    } else if (editorRef.current) jumpTo(editorRef.current, jump);
    setJump(null);
  }, [jump]);

  const handleSwitchLang = (next: CodingLanguage) => {
    endRun(IDLE);git.closePractice();setComparing(false);setNaming(null);setLang(next);
    setPreview(null);
    setActiveFileIdx(0);
    setRunError(null);
    setTab((old) => (old === 'git' || old === 'problems' ? old : next === 'web' ? 'preview' : 'output'));
    setLogs(note(`${LANGUAGES.find(({ id }) => id === next)!.label} is ready. Select Run to execute.`));
  };

  const handleRun = async (lines = stdin) => {
    if (practice) return;
    debug.stop();
    setTab(lang === 'web' ? 'preview' : 'output');
    closeOnPhone();
    setFocus(false);
    const { soundEnabled, volume } = savedSound();
    setMasterVolume(volume);
    playCompileStart(soundEnabled);
    endRun({ phase: 'running', wasm: lang !== 'web' && usesWasm(lang) });
    setRunError(null);
    if (lang === 'web') {
      setLogs(note('Running in an isolated preview.'));
      setPreview({html:buildPage(files,activeFile),start:performance.now(),files});
      return;
    }
    const controller=new AbortController();
    run.current=controller;setLogs(note('Starting runtime…'));
    const start=performance.now();
    try {
      const result = await execute(lang, activeFile.content, lines, controller.signal, '', lang === 'python');
      if (run.current !== controller) return;
      const output = result.trimEnd();
      setLogs(output ? printed(output) : note('Finished without output.'));
      setRunState({ phase: 'finished', ms: Math.round(performance.now() - start) });
      playTestResults(soundEnabled, 1, 1);
    } catch (err) {
      if (run.current !== controller) return;
      const { stdout, report } = splitRunError(lang, err as RunError);
      if (lang === 'python' && /EOFError: no more input\s*$/.test(report)) {
        const output = stdout.split('\n');
        const label = output.pop() || 'Enter a value';
        setLogs(output.length ? printed(output.join('\n')) : []);
        setPrompt({ lines, label });
        setRunState({phase:'input'});
        run.current = null;
        return;
      }
      playError(soundEnabled);
      const [at] = parseDiagnostics(lang, report, activeFile.content);
      setLogs(stdout.trimEnd() ? printed(stdout.trimEnd()) : []);
      setRunError({ ...explainError(lang, report), ...(at && { message: at.message, hint: at.hint }), raw: report, file: activeFile.name, at });
      setRunState({ phase: 'failed' });
    }
    run.current = null;
  };

  const latestRun = useRef(handleRun);
  latestRun.current = handleRun;
  const latestText = useRef(activeFile.content);
  latestText.current = activeFile.content;
  /** Ctrl+Enter right after a letter must not run the text from before it. */
  const runWhenSettled = (tries = 20) => {
    const text = editorRef.current?.getValue();
    if (text === undefined || text === latestText.current || !tries) void latestRun.current();
    else setTimeout(() => runWhenSettled(tries - 1), 10);
  };

  const handleStop = () => {
    endRun({ phase: 'stopped' });
    if (lang === 'web') setPreview(null);
    setLogs(note('Stopped.'));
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
    if (!e.repeat) runWhenSettled();
  };
  const startNew = () => {
    closeOnPhone();
    setNaming({ mode: 'new', value: '', problem: null });
  };
  /** An example becomes a file of its own, so nothing the user wrote is replaced. */
  const addExample = (name: string, code: string) => {
    if (isFull(project)) return;
    if (practice) openPractice(null);
    const stem = name.replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '') || 'example';
    const fresh = freeName(completeName(lang, 'example-' + stem), project.map((file) => file.name));
    setFilesByLang((prev) => ({ ...prev, [lang]: [...prev[lang], makeFile(lang, fresh, code)] }));
    setActiveFileIdx(project.length);
    setComparing(false);
    closeOnPhone();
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
    setLogs(note('The starter template is back.'));
  };
  const confirmReset = () => {
    const kept = extraFiles.length ? ` ${extraFiles.map((file) => file.name).join(', ')} will stay.` : '';
    const names = starterNames.join(', ');
    if (window.confirm(`Reset ${names} to the starter template? Your code in ${starterNames.length > 1 ? 'these files' : 'this file'} will be replaced.${kept}`)) handleReset();
  };
  const needsInput = !stdin && Boolean(READS_INPUT[lang]?.test(activeFile.content));
  const framed = window.parent !== window;
  const dockTab = tab === 'preview' && lang !== 'web' ? 'output' : tab;
  const logCount = logs.filter((line) => line.kind !== 'note').length;
  const errorCount = logs.filter((line) => line.kind === 'error').length + (runError ? 1 : 0);
  const errorPanel = runError && (
    <ErrorPanel
      message={runError.message}
      hint={runError.hint}
      raw={runError.raw}
      line={runError.at?.line}
      column={runError.at?.column}
      fileName={files.length > 1 ? runError.file : undefined}
      noLine={runError.noLine}
      onJump={handleJump}
    />
  );
  const beside = main.width >= SIDE_BY_SIDE;
  const room = beside ? main.width - MIN_PANE : main.height - MIN_ROW;
  const smallest = beside ? MIN_PANE : MIN_ROW;
  const usual = Math.round((beside ? main.width : main.height) * (beside ? 0.44 : 0.5));
  const dockSize = Math.max(smallest, Math.min(Math.max(smallest, room), (beside ? layout.width : layout.height) ?? usual));
  const crowded = lang === 'web' ? '@max-xl:sr-only' : '@max-md:sr-only';
  const name = (id: DockTab, text: string) => <span className={id === dockTab ? '' : crowded}>{text}</span>;
  const count = (n: number) => n > 0 && <span className="ui-num text-xs text-ink-3">{n}</span>;
  const dockTabs = [
    ...(lang === 'web' ? [{ id: 'preview' as const, label: name('preview', 'Preview'), title: 'Live Preview', icon: <Monitor aria-hidden="true" /> }] : []),
    { id: 'output' as const, label: <>{name('output', 'Console')}{count(logCount)}</>, title: lang === 'web' ? 'Console' : 'Console & Stdin', icon: <Terminal aria-hidden="true" /> },
    { id: 'problems' as const, label: <>{name('problems', 'Problems')}{count(runError ? 1 : 0)}</>, title: 'Problems', icon: <ListChecks aria-hidden="true" /> },
    { id: 'debug' as const, label: name('debug', 'Debug'), title: 'Step Watch & Call Stack', icon: <Bug aria-hidden="true" /> },
    { id: 'git' as const, label: name('git', 'Git'), title: 'Git Terminal & Commit Graph', icon: <GitBranch aria-hidden="true" /> },
  ].map((item) => ({ ...item, controls: 'ide-dock' }));
  const jumpToLine = (line: number) => {
    closeOnPhone();
    setComparing(false);
    setJump({ line, column: 1, message: '', hint: '' });
  };

  return (
    <div ref={workbench} tabIndex={-1} className="flex h-dvh w-full flex-col overflow-hidden bg-canvas font-sans text-ink outline-none" onKeyDownCapture={handleRunKeys}>
      <header className="ui-workbar relative z-30 flex-wrap gap-x-3 gap-y-1.5 px-2 max-lg:py-1.5 md:px-3">
        {(framed || location.hash.startsWith('#/ide')) && (
          <a target="_top" href={framed ? '/' : '#/'} className="ui-icon-btn" data-tip="Back to Studio" data-side="right" aria-label="Back to Studio">
            <ArrowLeft aria-hidden="true" />
          </a>
        )}
        <div className="mr-auto min-w-0">
          <h1 className="truncate text-sm leading-tight font-semibold">KeyCraft IDE</h1>
          <p className="ui-micro truncate max-sm:hidden">{LANGUAGES.find((item) => item.id === lang)!.engine}</p>
        </div>
        <SegmentedTabs
          kind="filter"
          label="Language"
          className="max-lg:order-last max-lg:w-full max-lg:justify-center max-sm:[&>.ui-tab]:px-1.5"
          value={lang}
          onChange={handleSwitchLang}
          items={LANGUAGES.map(({ id, label }) => ({ id, label: <span className="-ml-2">{label}</span>, icon: <LanguageLogo lang={id} size={15} /> }))}
        />
        <div className="flex items-center gap-2 lg:ml-auto">
          <RunStatusPill state={runState} className="max-sm:hidden" />
          <Button
            size="sm"
            className="min-h-[34px] max-md:size-10 max-md:p-0 aria-pressed:border-(--accent-line) aria-pressed:bg-accent-soft"
            disabled={!debug.available || busy}
            aria-pressed={debug.active}
            title={debug.available ? 'Run line by line and watch the variables. F9 sets a breakpoint.' : 'Open a JavaScript or Python file to debug it'}
            icon={<Bug aria-hidden="true" />}
            onClick={(e) => {
              if (debug.active) {
                debug.stop();
                returnFocus(e);
              } else {
                returnFocus(e, 'workbench');
                startDebug();
              }
            }}
          >
            <span className="max-md:sr-only">{debug.active ? 'Stop Debug' : 'Step Debug'}</span>
          </Button>
          <Button
            size="sm"
            variant={busy ? 'danger' : 'primary'}
            className="min-h-[34px] max-md:min-h-10"
            disabled={Boolean(practice)}
            title={practice ? 'Practice files are plain text' : undefined}
            icon={busy ? <Square className="fill-current" aria-hidden="true" /> : <Play className="fill-current" aria-hidden="true" />}
            onClick={(e) => {
              returnFocus(e);
              if (busy) handleStop();
              else void handleRun();
            }}
          >
            {busy ? 'Stop' : 'Run'}
            {!busy && <kbd aria-hidden="true" className="text-xs opacity-75 max-md:hidden">Ctrl ↵</kbd>}
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 max-md:flex-col-reverse">
        {!focus && <ActivityBar open={layout.side} onChange={(side) => setLayout({ side })} debugging={debug.active} changed={changeCount(git.world)} />}
        <div className="relative flex min-h-0 min-w-0 flex-1">
          {!focus && layout.side && (
            <SideFrame title={SIDE_TITLES[layout.side]} onClose={() => setLayout({ side: null })}>
              {layout.side === 'files' && (
                <Explorer
                  files={files}
                  active={activeFile}
                  practice={Boolean(practice)}
                  note={
                    practice ? 'Practice files. Use the terminal to add or remove them.'
                    : files.length < 2 ? ''
                    : lang === 'web' ? 'Run builds one page: the open HTML file (or the first), plus every CSS and JS file in tab order.'
                    : `Run executes only the open file, ${activeFile.name}. Files here cannot import each other.`
                  }
                  onOpen={(index) => {
                    openFile(index);
                    closeOnPhone();
                  }}
                  onNew={startNew}
                  onRename={() => {
                    closeOnPhone();
                    setNaming({ mode: 'rename', value: activeFile.name, problem: null });
                  }}
                  onDelete={deleteFile}
                  onDownload={downloadFiles}
                  onReset={confirmReset}
                  onCheck={verifyOffline}
                  onClearChecks={() => setChecks([])}
                  checking={checking}
                  busy={busy}
                  checks={checks}
                />
              )}
              {layout.side === 'examples' && <Examples key={lang} lang={lang} full={isFull(project)} onAdd={addExample} />}
              {layout.side === 'debug' && <DebugSide debug={debug} busy={busy} onStart={startDebug} onJump={jumpToLine} />}
              {layout.side === 'git' && (
                <GitSide
                  git={git}
                  onTerminal={() => {
                    closeOnPhone();
                    setTab('git');
                  }}
                  onMission={(id) => {
                    closeOnPhone();
                    setTab('git');
                    openPractice(id);
                  }}
                />
              )}
            </SideFrame>
          )}

          <div ref={mainRef} className={`flex min-h-0 min-w-0 flex-1 ${beside ? '' : 'flex-col'}`}>
            <section aria-label="Editor" className="@container flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="relative z-20 flex h-10 shrink-0 items-stretch border-b border-line-subtle bg-surface-1">
                <div role="group" aria-label="Open files" className="flex min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto">
                  {files.map((file, index) => (
                    <button
                      key={file.name}
                      type="button"
                      aria-pressed={file === activeFile}
                      onClick={(e) => {
                        returnFocus(e);
                        openFile(index);
                      }}
                      className="flex shrink-0 items-center gap-2 border-r border-b-2 border-line-subtle border-b-transparent px-3 font-mono text-[13px] text-ink-3 -outline-offset-2 hover:text-ink aria-pressed:border-b-accent aria-pressed:bg-canvas aria-pressed:text-ink"
                    >
                      <FileIcon file={file} />
                      {file.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="New file"
                    className="grid w-10 shrink-0 place-items-center text-ink-3 -outline-offset-2 hover:text-ink disabled:opacity-40"
                    disabled={isFull(files) || Boolean(practice)}
                    title={practice ? 'Use the terminal to add practice files' : isFull(files) ? 'This workspace is full' : 'New file'}
                    onClick={startNew}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div role="toolbar" aria-label="Editor tools" className="flex shrink-0 items-center gap-0.5 px-1">
                  <Tool
                    label="Diff"
                    tip={comparing ? 'Back to editing' : starter ? 'Compare with Starter' : 'This file has no starter version'}
                    icon={<GitCompare aria-hidden="true" />}
                    disabled={!hasMonaco || !starter}
                    aria-pressed={comparing}
                    onClick={(e) => {
                      returnFocus(e, comparing ? 'editor' : 'workbench');
                      toggleCompare();
                    }}
                  />
                  <Tool
                    label="Format"
                    tip="Tidy up the code"
                    icon={<WandSparkles aria-hidden="true" />}
                    disabled={plain || comparing || Boolean(practice)}
                    onClick={(e) => {
                      returnFocus(e);
                      if (editorRef.current) formatEditor(editorRef.current);
                    }}
                  />
                  <IconButton label="Focus" shortcut="editor only" side="end" aria-pressed={focus} onClick={() => setFocus(!focus)}>
                    <Focus aria-hidden="true" />
                  </IconButton>
                  <EditorSettings prefs={layout} onChange={setLayout}>
                    <SettingRow label="Plain text" note="A simple text box instead of the code editor" checked={plain} disabled={!hasMonaco} onChange={setPlain} />
                  </EditorSettings>
                </div>
              </div>
              {naming && (
                <form
                  className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line-subtle bg-surface-1 px-3 py-2 text-[13px]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitName();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setNaming(null);
                  }}
                >
                  <label className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-ink-2">
                    <span className="shrink-0">{naming.mode === 'new' ? 'New file' : 'New name'}</span>
                    <input
                      autoFocus
                      key={naming.mode}
                      className="ui-input min-h-9 flex-1 font-mono md:text-[13px]"
                      value={naming.value}
                      placeholder={LANGUAGES.find((item) => item.id === lang)!.fileHint}
                      aria-invalid={Boolean(naming.problem)}
                      aria-describedby={naming.problem ? 'file-name-problem' : undefined}
                      onChange={(e) => setNaming({ ...naming, value: e.target.value, problem: null })}
                    />
                  </label>
                  <Button type="submit" size="sm" className="min-h-9">{naming.mode === 'new' ? 'Create' : 'Rename'}</Button>
                  <Button size="sm" variant="ghost" className="min-h-9" onClick={() => setNaming(null)}>Cancel</Button>
                  {naming.problem && <p id="file-name-problem" role="alert" className="w-full text-bad">{naming.problem}</p>}
                </form>
              )}
              {practice && (
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line-subtle bg-info-soft px-3 py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1">Practice files for the Git terminal. Your project is not touched.</span>
                  <Button size="sm" onClick={() => openPractice(null)}>Back to your project</Button>
                </div>
              )}
              {debug.notice && (
                <p role="status" className="flex shrink-0 items-center gap-2 border-b border-line-subtle bg-warn-soft px-3 py-1.5 text-[13px]">
                  <TriangleAlert className="size-4 shrink-0 text-warn" aria-hidden="true" />
                  {debug.notice}
                </p>
              )}
              <div className="relative min-h-0 flex-1">
                {/* The editor stays mounted under the diff, which keeps its cursor, scroll and undo history. */}
                {comparing && starter && (
                  <div className="absolute inset-0 z-10">
                    <CompareEditor
                      key={lang + '/' + activeFile.name}
                      original={starter.content}
                      modified={activeFile.content}
                      language={activeFile.monacoLang}
                      fontSize={layout.fontSize}
                      wordWrap={layout.wrap}
                    />
                  </div>
                )}
                <div className="h-full" style={{ visibility: comparing ? 'hidden' : 'visible' }}>
                  {plain ? (
                    <textarea
                      ref={plainRef}
                      data-source-editor=""
                      aria-label="Source editor"
                      spellCheck={false}
                      value={activeFile.content}
                      wrap={layout.wrap ? 'soft' : 'off'}
                      className="block h-full w-full resize-none bg-canvas p-4 text-ink -outline-offset-2"
                      style={{ fontFamily: STUDIO_FONT, fontSize: layout.fontSize, lineHeight: 1.6 }}
                      onChange={(e) => changeContent(e.currentTarget.value)}
                      onSelect={(e) => {
                        const { value, selectionStart } = e.currentTarget;
                        const before = value.slice(0, selectionStart).split('\n');
                        setCursor({ lineNumber: before.length, column: before.at(-1)!.length + 1 });
                      }}
                    />
                  ) : (
                    <Editor
                      height="100%"
                      path={folder + '/' + activeFile.name}
                      onMount={handleEditorMount}
                      language={activeFile.monacoLang}
                      defaultValue={activeFile.content}
                      theme={STUDIO_THEME}
                      beforeMount={defineStudioTheme}
                      onChange={(value = '') => {
                        if (applying.current) return;
                        echoes.current.push(value);
                        changeContent(value);
                      }}
                      options={{ ...STUDIO_EDITOR_OPTIONS, ...prefOptions(layout), lineNumbersMinChars: 3, glyphMargin: debug.available, tabSize: lang === 'python' ? 4 : 2 }}
                    />
                  )}
                </div>
              </div>
              <div className="ui-micro flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-x-3 border-t border-line-subtle bg-surface-1 px-3 py-1">
                <span>Ln {cursor.lineNumber}, Col {cursor.column}</span>
                <SaveBadge state={saveState} />
                <span className="@max-md:hidden">{activeFile.content.split('\n').length === 1 ? '1 line' : `${activeFile.content.split('\n').length} lines`} · {activeFile.monacoLang}</span>
              </div>
            </section>

            {!focus && (
              <SplitHandle
                axis={beside ? 'x' : 'y'}
                label="Editor and panel size"
                value={dockSize}
                min={smallest}
                max={Math.max(smallest, room)}
                initial={usual}
                onChange={(size) => setLayout(beside ? { width: size } : { height: size })}
              />
            )}
            {/* Hidden, not removed: a running preview keeps its state in focus mode and behind other tabs. */}
            <section
              aria-label="Panel"
              className={`${focus ? 'hidden' : 'flex'} @container min-h-0 min-w-0 shrink-0 flex-col bg-canvas`}
              style={beside ? { width: dockSize } : { height: dockSize }}
            >
              <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line-subtle bg-surface-1 px-1.5">
                <SegmentedTabs label="Panel" items={dockTabs} value={dockTab} onChange={setTab} className="min-w-0" />
                {dockTab === 'output' && (
                  <IconButton
                    label="Clear Console"
                    side="end"
                    className="ml-auto"
                    onClick={(e) => {
                      returnFocus(e);
                      setLogs([]);
                      setRunError(null);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                )}
              </div>
              <div id="ide-dock" role="tabpanel" aria-label={dockTabs.find((item) => item.id === dockTab)!.title} className="flex min-h-0 flex-1 flex-col">
                {lang === 'web' && (
                  <div className={(dockTab === 'preview' ? 'flex' : 'hidden') + ' min-h-0 flex-1 flex-col'}>
                    <LivePreview
                      preview={preview}
                      frame={frame}
                      page={pageOf(files, activeFile)?.name ?? 'page.html'}
                      logs={logCount}
                      errors={errorCount}
                      onReload={() => void handleRun()}
                      onConsole={() => setTab('output')}
                    />
                    {errorPanel && <div className="max-h-[45%] shrink-0 overflow-y-auto border-t border-line-subtle p-2">{errorPanel}</div>}
                  </div>
                )}
                {dockTab === 'output' && (
                  <ConsolePanel
                    logs={logs}
                    error={errorPanel}
                    stdin={lang === 'web' ? undefined : { value: stdin, onChange: setInput, wanted: needsInput }}
                    prompt={
                      prompt && {
                        label: prompt.label,
                        onAnswer: (answer) => {
                          const before = prompt.lines && !prompt.lines.endsWith('\n') ? prompt.lines + '\n' : prompt.lines;
                          void handleRun(before + answer + '\n');
                        },
                      }
                    }
                  />
                )}
                {dockTab === 'problems' && <ProblemsPanel failure={runError} onJump={handleJump} />}
                {dockTab === 'debug' &&
                  (debug.active ? (
                    <DebugPanel debug={debug} language={activeFile.monacoLang} code={activeFile.content} cursorLine={cursor.lineNumber} onJump={jumpToLine} />
                  ) : (
                    <EmptyState
                      icon={<Bug aria-hidden="true" />}
                      title="Step Debug is not running"
                      action={<Button disabled={!debug.available || busy} icon={<Bug aria-hidden="true" />} onClick={startDebug}>Start debugging</Button>}
                    >
                      {debug.available ? 'Variables, watches and the call stack show up here.' : 'Open a JavaScript or Python file to debug it.'}
                    </EmptyState>
                  ))}
                {dockTab === 'git' && <div className="min-h-0 flex-1"><GitTerminal git={git} onPractice={openPractice} /></div>}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
