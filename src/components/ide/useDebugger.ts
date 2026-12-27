import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Monaco } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import { firstStop, moveBreakpoints, nextStop, toggleBreakpoint } from '@/components/ide/debugSession';
import { canTrace, traceProgram, type Trace } from '@/components/ide/trace';

export type DebugSession =
  | { phase: 'starting' }
  /** Python asked for a value. `lines` are the answers so far. */
  | { phase: 'input'; lines: string; label: string; output: string }
  | { phase: 'paused'; trace: Trace; index: number; program: string };

interface DebugTarget {
  /** Tells files apart. Every file keeps its own breakpoints. */
  id: string;
  language: string;
  code: string;
  stdin?: string;
  /** The program may ask for values while it runs. */
  terminal?: boolean;
}

/** Breakpoints with the text they were set in, so they can follow later changes from any source. */
type Marks = Record<string, { lines: number[]; code: string }>;

export const CODE_CHANGED_NOTICE = 'The code changed, so Step Debug ended. Start it again to follow the new code.';

/** The line a breakpoint can really stop at: blank lines and comments never run. */
function runnableLine(code: string, line: number, python: boolean): number {
  const lines = code.split('\n');
  const idle = (text: string) => !text.trim() || text.trim().startsWith(python ? '#' : '//');
  for (let i = line - 1; i < lines.length; i++) if (!idle(lines[i])) return i + 1;
  return line;
}

