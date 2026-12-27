'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import Editor, { loader, type Monaco, type OnMount } from '@monaco-editor/react';
import { flushSync } from 'react-dom';
import type * as MonacoTypes from 'monaco-editor';
import type { WorldAction } from '@/data/world3dLevels';
import type { CodeLanguage } from '@/engines/world3d/blockProgram';
import { defineStudioTheme, STUDIO_EDITOR_OPTIONS, STUDIO_THEME } from '@/components/ide/monacoTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { placeSnippet } from './heroCode';
import { defineHeroLanguages, HERO_LANGUAGE, provideHeroHelp } from './heroLanguage';

loader.config({ paths: { vs: '/monaco' } });

export interface HeroCodeHandle {
  /** Adds code at the cursor as one step that Ctrl+Z takes back. */
  insert: (snippet: string) => void;
}

interface HeroCodeEditorProps {
  handle: Ref<HeroCodeHandle>;
  language: CodeLanguage;
  value: string;
  onChange: (code: string) => void;
  onRun: () => void;
  fontSize: number;
  /** 1-based line the hero is on, or 0. */
  activeLine: number;
  failed: boolean;
  error: { line: number; message: string } | null;
  /** Commands this level needs come first; the ones its rules forbid are left out. */
  plan: WorldAction[];
  blocked: WorldAction[];
}

const OWNER = 'hero';

/** Suggestions, hover help and find open here, outside the panel that scrolls and clips. */
let overlay: HTMLElement | undefined;
function overlayNode() {
  if (!overlay?.isConnected) {
    overlay = document.createElement('div');
    overlay.className = 'monaco-editor quest-editor-overlay';
    document.body.appendChild(overlay);
  }
  return overlay;
}

