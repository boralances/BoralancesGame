'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Trophy } from 'lucide-react';
import Link from 'next/link';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { JobWorkspace } from '@/components/jobs/JobWorkspace';
import { DeliveryModal, type Delivery } from '@/components/jobs/DeliveryModal';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { board, byContract, careerProgress, tiers } from '@/data/jobs';
import { playLessonComplete } from '@/lib/audio';
import { pushQuery, readQuery, replaceQuery } from '@/lib/urlState';

const TRACKS = ['3D design', 'Gameplay', 'Engineering'];
const STATUSES = ['All', 'Available', 'Delivered'] as const;
const PAGE_SIZE = 12;

export default function Jobs() {
  const hydrated = useHydrated();
  const completed = useGameStore((s) => s.completedJobs);
  const done = useMemo(() => new Set(hydrated ? completed : []), [hydrated, completed]);

  const [track, setTrack] = useState(0);
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('All');
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [page, setPage] = useState(0);
  const [delivery, setDelivery] = useState<Delivery | null>(null);

  // The address owns which track and contract are open, so Back, reload and shared links work.
  useEffect(() => {
    const sync = () => {
      const params = readQuery();
      const job = byContract.get(params.get('job') ?? '');
      const wanted = Number(params.get('track'));
      setJobId(job?.id ?? null);
      setTrack(job?.group ?? (TRACKS[wanted] ? wanted : 0));
      setDelivery(null);
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const rows = useMemo(() => {
    const text = query.trim().toLowerCase();
    return board.filter((row) => {
      if (row.group !== track || (difficulty && tiers[row.tier] !== difficulty)) return false;
      if (status !== 'All' && done.has(row.id) !== (status === 'Delivered')) return false;
      if (!text) return true;
      return /^\d+$/.test(text)
        ? row.number === Number(text)
        : `${row.title} ${row.language} ${row.client}`.toLowerCase().includes(text);
    });
  }, [track, query, difficulty, status, done]);

  const openJob = useCallback((id: string) => {
    const row = byContract.get(id);
    if (!row) return;
    pushQuery({ track: String(row.group), job: id });
    setJobId(id);
    setDelivery(null);
    window.scrollTo(0, 0);
  }, []);
  const backToList = () => {
    pushQuery({ track: String(track) });
    setJobId(null);
    setDelivery(null);
  };

  const job = jobId ? byContract.get(jobId) : undefined;
  if (job) {
    const open = rows.filter((row) => !done.has(row.id) && row.id !== job.id);
    const next = open.find((row) => row.i > job.i) ?? open[0];
    return (
      <>
        <JobWorkspace
          key={job.id}
          job={job}
          delivered={done.has(job.id)}
          onBack={backToList}
          onDeliver={(clean) => {
            const store = useGameStore.getState();
            const paid = store.claimJob(job.id, job.tier + 1, clean);
            if (!paid) return;
            playLessonComplete(store.soundEnabled);
            setDelivery({ job, ...paid, count: useGameStore.getState().completedJobs.length });
          }}
        />
        {delivery && (
          <DeliveryModal delivery={delivery} onClose={() => setDelivery(null)} onNext={next ? () => openJob(next.id) : null} />
        )}
      </>
    );
  }

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rank = careerProgress(done.size);
  const pill = 'rounded-full border border-slate-600 px-4 py-2 text-sm font-bold aria-pressed:bg-cyan-300 aria-pressed:text-slate-950 aria-pressed:border-cyan-300';

  return (
    <>
      <StudioPageHeader
        trackBadge={rank.title}
        title="Studio Jobs"
        subtitle={`${done.size} of ${board.length} contracts delivered. ${rank.next ? `${rank.remaining} more until ${rank.next}.` : 'You hold the top studio title.'}`}
        actions={<Link href="/portfolio" className="duo-btn duo-btn-slate px-4 py-2.5 text-sm"><Trophy className="w-4 h-4" /> My portfolio</Link>}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6 space-y-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div role="group" aria-label="Track" className="flex flex-wrap gap-2">
            {TRACKS.map((label, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={i === track}
                className={pill}
                onClick={() => {
                  setTrack(i);
                  setPage(0);
                  setQuery('');
                  replaceQuery({ track: String(i) });
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            {STATUSES.map((label) => (
              <button key={label} type="button" aria-pressed={status === label} className={pill} onClick={() => { setStatus(label); setPage(0); }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="catalog-bar">
          <input placeholder="Search title, language, client or number" aria-label="Search jobs" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
          <select aria-label="Difficulty" value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(0); }}>
            <option value="">All difficulties</option>
            {tiers.map((tier) => <option key={tier}>{tier}</option>)}
          </select>
          <span>{rows.length} jobs</span>
          <button type="button" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
          {current + 1} / {pages}
          <button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next</button>
        </div>
        {!rows.length && (
          <div className="py-10 text-center text-slate-300">
            <p>No contracts match these filters.</p>
            <button type="button" className="studio-tool mt-3" onClick={() => { setQuery(''); setDifficulty(''); setStatus('All'); }}>Clear filters</button>
          </div>
        )}
        <section aria-label="Contracts" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((row) => {
            const project = row.open();
            return (
              <button key={row.id} type="button" onClick={() => openJob(row.id)} className="studio-panel text-left flex flex-col items-start gap-3 p-5 bg-slate-900 hover:border-sky-400">
                <span className="text-sm text-sky-200">{row.number}. {row.client}, {tiers[row.tier]}</span>
                <strong className="text-lg">{project.title}</strong>
                <span className="text-sm text-slate-300 line-clamp-3">{row.language && `${row.language}: `}{project.instruction}</span>
                <span className="mt-auto text-sm font-semibold text-amber-200 flex items-center gap-1.5">
                  {done.has(row.id) ? (
                    <><Check className="w-4 h-4 text-emerald-300" /> Delivered</>
                  ) : (
                    <><StudioIcon name="bolt" /> {125 * (row.tier + 1)} XP <StudioIcon name="gem" /> {25 * (row.tier + 1)}</>
                  )}
                </span>
              </button>
            );
          })}
        </section>
      </main>
    </>
  );
}
