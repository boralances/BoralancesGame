'use client';

import React, { useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Diamond, Pause, Play, Trash2, X } from 'lucide-react';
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

const NAME = 'w-20 shrink-0 truncate px-2 text-left text-[11px] sm:w-36';

function IconButton({ label, className = '', ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`studio-tool flex shrink-0 items-center gap-1.5 !px-2 disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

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
  const playhead = <span aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-sky-400" style={{ left: 'var(--playhead)' }} />;

  return (
    <section
      ref={root}
      id="blender-timeline"
      aria-label="Animation timeline"
      inert={disabled}
      className="relative z-20 col-span-full row-start-3 min-w-0 border-t border-white/10 bg-[#111827] text-xs text-slate-200"
    >
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5">
        <IconButton label="Previous keyframe (Down arrow)" onClick={(e) => { blurOnClick(e); onJump(-1); }}><ChevronFirst className="h-4 w-4" aria-hidden /></IconButton>
        <IconButton label="Previous frame (Left arrow)" onClick={(e) => { blurOnClick(e); onStep(-1); }}><ChevronLeft className="h-4 w-4" aria-hidden /></IconButton>
        <IconButton label={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={(e) => { blurOnClick(e); onPlay(); }}>
          {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
        </IconButton>
        <IconButton label="Next frame (Right arrow)" onClick={(e) => { blurOnClick(e); onStep(1); }}><ChevronRight className="h-4 w-4" aria-hidden /></IconButton>
        <IconButton label="Next keyframe (Up arrow)" onClick={(e) => { blurOnClick(e); onJump(1); }}><ChevronLast className="h-4 w-4" aria-hidden /></IconButton>
        <label className="flex items-center gap-1 font-mono">
          <span className="sr-only">Current frame</span>
          <input
            ref={field}
            type="number"
            min={1}
            max={FRAME_COUNT}
            defaultValue={frame}
            className="w-11 rounded bg-black/35 py-1 text-center focus:bg-orange-950"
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
          <span className="whitespace-nowrap text-slate-300">/ {FRAME_COUNT}</span>
        </label>
        <span className="ml-2 hidden font-mono text-slate-300 md:inline">{FPS} fps</span>
        <div className="ml-auto flex items-center gap-1">
          <IconButton label="Insert keyframe (I)" disabled={!selected.length} onClick={(e) => { blurOnClick(e); onInsert(); }}>
            <Diamond className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden />+ Keyframe
          </IconButton>
          <IconButton label="Delete keyframe at this frame (Alt+I)" disabled={!canDelete} onClick={(e) => { blurOnClick(e); onDelete(); }}>
            <Trash2 className="h-4 w-4" aria-hidden />
          </IconButton>
          <IconButton label="Close timeline (Shift+F12)" onClick={onClose}><X className="h-4 w-4" aria-hidden /></IconButton>
        </div>
      </div>

      <div className="max-h-28 overflow-y-auto border-t border-white/10 pb-1">
        <div className="sticky top-0 z-20 flex h-6 items-center bg-[#0d1421]">
          <span className={`${NAME} text-slate-300`}>Frame</span>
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
              <span key={tick} aria-hidden className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-300" style={{ left: at(tick) }}>{tick}</span>
            ))}
            {playhead}
          </div>
        </div>
        {rows.map((mesh) => {
          const active = selectedIds.includes(mesh.id);
          return (
            <div key={mesh.id} className={`flex h-6 items-center ${active ? 'bg-orange-500/15' : ''}`}>
              <button
                type="button"
                title={`Select ${mesh.name}`}
                className={`${NAME} h-full ${active ? 'text-orange-200' : 'text-slate-200'}`}
                onClick={(e) => { blurOnClick(e); onSelect(mesh.id, e.shiftKey); }}
              >
                {mesh.name}
                <span className="sr-only">, keyframes at {mesh.keyframes!.map((key) => key.frame).join(', ')}</span>
              </button>
              <div className={track} onPointerDown={scrub} onPointerMove={scrub}>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/10" />
                {mesh.keyframes!.map((key) => (
                  <span
                    key={key.frame}
                    aria-hidden
                    data-keyframe={key.frame}
                    className={`pointer-events-none absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-black/60 ${active ? 'bg-amber-300' : 'bg-slate-300'}`}
                    style={{ left: at(key.frame) }}
                  />
                ))}
                {playhead}
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <p className="px-2 py-1 text-slate-300">
            Select an object and press I to add a keyframe. Go to another frame, move the object and press I again. Space plays.
          </p>
        )}
      </div>
      {unkeyed && !playing && !disabled && (
        <p role="status" className="absolute bottom-full left-2 mb-1.5 max-w-[calc(100%-1rem)] rounded-lg border border-amber-300/50 bg-amber-950 px-2.5 py-1 text-amber-100">
          This pose has no keyframe yet. Press I to keep it, or it is lost when the frame changes.
        </p>
      )}
    </section>
  );
}
