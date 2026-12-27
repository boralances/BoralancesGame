'use client';

import React, { useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Diamond, Pause, Play, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { clampFrame, FPS, FRAME_COUNT, isAnimated } from './animation';
import type { BlenderMesh } from './types';

export interface TimelineHandle {
  /** Moves the playhead during playback, without a React render. */
  show: (frame: number) => void;
}

interface TimelineBarProps {
  ref?: React.Ref<TimelineHandle>;
  frame: number;
  playing: boolean;
  disabled: boolean;
  meshes: BlenderMesh[];
  selectedIds: string[];
  /** A selected object was changed at this frame but has no key for it. */
  unkeyed: boolean;
  onFrame: (frame: number) => void;
  onStep: (direction: 1 | -1) => void;
  onJump: (direction: 1 | -1) => void;
  onPlay: () => void;
  onInsert: () => void;
  onDelete: () => void;
  onSelect: (id: string, shift: boolean) => void;
  onClose: () => void;
}

const TICKS = [1, 10, 20, 30, 40, 50, 60];
const at = (frame: number) => `${((frame - 1) / (FRAME_COUNT - 1)) * 100}%`;

const NAME = 'w-20 shrink-0 truncate px-3 text-left text-xs sm:w-36';

/** Dope sheet: 60 frames, one row of diamonds for each keyed object. */
export function TimelineBar({
  ref,
  frame,
  playing,
  disabled,
  meshes,
  selectedIds,
  unkeyed,
  onFrame,
  onStep,
  onJump,
  onPlay,
  onInsert,
  onDelete,
  onSelect,
  onClose,
}: TimelineBarProps) {
  const root = useRef<HTMLElement>(null);
  const slider = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const shown = useRef(0);

  const show = useCallback((next: number) => {
    root.current?.style.setProperty('--playhead', at(Math.min(next, FRAME_COUNT)));
    const whole = Math.min(FRAME_COUNT, Math.floor(next));
    if (whole === shown.current) return;
    shown.current = whole;
    slider.current?.setAttribute('aria-valuenow', String(whole));
    if (field.current) field.current.value = String(whole);
  }, []);
  useImperativeHandle(ref, () => ({ show }), [show]);
  useEffect(() => {
    shown.current = 0;
    if (!playing) show(frame);
  }, [frame, playing, show]);

  const rows = meshes.filter(isAnimated);
  const selected = meshes.filter((mesh) => selectedIds.includes(mesh.id));
  const canDelete = selected.some((mesh) => mesh.keyframes?.some((key) => key.frame === frame));

  const scrub = (e: React.PointerEvent<HTMLElement>) => {
    if (e.type === 'pointerdown') {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    onFrame(clampFrame(1 + ((e.clientX - box.left) / box.width) * (FRAME_COUNT - 1)));
  };
  const track = 'relative h-full flex-1 mx-2.5 cursor-ew-resize touch-none';
  const playhead = <span aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-accent" style={{ left: 'var(--playhead)' }} />;

  return (
    <section
      ref={root}
      id="blender-timeline"
      aria-label="Animation timeline"
      inert={disabled}
      className="relative z-20 col-span-full row-start-3 min-w-0 border-t border-line-subtle bg-surface-1 text-xs text-ink-2"
    >
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1">
        <IconButton side="top" label="Previous keyframe (Down arrow)" onClick={(e) => { blurOnClick(e); onJump(-1); }}><ChevronFirst aria-hidden /></IconButton>
        <IconButton side="top" label="Previous frame (Left arrow)" onClick={(e) => { blurOnClick(e); onStep(-1); }}><ChevronLeft aria-hidden /></IconButton>
        <Button size="sm" className="mx-1" aria-label={playing ? 'Pause (Space)' : 'Play (Space)'} title={playing ? 'Pause (Space)' : 'Play (Space)'} icon={playing ? <Pause aria-hidden /> : <Play aria-hidden />} onClick={(e) => { blurOnClick(e); onPlay(); }}>
          <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
        </Button>
        <IconButton side="top" label="Next frame (Right arrow)" onClick={(e) => { blurOnClick(e); onStep(1); }}><ChevronRight aria-hidden /></IconButton>
        <IconButton side="top" label="Next keyframe (Up arrow)" onClick={(e) => { blurOnClick(e); onJump(1); }}><ChevronLast aria-hidden /></IconButton>
        <label className="ui-num ml-2 flex items-center gap-1.5">
          <span className="sr-only">Current frame</span>
          <input
            ref={field}
            type="number"
            min={1}
            max={FRAME_COUNT}
            defaultValue={frame}
            className="ui-input ui-num min-h-[30px] w-12 px-1 text-center text-xs"
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.value = String(frame);
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const next = e.currentTarget.valueAsNumber;
              if (Number.isFinite(next) && clampFrame(next) !== frame) onFrame(clampFrame(next));
              else if (!playing) e.currentTarget.value = String(frame);
            }}
          />
          <span className="whitespace-nowrap text-ink-3">/ {FRAME_COUNT}</span>
        </label>
        <span className="ml-2 ui-micro hidden md:inline">{FPS} fps</span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" aria-label="Insert keyframe (I)" title="Insert keyframe (I)" icon={<Diamond className="fill-warn text-warn" aria-hidden />} disabled={!selected.length} onClick={(e) => { blurOnClick(e); onInsert(); }}>
            Keyframe
          </Button>
          <IconButton side="top" label="Delete keyframe at this frame (Alt+I)" disabled={!canDelete} onClick={(e) => { blurOnClick(e); onDelete(); }}>
            <Trash2 aria-hidden />
          </IconButton>
          <IconButton side="left" label="Close timeline (Shift+F12)" onClick={onClose}><X aria-hidden /></IconButton>
        </div>
      </div>

      <div className="max-h-28 overflow-y-auto border-t border-line-subtle pb-1">
        <div className="sticky top-0 z-20 flex h-6 items-center bg-well">
          <span className={`${NAME} text-ink-3`}>Frame</span>
          <div
            ref={slider}
            role="slider"
            tabIndex={0}
            aria-label="Playhead"
            aria-valuemin={1}
            aria-valuemax={FRAME_COUNT}
            aria-valuenow={frame}
            className={track}
            onPointerDown={scrub}
            onPointerMove={scrub}
            onKeyDown={(e) => {
              if (e.key !== 'Home' && e.key !== 'End') return;
              // Elsewhere, Home frames the scene.
              e.preventDefault();
              e.stopPropagation();
              onFrame(e.key === 'Home' ? 1 : FRAME_COUNT);
            }}
          >
            {TICKS.map((tick) => (
              <span key={tick} aria-hidden className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ui-num text-[11px] text-ink-3" style={{ left: at(tick) }}>{tick}</span>
            ))}
            {playhead}
          </div>
        </div>
        {rows.map((mesh) => {
          const active = selectedIds.includes(mesh.id);
          return (
            <div key={mesh.id} className={`flex h-6 items-center ${active ? 'bg-accent-soft' : ''}`}>
              <button
                type="button"
                title={`Select ${mesh.name}`}
                className={`${NAME} h-full ${active ? 'font-semibold text-ink' : 'text-ink-2'}`}
                onClick={(e) => { blurOnClick(e); onSelect(mesh.id, e.shiftKey); }}
              >
                {mesh.name}
                <span className="sr-only">, keyframes at {mesh.keyframes!.map((key) => key.frame).join(', ')}</span>
              </button>
              <div className={track} onPointerDown={scrub} onPointerMove={scrub}>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-line-subtle" />
                {mesh.keyframes!.map((key) => (
                  <span
                    key={key.frame}
                    aria-hidden
                    data-keyframe={key.frame}
                    className={`pointer-events-none absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-canvas ${active ? 'bg-warn' : 'bg-ink-3'}`}
                    style={{ left: at(key.frame) }}
                  />
                ))}
                {playhead}
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <p className="px-3 py-1.5 text-[13px]">
            Select an object and press I to add a keyframe. Go to another frame, move the object and press I again. Space plays.
          </p>
        )}
      </div>
      {unkeyed && !playing && !disabled && (
        <p role="status" data-tone="warn" className="ui-status absolute bottom-full left-2 mb-2 max-w-[calc(100%-1rem)] py-1.5 text-[13px]">
          This pose has no keyframe yet. Press I to keep it, or it is lost when the frame changes.
        </p>
      )}
    </section>
  );
}
