import type { ReactNode } from 'react';

export interface PracticeStat {
  label: string;
  value: ReactNode;
  unit?: string;
  alert?: boolean;
}

const COLUMNS: Record<number, string> = { 4: 'sm:grid-cols-4', 5: 'sm:grid-cols-5' };

/** Live numbers above a practice stage. Tabular digits in fixed cells, so nothing moves while they change. */
export function StatStrip({ stats }: { stats: PracticeStat[] }) {
  return (
    <dl className={`ui-card grid grid-cols-2 gap-px overflow-hidden bg-line-subtle ${COLUMNS[stats.length] ?? ''}`}>
      {stats.map(({ label, value, unit, alert }, i) => (
        <div key={label} className={`bg-surface-1 px-4 py-3 ${stats.length % 2 && i === stats.length - 1 ? 'max-sm:col-span-2' : ''}`}>
          <dt className="text-xs font-medium text-ink-3">{label}</dt>
          <dd className={`ui-num mt-0.5 text-xl font-bold sm:text-2xl ${alert ? 'text-bad' : 'text-ink'}`}>
            {value}
            {unit && <span className="ml-1 text-sm font-medium text-ink-3">{unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
