import type { ReactNode } from 'react';
import type { Tone } from './Badge';

const percent = (value: number, max: number) => Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));

interface MeterProps {
  label: string;
  value: number;
  max?: number;
  tone?: Tone;
  className?: string;
}

export function Meter({ label, value, max = 100, tone = 'accent', className = '' }: MeterProps) {
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} data-tone={tone} className={`ui-meter ${className}`}>
      <span style={{ width: `${percent(value, max)}%` }} />
    </span>
  );
}

interface RingProps {
  label: string;
  value: number;
  max?: number;
  size?: number;
  color?: string;
  children?: ReactNode;
}

export function ProgressRing({ label, value, max = 100, size = 56, color = 'var(--accent)', children }: RingProps) {
  const length = 2 * Math.PI * 20;
  const part = percent(value, max) / 100;
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="ui-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" fill="none" strokeWidth="5" aria-hidden="true">
        <circle cx="24" cy="24" r="20" stroke="currentColor" opacity=".14" />
        {part > 0 && <circle cx="24" cy="24" r="20" stroke={color} strokeLinecap="round" strokeDasharray={`${length * part} ${length}`} />}
      </svg>
      <span className="ui-num text-xs font-bold text-ink">{children ?? `${Math.round(part * 100)}%`}</span>
    </span>
  );
}
