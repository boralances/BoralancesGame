import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleDot, FastForward, Plus, RotateCcw, Square, StepBack, StepForward, X } from 'lucide-react';
import { ErrorPanel } from '@/components/ide/ErrorPanel';
import { changedNames, snapText } from '@/components/ide/debugSession';
import type { Trace } from '@/components/ide/trace';
import { MAX_STEPS, type Snap, type TraceStep } from '@/components/ide/traceTypes';
import type { Debugger } from '@/components/ide/useDebugger';
import { evaluateWatch } from '@/components/ide/watch';
import { explainError } from '@/lib/diagnostics';

/** Monaco draws its decorations outside React, so their look comes from a style element next to the editor. */
export function DebugStyles() {
  return (
    <style>{`
.monaco-editor .margin .glyph-margin{cursor:pointer}
.kc-breakpoint,.kc-breakpoint-ghost,.kc-debug-arrow{display:flex!important;align-items:center;justify-content:center;cursor:pointer}
.kc-breakpoint::before,.kc-breakpoint-ghost:not(.kc-breakpoint)::before{content:"";width:11px;height:11px;border-radius:50%;background:#fb7185}
.kc-breakpoint-ghost:not(.kc-breakpoint)::before{opacity:.4}
.kc-debug-arrow::after{content:"";border:6px solid transparent;border-left:9px solid #fde047;border-right:0}
.kc-breakpoint.kc-debug-arrow::after{position:absolute;filter:drop-shadow(0 0 1px #000)}
.kc-debug-line{background:#fde04726}
.kc-debug-line.kc-debug-failed{background:#fb718533}
`}</style>
  );
}

const TONES: Record<string, string> = {
  string: 'text-emerald-300',
  number: 'text-orange-300',
  boolean: 'text-sky-300',
  none: 'text-sky-300',
};
const CODE_KINDS = ['function', 'class', 'module'];

interface RowProps {
  name: string;
  snap: Snap;
  changed?: boolean;
  depth?: number;
}

function ValueRow({ name, snap, changed = false, depth = 0 }: RowProps) {
  const [open, setOpen] = useState(false);
  const [kind, , children, total = 0] = snap;
  const text = snapText(snap);
  const value = (
    <>
      <span className="shrink-0 text-sky-200">{name}</span>
      <span className={`min-w-0 flex-1 ${open ? 'break-words' : 'truncate'} ${TONES[kind] ?? 'text-slate-100'}`}>{text}</span>
      {changed && <span className="shrink-0 rounded bg-amber-300 px-1 font-sans text-[10px] font-bold text-slate-950">changed</span>}
    </>
  );
  const look = `flex w-full items-start gap-2 rounded py-0.5 pr-1 text-left ${changed ? 'bg-amber-500/15' : ''}`;
  const indent = { paddingLeft: 4 + depth * 14 };
  return (
    <li data-variable={name} data-changed={changed || undefined}>
      {children?.length ? (
        <button type="button" aria-expanded={open} className={look} style={indent} onClick={() => setOpen(!open)}>
          <ChevronDown className={'mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 ' + (open ? '' : '-rotate-90')} aria-hidden="true" />
          {value}
        </button>
      ) : (
        <div className={look} style={{ paddingLeft: indent.paddingLeft + 22 }} title={text}>{value}</div>
      )}
      {open && children && (
        <ul>
          {children.map(([key, item], i) => <ValueRow key={i} name={key} snap={item} depth={depth + 1} />)}
          {total > children.length && <li className="text-slate-400" style={{ paddingLeft: 40 + depth * 14 }}>and {total - children.length} more</li>}
        </ul>
      )}
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="border-b border-white/10 px-3 py-2">
      <h3 className="mb-1 text-xs font-semibold text-slate-300">{title}</h3>
      {children}
    </section>
  );
}

function Variables({ steps, index }: { steps: TraceStep[]; index: number }) {
  const changed = useMemo(() => changedNames(steps, index), [steps, index]);
  const step = steps[index];
  const filled = step.scopes.filter(([, variables]) => variables.length);
  return (
    <Section title="Variables">
      {step.returned && (
        <p className="mb-1 break-words font-mono text-violet-200">{step.returned[0]}{step.returned[0].startsWith('(') ? '' : '()'} returned {snapText(step.returned[1])}</p>
      )}
      {!filled.length && <p className="text-slate-400">No variables yet.</p>}
      {filled.map(([label, variables]) => {
        const code = variables.filter(([, [kind]]) => CODE_KINDS.includes(kind));
        const values = variables.filter(([, [kind]]) => !CODE_KINDS.includes(kind));
        return (
          <div key={label} data-scope={label} className="mb-1.5">
            <h4 className="text-[11px] text-slate-400">{label}</h4>
            <ul className="font-mono">
              {values.map(([name, snap]) => <ValueRow key={name} name={name} snap={snap} changed={changed.has(label + ' ' + name)} />)}
            </ul>
            {code.length > 0 && (
              <p className="break-words pl-1 font-mono text-slate-400">Defined: {code.map(([name]) => name).join(', ')}</p>
            )}
          </div>
        );
      })}
    </Section>
  );
}

