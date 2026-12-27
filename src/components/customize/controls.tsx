'use client';

import { useId, type ReactNode } from 'react';
import { useGameStore, useHydrated, type GameState } from '@/store/useGameStore';

/** The saved profile, or the defaults until it is loaded, so server and browser draw the same page. */
export function useProfile(): GameState {
  const live = useGameStore();
  return useHydrated() ? live : useGameStore.getInitialState();
}

export function Field({ label, hint, action, children }: { label: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{label}</h3>
        {action}
      </div>
      {children}
      {hint && <p className="mt-2 text-[13px] leading-5 text-ink-3">{hint}</p>}
    </div>
  );
}

interface RangeProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

export function Range({ label, value, unit, min, max, onChange }: RangeProps) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
        <output htmlFor={id} className="ui-micro text-ink-2">{value}{unit}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-8 w-full cursor-pointer accent-accent"
      />
    </div>
  );
}

interface SwitchProps {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}

/** The whole row is the switch. */
export function Switch({ label, hint, on, onToggle }: SwitchProps) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={id}
      aria-describedby={`${id}-hint`}
      onClick={onToggle}
      className="group flex w-full items-center justify-between gap-4 rounded-control py-3 text-left"
    >
      <span className="min-w-0">
        <span id={id} className="block text-sm font-semibold text-ink">{label}</span>
        <span id={`${id}-hint`} className="block text-[13px] leading-5 text-ink-3">{hint}</span>
      </span>
      <span aria-hidden="true" className="flex h-6 w-10 shrink-0 items-center rounded-full border border-line-strong bg-well p-0.5 transition-colors group-aria-checked:border-accent group-aria-checked:bg-accent">
        <span className="size-4 rounded-full bg-ink-3 transition-transform group-aria-checked:translate-x-[18px] group-aria-checked:bg-accent-ink" />
      </span>
    </button>
  );
}