export function useDebugger({ id, language, code, stdin = '', terminal = false }: DebugTarget) {
  const [session, setSession] = useState<DebugSession | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [view, setView] = useState<{ editor: MonacoTypes.editor.IStandaloneCodeEditor; monaco: Monaco } | null>(null);
  const job = useRef<AbortController | null>(null);
  const available = canTrace(language);

  const mark = marks[id];
  const breakpoints = useMemo(() => (available && mark ? moveBreakpoints(mark.lines, mark.code, code) : []), [available, mark, code]);
  // Following every single edit keeps a dot on its line better than one comparison at the end.
  useEffect(() => {
    if (mark && mark.code !== code) setMarks((old) => ({ ...old, [id]: { lines: breakpoints, code } }));
  }, [id, mark, code, breakpoints]);

  const stop = (reason: string | null = null) => {
    job.current?.abort();
    job.current = null;
    setSession(null);
    setNotice(reason);
  };
  useEffect(() => () => job.current?.abort(), []);

  const latest = useRef({ id, code, session });
  const active = session !== null;
  useEffect(() => {
    const before = latest.current;
    if (before.session && (before.id !== id || before.code !== code)) stop(before.id === id ? CODE_CHANGED_NOTICE : null);
    else if (before.id !== id) setNotice(null);
    latest.current = { id, code, session };
  }, [id, code, session]);

  /** `program` is the code with something added below it, for code that nothing calls. */
  const start = async (lines = stdin, program = code) => {
    if (!canTrace(language)) return;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setNotice(null);
    setSession({ phase: 'starting' });
    try {
      const trace = await traceProgram(language, program, { stdin: lines, signal: controller.signal, terminal });
      if (job.current !== controller) return;
      if (terminal && trace.ending === 'error' && /EOFError: no more input\s*$/.test(trace.report)) {
        const output = trace.text.split('\n');
        const label = output.pop() || 'Enter a value';
        setSession({ phase: 'input', lines, label, output: output.join('\n') });
      } else setSession({ phase: 'paused', trace, index: firstStop(trace.steps, breakpoints), program });
    } catch (error) {
      if (job.current === controller) stop(`Step Debug could not start. ${(error as Error).message}`);
    }
  };

  const goTo = (index: number) =>
    setSession((now) => (now?.phase === 'paused' ? { ...now, index: Math.max(0, Math.min(now.trace.steps.length - 1, index)) } : now));
  const step = (by: number) => {
    if (session?.phase === 'paused') goTo(session.index + by);
  };
  const next = () => {
    if (session?.phase === 'paused') goTo(nextStop(session.trace.steps, session.index, breakpoints));
  };
  const restart = () => {
    if (session?.phase === 'paused') goTo(0);
  };

  const toggle = (line: number) => {
    if (!available) return;
    const at = breakpoints.includes(line) ? line : runnableLine(code, line, language === 'python');
    setMarks((old) => ({ ...old, [id]: { lines: toggleBreakpoint(breakpoints, at), code } }));
  };
  /** After a file got a new name, or with null after it was deleted. */
  const renameFile = (from: string, to: string | null) =>
    setMarks(({ [from]: moved, ...rest }) => (moved && to ? { ...rest, [to]: moved } : rest));

  // The editor is created once, while these functions belong to one render.
  const actions = useRef({ toggle, available });
  actions.current = { toggle, available };

  const attach = useCallback((editor: MonacoTypes.editor.IStandaloneCodeEditor, monaco: Monaco) => {
    const gutter = monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN;
    const ghost = editor.createDecorationsCollection();
    editor.onMouseDown((event) => {
      if (event.target.type === gutter && event.target.position) actions.current.toggle(event.target.position.lineNumber);
    });
    editor.onMouseMove((event) => {
      const line = event.target.type === gutter && actions.current.available ? event.target.position?.lineNumber : undefined;
      ghost.set(line ? [{ range: new monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: 'kc-breakpoint-ghost' } }] : []);
    });
    editor.onMouseLeave(() => ghost.clear());
    editor.onDidDispose(() => setView((now) => (now?.editor === editor ? null : now)));
    setView({ editor, monaco });
  }, []);

  const current = session?.phase === 'paused' ? session.trace.steps[session.index] : undefined;
  const line = current && current.kind !== 'end' ? current.line : undefined;
  const failed = current?.kind === 'error';

  useEffect(() => {
    if (!view) return;
    const { editor, monaco } = view;
    const most = editor.getModel()?.getLineCount() ?? 0;
    const at = (row: number) => new monaco.Range(row, 1, row, 1);
    const decorations = editor.createDecorationsCollection([
      ...breakpoints.filter((row) => row <= most).map((row) => ({
        range: at(row),
        options: { glyphMarginClassName: 'kc-breakpoint', glyphMarginHoverMessage: { value: `Breakpoint on line ${row}` } },
      })),
      ...(line && line <= most
        ? [{ range: at(line), options: { isWholeLine: true, className: failed ? 'kc-debug-line kc-debug-failed' : 'kc-debug-line', glyphMarginClassName: 'kc-debug-arrow' } }]
        : []),
    ]);
    return () => decorations.clear();
  }, [view, id, breakpoints, line, failed]);

  const index = session?.phase === 'paused' ? session.index : -1;
  useEffect(() => {
    if (view && line) view.editor.revealLineInCenterIfOutsideViewport(line);
  }, [view, line, index]);

  /** Handles a key while the editor or the debugger has focus. Returns false for keys that are not for the debugger. */
  const handleKey = (event: React.KeyboardEvent, cursorLine: number, begin: () => void = () => void start()): boolean => {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const { key, shiftKey } = event;
    let action: (() => void) | undefined;
    if (key === 'F9' && !shiftKey && available) {
      const { target } = event;
      if (target instanceof Element && target.closest('.monaco-editor, [data-source-editor]')) action = () => toggle(cursorLine);
    } else if (key === 'F5' && active) action = shiftKey ? () => stop() : next;
    else if (key === 'F5' && !shiftKey && breakpoints.length) action = begin;
    else if (key === 'F10' && active) action = () => step(shiftKey ? -1 : 1);
    if (!action) return false;
    event.preventDefault();
    event.stopPropagation();
    // Holding F10 walks through the program; the other keys act once.
    if (!event.repeat || key === 'F10') action();
    return true;
  };

  return { available, session, active, notice, breakpoints, current, start, stop, step, next, restart, goTo, toggle, renameFile, attach, handleKey };
}

export type Debugger = ReturnType<typeof useDebugger>;