function Watch({ step, python }: { step?: TraceStep; python: boolean }) {
  const [watches, setWatches] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (text && !watches.includes(text)) setWatches([...watches, text]);
    setTyped('');
  };
  return (
    <Section title="Watch">
      <ul className="font-mono">
        {watches.map((text) => {
          const result = step ? evaluateWatch(text, step, python) : null;
          return (
            <li key={text} data-watch={text} className="flex items-start gap-2 py-0.5">
              <span className="min-w-0 max-w-[45%] shrink-0 break-words text-sky-200">{text}</span>
              {result && ('snap' in result
                ? <span className={`min-w-0 flex-1 break-words ${TONES[result.snap[0]] ?? 'text-slate-100'}`}>{snapText(result.snap)}</span>
                : <span className="min-w-0 flex-1 break-words font-sans text-slate-400">{result.problem}</span>)}
              <button type="button" className="ml-auto shrink-0 rounded p-0.5 text-slate-300" aria-label={`Remove watch ${text}`} onClick={() => setWatches(watches.filter((other) => other !== text))}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {watches.length < 20 && (
        <form onSubmit={add} className="mt-1 flex gap-1.5">
          <input
            aria-label="Name or expression to watch"
            className="min-w-0 flex-1 rounded-md border border-white/15 bg-slate-950 px-2 py-1 font-mono text-slate-100"
            placeholder={python ? 'total or len(items)' : 'total or items.length'}
            maxLength={200}
            spellCheck={false}
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className="studio-tool inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add</button>
        </form>
      )}
    </Section>
  );
}

const ENDINGS: Record<Trace['ending'], string | null> = {
  done: null,
  error: null,
  limit: `Recording stopped after ${MAX_STEPS} steps. A shorter loop or a smaller number shows the rest.`,
  time: 'The program ran out of time. These are the steps until then. Look for a loop that never ends.',
};

/** Step Debug has no web page around the program, which the error text alone does not explain. */
const needsPage = (report: string) => /\b(document|window|alert|localStorage) is not defined/.test(report);

interface DebugPanelProps {
  debug: Debugger;
  language: string;
  code: string;
  cursorLine: number;
  onJump: (line: number) => void;
}

export function DebugPanel({ debug, language, code, cursorLine, onJump }: DebugPanelProps) {
  const { session, current, breakpoints } = debug;
  const forward = useRef<HTMLButtonElement>(null);
  const output = useRef<HTMLPreElement>(null);
  const paused = session?.phase === 'paused' ? session : null;
  const ready = Boolean(paused?.trace.steps.length);
  // Someone who typed F5 in the editor stays there. After a click, the keys need a place inside the workbench.
  useEffect(() => {
    if (ready && !document.activeElement?.closest('.monaco-editor, textarea, input')) forward.current?.focus();
  }, [ready]);
  const printed = paused ? (current ? paused.trace.text.slice(0, current.out) : paused.trace.text) : session?.phase === 'input' ? session.output : '';
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight;
  }, [printed]);
  if (!session) return null;

  const python = language === 'python';
  const steps = paused?.trace.steps ?? [];
  const index = paused?.index ?? 0;
  const last = steps.length - 1;
  const atEnd = !steps.length || index === last;
  const report = paused?.trace.ending === 'error' && atEnd ? paused.trace.report : '';
  const ending = paused && atEnd ? ENDINGS[paused.trace.ending] : null;
  const line = current && current.kind !== 'end' ? current.line : undefined;
  const text = line ? code.split('\n')[line - 1]?.trim() : '';
  const tool = 'studio-tool inline-flex items-center gap-1 disabled:opacity-40 aria-disabled:opacity-40';
  const explained = report ? explainError(python ? 'python' : 'javascript', report) : null;

  return (
    <section aria-label="Step Debug" data-debug={session.phase} className="flex h-full min-h-0 flex-col bg-[#080c17] text-xs text-slate-100">
      <div className="shrink-0 space-y-2 border-b border-white/10 bg-[#0d1324] p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={tool} disabled={!ready || index === 0} title="Step Back (Shift+F10)" onClick={() => debug.step(-1)}>
            <StepBack className="h-3.5 w-3.5" aria-hidden="true" /> Step Back
          </button>
          <button ref={forward} type="button" className={tool} aria-disabled={!ready || index === last} title="Step Forward (F10)" onClick={() => debug.step(1)}>
            Step Forward <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button type="button" className={tool} disabled={!ready || index === last} title={breakpoints.length ? 'Go to the next breakpoint (F5)' : 'Go to the end (F5)'} onClick={debug.next}>
            <FastForward className="h-3.5 w-3.5" aria-hidden="true" /> Continue
          </button>
          <button type="button" className={tool} disabled={!ready || index === 0} title="Back to the first step" onClick={debug.restart}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart
          </button>
          <button type="button" className={tool} title="Stop (Shift+F5)" onClick={() => debug.stop()}>
            <Square className="h-3.5 w-3.5" aria-hidden="true" /> Stop
          </button>
          <button type="button" className={tool} aria-pressed={breakpoints.includes(cursorLine)} title="Toggle a breakpoint on the cursor line (F9)" onClick={() => debug.toggle(cursorLine)}>
            <CircleDot className="h-3.5 w-3.5" aria-hidden="true" /> Breakpoint
          </button>
        </div>
        {ready && current && (
          <>
            <input
              type="range"
              className="block w-full"
              style={{ accentColor: '#66e2bd' }}
              aria-label="Step"
              aria-valuetext={`Step ${index + 1} of ${steps.length}`}
              min={0}
              max={last}
              value={index}
              onChange={(event) => debug.goTo(Number(event.target.value))}
            />
            <p role="status" data-step={index + 1} data-line={line} className="break-words text-slate-200">
              Step {index + 1} of {steps.length}
              {current.kind === 'end' ? ' · The program is finished' : ` · ${current.kind === 'error' ? 'Stopped by an error on' : 'Next:'} line ${line}`}
              {text && <code className="ml-2 rounded bg-slate-950 px-1.5 py-0.5 text-amber-100">{text.slice(0, 120)}</code>}
            </p>
          </>
        )}
      </div>

      {session.phase === 'starting' && <p role="status" className="p-3 text-slate-300">Running the program and recording each line…</p>}
      {session.phase === 'input' && (
        <form
          className="shrink-0 space-y-2 border-b border-cyan-400/30 bg-cyan-950/50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            const answer = String(new FormData(event.currentTarget).get('answer') ?? '');
            const before = session.lines && !session.lines.endsWith('\n') ? session.lines + '\n' : session.lines;
            void debug.start(before + answer + '\n');
          }}
        >
          <label className="block break-words font-mono text-cyan-100">
            {session.label}
            <input key={session.lines} name="answer" autoFocus autoComplete="off" spellCheck={false} className="mt-1 block w-full rounded-lg border border-cyan-400/60 bg-slate-950 px-3 py-2 text-base text-white" />
          </label>
          <button type="submit" className="studio-tool">Enter</button>
        </form>
      )}

      {session.phase !== 'starting' && (
        <div tabIndex={0} role="group" aria-label="Program state" className="min-h-0 flex-1 overflow-y-auto">
          {(explained || ending || paused?.trace.whole) && (
            <div className="space-y-2 border-b border-white/10 p-3">
              {paused?.trace.whole && <p className="text-amber-200">This program could not be split into lines, so it ran as one step.</p>}
              {ending && <p className="text-amber-200">{ending}</p>}
              {explained && (
                <ErrorPanel
                  message={explained.message}
                  hint={needsPage(report) ? 'Step Debug runs JavaScript without a page, so there is no document or window. Use Run for page code, or put the logic in a new .js file to debug it.' : explained.hint}
                  raw={report}
                  line={line}
                  onJump={() => line && onJump(line)}
                />
              )}
            </div>
          )}
          {current && <Variables steps={steps} index={index} />}
          <Watch step={current} python={python} />
          {current && (
            <Section title="Call Stack">
              <ol className="font-mono">
                {current.stack.map(([name, at], i) => (
                  <li key={i} className={'flex justify-between gap-3 py-0.5 ' + (i ? 'text-slate-300' : 'text-amber-100')}>
                    <span className="min-w-0 break-words">{name}</span>
                    <button type="button" className="shrink-0 underline decoration-slate-500 underline-offset-2" onClick={() => onJump(at)}>line {at}</button>
                  </li>
                ))}
              </ol>
            </Section>
          )}
          {breakpoints.length > 0 && (
            <Section title="Breakpoints">
              <p className="font-mono text-rose-200">{breakpoints.length > 1 ? 'Lines' : 'Line'} {breakpoints.join(', ')}</p>
            </Section>
          )}
        </div>
      )}
      {session.phase !== 'starting' && (
        <section aria-label="Console up to this step" className="flex h-1/4 min-h-[4.5rem] shrink-0 flex-col border-t border-white/10">
          <h3 className="shrink-0 bg-[#0d1324] px-3 py-1 text-xs font-semibold text-slate-300">Console up to this step</h3>
          <pre ref={output} tabIndex={0} data-debug-output="" className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-cyan-100">{printed || 'Nothing printed yet.'}</pre>
        </section>
      )}
    </section>
  );
}
