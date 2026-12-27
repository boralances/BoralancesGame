'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft, Check, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';

interface WorkspaceFrameProps {
  backLabel: string;
  onBack: () => void;
  title: string;
  detail?: ReactNode;
  /** Sits in the header, or in a row of its own below it on narrow screens. */
  tabs?: ReactNode;
  actions?: ReactNode;
  panel: ReactNode;
  children: ReactNode;
}

/** Full-screen workspace: a 52px header, the brief on the left and the engine on the right. */
export function WorkspaceFrame({ backLabel, onBack, title, detail, tabs, actions, panel, children }: WorkspaceFrameProps) {
  return (
    <main data-workspace className="min-h-dvh lg:h-dvh flex flex-col bg-canvas">
      <header className="ui-workbar sticky top-0 z-30 flex-wrap lg:flex-nowrap gap-y-0 px-3 sm:px-4">
        <div className="h-[51px] min-w-0 flex-1 flex items-center gap-3">
          <IconButton label={backLabel} side="right" className="max-lg:size-10" onClick={onBack}><ArrowLeft /></IconButton>
          <span className="ui-divider" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-bold leading-5 text-ink">{title}</h1>
            {detail && <p className="ui-micro truncate">{detail}</p>}
          </div>
        </div>
        {tabs && <div className="order-last lg:order-none w-full lg:w-auto min-w-0 pb-2 lg:pb-0">{tabs}</div>}
        <div className="flex items-center justify-end gap-2 lg:flex-1">{actions}</div>
      </header>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <aside aria-label="Brief" className="lg:w-80 shrink-0 p-4 space-y-5 lg:overflow-y-auto bg-surface-1 border-b lg:border-b-0 lg:border-r border-line-subtle">{panel}</aside>
        <div className="min-w-0 lg:flex-1 h-[85dvh] lg:h-full">{children}</div>
      </div>
    </main>
  );
}

export type CheckRow = [label: string, passed: boolean];

export function CheckList({ title, checks, empty }: { title: string; checks: CheckRow[]; empty: string }) {
  return (
    <section>
      <h2 className="ui-eyebrow">{title}</h2>
      <ul aria-live="polite" className="mt-2 divide-y divide-line-subtle text-sm">
        {checks.map(([label, ok], i) => (
          <li key={i} className="flex gap-2.5 py-2 text-ink-2">
            {ok
              ? <Check className="size-4 mt-0.5 shrink-0 text-ok" aria-label="Passed" />
              : <X className="size-4 mt-0.5 shrink-0 text-bad" aria-label="Failed" />}
            <span className="min-w-0 break-words">{label}</span>
          </li>
        ))}
        {!checks.length && <li className="py-2 text-ink-2">{empty}</li>}
      </ul>
    </section>
  );
}

interface ResetStarterProps {
  question: string;
  confirmLabel: string;
  onReset: () => void;
}

export function ResetStarter({ question, confirmLabel, onReset }: ResetStarterProps) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming)
    return <Button variant="ghost" size="sm" className="-ml-2.5 max-lg:min-h-10" icon={<RotateCcw />} onClick={() => setConfirming(true)}>Reset starter</Button>;
  return (
    <div role="group" aria-label="Confirm reset" className="ui-inset p-3 space-y-3">
      <p className="text-sm text-ink">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          size="sm"
          className="max-lg:min-h-10"
          onClick={() => {
            onReset();
            setConfirming(false);
          }}
        >
          {confirmLabel}
        </Button>
        <Button size="sm" autoFocus className="max-lg:min-h-10" onClick={() => setConfirming(false)}>Keep my work</Button>
      </div>
    </div>
  );
}
