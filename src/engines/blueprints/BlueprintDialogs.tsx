'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Check, Copy, Download, ExternalLink, FolderOpen, Play, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { StatusCard } from '@/components/ui/Status';
import { getTrackMeta } from '@/data/lessons';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { execute } from '@/lib/codeRunner';
import { downloadBlob } from '@/lib/download';
import type { BlueprintDocument } from './blueprintFile';
import { toSimulationCpp, toUnrealCpp } from './ue5CppTranspiler';

/** Read once and cleared by the IDE page. */
const IDE_HANDOFF_KEY = 'keycraft-ide-handoff-v1';

/** Tries the clipboard API, then the older selection copy that also works on file:// pages. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previous = document.activeElement as HTMLElement | null;
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    field.remove();
    previous?.focus();
    return copied;
  }
}

function Dialog({ title, wide = false, onClose, children }: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const titleId = useId();
  return createPortal(
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-canvas/75 p-3"
      style={{ '--accent': getTrackMeta('blueprints').accentHex } as React.CSSProperties}
      onPointerDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`ui-floating ui-modal flex max-h-[calc(100dvh-24px)] w-full min-w-0 flex-col gap-4 p-5 text-sm text-ink-2 ${
          wide ? 'max-w-4xl' : 'max-w-lg'
        }`}
      >
        <header className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="ui-title-lg">
            {title}
          </h2>
          <IconButton label="Close" side="left" onClick={onClose}><X aria-hidden /></IconButton>
        </header>
        {children}
      </div>
    </div>,
    document.body
  );
}

function WarningList({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <StatusCard tone="warn" className="max-h-40 shrink-0 overflow-y-auto">
      <ul className="list-disc space-y-1 pl-4">
        {[...new Set(warnings)].map((warning) => (
          <li key={warning} className="break-words">
            {warning}
          </li>
        ))}
      </ul>
    </StatusCard>
  );
}

/** Says what happened to a file, with anything that had to be left out. */
export function NoticeDialog({ title, message, warnings = [], onClose }: {
  title: string;
  message?: string;
  warnings?: string[];
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      {message && <p className="break-words">{message}</p>}
      <WarningList warnings={warnings} />
      <Button variant="primary" data-autofocus className="min-h-10 self-end px-5" onClick={onClose}>OK</Button>
    </Dialog>
  );
}

