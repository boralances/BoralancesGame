'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import { Check, SearchX } from 'lucide-react';
import { Pager } from '@/components/jobs/Pager';
import { SearchInput, Select } from '@/components/ui/Field';
import { Meter } from '@/components/ui/Progress';
import { EmptyState } from '@/components/ui/Status';
import { CPU_COUNT, cpuMeta, cpuTiers } from '@/data/computeItLevels';

const PAGE_SIZE = 50;

interface CpuLibraryProps {
  levelIdx: number;
  done: number[];
  select: (idx: number) => void;
}

/** Memoised: its fifty buttons must not re-render on every move. */
export const CpuLibrary = memo(function CpuLibrary({ levelIdx, done, select }: CpuLibraryProps) {
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState(Math.floor(levelIdx / PAGE_SIZE));
  const [page, setPage] = useState(0);
  useEffect(() => {
    setTier(Math.floor(levelIdx / PAGE_SIZE));
    setQuery('');
  }, [levelIdx]);
  useEffect(() => setPage(0), [query, tier, levelIdx]);

  const results = useMemo(() => {
    const text = query.trim();
    return Array.from({ length: CPU_COUNT }, (_, i) => cpuMeta(i + 1)).filter((level) => {
      if (!text) return level.tier === cpuTiers[tier];
      return /^\d+$/.test(text) ? level.id === Number(text) : level.title.toLowerCase().includes(text.toLowerCase());
    });
  }, [query, tier]);

  return (
    <section className="ui-card p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-48 flex-1">
          <h2 className="ui-title">CPU library</h2>
          <div className="mt-2 flex max-w-xs items-center gap-3">
            <Meter label="Levels cleared" value={done.length} max={CPU_COUNT} />
            <span className="ui-micro shrink-0">{done.length} / {CPU_COUNT} cleared</span>
          </div>
        </div>
        <SearchInput label="Find CPU level" placeholder="Number or title" className="w-full sm:w-60" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select label="CPU tier" className="w-full sm:w-auto" value={tier} onChange={(e) => { setTier(Number(e.target.value)); setQuery(''); }}>
          {cpuTiers.map((name, i) => <option key={name} value={i}>{i * PAGE_SIZE + 1}–{(i + 1) * PAGE_SIZE}, {name}</option>)}
        </Select>
      </div>
      {results.length ? (
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((level) => {
            const cleared = done.includes(level.id);
            return (
              <button
                key={level.id}
                type="button"
                title={level.title}
                aria-label={`Level ${level.id}, ${level.title}${cleared ? ', cleared' : ''}`}
                aria-current={level.id === levelIdx + 1 || undefined}
                onClick={() => select(level.id - 1)}
                className={`ui-num flex min-h-10 items-center justify-center gap-1 rounded-control border text-[13px] font-semibold hover:border-line-strong aria-[current]:border-accent aria-[current]:bg-accent-soft aria-[current]:text-accent-text ${
                  cleared ? 'border-line-subtle bg-ok-soft text-ink' : level.id % 25 === 0 ? 'border-warn/50 bg-surface-2 text-ink' : 'border-line-subtle bg-surface-2 text-ink-2'
                }`}
              >
                {cleared && <Check className="size-3 text-ok" aria-hidden="true" />}
                {level.id}
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={<SearchX />} title="No matching levels">Try a number from 1 to {CPU_COUNT} or part of a title.</EmptyState>
      )}
      <Pager label="Level pages" page={page} pages={Math.ceil(results.length / PAGE_SIZE)} onPage={setPage} />
    </section>
  );
});
