'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

interface SplitHandleProps {
  label: string;
  /** The size in pixels of the pane after the handle. */
  value: number;
  min: number;
  max: number;
  onChange: (size: number) => void;
  /** `x`: panes sit side by side. `y`: they are stacked. */
  axis?: 'x' | 'y';
  /** Double-click goes back to this size. */
  initial?: number;
}

/** Drag, arrow keys, or double-click to reset. The pointer is captured, so an iframe or editor cannot steal the drag. */
export function SplitHandle({ label, value, min, max, onChange, axis = 'x', initial }: SplitHandleProps) {
  const start = useRef<{ at: number; size: number } | null>(null);
  const clamp = (size: number) => Math.round(Math.max(min, Math.min(max, size)));
  const at = (e: PointerEvent) => (axis === 'x' ? e.clientX : e.clientY);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: 24, ArrowUp: 24, ArrowRight: -24, ArrowDown: -24 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(clamp(value + step));
  };
  const stop = () => {
    start.current = null;
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={Math.round(max)}
      data-axis={axis}
      className="ui-split"
      onKeyDown={onKeyDown}
      onDoubleClick={() => initial !== undefined && onChange(clamp(initial))}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { at: at(e), size: value };
      }}
      onPointerMove={(e) => start.current && onChange(clamp(start.current.size + start.current.at - at(e)))}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    />
  );
}
