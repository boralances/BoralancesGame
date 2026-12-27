'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Check, Grid3x3, Star, Timer } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { Pager } from '@/components/jobs/Pager';
import { Panel } from '@/components/portfolio/Panel';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Meter } from '@/components/ui/Progress';
import { EmptyState } from '@/components/ui/Status';
import { ActivityHeatmap } from '@/components/portfolio/ActivityHeatmap';
import { CertificateCard } from '@/components/portfolio/CertificateCard';
import { ProfileBackup } from '@/components/portfolio/ProfileBackup';
import { RenderGallery } from '@/components/portfolio/RenderGallery';
import { radarPoint, radarPolygon } from '@/components/portfolio/radar';
import { CAPSTONE_STAGE_COUNT, getTodayIso, useGameStore, useHydrated } from '@/store/useGameStore';
import { byContract, career, tiers } from '@/data/jobs';
import { SKILLS, skillScores, starredCount } from '@/lib/portfolioStats';
import { clientReview } from '@/data/clientReviews';
import { CAPSTONES } from '@/data/capstones';

const PAGE_SIZE = 8;

function Radar({ scores }: { scores: number[] }) {
  const [cx, cy, radius] = [210, 158, 116];
  const values = scores.map((v) => (radius * Math.min(100, v)) / 100);
  return (
    <svg viewBox="30 -12 360 306" className="w-full max-w-[26rem] mx-auto" role="img" aria-label={SKILLS.map((skill, i) => `${skill} ${scores[i]}`).join(', ')}>
      {[1, 2, 3, 4, 5].map((i) => (
        <polygon key={i} points={radarPolygon(SKILLS.map(() => (i * radius) / 5), cx, cy)} stroke="var(--border-default)" fill="none" />
      ))}
      {SKILLS.map((skill, i) => {
        const [x, y] = radarPoint(i, radius, cx, cy);
        const [lx, ly] = radarPoint(i, radius + 34, cx, cy);
        return (
          <g key={skill}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border-default)" />
            <text x={lx} y={ly - 4} fontSize="14" fontWeight="600" textAnchor="middle" fill="var(--ink-2)">{skill}</text>
            <text x={lx} y={ly + 13} fontSize="14" fontWeight="700" textAnchor="middle" fill="var(--ink)" className="ui-num">{scores[i]}</text>
          </g>
        );
      })}
      <polygon points={radarPolygon(values, cx, cy)} stroke="var(--accent)" strokeWidth="2" fill="var(--accent)" fillOpacity=".25" />
      {values.map((r, i) => {
        const [x, y] = radarPoint(i, r, cx, cy);
        return <circle key={i} cx={x} cy={y} r="3.5" fill="var(--accent-text)" />;
      })}
    </svg>
  );
}

const MAP_COLORS: Record<string, string> = { '@': 'white', G: '#34d399', '*': '#facc15', '.': '#52718e', W: '#172134' };
const raceLabel = (key: string) =>
  key === 'endless' ? 'Endless' : new Date(Number(key.slice(6)) * 86400000).toISOString().slice(0, 10);

