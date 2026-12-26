'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus, Trash2 } from 'lucide-react';
import type { BlockInstruction } from '@/engines/world3d/commandCompiler';
import { moveItem } from '@/engines/world3d/blockProgram';
import { commandLabel, commandTone } from '@/engines/world3d/commands';

const MAX_REPEAT = 8;
/** Dragging this close to the edge of the scroll area scrolls it. */
const SCROLL_EDGE = 40;
const SCROLL_STEP = 7;

interface BlockListProps {
  blocks: BlockInstruction[];
  /** Block being executed, or the one that failed. */
  activeIndex: number;
  failed: boolean;
  onChange: (update: (blocks: BlockInstruction[]) => BlockInstruction[]) => void;
}

interface Drag {
  from: number;
  to: number;
  shift: number;
}

interface Grab {
  pointerId: number;
  from: number;
  to: number;
  startY: number;
  y: number;
  centers: number[];
  scroller: HTMLElement | null;
  startScroll: number;
  frame: number;
}

function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let p = element.parentElement; p; p = p.parentElement)
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  return null;
}

/** The block program. Blocks reorder by dragging the grip, by the arrow buttons, or with arrow keys on the grip. */
export function BlockList({ blocks, activeIndex, failed, onChange }: BlockListProps) {
  const list = useRef<HTMLOListElement>(null);
  const grab = useRef<Grab | null>(null);
  const refocus = useRef<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [spoken, setSpoken] = useState('');

  // Moving a DOM node drops its focus, so give it back to the grip that was used.
  useEffect(() => {
    if (!refocus.current) return;
    list.current?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(refocus.current)}"]`)?.focus();
    refocus.current = null;
  }, [blocks]);
  useEffect(() => () => cancelAnimationFrame(grab.current?.frame ?? 0), []);

  const move = (from: number, to: number) => {
    const target = Math.max(0, Math.min(blocks.length - 1, to));
    if (target === from) return;
    onChange((prev) => moveItem(prev, from, target));
    setSpoken(`${commandLabel(blocks[from].type)} is now block ${target + 1} of ${blocks.length}.`);
  };

  const track = () => {
    const held = grab.current;
    if (!held) return;
    const shift = held.y - held.startY + (held.scroller ? held.scroller.scrollTop - held.startScroll : 0);
    const center = held.centers[held.from] + shift;
    const to = held.centers.filter((c, i) => i !== held.from && c < center).length;
    held.to = to;
    setDrag((old) => (old && old.to === to && old.shift === shift ? old : { from: held.from, to, shift }));
  };

  const autoScroll = () => {
    const held = grab.current;
    if (!held) return;
    if (held.scroller) {
      const box = held.scroller.getBoundingClientRect();
      if (held.y < box.top + SCROLL_EDGE) held.scroller.scrollTop -= SCROLL_STEP;
      else if (held.y > box.bottom - SCROLL_EDGE) held.scroller.scrollTop += SCROLL_STEP;
      track();
    }
    held.frame = requestAnimationFrame(autoScroll);
  };

  const finish = (commit: boolean) => {
    const held = grab.current;
    if (!held) return;
    cancelAnimationFrame(held.frame);
    grab.current = null;
    if (commit) move(held.from, held.to);
    setDrag(null);
  };

  const onGripDown = (e: React.PointerEvent<HTMLButtonElement>, from: number) => {
    if (e.button !== 0 || !list.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const scroller = scrollerOf(e.currentTarget);
    grab.current = {
      pointerId: e.pointerId,
      from,
      to: from,
      startY: e.clientY,
      y: e.clientY,
      centers: [...list.current.children].map((row) => {
        const box = row.getBoundingClientRect();
        return box.top + box.height / 2;
      }),
      scroller,
      startScroll: scroller?.scrollTop ?? 0,
      frame: 0,
    };
    grab.current.frame = requestAnimationFrame(autoScroll);
    setDrag({ from, to: from, shift: 0 });
  };

  const onGripKey = (e: React.KeyboardEvent, index: number, id: string) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      finish(false);
      return;
    }
    const to = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: blocks.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    refocus.current = id;
    move(index, to);
  };

  const setCount = (id: string, change: number) =>
    onChange((prev) =>
      prev.map((b) => (b.id === id ? { ...b, count: Math.max(1, Math.min(MAX_REPEAT, (b.count ?? 1) + change)) } : b))
    );

  /** How far a resting row steps aside for the dragged one, in row heights. */
  const stepAside = (index: number) => {
    if (!drag || index === drag.from) return 0;
    if (index > drag.from && index <= drag.to) return -1;
    if (index < drag.from && index >= drag.to) return 1;
    return 0;
  };

  const small = 'grid place-items-center w-7 h-7 rounded-lg bg-black/30 hover:bg-white/20 disabled:opacity-35';
  return (
    <>
      <ol ref={list} className="space-y-1.5" aria-label="Your program">
        {blocks.map((block, index) => {
          const label = commandLabel(block.type);
          const count = block.count ?? 1;
          const held = drag?.from === index;
          const active = activeIndex === index;
          return (
            <li
              key={block.id}
              data-guide={'block-' + index}
              className={`flex items-center gap-1.5 rounded-xl border pl-1 pr-1.5 py-1 text-xs font-bold ${commandTone(block.type)} ${
                active ? (failed ? 'outline-2 outline-rose-400' : 'outline-2 outline-cyan-300') : ''
              } ${held ? 'relative z-10 shadow-xl bg-slate-800' : drag ? 'transition-transform duration-150' : ''}`}
              style={
                held
                  ? { transform: `translateY(${drag.shift}px)` }
                  : drag
                    ? { transform: `translateY(calc(${stepAside(index)} * (100% + 0.375rem)))` }
                    : active
                      ? { background: failed ? '#5b1a2b' : '#164e63' }
                      : undefined
              }
            >
              <button
                type="button"
                data-grip={block.id}
                aria-label={`Move block ${index + 1}, ${label}. Drag, or press the up and down arrow keys.`}
                className="grid place-items-center w-8 h-9 rounded-lg cursor-grab active:cursor-grabbing hover:bg-white/10 touch-none select-none"
                onPointerDown={(e) => onGripDown(e, index)}
                onPointerMove={(e) => {
                  if (grab.current?.pointerId !== e.pointerId) return;
                  grab.current.y = e.clientY;
                  track();
                }}
                onPointerUp={() => finish(true)}
                onPointerCancel={() => finish(false)}
                onKeyDown={(e) => onGripKey(e, index, block.id)}
              >
                <GripVertical className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="flex-1 min-w-0 truncate">
                <span className="font-mono text-slate-300">{index + 1}</span> {label}
              </span>
              <span role="group" aria-label={`Repeats for block ${index + 1}`} className="flex items-center gap-0.5 font-mono">
                <button type="button" className={small} disabled={count <= 1} aria-label="Repeat less" onClick={() => setCount(block.id, -1)}>
                  <Minus className="w-3 h-3" aria-hidden="true" />
                </button>
                <span className="w-6 text-center">×{count}</span>
                <button type="button" className={small} disabled={count >= MAX_REPEAT} aria-label="Repeat more" onClick={() => setCount(block.id, 1)}>
                  <Plus className="w-3 h-3" aria-hidden="true" />
                </button>
              </span>
              <button type="button" className={small} disabled={index === 0} aria-label={`Move block ${index + 1} up`} onClick={() => move(index, index - 1)}>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button type="button" className={small} disabled={index === blocks.length - 1} aria-label={`Move block ${index + 1} down`} onClick={() => move(index, index + 1)}>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${small} hover:bg-rose-500/40`}
                aria-label={`Delete block ${index + 1}, ${label}`}
                onClick={() => onChange((prev) => prev.filter((b) => b.id !== block.id))}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">{spoken}</p>
    </>
  );
}
