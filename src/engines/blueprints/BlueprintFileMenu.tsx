'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Code2,
  FileDown,
  FolderOpen,
  Gamepad2,
  Save,
  type LucideIcon,
} from 'lucide-react';

export type FileAction =
  | 'open'
  | 'paste'
  | 'save'
  | 'copy-graph'
  | 'export-game'
  | 'copy-ue5'
  | 'download-t3d'
  | 'cpp';

interface Item {
  action: FileAction;
  label: string;
  Icon: LucideIcon;
}

const GRAPH_ITEMS: Item[] = [
  { action: 'open', label: 'Open file', Icon: FolderOpen },
  { action: 'paste', label: 'Paste graph', Icon: ClipboardPaste },
  { action: 'save', label: 'Save file', Icon: Save },
  { action: 'copy-graph', label: 'Copy graph', Icon: ClipboardCopy },
];

const EXPORT_ITEMS: Item[] = [
  { action: 'export-game', label: 'Export Standalone Game (.html)', Icon: Gamepad2 },
  { action: 'copy-ue5', label: 'Copy for Unreal Engine 5', Icon: ClipboardCopy },
  { action: 'download-t3d', label: 'Download .t3d', Icon: FileDown },
  { action: 'cpp', label: 'UE5 C++', Icon: Code2 },
];

export function BlueprintFileMenu({ buttonRef, canOpen, templates, onAction, onClose }: {
  /** The toolbar button, which gets focus back and does not count as a click outside. */
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  /** False in lessons, where another graph would replace the challenge. */
  canOpen: boolean;
  /** The template picker. */
  templates: React.ReactNode;
  onAction: (action: FileAction) => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // The toolbar scrolls and wraps, so the menu hangs from wherever its button is now.
  useLayoutEffect(() => {
    const menu = panel.current;
    const button = buttonRef.current?.getBoundingClientRect();
    const frame = menu?.offsetParent?.getBoundingClientRect();
    if (!menu || !button || !frame) return;
    const top = button.bottom - frame.top + 6;
    menu.style.top = `${top}px`;
    menu.style.left = `${Math.max(8, Math.min(button.left - frame.left, frame.width - menu.offsetWidth - 8))}px`;
    menu.style.maxHeight = `${frame.height - top - 8}px`;
  }, [buttonRef]);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !buttonRef.current?.contains(target)) close.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [buttonRef]);

  const renderItem = ({ action, label, Icon }: Item) => (
    <button
      key={action}
      type="button"
      disabled={!canOpen && (action === 'open' || action === 'paste')}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-50 disabled:hover:bg-transparent"
      onClick={() => {
        onClose();
        onAction(action);
      }}
    >
      <Icon className="size-4 shrink-0 text-cyan-300" /> {label}
    </button>
  );

  return (
    <div
      ref={panel}
      id="blueprint-file-menu"
      role="group"
      aria-label="File and export"
      className="absolute z-40 w-60 overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-1.5 text-slate-100 shadow-2xl"
      onKeyDown={(event) => {
        // Letters typed here must not reach the graph shortcuts.
        event.stopPropagation();
        if (event.key === 'Escape') {
          onClose();
          buttonRef.current?.focus();
          return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        if ((event.target as HTMLElement).tagName === 'SELECT') return;
        event.preventDefault();
        const items = [...panel.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')];
        const at = items.indexOf(document.activeElement as HTMLElement);
        items.at((at + (event.key === 'ArrowDown' ? 1 : -1)) % items.length)?.focus();
      }}
    >
      {GRAPH_ITEMS.map(renderItem)}
      {!canOpen && (
        <p className="px-2.5 pb-2 text-xs text-slate-300">Lessons keep their own graph. Open files in the free sandbox.</p>
      )}
      <div className="px-2.5 py-1.5">{templates}</div>
      <hr className="my-1 border-slate-700" />
      {EXPORT_ITEMS.map(renderItem)}
    </div>
  );
}
