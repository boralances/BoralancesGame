'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Editor, { loader, type Monaco, type OnMount } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import { Bug, Code2, GitCompare, RotateCcw } from 'lucide-react';
import type { CodingEditorState, CodingInitialFile } from './types';
import {LanguageLogo} from '@/components/icons/LanguageLogo';
import RunLab, { type RunLabHandle } from './RunLab';
import { jumpTo, setRunMarkers } from '@/components/ide/markers';
import type { Diagnostic } from '@/lib/diagnostics';
import { CompareEditor } from '@/components/ide/CompareEditor';
import { DebugPanel, DebugStyles } from '@/components/ide/DebugPanel';
import { useDebugger } from '@/components/ide/useDebugger';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { useWorkspaceAccess } from '@/lib/creations';
import { useGameStore, useHydrated } from '@/store/useGameStore';

loader.config({paths:{vs:'/monaco'}});
interface CodingSandboxProps {
  initialFile?: CodingInitialFile;
  resetSignal?: number;
  onStateChange?: (state: CodingEditorState) => void;
}

const DEFAULT_FILE: CodingInitialFile = {
  filename: 'playerController.ts',
  language: 'typescript',
  code: `// Free VS Code Sandbox — try Alt+Up/Down, Ctrl+/, Shift+Alt+Down, Ctrl+D
function updatePlayer(deltaTime: number) {
  const speed = 420;
  const velocity = speed * deltaTime;
  console.log('Velocity:', velocity);
  return velocity;
}
updatePlayer(0.5);
`,
  initialCursorLine: 5,
  initialCursorColumn: 3,
};

