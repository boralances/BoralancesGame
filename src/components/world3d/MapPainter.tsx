'use client';

import React, { useRef, useState } from 'react';
import { QUEST_SIZE, paintTile, tilesBetween } from '@/data/customQuest';
import { TileFeature, tileTop } from './TileArt';

interface MapPainterProps {
  cells: string;
  brush: string;
  nameOf: (tile: string) => string;
  /** Live update while a stroke is in progress. */
  onPaint: (cells: string) => void;
  /** The map as it was, once per finished stroke that changed something. */
  onStroke: (before: string) => void;
}

interface Stroke {
  pointerId: number;
  before: string;
  now: string;
  last: number;
}

/**
 * The 7 x 7 map. The grid itself owns the pointer: a touch is captured by the button it starts on,
 * so per-button enter events never fire for a finger. Arrow keys move, Space or Enter paints.
 */
export function MapPainter({ cells, brush, nameOf, onPaint, onStroke }: MapPainterProps) {
  const grid = useRef<HTMLDivElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const [focused, setFocused] = useState(0);
  const single = !'.W_~*SB '.includes(brush);

  const tileAt = (e: React.PointerEvent): number | null => {
    const box = grid.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * QUEST_SIZE);
    const z = Math.floor(((e.clientY - box.top) / box.height) * QUEST_SIZE);
    return x >= 0 && z >= 0 && x < QUEST_SIZE && z < QUEST_SIZE ? z * QUEST_SIZE + x : null;
  };

  const paintTo = (index: number) => {
    const held = stroke.current;
    if (!held) return;
    // A tile that exists once is carried: every tile it passes goes back to what it was.
    const next = single
      ? paintTile(held.before, index, brush)
      : tilesBetween(held.last, index).reduce((map, i) => paintTile(map, i, brush), held.now);
    held.last = index;
    if (next === held.now) return;
    held.now = next;
    onPaint(next);
  };

  const finish = () => {
    const held = stroke.current;
    stroke.current = null;
    if (held && held.now !== held.before) onStroke(held.before);
  };

  const paintOnce = (index: number) => {
    const next = paintTile(cells, index, brush);
    if (next === cells) return;
    onPaint(next);
    onStroke(cells);
  };

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const x = index % QUEST_SIZE;
    const z = Math.floor(index / QUEST_SIZE);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const clamp = (n: number) => Math.max(0, Math.min(QUEST_SIZE - 1, n));
    const next = clamp(z + step[1]) * QUEST_SIZE + clamp(x + step[0]);
    setFocused(next);
    (grid.current?.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <div
      ref={grid}
      role="group"
      aria-label="Map tiles. Arrow keys move, Space paints."
      className="grid grid-cols-7 rounded-lg overflow-hidden touch-none select-none cursor-crosshair"
      onPointerDown={(e) => {
        const index = tileAt(e);
        if (e.button !== 0 || !e.isPrimary || index === null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        stroke.current = { pointerId: e.pointerId, before: cells, now: cells, last: index };
        paintTo(index);
      }}
      onPointerMove={(e) => {
        if (stroke.current?.pointerId !== e.pointerId) return;
        const index = tileAt(e);
        if (index !== null) paintTo(index);
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      {[...cells].map((tile, i) => (
        <button
          key={i}
          type="button"
          tabIndex={i === focused ? 0 : -1}
          aria-label={`${nameOf(tile)}, column ${(i % QUEST_SIZE) + 1}, row ${Math.floor(i / QUEST_SIZE) + 1}`}
          onFocus={() => setFocused(i)}
          onKeyDown={(e) => onKeyDown(e, i)}
          onClick={(e) => {
            // Pointer strokes are handled by the grid; this is the keyboard's click.
            if (e.detail === 0) paintOnce(i);
          }}
          className="aspect-square border border-black/25 focus-visible:relative focus-visible:z-10"
          style={{ background: tileTop(tile) }}
        >
          <svg viewBox="-18 -18 36 36" className="w-full h-full pointer-events-none" aria-hidden="true">
            {!'.P'.includes(tile) && <TileFeature tile={tile} />}
          </svg>
        </button>
      ))}
    </div>
  );
}
