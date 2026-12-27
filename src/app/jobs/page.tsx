'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Gem, SearchX, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SearchInput, Select } from '@/components/ui/Field';
import { Meter } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EmptyState } from '@/components/ui/Status';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { Pager } from '@/components/jobs/Pager';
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
  const next = rows.find((row) => !done.has(row.id));

  return (
    <>
      <StudioPageHeader
        trackBadge={rank.title}
        title="Studio Jobs"
        subtitle="Take a brief, pass the client's checks and get paid in XP and gems."
        actions={
          <>
            <ButtonLink href="/portfolio" className="max-sm:min-h-10">My portfolio</ButtonLink>
            {next && <Button variant="primary" className="max-sm:min-h-10" onClick={() => openJob(next.id)}>Open next contract <ArrowRight /></Button>}
          </>
        }
      />
      <main className="ui-page space-y-6">
        <section aria-label="Career" className="ui-card px-5 py-4 grid gap-x-6 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center">
          <p className="text-sm text-ink-2"><span className="ui-num font-semibold text-ink">{done.size}</span> of <span className="ui-num">{board.length}</span> delivered</p>
          <Meter label="Progress to next promotion" value={Math.round(rank.fraction * 100)} />
          <p className="text-sm text-ink-2">
            {rank.next ? <><span className="ui-num font-semibold text-ink">{rank.remaining}</span> more until {rank.next}</> : 'You hold the top studio title.'}
          </p>
        </section>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              kind="filter"
              size="lg"
              label="Track"
              items={TRACKS.map((label, i) => ({ id: String(i), label }))}
              value={String(track)}
              onChange={(id) => {
                setTrack(Number(id));
                setPage(0);
                setQuery('');
                replaceQuery({ track: id });
              }}
            />
            <SegmentedTabs
              kind="filter"
              size="lg"
              label="Status"
              items={STATUSES.map((label) => ({ id: label, label }))}
              value={status}
              onChange={(label) => { setStatus(label); setPage(0); }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              label="Search jobs"
              placeholder="Search title, language, client or number"
              className="flex-1 basis-full sm:basis-64"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(0); }}
            />
            <Select label="Difficulty" className="max-sm:flex-1" value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(0); }}>
              <option value="">All difficulties</option>
              {tiers.map((tier) => <option key={tier}>{tier}</option>)}
            </Select>
            <span role="status" className="ui-micro min-w-16 text-right">{rows.length} jobs</span>
          </div>
        </div>

        {!rows.length && (
          <EmptyState
            icon={<SearchX />}
            title="No contracts match these filters"
            action={<Button onClick={() => { setQuery(''); setDifficulty(''); setStatus('All'); }}>Clear filters</Button>}
          >
            Try another word, difficulty or status.
          </EmptyState>
        )}
        <section aria-label="Contracts" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((row) => {
            const project = row.open();
            return (
              <button key={row.id} type="button" onClick={() => openJob(row.id)} className="ui-card p-5 flex flex-col items-start gap-2 text-left">
                <span className="flex w-full items-center justify-between gap-3">
                  <span className="ui-micro truncate"><span>{row.number}.</span> {row.client}</span>
                  {done.has(row.id) ? <Badge tone="ok" icon={<Check />}>Delivered</Badge> : <Badge>{tiers[row.tier]}</Badge>}
                </span>
                <strong className="ui-title mt-1">{project.title}</strong>
                <span className="ui-body line-clamp-3">{project.instruction}</span>
                <span className="mt-auto pt-3 flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
                  <span className="flex items-center gap-1.5"><Zap className="size-3.5 text-warn" aria-hidden="true" /><span className="ui-num font-semibold">{125 * (row.tier + 1)}</span> XP</span>
                  <span className="flex items-center gap-1.5"><Gem className="size-3.5 text-info" aria-hidden="true" /><span className="ui-num font-semibold">{25 * (row.tier + 1)}</span> gems</span>
                  {row.language && <span className="ml-auto text-ink-3">{row.language}</span>}
                </span>
              </button>
            );
          })}
        </section>
        <Pager label="Contract pages" page={current} pages={pages} onPage={setPage} />
      </main>
    </>
  );
}
