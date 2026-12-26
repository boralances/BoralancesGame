'use client';

import { useMemo, useState } from 'react';
import { heatmapDays, type HeatDay } from '@/lib/portfolioStats';

const TIER_COLORS = ['#1b2638', '#14532d', '#15803d', '#22c55e', '#86efac'];
const TIER_LABELS = ['0', '1–99', '100–249', '250–499', '500+'];

const describe = ({ iso, xp }: HeatDay) =>
  `${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })}: ${xp ? `${xp.toLocaleString('en-US')} XP` : 'no practice'}`;

export function ActivityHeatmap({ history, today, totalXp }: { history: Record<string, number>; today: string; totalXp: number }) {
  const days = useMemo(() => heatmapDays(history, today), [history, today]);
  const [active, setActive] = useState(days.length - 1);
  const [focused, setFocused] = useState(false);
  const recorded = Object.values(history).reduce((sum, xp) => sum + xp, 0);
  const activeDays = days.filter((day) => day.xp > 0).length;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(days.length - 1, i + step)));
  };

  return (
    <div className="space-y-3">
      <div
        role="group"
        tabIndex={0}
        aria-label={`XP per day for the last 91 days. Active on ${activeDays} days. Use the arrow keys to read a day.`}
        aria-describedby="heatmap-day"
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="grid grid-flow-col grid-rows-7 gap-1 w-full max-w-xl rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
        style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
      >
        {days.map((day, i) => (
          <div
            key={day.iso}
            title={describe(day)}
            onPointerEnter={() => setActive(i)}
            className="h-5 rounded-sm"
            style={{ background: TIER_COLORS[day.tier], boxShadow: i === active ? '0 0 0 2px #e2e8f0' : undefined }}
          />
        ))}
      </div>
      <p id="heatmap-day" aria-live={focused ? 'polite' : 'off'} className="text-sm font-semibold text-slate-100">
        {describe(days[active])}
      </p>
      <ul aria-label="XP per day" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
        {TIER_LABELS.map((label, i) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ background: TIER_COLORS[i] }} /> {label} XP
          </li>
        ))}
      </ul>
      {totalXp > recorded && (
        <p className="text-xs text-slate-400">
          {(totalXp - recorded).toLocaleString('en-US')} XP was earned before daily tracking started and is not shown.
        </p>
      )}
    </div>
  );
}
