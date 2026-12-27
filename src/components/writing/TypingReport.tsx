'use client';

import React, { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { keyboardRows } from '@/components/keyboard/keyboardLayout';
import type { KeyboardLayoutId } from '@/lib/keyboardLayouts';
import { keyHeat, weakestChars, type KeyCounts, type KeyHeat, type PaceSample } from '@/lib/typing';
import { Button } from '@/components/ui/Button';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { useLabels } from '@/lib/i18n';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface TypingReportProps {
  samples: PaceSample[];
  targetWpm: number;
  hits: KeyCounts;
  misses: KeyCounts;
  allHits: KeyCounts;
  allMisses: KeyCounts;
  layout: KeyboardLayoutId;
  onDrill: (weak: string[]) => void;
}

export function TypingReport({ samples, targetWpm, hits, misses, allHits, allMisses, layout, onDrill }: TypingReportProps) {
  const { t } = useLabels();
  const [scope, setScope] = useState<'page' | 'all'>('page');
  const pageWeak = weakestChars(hits, misses);
  const weak = pageWeak.length ? pageWeak : weakestChars(allHits, allMisses);
  return (
    <section aria-label="Typing report" className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
      <PaceCharts samples={samples} targetWpm={targetWpm} />
      <div className="ui-card min-w-0 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="ui-title">{t('Missed keys')}</h2>
          <SegmentedTabs
            kind="filter"
            label="Heatmap range"
            items={[{ id: 'page', label: t('This page') }, { id: 'all', label: t('All pages') }]}
            value={scope}
            onChange={(next) => {
              // Enter belongs to the next page, not to this switch.
              (document.activeElement as HTMLElement | null)?.blur();
              setScope(next);
            }}
          />
        </div>
        <KeyHeatmap hits={scope === 'page' ? hits : allHits} misses={scope === 'page' ? misses : allMisses} layout={layout} />
        {weak.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button data-testid="weakest-keys" className="max-sm:min-h-10" icon={<Target aria-hidden="true" />} onClick={(e) => { blurOnClick(e); onDrill(weak); }}>
              {t('Practice my weakest keys')}
            </Button>
            <span className="flex flex-wrap gap-1">
              {weak.map((c) => <kbd key={c} className="ui-kbd">{c === ' ' ? t('Space') : c}</kbd>)}
            </span>
          </div>
        ) : (
          <p className="ui-body">{t('No missed keys yet. Nothing to drill.')}</p>
        )}
      </div>
    </section>
  );
}

const W = 320;
const H = 64;