export function PasteGraphDialog({ onOpen, onClose }: {
  /** Opens the text and returns a message when it is not a graph. */
  onOpen: (text: string) => string | null;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  return (
    <Dialog title="Paste a graph" onClose={onClose}>
      <form
        className="flex min-h-0 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError(onOpen(text));
        }}
      >
        <label className="flex min-h-0 flex-col gap-1.5">
          <span>Paste a KeyCraft graph, or nodes copied from an Unreal Engine 5 Blueprint.</span>
          <textarea
            data-autofocus
            value={text}
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            className="ui-input h-52 min-h-24 resize-y p-3 font-mono text-xs"
          />
        </label>
        {error && (
          <p id={errorId} role="alert" className="break-words text-bad">
            {error}
          </p>
        )}
        <p className="text-[13px] text-ink-3">This replaces the graph on the canvas. Undo brings it back.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" className="min-h-10" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" className="min-h-10" disabled={!text.trim()} icon={<FolderOpen aria-hidden />}>Open graph</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Last resort when the browser blocks every way of writing to the clipboard. */
export function ManualCopyDialog({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Dialog title="Copy by hand" onClose={onClose}>
      <p>The browser blocked the clipboard. The text below is selected: press Ctrl+C or Cmd+C.</p>
      <textarea
        data-autofocus
        readOnly
        value={text}
        aria-label="Text to copy"
        onFocus={(event) => event.currentTarget.select()}
        className="ui-input h-60 p-3 font-mono text-xs"
      />
    </Dialog>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Button
      size="sm"
      icon={state === 'copied' ? <Check className="text-ok" aria-hidden /> : <Copy aria-hidden />}
      aria-label={state === 'idle' ? label : undefined}
      onClick={async () => setState((await copyText(text)) ? 'copied' : 'failed')}
    >
      <span aria-live="polite">{{ idle: 'Copy', copied: 'Copied', failed: 'Blocked, select the text' }[state]}</span>
    </Button>
  );
}

function CodeFile({ name, code }: { name: string; code: string }) {
  return (
    <section aria-label={name} className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="ui-num text-[13px] font-semibold text-ink">{name}</h3>
        <div className="flex gap-1.5">
          <CopyButton text={code} label={`Copy ${name}`} />
          <Button
            size="sm"
            icon={<Download aria-hidden />}
            aria-label={`Download ${name}`}
            onClick={() => downloadBlob(new Blob([code], { type: 'text/plain;charset=utf-8' }), name)}
          >
            Download
          </Button>
        </div>
      </div>
      <pre
        tabIndex={0}
        aria-label={`${name} code`}
        className="ui-inset max-h-72 select-text overflow-auto p-3 font-mono text-xs leading-relaxed text-ink"
      >
        {code}
      </pre>
    </section>
  );
}

type Run =
  | { status: 'idle' | 'running' }
  | { status: 'done' | 'failed'; text: string; ms: number };

function SimulationTab({ code, onSave }: { code: string; onSave: () => void }) {
  const router = useRouter();
  const [run, setRun] = useState<Run>({ status: 'idle' });
  const [handoffError, setHandoffError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const start = async () => {
    const current = new AbortController();
    controller.current = current;
    setRun({ status: 'running' });
    const began = performance.now();
    const finish = (status: 'done' | 'failed', text: string) => {
      if (controller.current === current) {
        setRun({ status, text, ms: Math.round(performance.now() - began) });
      }
    };
    try {
      finish('done', await execute('cpp', code, '', current.signal));
    } catch (error) {
      finish('failed', error instanceof Error ? error.message : String(error));
    }
  };

  const openInIde = () => {
    try {
      localStorage.setItem(
        IDE_HANDOFF_KEY,
        JSON.stringify({ lang: 'cpp', name: 'KeyCraftActor.cpp', content: code })
      );
    } catch {
      setHandoffError('Browser storage is full or blocked, so the IDE cannot receive the file. Download it instead.');
      return;
    }
    router.push('/ide');
  };

  return (
    <div className="flex flex-col gap-3">
      <p>A plain C++ program that acts out this graph in the console. It needs no Unreal Engine.</p>
      <CodeFile name="KeyCraftActor.cpp" code={code} />
      <div className="flex flex-wrap items-center gap-2">
        {run.status === 'running' ? (
          <Button variant="danger" className="min-h-10" icon={<Square aria-hidden />} onClick={() => controller.current?.abort()}>Stop</Button>
        ) : (
          <Button variant="primary" className="min-h-10" icon={<Play aria-hidden />} onClick={start}>Run live</Button>
        )}
        <Button className="min-h-10" icon={<ExternalLink aria-hidden />} onClick={openInIde}>Open in KeyCraft IDE</Button>
      </div>
      <p className="text-[13px] text-ink-3">
        The IDE is another page. To keep this graph,{' '}
        <button type="button" className="font-semibold text-accent-text underline underline-offset-2" onClick={onSave}>
          save the graph file
        </button>{' '}
        first.
      </p>
      {handoffError && (
        <p role="alert" className="text-bad">
          {handoffError}
        </p>
      )}
      <div role="status" className="min-w-0">
        {run.status === 'running' && <p>Running...</p>}
        {(run.status === 'done' || run.status === 'failed') && (
          <>
            <p className={`ui-num text-xs font-semibold ${run.status === 'done' ? 'text-ok' : 'text-bad'}`}>
              {run.status === 'done' ? 'Finished' : 'Stopped'} in {run.ms} ms
            </p>
            <pre
              tabIndex={0}
              aria-label="Program output"
              className={`ui-inset mt-1.5 max-h-56 select-text overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs ${run.status === 'done' ? 'text-ink' : 'text-bad'}`}
            >
              {run.text || 'The program printed nothing.'}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}

const CPP_TABS = ['Unreal class', 'Simulation'] as const;

export function CppDialog({ doc, onSave, onClose }: {
  doc: BlueprintDocument;
  onSave: () => void;
  onClose: () => void;
}) {
  const [code] = useState(() => ({ unreal: toUnrealCpp(doc), simulation: toSimulationCpp(doc) }));
  const [tab, setTab] = useState(0);
  const id = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <Dialog title="UE5 C++" wide onClose={onClose}>
      {/* Capture phase: the dialog stops keys from bubbling to the page, where React listens. */}
      <div
        role="tablist"
        aria-label="Generated code"
        className="ui-tabs self-start"
        onKeyDownCapture={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const next = 1 - tab;
          setTab(next);
          tabRefs.current[next]?.focus();
        }}
      >
        {CPP_TABS.map((label, i) => (
          <button
            key={label}
            ref={(element) => {
              tabRefs.current[i] = element;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={tab === i}
            aria-controls={`${id}-panel`}
            tabIndex={tab === i ? 0 : -1}
            className="ui-tab"
            onClick={() => setTab(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} className="min-h-0 overflow-y-auto pr-1">
        {tab === 0 ? (
          <div className="flex flex-col gap-4">
            <WarningList warnings={code.unreal.warnings} />
            <CodeFile name="KeyCraftActor.h" code={code.unreal.header} />
            <CodeFile name="KeyCraftActor.cpp" code={code.unreal.source} />
          </div>
        ) : (
          <SimulationTab code={code.simulation} onSave={onSave} />
        )}
      </div>
    </Dialog>
  );
}
