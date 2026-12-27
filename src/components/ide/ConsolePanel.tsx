import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, CircleX, CornerDownRight, ListChecks, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Status';
import type { Diagnostic } from '@/lib/diagnostics';

/** `note` is a line from the IDE itself. */
export interface LogLine {
  kind: 'note' | 'log' | 'warn' | 'error';
  text: string;
}

export interface Failure {
  message: string;
  hint: string;
  raw: string;
  file: string;
  at?: Diagnostic;
  noLine?: string;
}

const TONES: Record<LogLine['kind'], string> = { note: 'text-ink-3', log: 'text-ink', warn: 'text-warn', error: 'text-bad' };

interface ConsolePanelProps {
  logs: LogLine[];
  error: ReactNode;
  /** Absent for web pages, which have no standard input. */
  stdin?: { value: string; onChange: (text: string) => void; wanted: boolean };
  /** Python is waiting for a value. */
  prompt: { label: string; onAnswer: (answer: string) => void } | null;
}

export function ConsolePanel({ logs, error, stdin, prompt }: ConsolePanelProps) {
  const [open, setOpen] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = end.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [logs, error]);
  const lines = stdin?.value ? stdin.value.replace(/\n$/, '').split('\n').length : 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {stdin && (
        <div className="shrink-0 border-b border-line-subtle bg-surface-1 text-[13px]">
          <button type="button" aria-expanded={open && !prompt} className="flex min-h-9 w-full items-center gap-2 px-3 text-left font-semibold text-ink-2 hover:text-ink" onClick={() => setOpen(!open)}>
            <ChevronDown className={'size-4 shrink-0 ' + (open && !prompt ? '' : '-rotate-90')} aria-hidden="true" />
            Standard input
            <span className={'ml-auto flex items-center gap-1.5 font-normal ' + (stdin.wanted ? 'text-warn' : 'text-ink-3')}>
              {stdin.wanted && <TriangleAlert className="size-3.5" aria-hidden="true" />}
              {stdin.wanted ? 'This program reads input' : lines ? `${lines} ${lines === 1 ? 'line' : 'lines'} ready` : 'Empty'}
            </span>
          </button>
          {open && !prompt && (
            <div className="px-3 pb-3">
              <textarea aria-label="Standard input" className="ui-input font-mono md:text-[13px]" rows={3} value={stdin.value} placeholder="One line per value" onChange={(event) => stdin.onChange(event.target.value)} />
            </div>
          )}
        </div>
      )}
      {prompt && (
        <form
          className="shrink-0 space-y-2 border-b border-line-subtle bg-info-soft p-3"
          onSubmit={(event) => {
            event.preventDefault();
            prompt.onAnswer(String(new FormData(event.currentTarget).get('answer') ?? ''));
          }}
        >
          <label htmlFor="python-answer" className="block max-h-20 overflow-auto font-mono text-sm break-words text-ink">{prompt.label}</label>
          <div className="flex gap-2">
            <input id="python-answer" key={logs.length} autoFocus autoComplete="off" spellCheck={false} name="answer" placeholder="Type a value" className="ui-input flex-1 font-mono" />
            <Button type="submit" className="min-h-10">Enter</Button>
          </div>
          <p className="text-[13px] text-ink-2">Enter reruns Python with your answers. Stop cancels.</p>
        </form>
      )}
      <div ref={end} role="log" aria-label="Console" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-3 font-mono text-[13px] leading-relaxed">
        {logs.map((line, i) => (
          <div key={i} className={`flex gap-2 ${TONES[line.kind]}`}>
            {line.kind === 'error' && <CircleX role="img" aria-label="Error" className="mt-1 size-3.5 shrink-0" />}
            {line.kind === 'warn' && <TriangleAlert role="img" aria-label="Warning" className="mt-1 size-3.5 shrink-0" />}
            <span className="min-h-[1.6em] min-w-0 break-words whitespace-pre-wrap">{line.text}</span>
          </div>
        ))}
        {error && <div className="pt-2">{error}</div>}
      </div>
    </div>
  );
}

/** The errors of the last run as rows that lead to their line. */
export function ProblemsPanel({ failure, onJump }: { failure: Failure | null; onJump: () => void }) {
  if (!failure) return <EmptyState icon={<ListChecks aria-hidden="true" />} title="No problems">Errors from your last run are listed here with their line.</EmptyState>;
  const { message, hint, file, at, noLine } = failure;
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto p-2 text-[13px]">
      <li className="flex items-start gap-2.5 rounded-control px-2 py-2 hover:bg-surface-2">
        <CircleX role="img" aria-label="Error" className="mt-0.5 size-4 shrink-0 text-bad" />
        <div className="min-w-0 flex-1">
          <p className="font-mono break-words text-ink">{message}</p>
          {hint && <p className="mt-0.5 text-ink-2">{hint}</p>}
          {at ? (
            <Button size="sm" className="mt-2 max-w-full" icon={<CornerDownRight aria-hidden="true" />} onClick={onJump}>
              <span className="truncate">Jump to {file} <span className="ui-num">{at.line}:{at.column}</span></span>
            </Button>
          ) : <p className="mt-0.5 text-ink-3">{noLine ?? 'The engine gave no line number for this error.'}</p>}
        </div>
      </li>
    </ul>
  );
}