export function HeroCodeEditor({ handle, language, value, onChange, onRun, fontSize, activeLine, failed, error, plan, blocked }: HeroCodeEditorProps) {
  const calm = useReducedMotion();
  const [studio, setStudio] = useState<{ editor: MonacoTypes.editor.IStandaloneCodeEditor; monaco: Monaco } | null>(null);
  const marks = useRef<MonacoTypes.editor.IEditorDecorationsCollection | null>(null);
  const first = useRef<ReadonlySet<string>>(new Set());
  const off = useRef<ReadonlySet<string>>(new Set());
  const run = useRef(onRun);
  /** Text typed here that has not come back as `value` yet. A slow render must not put an older version over it. */
  const sent = useRef<string[]>([]);
  first.current = new Set(plan);
  off.current = new Set(blocked);
  run.current = onRun;

  const onMount: OnMount = (editor, monaco) => {
    marks.current = editor.createDecorationsCollection();
    const model = editor.getModel();
    model?.updateOptions({ tabSize: language === 'python' ? 4 : 2, insertSpaces: true });
    if (model) editor.setPosition({ lineNumber: model.getLineCount(), column: model.getLineMaxColumn(model.getLineCount()) });
    setStudio({ editor, monaco });
  };

  useEffect(() => {
    const model = studio?.editor.getModel();
    if (!studio || !model) return;
    if (model.getValue() === value) {
      sent.current = [];
      return;
    }
    const own = sent.current.indexOf(value);
    if (own >= 0) {
      sent.current = sent.current.slice(own);
      return;
    }
    studio.editor.pushUndoStop();
    studio.editor.executeEdits('program', [{ range: model.getFullModelRange(), text: value, forceMoveMarkers: true }]);
    studio.editor.pushUndoStop();
  }, [studio, value]);

  useEffect(() => studio && provideHeroHelp(studio.monaco, language, () => first.current, () => off.current) || undefined, [studio, language]);

  useEffect(() => {
    if (!studio || !marks.current) return;
    const lines = studio.editor.getModel()?.getLineCount() ?? 0;
    if (activeLine < 1 || activeLine > lines) return marks.current.clear();
    const tone = failed ? ' is-failed' : '';
    marks.current.set([{
      range: new studio.monaco.Range(activeLine, 1, activeLine, 1),
      options: { isWholeLine: true, className: 'quest-line' + tone, glyphMarginClassName: 'quest-arrow' + tone },
    }]);
    studio.editor.revealLineInCenterIfOutsideViewport(activeLine, calm ? studio.monaco.editor.ScrollType.Immediate : studio.monaco.editor.ScrollType.Smooth);
  }, [studio, activeLine, failed, calm]);

  const line = error?.line;
  const message = error?.message;
  useEffect(() => {
    const model = studio?.editor.getModel();
    if (!studio || !model) return;
    const at = line && Math.min(line, model.getLineCount());
    studio.monaco.editor.setModelMarkers(model, OWNER, at && message ? [{
      severity: studio.monaco.MarkerSeverity.Error,
      message,
      startLineNumber: at,
      startColumn: model.getLineFirstNonWhitespaceColumn(at) || 1,
      endLineNumber: at,
      endColumn: Math.max(2, model.getLineMaxColumn(at)),
    }] : []);
  }, [studio, line, message]);

  useImperativeHandle(handle, () => ({
    insert(snippet) {
      const editor = studio?.editor;
      const model = editor?.getModel();
      const cursor = editor?.getPosition();
      if (!studio || !editor || !model || !cursor) return onChange((value.trim() ? value.trimEnd() + '\n' : '') + snippet);
      const row = cursor.lineNumber;
      const { text, replaceLine } = placeSnippet(model.getLineContent(row), snippet, language);
      const end = model.getLineMaxColumn(row);
      editor.pushUndoStop();
      editor.executeEdits('command-bar', [{ range: new studio.monaco.Range(row, replaceLine ? 1 : end, row, end), text, forceMoveMarkers: true }]);
      editor.pushUndoStop();
      const last = row + text.split('\n').length - 1;
      editor.setPosition({ lineNumber: last, column: model.getLineMaxColumn(last) });
      editor.revealLine(last);
    },
  }), [studio, language, onChange, value]);

  return (
    <div
      data-guide="program"
      className="ui-well shrink-0 grow basis-72 overflow-hidden focus-within:border-line-strong"
      // Capture phase: Monaco would add a line, and the page's own listener would run a second time.
      onKeyDownCapture={(e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        // The last keystroke may still be waiting for a render; without this the previous version would run.
        const code = studio?.editor.getValue();
        if (code !== undefined && code !== value) flushSync(() => onChange(code));
        run.current();
      }}
    >
      <Editor
        height="100%"
        language={HERO_LANGUAGE[language]}
        path={`quest/program.${language}`}
        defaultValue={value}
        onChange={(code) => {
          sent.current.push(code ?? '');
          onChange(code ?? '');
        }}
        theme={STUDIO_THEME}
        beforeMount={(monaco) => {
          defineStudioTheme(monaco);
          defineHeroLanguages(monaco);
        }}
        onMount={onMount}
        loading={<p className="ui-micro">Loading the code editor</p>}
        options={{
          ...STUDIO_EDITOR_OPTIONS,
          ariaLabel: language === 'python' ? 'Python program' : 'JavaScript program',
          fontSize,
          lineHeight: Math.round(fontSize * 1.75),
          minimap: { enabled: false },
          folding: false,
          glyphMargin: true,
          lineNumbersMinChars: 2,
          lineDecorationsWidth: 8,
          stickyScroll: { enabled: false },
          detectIndentation: false,
          wordBasedSuggestions: 'off',
          'semanticHighlighting.enabled': false,
          quickSuggestions: { other: true, comments: false, strings: false },
          suggest: { showStatusBar: false, showInlineDetails: true },
          fixedOverflowWidgets: true,
          overflowWidgetsDomNode: overlayNode(),
          scrollbar: { ...STUDIO_EDITOR_OPTIONS.scrollbar, alwaysConsumeMouseWheel: false },
        }}
      />
    </div>
  );
}