export default function Portfolio() {
  const hydrated = useHydrated();
  const s = useGameStore();
  const [page, setPage] = useState(0);
  const today = getTodayIso();
  const scores = useMemo(() => skillScores(s), [s]);
  const jobs = useMemo(() => s.completedJobs.flatMap((id) => byContract.get(id) ?? []).reverse(), [s.completedJobs]);
  const certificate = useMemo(
    () => ({
      name: s.avatarName,
      title: career(jobs.length),
      xp: s.xp,
      contracts: jobs.length,
      quests: starredCount(s.world3dStars),
      cpuLevels: s.computeItCompleted.length,
      accuracy: s.totalAttempts ? Math.round((100 * s.correctAttempts) / s.totalAttempts) : null,
      scores,
      issued: today,
    }),
    [s, jobs.length, scores, today]
  );

  if (!hydrated)
    return (
      <>
        <StudioPageHeader trackBadge="Creator portfolio" title="Portfolio" />
        <main role="status" className="ui-page"><div className="kc-shimmer h-80 rounded-card" /><span className="sr-only">Loading portfolio</span></main>
      </>
    );

  const runs = Object.entries(s.speedRecords).reverse();
  const maps = Object.entries(s.savedMaps);
  const hasWork = jobs.length > 0 || s.portfolioSnapshots.length > 0;
  const pages = Math.max(1, Math.ceil(jobs.length / PAGE_SIZE));

  return (
    <>
      <StudioPageHeader
        trackBadge={career(jobs.length)}
        title="Portfolio"
        subtitle={`${s.avatarName}: ${s.xp.toLocaleString('en-US')} XP, ${jobs.length} ${jobs.length === 1 ? 'contract' : 'contracts'} and ${maps.length} custom ${maps.length === 1 ? 'level' : 'levels'}.`}
        actions={<ButtonLink href="/jobs" variant="primary" className="max-sm:min-h-10">Find a contract <ArrowRight /></ButtonLink>}
      />
      <main className="ui-page grid gap-4 lg:grid-cols-12">
        <Panel title="Practice activity" className="lg:col-span-7">
          <ActivityHeatmap history={s.dailyXpHistory} today={today} totalXp={s.xp} />
        </Panel>
        <Panel title="Skill radar" className="lg:col-span-5">
          <Radar scores={scores} />
          <p className="mt-auto text-[13px] leading-5 text-ink-3">Each completed lesson, contract, CPU level or typing page adds one point. An axis shows up to 100.</p>
        </Panel>

        <Panel title="Certificate" className="lg:col-span-7">
          <CertificateCard data={certificate} />
        </Panel>
        <div className="flex flex-col gap-4 min-w-0 lg:col-span-5">
          <Panel title="Capstone projects">
            <ul className="-mx-2 -mb-2">
              {CAPSTONES.map((project) => {
                const done = s.capstoneStages[project.id]?.length ?? 0;
                const shipped = done === CAPSTONE_STAGE_COUNT;
                return (
                  <li key={project.id}>
                    <Link href={`/capstone?project=${project.id}`} className="flex min-h-10 items-center gap-4 rounded-control px-2 text-sm hover:bg-surface-2">
                      <span className="min-w-0 flex-1 truncate font-semibold">{project.title}</span>
                      <Meter label={`${project.title} stages`} value={done} max={CAPSTONE_STAGE_COUNT} tone={shipped ? 'ok' : 'accent'} className="!w-16 shrink-0 max-sm:!hidden" />
                      <span className="ui-micro w-14 text-right">{shipped ? 'Shipped' : `${done} / ${CAPSTONE_STAGE_COUNT}`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="CPU race records" className="flex-1" action={runs.length > 0 && <ButtonLink size="sm" href="/compute-it">Start a CPU run</ButtonLink>}>
            {runs.length ? (
              <ul className="max-h-48 overflow-auto divide-y divide-line-subtle">
                {runs.map(([key, value]) => (
                  <li key={key} className="grid grid-cols-3 gap-2 py-2.5 text-sm text-ink-2">
                    <span className="ui-num">{raceLabel(key)}</span>
                    <strong className="ui-num text-right text-ink">{key === 'endless' ? `${-value} levels` : `${(value / 1000).toFixed(3)} s`}</strong>
                    <span className="text-right tabular-nums">{s.accuracyRecords[key] == null ? 'No accuracy' : `${s.accuracyRecords[key]}% best`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState className="flex-1 !py-4" icon={<Timer />} title="No records yet" action={<ButtonLink href="/compute-it">Start a CPU run</ButtonLink>}>
                Finish a daily race or an endless run to set a record.
              </EmptyState>
            )}
          </Panel>
        </div>

        <Panel title="Render gallery" className={hasWork ? 'lg:col-span-12' : 'lg:col-span-6'}>
          <RenderGallery />
        </Panel>

        <Panel
          title="Delivered work"
          className={hasWork ? 'lg:col-span-12' : 'lg:col-span-6'}
          description={jobs.length > 0 && 'Reviews come from simulated clients. A contract earns five stars when it passes every QA check.'}
        >
          {jobs.length ? (
            <>
              <ul className="grid md:grid-cols-2 gap-3">
                {jobs.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((job) => (
                  <li key={job.id} className="ui-inset p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-[13px] text-ink-3">
                      <span className="min-w-0 truncate">{job.client}, {tiers[job.tier]}</span>
                      <span role="img" aria-label="5 out of 5 stars" className="flex shrink-0 text-warn">
                        {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="size-3.5 fill-current" />)}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-ink">{job.title}</h3>
                    <p className="ui-body">{clientReview(job.id, job.track)}</p>
                  </li>
                ))}
              </ul>
              <Pager label="Delivered work pages" page={page} pages={pages} onPage={setPage} />
            </>
          ) : (
            <EmptyState className="flex-1" icon={<BriefcaseBusiness />} title="Nothing delivered yet" action={<ButtonLink href="/jobs">Choose your first contract</ButtonLink>}>
              Finished contracts appear here with a review.
            </EmptyState>
          )}
        </Panel>

        <Panel title="Custom quests" className="lg:col-span-7" action={maps.length > 0 && <ButtonLink size="sm" href="/world3d/create">Design a level</ButtonLink>}>
          {maps.length ? (
            <ul className="max-h-72 overflow-auto grid sm:grid-cols-2 gap-2">
              {maps.map(([name, cells]) => (
                <li key={name}>
                  <Link className="ui-inset flex items-center gap-3 p-3 text-sm font-semibold hover:border-line-strong" href={`/world3d/create?map=${encodeURIComponent(name)}`}>
                    <span className="grid grid-cols-7 gap-px shrink-0" aria-hidden="true">
                      {[...cells].map((c, i) => <i key={i} className="size-1.5" style={{ background: MAP_COLORS[c] ?? '#38bdf8' }} />)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    {s.verifiedMaps[name] && <Badge tone="ok" icon={<Check />} title="Verified solvable">Verified</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="flex-1 !py-4" icon={<Grid3x3 />} title="No levels yet" action={<ButtonLink href="/world3d/create">Design a level</ButtonLink>}>
              Levels you save in the builder appear here.
            </EmptyState>
          )}
        </Panel>
        <Panel title="Backup" className="lg:col-span-5">
          <ProfileBackup />
        </Panel>
      </main>
    </>
  );
}