export default function CodingSandbox({
  initialFile,
  resetSignal = 0,
  onStateChange,
}: CodingSandboxProps) {
  const hydrated = useHydrated();
  const editorFontSize = useGameStore((s) => s.editorFontSize);
  const safeFontSize = hydrated ? editorFontSize : 15;
  const [localFontSize, setLocalFontSize] = useState<number | null>(null);
  const [minimapEnabled, setMinimapEnabled] = useState(false);
  const [wordWrapEnabled, setWordWrapEnabled] = useState(false);
  const activeFontSize = localFontSize ?? safeFontSize;
  const file = initialFile ?? DEFAULT_FILE;
  const startCode = file.startCode ?? file.code;
  const [buffer,setBuffer] = useState(startCode);
  const [comparing, setComparing] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Keyed on the content, so a parent that rebuilds an equal file object keeps the user's code.
  useEffect(() => {
    setBuffer(startCode);
    setComparing(false);
  }, [file.filename, startCode, resetSignal]);
  const live=file.language!=='css';
  const results = live?undefined:file.test?.(buffer);
  const editorRef = useRef<MonacoTypes.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const lab = useRef<RunLabHandle>(null);
  const showDiagnostics = useCallback((items: Diagnostic[]) => {
    const model = editorRef.current?.getModel();
    if (monacoRef.current && model) setRunMarkers(monacoRef.current, model, items);
  }, []);
  // Lessons keep their own run and check flow, so only the free sandbox has the debugger.
  const debug = useDebugger({ id: file.filename, language: initialFile ? '' : file.language, code: buffer, stdin: file.stdin });
  const [cursorInfo, setCursorInfo] = useState({ line: file.initialCursorLine, col: 1, selections: 1 });
  const [lastKeyBadge, setLastKeyBadge] = useState<string | null>(null);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const emitSnapshot = useCallback((lastShortcut: string | null = null) => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;

    const code = model.getValue();
    setBuffer(code);
    const lines = code.split(/\r?\n/);
    const position = editor.getPosition() ?? { lineNumber: 1, column: 1 };
    const rawSelections = editor.getSelections() ?? [];
    const selections = rawSelections.map((sel) => ({
      startLine: sel.startLineNumber,
      startColumn: sel.startColumn,
      endLine: sel.endLineNumber,
      endColumn: sel.endColumn,
      text: model.getValueInRange(sel),
    }));

    setCursorInfo({
      line: position.lineNumber,
      col: position.column,
      selections: Math.max(1, selections.length),
    });

    onStateChangeRef.current?.({
      code,
      lines,
      cursorLine: position.lineNumber,
      cursorColumn: position.column,
      selections,
      lastShortcut,
    });
  }, [file.test]);

  const handleBeforeMount = (monaco: Monaco) => {
    monaco.editor.defineTheme('keycraft-studio-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'keyword', foreground: '38bdf8', fontStyle: 'bold' },
        { token: 'string', foreground: '34d399' },
        { token: 'number', foreground: 'fb923c' },
        { token: 'type', foreground: 'a78bfa' },
      ],
      colors: {
        'editor.background': '#0b1020',
        'editor.foreground': '#e2e8f0',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#38bdf8',
        'editor.lineHighlightBackground': '#1e293b66',
        'editor.selectionBackground': '#0ea5e944',
        'editorCursor.foreground': '#22d3ee',
      },
    });
  };

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setMounted(true);
    debug.attach(editor, monaco);
    editor.onDidDispose(() => {
      if (editorRef.current === editor) editorRef.current = null;
    });
    editor.setPosition({
      lineNumber: file.initialCursorLine,
      column: file.initialCursorColumn ?? 1,
    });
    editor.focus();

    editor.onDidChangeModelContent(() => {
      showDiagnostics([]);
      emitSnapshot('content-change');
    });

    editor.onDidChangeCursorSelection(() => {
      emitSnapshot('selection-change');
    });

    // Passive key listener for status bar badge (NEVER blocks Monaco native commands)
    editor.onKeyDown((e) => {
      const parts: string[] = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.metaKey) parts.push('⌘');
      if (e.shiftKey) parts.push('Shift');
      if (e.altKey) parts.push('Alt');
      const label = e.browserEvent.key;
      if (!['Control', 'Meta', 'Shift', 'Alt'].includes(label)) {
        parts.push(label.length === 1 ? label.toUpperCase() : label);
      }
      if (parts.length > 0) {
        setLastKeyBadge(parts.join(' + '));
      }
    });
  };

  // Reset editor buffer & cursor when lesson challenge changes
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (model && model.getValue() !== startCode) {
      model.setValue(startCode);
    }
    editor.setPosition({
      lineNumber: file.initialCursorLine,
      column: file.initialCursorColumn ?? 1,
    });
    editor.focus();
  }, [file.filename, startCode, file.initialCursorLine, file.initialCursorColumn, resetSignal]);

  useWorkspaceAccess('coding', initialFile || !mounted ? null : {
    read: () => editorRef.current?.getValue() ?? buffer,
    open: (data) => {
      const model = editorRef.current?.getModel();
      if (typeof data !== 'string' || !model) throw new Error('This creation is not code.');
      setComparing(false);
      // An edit, not setValue, so Ctrl+Z brings the previous code back.
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text: data }], () => null);
    },
  });

  const toggleCompare = () => {
    if (comparing) requestAnimationFrame(() => editorRef.current?.focus());
    setComparing(!comparing);
  };

  const handleReset = () => {
    setComparing(false);
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (model) {
      model.setValue(file.code);
    }
    editor.setPosition({
      lineNumber: file.initialCursorLine,
      column: file.initialCursorColumn ?? 1,
    });
    // After the diff is gone: a hidden editor cannot take focus.
    requestAnimationFrame(() => editorRef.current?.focus());
  };

  const handleJump = (item: Diagnostic) => {
    setComparing(false);
    // After the diff is gone: a hidden editor cannot take focus.
    requestAnimationFrame(() => editorRef.current && jumpTo(editorRef.current, item));
  };

  /** Capture phase, so Monaco does not also insert a line. F5 still reloads when focus is elsewhere. */
  const handleRunKeys = (e: React.KeyboardEvent) => {
    if (debug.handleKey(e, cursorInfo.line)) return;
    const wanted = e.key === 'F5' ? !e.ctrlKey && !e.metaKey && !e.shiftKey : e.key === 'Enter' && (e.ctrlKey || e.metaKey);
    if (!wanted || !lab.current) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    debug.stop();
    lab.current.run();
  };

  return (
    <div className="code-room flex flex-col w-full h-full bg-[#0b1020]" onKeyDownCapture={handleRunKeys}>
      {/* VS Code Studio Tab Bar */}
      <div className="flex items-center justify-between gap-3 px-3 py-1.5 bg-[#0f1629] border-b border-white/10 select-none">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-t-lg bg-[#0b1020] border-t border-x border-emerald-400/35 text-xs font-mono font-semibold text-emerald-200">
            <Code2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{file.filename}</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] font-mono uppercase text-slate-400 border border-white/10">
            {file.language === 'cpp'
              ? 'C++ / UE5'
              : file.language === 'python'
              ? 'Python'
              : file.language === 'go'
              ? 'Go'
              : file.language === 'html'
              ? 'HTML5'
              : file.language === 'css'
              ? 'CSS3'
              : file.language === 'javascript'
              ? 'JavaScript'
              : 'TypeScript'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          {debug.available && (
            <button
              type="button"
              aria-pressed={debug.active}
              title="Run line by line and watch the variables. F9 sets a breakpoint."
              onClick={(e) => {
                blurOnClick(e);
                setComparing(false);
                if (debug.active) debug.stop();
                else void debug.start();
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
                debug.active
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Bug className="w-3 h-3" aria-hidden="true" />
              {debug.active ? 'Stop Debug' : 'Step Debug'}
            </button>
          )}
          <button
            type="button"
            aria-pressed={comparing}
            onClick={(e) => {
              blurOnClick(e);
              toggleCompare();
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
              comparing
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <GitCompare className="w-3 h-3" />
            {comparing ? 'Back to editing' : 'Compare with Starter'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setMinimapEnabled((v) => !v);
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
              minimapEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            Minimap
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setWordWrapEnabled((v) => !v);
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
              wordWrapEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            Wrap
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setLocalFontSize((v) => Math.max(11, (v ?? safeFontSize) - 1));
            }}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-mono text-slate-300 border border-white/10"
            title="Decrease font size"
          >
            A-
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setLocalFontSize((v) => Math.min(20, (v ?? safeFontSize) + 1));
            }}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-mono text-slate-300 border border-white/10"
            title="Increase font size"
          >
            A+
          </button>
          <button
            type="button"
            disabled={comparing}
            onClick={(e) => {
              blurOnClick(e);
              editorRef.current?.getAction('editor.action.formatDocument')?.run();
            }}
            className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-[11px] font-mono text-cyan-200 border border-cyan-400/35 disabled:opacity-40"
          >
            Format
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              handleReset();
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 hover:text-white border border-white/10 transition"
          >
            <RotateCcw className="w-3 h-3" />
            Reset File
          </button>
        </div>
      </div>

      {/* A phone has no room for the run bar next to the debugger. */}
      {live&&<div className={debug.active?'hidden lg:contents':'contents'}>
        <RunLab key={file.filename+'\n'+startCode} file={file} code={buffer} pass={()=>emitSnapshot("runtime-pass")} ref={lab} onDiagnostics={showDiagnostics} onJump={handleJump}/>
      </div>}
      {results && <div className="border-b border-white/10 bg-slate-900 p-3">
        <div className="text-xs font-bold text-cyan-200 mb-2">Function tests · {results.filter(r=>r.value===r.expected).length} / {results.length} passed</div>
        <div className="flex flex-wrap gap-2">
          {results[0]?.feedback&&<p role="status" className="w-full text-xs text-amber-200">{results[0].feedback}</p>}
          {results.map((r,i)=><span key={i} className={'rounded-md px-2 py-1 font-mono text-[11px] '+(r.value===r.expected?'bg-emerald-950 text-emerald-200':'bg-slate-800 text-slate-200')}>
            {r.label} → {Number.isFinite(r.value)?r.value:'?'} / expected {r.expected}
          </span>)}
        </div>
      </div>}
      {debug.notice && <p role="status" className="shrink-0 px-3 py-1 bg-amber-950 border-b border-amber-400/30 text-[11px] text-amber-100">{debug.notice}</p>}
       {/* Real Monaco Editor */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      <div data-guide="editor" className="flex-1 min-h-0 min-w-0 relative">
        {/* The editor stays mounted under the diff: validation, cursor and undo all live in it. */}
        {comparing && (
          <div className="absolute inset-0 z-10">
            <CompareEditor
              original={file.code}
              modified={buffer}
              language={file.language}
              fontSize={activeFontSize}
              wordWrap={wordWrapEnabled}
              beforeMount={handleBeforeMount}
            />
          </div>
        )}
        <div className="h-full" style={{ visibility: comparing ? 'hidden' : 'visible' }}>
        <Editor
          height="100%"
          language={file.language}
          defaultValue={startCode}
          theme="keycraft-studio-dark"
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          options={{
            fontSize: activeFontSize,
            fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
            minimap: { enabled: minimapEnabled },
            wordWrap: wordWrapEnabled ? 'on' : 'off',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 16, bottom: 16 },
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            smoothScrolling: true,
            tabSize: file.language==='python'?4:2,
            detectIndentation:false,
            ...(debug.available && { glyphMargin: true }),
          }}
        />
        </div>
      </div>
      {debug.active && (
        <div className="flex-[2] min-h-0 lg:flex-none lg:w-[400px] border-t lg:border-t-0 lg:border-l border-white/10">
          <DebugPanel
            debug={debug}
            language={file.language}
            code={buffer}
            cursorLine={cursorInfo.line}
            onJump={(line) => handleJump({ line, column: 1, message: '', hint: '' })}
          />
        </div>
      )}
      </div>

      {debug.available && <DebugStyles />}
      {/* VS Code Bottom Status Bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-emerald-950/50 border-t border-emerald-400/20 text-[11px] font-mono text-emerald-200 select-none">
        <div className="flex items-center gap-4">
          <span>
            Ln {cursorInfo.line}, Col {cursorInfo.col}
          </span>
          <span className={cursorInfo.selections > 1 ? 'text-cyan-300 font-bold' : 'text-slate-400'}>
            {cursorInfo.selections} {cursorInfo.selections === 1 ? 'cursor' : 'cursors active'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {lastKeyBadge && (
            <span className="px-2 py-0.5 rounded bg-white/10 text-cyan-200 text-[10px]">
              Last: {lastKeyBadge}
            </span>
          )}
          <span className="text-slate-400">Spaces: {file.language==="python"?4:2} • UTF-8</span>
        </div>
      </div>
    </div>
  );
}