/** Speed and accuracy use different scales, so each gets its own plot over the same seconds. */
function PaceCharts({ samples, targetWpm }: { samples: PaceSample[]; targetWpm: number }) {
  const { t } = useLabels();
  const [active, setActive] = useState<number | null>(null);
  const point = samples[active ?? samples.length - 1];
  const topWpm = Math.max(targetWpm, ...samples.map((s) => s.wpm)) * 1.1;
  const lowAccuracy = Math.min(90, ...samples.map((s) => s.accuracy));
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = Math.round(((e.clientX - box.left) / box.width) * (samples.length - 1));
    setActive(Math.max(0, Math.min(samples.length - 1, at)));
  };
  const step = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(samples.length - 1, (i ?? samples.length - 1) + (e.key === 'ArrowRight' ? 1 : -1))));
  };
  if (!point) return null;
  return (
    <div className="ui-card min-w-0 space-y-4 p-4 sm:p-5">
      <h2 className="ui-title">{t('Your pace, second by second')}</h2>
      <div
        className="touch-none space-y-4 rounded-control"
        tabIndex={0}
        role="group"
        aria-label={`Pace over ${samples.length} seconds. Use the left and right arrows to read each second.`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setActive(null)}
        onKeyDown={step}
      >
        <Plot
          label="WPM" value={`${point.wpm}`} color="var(--accent)" active={active}
          values={samples.map((s) => s.wpm / topWpm)} guide={targetWpm / topWpm} guideLabel={`${t('Target')} ${targetWpm}`}
        />
        <Plot
          label={t('Accuracy')} value={`${point.accuracy}%`} color="var(--ok)" active={active}
          values={samples.map((s) => (s.accuracy - lowAccuracy) / (100 - lowAccuracy))} guide={1} guideLabel="100%"
        />
      </div>
      <p className="ui-micro" aria-live="polite">{t('Second')} {point.second} / {samples.length}</p>
      <details className="text-sm text-ink-2">
        <summary className="w-max font-semibold hover:text-ink">{t('Show as a table')}</summary>
        <div className="mt-2 max-h-40 overflow-y-auto" tabIndex={0} role="region" aria-label={t('Show as a table')}>
          <table className="w-full text-left tabular-nums [&_td]:py-1 [&_tr]:border-b [&_tr]:border-line-subtle">
            <thead className="text-xs text-ink-3"><tr><th>{t('Second')}</th><th>WPM</th><th>{t('Accuracy')}</th></tr></thead>
            <tbody>{samples.map((s) => <tr key={s.second}><td>{s.second}</td><td>{s.wpm}</td><td>{s.accuracy}%</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

interface PlotProps {
  label: string;
  value: string;
  color: string;
  /** 0 to 1, bottom to top. */
  values: number[];
  guide: number;
  guideLabel: string;
  active: number | null;
}

function Plot({ label, value, color, values, guide, guideLabel, active }: PlotProps) {
  const x = (i: number) => (values.length === 1 ? W : (i / (values.length - 1)) * W);
  const y = (v: number) => 4 + (1 - v) * (H - 8);
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const at = active ?? values.length - 1;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1 text-xs text-ink-3">
        <span className="inline-flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-3 rounded" style={{ background: color }} />{label} <strong className="ui-num text-base text-ink">{value}</strong></span>
        <span className="tabular-nums">{guideLabel}</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-16" aria-hidden>
          <line x1={0} x2={W} y1={y(guide)} y2={y(guide)} stroke="var(--border-strong)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <path d={`${path}L${W} ${H}L0 ${H}Z`} fill={color} opacity={0.12} />
          <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {active !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={H} stroke="var(--ink-2)" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span
          aria-hidden
          className="absolute size-2.5 rounded-full border-2 border-surface-1 -translate-x-1/2 -translate-y-1/2"
          style={{ background: color, left: `${(x(at) / W) * 100}%`, top: `${(y(values[at]) / H) * 100}%` }}
        />
      </div>
    </div>
  );
}

const HEAT_HUES = ['var(--ok)', 'var(--warn)', 'var(--bad)'];
/** `hue` mixed into the card, dark enough for light key labels. */
const heatFill = (hue: string) => `color-mix(in oklab, ${hue} 44%, var(--surface-1))`;

/** Green for clean keys, through amber, to red at a quarter of presses missed. */
function heatColor(heat: KeyHeat | undefined): string | undefined {
  if (!heat) return undefined;
  const level = Math.min(1, heat.rate / 0.25) * 2;
  const from = level < 1 ? 0 : 1;
  return heatFill(`color-mix(in oklab, ${HEAT_HUES[from + 1]} ${Math.round((level - from) * 100)}%, ${HEAT_HUES[from]})`);
}

function KeyHeatmap({ hits, misses, layout }: { hits: KeyCounts; misses: KeyCounts; layout: KeyboardLayoutId }) {
  const { t } = useLabels();
  const rows = useMemo(() => keyboardRows(layout).slice(1), [layout]);
  const heat = useMemo(() => keyHeat(hits, misses, layout), [hits, misses, layout]);
  const [picked, setPicked] = useState<{ name: string; heat: KeyHeat } | null>(null);
  return (
    <div className="space-y-3">
      <div className="space-y-1" role="img" aria-label={`Keyboard heatmap. ${[...heat.values()].filter((k) => k.misses).length} keys with mistakes.`} onPointerLeave={() => setPicked(null)}>
        {rows.map((row, i) => (
          <div key={i} className="flex gap-0.5 sm:gap-1">
            {row.map((key, j) => {
              const data = heat.get(key.code);
              return (
                <div
                  key={key.code + j}
                  data-heat={data?.misses || undefined}
                  className={`key-cap sm:h-9 ${data ? 'text-ink' : 'text-ink-3'}`}
                  style={{ flex: `${key.width ?? 1} 1 0`, background: heatColor(data) }}
                  onPointerEnter={() => setPicked(data ? { name: key.winLabel, heat: data } : null)}
                >
                  <span className={data?.misses ? 'sm:-translate-x-1 sm:-translate-y-1' : ''}>{key.isModifier && !data ? '' : key.winLabel}</span>
                  {!!data?.misses && <sub className="absolute bottom-0.5 right-1 text-[11px] leading-none max-sm:hidden">{data.misses}</sub>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span className="inline-flex items-center gap-2">
          0%
          <i aria-hidden className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${HEAT_HUES.map(heatFill).join(', ')})` }} />
          {t('25% missed or more')}
        </span>
        {picked && <span className="tabular-nums text-ink-2">{picked.name}: {picked.heat.misses} / {picked.heat.hits + picked.heat.misses} {t('missed')}</span>}
      </div>
    </div>
  );
}
