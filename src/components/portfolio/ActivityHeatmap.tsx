'use client';

import { useMemo, useState } from 'react';
import { heatmapDays, type HeatDay } from '@/lib/portfolioStats';

const TIER_COLORS = ['var(--surface-3)', ...[30, 52, 76, 100].map((part) => `color-mix(in srgb, var(--accent) ${part}%, var(--surface-1))`)];

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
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
    <div className="flex-1 flex flex-col gap-3">
      <div>
        <div
          role="group"
          tabIndex={0}
          aria-label={`XP per day for the last 91 days. Active on ${activeDays} days. Use the arrow keys to read a day.`}
          aria-describedby="heatmap-day"
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="grid grid-flow-col grid-rows-7 gap-1 w-full rounded-md focus-visible:outline-offset-4"
          style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
        >
          {days.map((day, i) => (
            <div
              key={day.iso}
              title={describe(day)}
              onPointerEnter={() => setActive(i)}
              className="h-6 sm:h-8 lg:h-10 rounded-[4px]"
              style={{ background: TIER_COLORS[day.tier], boxShadow: i === active ? '0 0 0 2px var(--ink)' : undefined }}
            />
          ))}
        </div>
        <div className="ui-micro mt-2 flex justify-between" aria-hidden="true">
          <span>{shortDate(days[0].iso)}</span>
          <span>{shortDate(today)}</span>
        </div>
      </div>
      <p id="heatmap-day" aria-live={focused ? 'polite' : 'off'} className="text-sm font-semibold tabular-nums text-ink">
        {describe(days[active])}
      </p>
      <ul aria-label="XP per day" className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-ink-2">
        {TIER_LABELS.map((label, i) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px]" style={{ background: TIER_COLORS[i] }} /> {label} XP
          </li>
        ))}
      </ul>
      {totalXp > recorded && (
        <p className="text-[13px] text-ink-3">
          {(totalXp - recorded).toLocaleString('en-US')} XP was earned before daily tracking started and is not shown.
        </p>
      )}
    </div>
  );
}
