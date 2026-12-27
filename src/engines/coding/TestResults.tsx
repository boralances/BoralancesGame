import { ChevronRight, CircleCheck, CircleDashed, CircleX } from 'lucide-react';

export interface CaseResult {
  label: string;
  expected: string;
  actual?: string;
  ms?: number;
}
export const passed = (c: CaseResult) => c.actual === c.expected;
const duration = (ms: number) => (ms < 0.1 ? '<0.1 ms' : ms < 10 ? ms.toFixed(1) + ' ms' : Math.round(ms) + ' ms');

/** "4/4 tests passed" or "2/4 passed, 1 failed, 1 not run". */
export function scoreText(cases: CaseResult[]): string {
  const good = cases.filter(passed).length;
  if (good === cases.length) return `${good}/${cases.length} ${cases.length === 1 ? 'test' : 'tests'} passed`;
  const missing = cases.filter((c) => c.actual === undefined).length;
  const failed = cases.length - good - missing;
  return [`${good}/${cases.length} passed`, failed && `${failed} failed`, missing && `${missing} not run`].filter(Boolean).join(', ');
}

function Value({ name, tone, children }: { name: string; tone: 'ok' | 'bad' | 'none'; children: string }) {
  const look = { ok: 'bg-ok-soft text-ok', bad: 'bg-bad-soft text-bad', none: 'bg-surface-2 text-ink-2' }[tone];
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <dt className="w-16 shrink-0 text-xs text-ink-3">{name}</dt>
      <dd className={`min-w-0 rounded-md px-2 py-0.5 break-words whitespace-pre-wrap ${look}`}>{children}</dd>
    </div>
  );
}

/** One row per call. Rows that need attention start open. */
export function TestResults({ cases }: { cases: CaseResult[] }) {
  return (
    <ul className="divide-y divide-line-subtle">
      {cases.map((c, i) => {
        const ok = passed(c);
        const ran = c.actual !== undefined;
        const Icon = ok ? CircleCheck : ran ? CircleX : CircleDashed;
        const actual = ran ? c.actual || '(empty)' : 'no result';
        return (
          <li key={c.label + i} data-case={ok ? 'pass' : ran ? 'fail' : 'not-run'}>
            <details open={ran && !ok} className="group">
              <summary className="flex min-h-9 list-none items-center gap-2 rounded-md px-2 font-mono text-[13px] hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-ink-3 transition-transform group-open:rotate-90" />
                <Icon role="img" aria-label={ok ? 'Passed' : ran ? 'Failed' : 'Not run'} className={`size-4 shrink-0 ${ok ? 'text-ok' : ran ? 'text-bad' : 'text-ink-3'}`} />
                <span className="min-w-0 truncate text-ink">{c.label}</span>
                {ok && !c.expected.includes('\n') && <span className="min-w-0 max-w-[45%] truncate text-ink-3 group-open:hidden">= {c.expected}</span>}
                {c.ms !== undefined && <span className="ml-auto shrink-0 pl-2 text-xs text-ink-3">{duration(c.ms)}</span>}
              </summary>
              <dl className="flex flex-wrap gap-x-6 gap-y-1.5 pt-0.5 pb-2.5 pl-8 font-mono text-[13px]">
                <Value name="Expected" tone="ok">{c.expected}</Value>
                <Value name="Actual" tone={ok ? 'ok' : ran ? 'bad' : 'none'}>{actual}</Value>
              </dl>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
