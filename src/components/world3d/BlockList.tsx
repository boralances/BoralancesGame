'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus, Trash2 } from 'lucide-react';
import type { BlockInstruction } from '@/engines/world3d/commandCompiler';
import { moveItem } from '@/engines/world3d/blockProgram';
import { commandLabel } from '@/engines/world3d/commands';
import { commandIcon, commandVars } from './commandStyle';

const MAX_REPEAT = 8;
/** Dragging this close to the edge of the scroll area scrolls it. */
const SCROLL_EDGE = 40;
const SCROLL_STEP = 7;
/** Space kept between the running block and the edge of the scroll area. */
const REVEAL_GAP = 12;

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
  /** Where each row rests, from the top of the list. */
  tops: number[];
  height: number;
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

const scrolls = (element: HTMLElement) => /(auto|scroll)/.test(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight + 1;

function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let p = element.parentElement; p; p = p.parentElement) if (scrolls(p)) return p;
  return null;
}

/** Shows a row with the least scrolling. Stops at the panel, so the 3D view never moves away. */
function reveal(row: HTMLElement) {
  for (let p = row.parentElement; p; p = p.parentElement) {
    if (scrolls(p)) {
      const box = p.getBoundingClientRect(), at = row.getBoundingClientRect();
      p.scrollTop += Math.min(0, at.top - box.top - REVEAL_GAP) + Math.max(0, at.bottom - box.bottom + REVEAL_GAP);
    }
    if (p.matches('.quest-panel')) return;
  }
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

  useLayoutEffect(() => {
    const row = grab.current ? undefined : list.current?.children[activeIndex];
    if (row) reveal(row as HTMLElement);
  }, [activeIndex]);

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
    setDrag((old) => old && { ...old, to, shift });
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
    const rows = [...list.current.children] as HTMLElement[];
    grab.current = {
      pointerId: e.pointerId,
      from,
      to: from,
      startY: e.clientY,
      y: e.clientY,
      centers: rows.map((row) => {
        const box = row.getBoundingClientRect();
        return box.top + box.height / 2;
      }),
      scroller,
      startScroll: scroller?.scrollTop ?? 0,
      frame: 0,
    };
    grab.current.frame = requestAnimationFrame(autoScroll);
    setDrag({ from, to: from, shift: 0, tops: rows.map((row) => row.offsetTop), height: rows[from].offsetHeight });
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

  return (
    <>
      <ol ref={list} className="relative space-y-1.5" aria-label="Your program">
        {blocks.map((block, index) => {
          const label = commandLabel(block.type);
          const Icon = commandIcon(block.type);
          const count = block.count ?? 1;
          const held = drag?.from === index;
          const state = activeIndex !== index ? undefined : failed ? 'failed' : 'active';
          return (
            <li
              key={block.id}
              data-guide={'block-' + index}
              data-state={held ? 'held' : state}
              aria-current={state ? 'step' : undefined}
              className={`quest-block ${drag && !held ? 'transition-transform duration-150' : ''}`}
              style={{
                ...commandVars(block.type),
                transform: held ? `translateY(${drag.shift}px)` : drag ? `translateY(calc(${stepAside(index)} * (100% + 6px)))` : undefined,
              }}
            >
              <button
                type="button"
                data-grip={block.id}
                aria-label={`Move block ${index + 1}, ${label}. Drag, or press the up and down arrow keys.`}
                className="quest-grip"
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
                <GripVertical aria-hidden="true" />
                <span className="ui-num">{index + 1}</span>
              </button>
              <span className="quest-command-icon"><Icon aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 text-sm font-semibold leading-tight text-ink">{label}</span>
              <span role="group" aria-label={`Repeats for block ${index + 1}`} data-many={count > 1} className="quest-stepper">
                <button type="button" disabled={count <= 1} aria-label="Repeat less" onClick={() => setCount(block.id, -1)}>
                  <Minus aria-hidden="true" />
                </button>
                <span className="ui-num">×{count}</span>
                <button type="button" disabled={count >= MAX_REPEAT} aria-label="Repeat more" onClick={() => setCount(block.id, 1)}>
                  <Plus aria-hidden="true" />
                </button>
              </span>
              <span className="quest-nudge">
                <button type="button" disabled={index === 0} aria-label={`Move block ${index + 1} up`} onClick={() => move(index, index - 1)}>
                  <ChevronUp aria-hidden="true" />
                </button>
                <button type="button" disabled={index === blocks.length - 1} aria-label={`Move block ${index + 1} down`} onClick={() => move(index, index + 1)}>
                  <ChevronDown aria-hidden="true" />
                </button>
              </span>
              <button
                type="button"
                className="ui-icon-btn hover:text-bad!"
                aria-label={`Delete block ${index + 1}, ${label}`}
                onClick={() => onChange((prev) => prev.filter((b) => b.id !== block.id))}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {drag && <li aria-hidden="true" className="quest-drop" style={{ top: drag.tops[drag.to], height: drag.height }} />}
      </ol>
      <p aria-live="polite" className="sr-only">{spoken}</p>
    </>
  );
}
