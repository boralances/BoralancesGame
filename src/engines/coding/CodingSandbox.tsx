'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { loader, type Monaco, type OnMount } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import { Bug, GitCompare, RotateCcw, TriangleAlert, WandSparkles } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { CompareEditor } from '@/components/ide/CompareEditor';
import { DebugPanel } from '@/components/ide/DebugPanel';
import { EditorSettings, prefOptions } from '@/components/ide/EditorSettings';
import { jumpTo, setRunMarkers } from '@/components/ide/markers';
import { defineStudioTheme, STUDIO_EDITOR_OPTIONS, STUDIO_THEME } from '@/components/ide/monacoTheme';
import { formatEditor } from '@/components/ide/tidyCode';
import { Tool } from '@/components/ide/Tool';
import { useDebugger } from '@/components/ide/useDebugger';
import { DEFAULTS, useIdeLayout, useSize } from '@/components/ide/useIdeLayout';
import { useReturnFocus } from '@/components/ide/useReturnFocus';
import type { Runtime } from '@/lib/codeRunner';
import { useWorkspaceAccess } from '@/lib/creations';
import type { Diagnostic } from '@/lib/diagnostics';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import RunLab, { casesOf, makeProgram, type RunLabHandle } from './RunLab';
import { scoreText, TestResults } from './TestResults';
import type { CodingEditorState, CodingInitialFile } from './types';

loader.config({ paths: { vs: '/monaco' } });

interface CodingSandboxProps {
  initialFile?: CodingInitialFile;
  resetSignal?: number;
  onStateChange?: (state: CodingEditorState) => void;
}

const LANGUAGES: Record<CodingInitialFile['language'], string> = {
  cpp: 'C++', python: 'Python', go: 'Go', html: 'HTML', css: 'CSS', javascript: 'JavaScript', typescript: 'TypeScript',
};

const LAYOUT_KEY = 'keycraft-code-lab-layout-v1';
const LAYOUT = { ...DEFAULTS, side: null, wrap: false };

