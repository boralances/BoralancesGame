'use client';

import React, { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { keyboardRows } from '@/components/keyboard/keyboardLayout';
import type { KeyboardLayoutId } from '@/lib/keyboardLayouts';
import { keyHeat, weakestChars, type KeyCounts, type KeyHeat, type PaceSample } from '@/lib/typing';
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
      <div className="duo-card p-4 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">{t('Missed keys')}</h2>
          <div className="practice-modes flex" role="group" aria-label="Heatmap range">
            <button type="button" aria-pressed={scope === 'page'} onClick={(e) => { blurOnClick(e); setScope('page'); }}>{t('This page')}</button>
            <button type="button" aria-pressed={scope === 'all'} onClick={(e) => { blurOnClick(e); setScope('all'); }}>{t('All pages')}</button>
          </div>
        </div>
        <KeyHeatmap hits={scope === 'page' ? hits : allHits} misses={scope === 'page' ? misses : allMisses} layout={layout} />
        {weak.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" data-testid="weakest-keys" className="duo-btn duo-btn-green px-4 py-2.5 text-sm inline-flex items-center gap-2" onClick={(e) => { blurOnClick(e); onDrill(weak); }}>
              <Target className="w-4 h-4" /> {t('Practice my weakest keys')}
            </button>
            <span className="text-sm text-slate-300">
              {weak.map((c) => <kbd key={c} className="mx-0.5 px-1.5 py-0.5 rounded bg-slate-700 text-white">{c === ' ' ? t('Space') : c}</kbd>)}
            </span>
          </div>
        ) : (
          <p className="text-sm text-slate-300">{t('No missed keys yet. Nothing to drill.')}</p>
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
    <div className="duo-card p-4 space-y-3 min-w-0">
      <h2 className="text-sm font-bold text-white">{t('Your pace, second by second')}</h2>
      <div
        className="space-y-3 rounded-lg touch-none focus-visible:outline-2 focus-visible:outline-sky-300"
        tabIndex={0}
        role="group"
        aria-label={`Pace over ${samples.length} seconds. Use the left and right arrows to read each second.`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setActive(null)}
        onKeyDown={step}
      >
        <Plot
          label="WPM" value={`${point.wpm}`} color="#38bdf8" active={active}
          values={samples.map((s) => s.wpm / topWpm)} guide={targetWpm / topWpm} guideLabel={`${t('Target')} ${targetWpm}`}
        />
        <Plot
          label={t('Accuracy')} value={`${point.accuracy}%`} color="#34d399" active={active}
          values={samples.map((s) => (s.accuracy - lowAccuracy) / (100 - lowAccuracy))} guide={1} guideLabel="100%"
        />
      </div>
      <p className="text-xs text-slate-300" aria-live="polite">{t('Second')} {point.second} / {samples.length}</p>
      <details className="text-sm text-slate-300">
        <summary className="cursor-pointer">{t('Show as a table')}</summary>
        <div className="max-h-40 overflow-y-auto mt-2">
          <table className="w-full text-left tabular-nums">
            <thead><tr><th>{t('Second')}</th><th>WPM</th><th>{t('Accuracy')}</th></tr></thead>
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
      <div className="flex items-baseline justify-between text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5"><i aria-hidden className="w-3 h-0.5 rounded" style={{ background: color }} />{label} <strong className="text-base text-white tabular-nums">{value}</strong></span>
        <span>{guideLabel}</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-16" aria-hidden>
          <line x1={0} x2={W} y1={y(guide)} y2={y(guide)} stroke="#64748b" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <path d={`${path}L${W} ${H}L0 ${H}Z`} fill={color} opacity={0.12} />
          <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {active !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={H} stroke="#cbd5e1" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span
          aria-hidden
          className="absolute w-2.5 h-2.5 rounded-full border-2 border-[#111523] -translate-x-1/2 -translate-y-1/2"
          style={{ background: color, left: `${(x(at) / W) * 100}%`, top: `${(y(values[at]) / H) * 100}%` }}
        />
      </div>
    </div>
  );
}

/** Emerald for clean keys, through amber, to rose at a quarter of presses missed. */
function heatColor(heat: KeyHeat | undefined): string | undefined {
  if (!heat) return undefined;
  const level = Math.min(1, heat.rate / 0.25);
  const [from, to, part] = level < 0.5 ? ['#047857', '#b45309', level * 2] : ['#b45309', '#be123c', level * 2 - 1];
  return `color-mix(in oklab, ${to} ${Math.round(Number(part) * 100)}%, ${from})`;
}

function KeyHeatmap({ hits, misses, layout }: { hits: KeyCounts; misses: KeyCounts; layout: KeyboardLayoutId }) {
  const { t } = useLabels();
  const rows = useMemo(() => keyboardRows(layout).slice(1), [layout]);
  const heat = useMemo(() => keyHeat(hits, misses, layout), [hits, misses, layout]);
  const [picked, setPicked] = useState<{ name: string; heat: KeyHeat } | null>(null);
  return (
    <div className="space-y-2">
      <div className="space-y-1" role="img" aria-label={`Keyboard heatmap. ${[...heat.values()].filter((k) => k.misses).length} keys with mistakes.`} onPointerLeave={() => setPicked(null)}>
        {rows.map((row, i) => (
          <div key={i} className="flex gap-0.5 sm:gap-1">
            {row.map((key, j) => {
              const data = heat.get(key.code);
              return (
                <div
                  key={key.code + j}
                  data-heat={data?.misses || undefined}
                  className={`relative min-w-0 h-8 sm:h-9 rounded-md flex items-center justify-center text-[10px] sm:text-xs font-bold overflow-hidden ${data ? 'text-white' : 'text-slate-500 bg-slate-800/60'}`}
                  style={{ flex: `${key.width ?? 1} 1 0`, background: heatColor(data) }}
                  onPointerEnter={() => setPicked(data ? { name: key.winLabel, heat: data } : null)}
                >
                  {key.isModifier && !data ? '' : key.winLabel}
                  {!!data?.misses && <sub className="absolute right-0.5 bottom-0 text-[9px] leading-none">{data.misses}</sub>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 min-h-5">
        <span className="inline-flex items-center gap-2">
          0%
          <i aria-hidden className="w-24 h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#047857,#b45309,#be123c)' }} />
          {t('25% missed or more')}
        </span>
        {picked && <span>{picked.name}: {picked.heat.misses} / {picked.heat.hits + picked.heat.misses} {t('missed')}</span>}
      </div>
    </div>
  );
}
