import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleDot, FastForward, Info, Plus, RotateCcw, Square, StepBack, StepForward, TriangleAlert, X } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import { ErrorPanel } from '@/components/ide/ErrorPanel';
import { changedNames, snapText } from '@/components/ide/debugSession';
import type { Trace } from '@/components/ide/trace';
import { MAX_STEPS, type Snap, type TraceStep } from '@/components/ide/traceTypes';
import type { Debugger } from '@/components/ide/useDebugger';
import { evaluateWatch } from '@/components/ide/watch';
import { explainError } from '@/lib/diagnostics';

const TONES: Record<string, string> = {
  string: 'text-ok',
  number: 'text-warn',
  boolean: 'text-info',
  none: 'text-info',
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
      <span className="shrink-0 text-ink-2">{name}</span>
      <span className={`min-w-0 flex-1 ${open ? 'break-words' : 'truncate'} ${TONES[kind] ?? 'text-ink'}`}>{text}</span>
      {changed && <span className="shrink-0 rounded-md bg-warn-soft px-1.5 font-sans text-[11px] leading-5 font-semibold text-warn">changed</span>}
    </>
  );
  const look = `flex w-full items-start gap-2 rounded-md py-0.5 pr-1 text-left ${changed ? 'bg-surface-2' : ''}`;
  const indent = { paddingLeft: 4 + depth * 14 };
  return (
    <li data-variable={name} data-changed={changed || undefined}>
      {children?.length ? (
        <button type="button" aria-expanded={open} className={look} style={indent} onClick={() => setOpen(!open)}>
          <ChevronDown className={'mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-3 ' + (open ? '' : '-rotate-90')} aria-hidden="true" />
          {value}
        </button>
      ) : (
        <div className={look} style={{ paddingLeft: indent.paddingLeft + 22 }} title={text}>{value}</div>
      )}
      {open && children && (
        <ul>
          {children.map(([key, item], i) => <ValueRow key={i} name={key} snap={item} depth={depth + 1} />)}
          {total > children.length && <li className="text-ink-3" style={{ paddingLeft: 40 + depth * 14 }}>and {total - children.length} more</li>}
        </ul>
      )}
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="border-b border-line-subtle px-3 py-2.5">
      <h3 className="ui-eyebrow mb-1.5">{title}</h3>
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
        <p className="mb-1 break-words font-mono text-accent-text">{step.returned[0]}{step.returned[0].startsWith('(') ? '' : '()'} returned {snapText(step.returned[1])}</p>
      )}
      {!filled.length && <p className="text-ink-3">No variables yet.</p>}
      {filled.map(([label, variables]) => {
        const code = variables.filter(([, [kind]]) => CODE_KINDS.includes(kind));
        const values = variables.filter(([, [kind]]) => !CODE_KINDS.includes(kind));
        return (
          <div key={label} data-scope={label} className="mb-1.5">
            <h4 className="text-xs text-ink-3">{label}</h4>
            <ul className="font-mono">
              {values.map(([name, snap]) => <ValueRow key={name} name={name} snap={snap} changed={changed.has(label + ' ' + name)} />)}
            </ul>
            {code.length > 0 && (
              <p className="break-words pl-1 font-mono text-ink-3">Defined: {code.map(([name]) => name).join(', ')}</p>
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
              <span className="min-w-0 max-w-[45%] shrink-0 break-words text-ink-2">{text}</span>
              {result && ('snap' in result
                ? <span className={`min-w-0 flex-1 break-words ${TONES[result.snap[0]] ?? 'text-ink'}`}>{snapText(result.snap)}</span>
                : <span className="min-w-0 flex-1 break-words font-sans text-ink-3">{result.problem}</span>)}
              <button type="button" className="ml-auto grid size-6 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label={`Remove watch ${text}`} onClick={() => setWatches(watches.filter((other) => other !== text))}>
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
            className="ui-input min-h-9 flex-1 font-mono md:text-[13px]"
            placeholder={python ? 'total or len(items)' : 'total or items.length'}
            maxLength={200}
            spellCheck={false}
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button type="submit" className="min-h-9" icon={<Plus aria-hidden="true" />}>Add</Button>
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

/** The program finished without entering one of its own functions or printing anything. */
function nothingHappened({ steps, text, ending, whole }: Trace): string {
  if (ending !== 'done' || whole || text) return '';
  if (steps.some((step) => step.stack.length > 1)) return '';
  const defined = steps.at(-1)!.scopes.flatMap(([, variables]) => variables.filter(([, [kind]]) => kind === 'function').map(([name]) => name));
  return defined.length ? `Nothing calls ${defined.slice(0, 3).join(', ')}, so only the definitions ran. Add a call at the end of the code to step inside.`
    : steps.some((step) => step.kind === 'line') ? '' : 'There is no line to run yet. Write a statement, then start Step Debug again.';
}

interface DebugPanelProps {
  debug: Debugger;
  language: string;
  code: string;
  cursorLine: number;
  /** What the learner should know about this run. */
  note?: string;
  onJump: (line: number) => void;
}

export function DebugPanel({ debug, language, code, cursorLine, note, onJump }: DebugPanelProps) {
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
  const text = line ? (paused?.program ?? code).split('\n')[line - 1]?.trim() : '';
  const own = line !== undefined && line <= code.split('\n').length;
  const idle = paused ? nothingHappened(paused.trace) : '';
  const explained = report ? explainError(python ? 'python' : 'javascript', report) : null;

  return (
    <section aria-label="Step Debug" data-debug={session.phase} className="flex h-full min-h-0 flex-col overflow-y-auto bg-surface-1 text-[13px] text-ink">
      <div className="sticky top-0 z-10 shrink-0 space-y-2 border-b border-line-subtle bg-surface-1 p-2">
        <div role="toolbar" aria-label="Debugger" className="flex flex-wrap items-center gap-1">
          <IconButton label="Step Back" shortcut="Shift+F10" side="right" disabled={!ready || index === 0} onClick={() => debug.step(-1)}>
            <StepBack aria-hidden="true" />
          </IconButton>
          <Button ref={forward} size="sm" className="min-h-[34px] aria-disabled:opacity-40" aria-disabled={!ready || index === last} title="Step Forward (F10)" icon={<StepForward aria-hidden="true" />} onClick={() => debug.step(1)}>
            Step Forward
          </Button>
          <IconButton label="Continue" shortcut={breakpoints.length ? 'F5, to the next breakpoint' : 'F5, to the end'} disabled={!ready || index === last} onClick={debug.next}>
            <FastForward aria-hidden="true" />
          </IconButton>
          <IconButton label="Restart" disabled={!ready || index === 0} onClick={debug.restart}>
            <RotateCcw aria-hidden="true" />
          </IconButton>
          <IconButton label="Breakpoint" shortcut="F9" side="end" aria-pressed={breakpoints.includes(cursorLine)} onClick={() => debug.toggle(cursorLine)}>
            <CircleDot aria-hidden="true" />
          </IconButton>
          <Button size="sm" variant="ghost" className="ml-auto min-h-[34px]" title="Stop (Shift+F5)" icon={<Square aria-hidden="true" />} onClick={() => debug.stop()}>
            Stop
          </Button>
        </div>
        {ready && current && (
          <div className="px-1">
            <input
              type="range"
              className="block w-full accent-accent"
              aria-label="Step"
              aria-valuetext={`Step ${index + 1} of ${steps.length}`}
              min={0}
              max={last}
              value={index}
              onChange={(event) => debug.goTo(Number(event.target.value))}
            />
            <p role="status" data-step={index + 1} data-line={line} className="mt-1 break-words text-ink-2 tabular-nums">
              Step {index + 1} of {steps.length}
              {current.kind === 'end' ? ' · The program is finished' : ` · ${current.kind === 'error' ? 'Stopped by an error on' : 'Next:'} ${own ? `line ${line}` : 'the test call'}`}
              {text && <code className="ml-2 rounded-md bg-well px-1.5 py-0.5 text-warn">{text.slice(0, 120)}</code>}
            </p>
          </div>
        )}
      </div>

      {session.phase === 'starting' && <p role="status" className="p-3 text-ink-2">Running the program and recording each line…</p>}
      {session.phase === 'input' && (
        <form
          className="shrink-0 space-y-2 border-b border-line-subtle bg-info-soft p-3"
          onSubmit={(event) => {
            event.preventDefault();
            const answer = String(new FormData(event.currentTarget).get('answer') ?? '');
            const before = session.lines && !session.lines.endsWith('\n') ? session.lines + '\n' : session.lines;
            void debug.start(before + answer + '\n');
          }}
        >
          <label className="block break-words font-mono text-ink">
            {session.label}
            <input key={session.lines} name="answer" autoFocus autoComplete="off" spellCheck={false} className="ui-input mt-1.5" />
          </label>
          <Button type="submit">Enter</Button>
        </form>
      )}

      {session.phase !== 'starting' && (
        <div tabIndex={0} role="group" aria-label="Program state" className="min-h-32 flex-1 overflow-y-auto">
          {note && <p className="flex items-start gap-2 border-b border-line-subtle px-3 py-2 text-ink-2"><Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />{note}</p>}
          {(explained || ending || idle || paused?.trace.whole) && (
            <div className="space-y-2 border-b border-line-subtle p-3">
              {paused?.trace.whole && <StatusCard tone="warn" icon={<TriangleAlert aria-hidden="true" />}>This program could not be split into lines, so it ran as one step.</StatusCard>}
              {(ending || idle) && <StatusCard tone={ending ? 'warn' : 'info'} icon={ending ? <TriangleAlert aria-hidden="true" /> : <Info aria-hidden="true" />}>{ending || idle}</StatusCard>}
              {explained && (
                <ErrorPanel
                  message={explained.message}
                  hint={needsPage(report) ? 'Step Debug runs JavaScript without a page, so there is no document or window. Use Run for page code, or put the logic in a new .js file to debug it.' : explained.hint}
                  raw={report}
                  line={own ? line : undefined}
                  noLine={line && !own ? 'This happened in the test call, not on a line of your code.' : undefined}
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
                  <li key={i} className={'flex justify-between gap-3 py-0.5 ' + (i ? 'text-ink-2' : 'text-ink')}>
                    <span className="min-w-0 break-words">{name}</span>
                    {at <= code.split('\n').length ? <button type="button" className="shrink-0 rounded-md text-accent-text underline underline-offset-2" onClick={() => onJump(at)}>line {at}</button> : <span className="text-ink-3">test call</span>}
                  </li>
                ))}
              </ol>
            </Section>
          )}
          {breakpoints.length > 0 && (
            <Section title="Breakpoints">
              <p className="flex flex-wrap gap-1.5">
                {breakpoints.map((at) => <button key={at} type="button" className="ui-num rounded-md bg-bad-soft px-2 py-0.5 text-bad" onClick={() => onJump(at)}>line {at}</button>)}
              </p>
            </Section>
          )}
        </div>
      )}
      {session.phase !== 'starting' && (
        <section aria-label="Console up to this step" className="flex h-1/4 min-h-[4.5rem] shrink-0 flex-col border-t border-line-subtle bg-canvas">
          <h3 className="ui-eyebrow shrink-0 px-3 pt-2">Console up to this step</h3>
          <pre ref={output} tabIndex={0} data-debug-output="" className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-1.5 font-mono text-ink">{printed || 'Nothing printed yet.'}</pre>
        </section>
      )}
    </section>
  );
}