/** Spaces per level in the starter, so that Tab and Format keep its style. */
const indentOf = ({ code, language }: CodingInitialFile) => {
  const found = code.match(/^ {2,8}(?=\S)/gm)?.map((spaces) => spaces.length);
  return found ? Math.min(...found) : language === 'python' ? 4 : 2;
};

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
  const setEditorFontSize = useGameStore((s) => s.setEditorFontSize);
  const [layout, setLayout] = useIdeLayout(LAYOUT_KEY, LAYOUT);
  const prefs = { ...layout, fontSize: hydrated ? editorFontSize : 15 };
  const [workbench, room] = useSize<HTMLDivElement>();
  const file = initialFile ?? DEFAULT_FILE;
  const startCode = file.startCode ?? file.code;
  const [buffer, setBuffer] = useState(startCode);
  const [comparing, setComparing] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Keyed on the content, so a parent that rebuilds an equal file object keeps the user's code.
  useEffect(() => {
    setBuffer(startCode);
    setComparing(false);
  }, [file.filename, startCode, resetSignal]);
  const live = file.language !== 'css';
  const results = live ? undefined : file.test?.(buffer);
  const editorRef = useRef<MonacoTypes.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const lab = useRef<RunLabHandle>(null);
  const [runSlot, setRunSlot] = useState<HTMLElement | null>(null);
  const showDiagnostics = useCallback((items: Diagnostic[]) => {
    const model = editorRef.current?.getModel();
    if (monacoRef.current && model) setRunMarkers(monacoRef.current, model, items);
  }, []);
  // Tests call the learner's function, so without one of those calls there would be nothing to step through.
  const cases = useMemo(() => casesOf(file), [file]);
  const [call, setCall] = useState('');
  const debug = useDebugger({
    // Breakpoints of one exercise must not turn up in the next one that uses the same file name.
    id: file.filename + '\n' + file.code,
    language: file.language,
    code: buffer,
    stdin: file.stdin,
    terminal: file.language === 'python' && file.stdin === undefined && !cases,
  });
  const startDebug = () => {
    const wanted = lab.current?.failing() ?? (cases?.find((c) => c.expected !== 0) ?? cases?.[0])?.label ?? '';
    setCall(wanted);
    setComparing(false);
    lab.current?.close();
    void debug.start(undefined, wanted ? makeProgram(file.language as Runtime, buffer, [wanted]) : undefined);
  };
  const debugNote = [
    call && `The tests call your function, so Step Debug added ${call} below your code.`,
    file.stdin && `Input comes from the exercise (${file.stdin.trimEnd().split('\n').length === 1 ? 'one line' : `${file.stdin.trimEnd().split('\n').length} lines`}).`,
  ].filter(Boolean).join(' ');
  const returnFocus = useReturnFocus(workbench, () => editorRef.current, debug.active);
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
    if (debug.handleKey(e, cursorInfo.line, startDebug)) return;
    const wanted = e.key === 'F5' ? !e.ctrlKey && !e.metaKey && !e.shiftKey : e.key === 'Enter' && (e.ctrlKey || e.metaKey);
    if (!wanted || !lab.current) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    debug.stop();
    lab.current.run();
  };

  const modified = buffer !== file.code;
  const spaces = indentOf(file);
  return (
    <div ref={workbench} tabIndex={-1} className="@container flex h-full w-full flex-col bg-canvas font-sans outline-none" onKeyDownCapture={handleRunKeys}>
      {/* Above the editor, so that tooltips are not covered. */}
      <div role="toolbar" aria-label="Editor" className="ui-workbar relative z-20 gap-1.5 px-2 select-none @3xl:px-3">
        <div className="mr-auto flex min-w-0 items-center gap-2 self-stretch border-b-2 border-accent px-1.5">
          <LanguageLogo lang={file.language} size={16} />
          <span className="-ml-2 min-w-0 truncate font-mono text-[13px] font-semibold text-ink">
            <span className="font-normal text-ink-3 @max-4xl:hidden">src › </span>
            {file.filename}
          </span>
          {modified && <span role="img" aria-label="Changed from the starter" title="Changed from the starter" className="size-2 shrink-0 rounded-full bg-accent" />}
        </div>
        {live && <span ref={setRunSlot} className="contents" />}
        {debug.available && (
          <Tool
            label={debug.active ? 'Stop Debug' : 'Step Debug'}
            tip="Run line by line (F9 sets a breakpoint)"
            icon={<Bug aria-hidden="true" />}
            aria-pressed={debug.active}
            variant="secondary"
            onClick={(e) => {
              if (debug.active) {
                debug.stop();
                returnFocus(e);
              } else {
                returnFocus(e, 'workbench');
                startDebug();
              }
            }}
          />
        )}
        <Tool
          label="Diff"
          tip={comparing ? 'Back to editing' : 'Compare with Starter'}
          icon={<GitCompare aria-hidden="true" />}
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
          disabled={comparing}
          onClick={(e) => {
            returnFocus(e);
            if (editorRef.current) formatEditor(editorRef.current);
          }}
        />
        <Tool
          label="Reset"
          tip="Back to the starter code"
          icon={<RotateCcw aria-hidden="true" />}
          onClick={(e) => {
            returnFocus(e);
            handleReset();
          }}
        />
        <EditorSettings
          prefs={prefs}
          minFont={12}
          maxFont={20}
          onChange={({ fontSize, ...change }) => {
            if (fontSize) setEditorFontSize(fontSize);
            else setLayout(change);
          }}
        />
      </div>

      {debug.notice && (
        <p role="status" className="flex shrink-0 items-center gap-2 border-b border-line-subtle bg-warn-soft px-3 py-1.5 text-[13px] text-ink">
          <TriangleAlert className="size-4 shrink-0 text-warn" aria-hidden="true" />
          {debug.notice}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
        <div data-guide="editor" className="relative min-h-0 min-w-0 flex-1">
          {/* The editor stays mounted under the diff: validation, cursor and undo all live in it. */}
          {comparing && (
            <div className="absolute inset-0 z-10">
              <CompareEditor original={file.code} modified={buffer} language={file.language} fontSize={prefs.fontSize} wordWrap={prefs.wrap} />
            </div>
          )}
          <div className="h-full" style={{ visibility: comparing ? 'hidden' : 'visible' }}>
            <Editor
              height="100%"
              language={file.language}
              defaultValue={startCode}
              theme={STUDIO_THEME}
              beforeMount={defineStudioTheme}
              onMount={handleMount}
              options={{
                ...STUDIO_EDITOR_OPTIONS,
                ...prefOptions(prefs),
                tabSize: spaces,
                detectIndentation: false,
                glyphMargin: debug.available,
                lineNumbersMinChars: 3,
              }}
            />
          </div>
        </div>
        {debug.active && (
          <div className="min-h-0 flex-[2] border-t border-line @3xl:w-[min(400px,45%)] @3xl:flex-none @3xl:border-t-0 @3xl:border-l">
            <DebugPanel
              debug={debug}
              language={file.language}
              code={buffer}
              cursorLine={cursorInfo.line}
              note={debugNote}
              onJump={(line) => handleJump({ line, column: 1, message: '', hint: '' })}
            />
          </div>
        )}
      </div>

      {/* A phone has no room for the results next to the debugger. */}
      {live && (
        <div className={debug.active ? 'hidden lg:contents' : 'contents'}>
          <RunLab
            key={file.filename + '\n' + startCode}
            file={file}
            code={buffer}
            pass={() => emitSnapshot('runtime-pass')}
            slot={runSlot}
            ref={lab}
            room={room.height}
            height={layout.height}
            onHeight={(height) => setLayout({ height })}
            onDiagnostics={showDiagnostics}
            onJump={handleJump}
          />
        </div>
      )}
      {results && (
        <section aria-label="Checks" className="max-h-[40%] shrink-0 overflow-auto border-t border-line bg-surface-1 p-2">
          <p role="status" className="px-2 py-1 text-[13px] font-semibold text-ink">
            {scoreText(results.map(({ label, expected, value }) => ({ label, expected: String(expected), actual: String(value) })))}
          </p>
          {results[0]?.feedback && <p className="px-2 py-1 text-[13px] text-ink-2">{results[0].feedback}</p>}
          <TestResults cases={results.map(({ label, expected, value }) => ({ label, expected: String(expected), actual: Number.isFinite(value) ? String(value) : undefined }))} />
        </section>
      )}

      <div className="ui-micro flex min-h-7 shrink-0 items-center gap-x-4 border-t border-line-subtle bg-surface-1 px-3 whitespace-nowrap select-none">
        <span>
          Ln {cursorInfo.line}, Col {cursorInfo.col}
        </span>
        {cursorInfo.selections > 1 && <span className="font-bold text-accent-text">{cursorInfo.selections} cursors</span>}
        {lastKeyBadge && <span className="min-w-0 truncate">Last: {lastKeyBadge}</span>}
        <span className="ml-auto @max-xl:hidden">Spaces: {spaces}</span>
        <span className="@max-xl:hidden">UTF-8</span>
        <span className="@max-xl:ml-auto">{LANGUAGES[file.language]}</span>
      </div>
    </div>
  );
}
