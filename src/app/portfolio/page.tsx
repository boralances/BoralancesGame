'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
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


const PANEL = 'studio-panel bg-[#101a2c] p-5 sm:p-7 space-y-4 min-w-0';
const PAGE_SIZE = 8;

function Radar({ scores }: { scores: number[] }) {
  const [cx, cy, radius] = [210, 170, 120];
  const values = scores.map((v) => (radius * Math.min(100, v)) / 100);
  return (
    <svg viewBox="0 0 420 330" className="w-full max-w-md mx-auto" role="img" aria-label={SKILLS.map((skill, i) => `${skill} ${scores[i]}`).join(', ')}>
      {[1, 2, 3, 4, 5].map((i) => (
        <polygon key={i} points={radarPolygon(SKILLS.map(() => (i * radius) / 5), cx, cy)} stroke="#405475" fill="none" />
      ))}
      {SKILLS.map((skill, i) => {
        const [x, y] = radarPoint(i, radius, cx, cy);
        const [lx, ly] = radarPoint(i, radius + 38, cx, cy);
        return (
          <g key={skill}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="#455676" />
            <text x={lx} y={ly} fontSize="14" fontWeight="600" textAnchor="middle" fill="#e2edff">{skill}</text>
          </g>
        );
      })}
      <polygon points={radarPolygon(values, cx, cy)} stroke="#5eead4" strokeWidth="2" fill="#5eead4" fillOpacity=".32" />
      {values.map((r, i) => {
        const [x, y] = radarPoint(i, r, cx, cy);
        return <circle key={i} cx={x} cy={y} r="4" fill="#99f6e4" />;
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
        <main role="status" className="max-w-7xl mx-auto px-5 py-6"><div className="kc-shimmer h-80 rounded-2xl" /><span className="sr-only">Loading portfolio</span></main>
      </>
    );

  const runs = Object.entries(s.speedRecords).reverse();
  const maps = Object.entries(s.savedMaps);
  const pages = Math.max(1, Math.ceil(jobs.length / PAGE_SIZE));

  return (
    <>
      <StudioPageHeader
        trackBadge={career(jobs.length)}
        title="Portfolio"
        subtitle={`${s.avatarName}: ${s.xp.toLocaleString('en-US')} XP, ${jobs.length} ${jobs.length === 1 ? 'contract' : 'contracts'} and ${maps.length} custom ${maps.length === 1 ? 'level' : 'levels'}.`}
        actions={<Link href="/jobs" className="duo-btn duo-btn-cyan px-4 py-2.5 text-sm">Find a contract</Link>}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6 grid gap-5 lg:grid-cols-2 items-start">
        <section className={PANEL}>
          <h2 className="text-xl font-bold">Practice activity</h2>
          <ActivityHeatmap history={s.dailyXpHistory} today={today} totalXp={s.xp} />
        </section>
        <section className={PANEL}>
          <h2 className="text-xl font-bold">Skill radar</h2>
          <Radar scores={scores} />
          <p className="text-xs text-slate-300">Each completed lesson, contract, CPU level or typing page adds one point. An axis shows up to 100.</p>
        </section>

        <section className={PANEL}>
          <h2 className="text-xl font-bold">Certificate</h2>
          <CertificateCard data={certificate} />
        </section>
        <div className="grid gap-5 min-w-0">
          <section className={PANEL}>
            <h2 className="text-xl font-bold">Capstone projects</h2>
            <ul className="space-y-1">
              {CAPSTONES.map((project) => {
                const done = s.capstoneStages[project.id]?.length ?? 0;
                return (
                  <li key={project.id}>
                    <Link href={`/capstone?project=${project.id}`} className="flex justify-between gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                      <span className="font-semibold">{project.title}</span>
                      <span className={done === CAPSTONE_STAGE_COUNT ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                        {done === CAPSTONE_STAGE_COUNT ? 'Shipped' : `${done} of ${CAPSTONE_STAGE_COUNT} stages`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className={PANEL}>
            <h2 className="text-xl font-bold">CPU race records</h2>
            {runs.length ? (
              <div className="max-h-48 overflow-auto">
                {runs.map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2 py-2 text-sm">
                    <span>{raceLabel(key)}</span>
                    <strong className="font-mono text-cyan-200">{key === 'endless' ? `${-value} levels` : `${(value / 1000).toFixed(3)} s`}</strong>
                    <span>{s.accuracyRecords[key] == null ? 'No accuracy' : `${s.accuracyRecords[key]}% best`}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-300">Finish a daily race or an endless run to set a record.</p>
            )}
            <Link href="/compute-it" className="text-sm text-sky-200 underline">Start a CPU run</Link>
          </section>
        </div>

        <section className={`${PANEL} lg:col-span-2`}>
          <h2 className="text-xl font-bold">Render gallery</h2>
          <RenderGallery />
        </section>

        <section className={`${PANEL} lg:col-span-2`}>
          <h2 className="text-xl font-bold">Delivered work</h2>
          {jobs.length ? (
            <>
              <p className="text-sm text-slate-300">Reviews come from simulated clients. A contract earns five stars when it passes every QA check.</p>
              <div className="grid md:grid-cols-2 gap-3">
                {jobs.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((job) => (
                  <article key={job.id} className="rounded-xl p-4 bg-slate-800 space-y-2">
                    <div className="flex justify-between gap-2 text-sm text-slate-300">
                      {job.client}, {tiers[job.tier]}
                      <span role="img" aria-label="5 out of 5 stars" className="flex text-amber-300">
                        {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="w-4 h-4 fill-current" />)}
                      </span>
                    </div>
                    <h3 className="font-semibold">{job.title}</h3>
                    <p className="text-sm text-slate-300">{clientReview(job.id, job.track)}</p>
                  </article>
                ))}
              </div>
              {pages > 1 && (
                <div className="catalog-bar">
                  <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
                  {page + 1} / {pages}
                  <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-300">Nothing delivered yet. <Link className="text-sky-200 underline" href="/jobs">Choose your first contract</Link>.</p>
          )}
        </section>

        <section className={PANEL}>
          <h2 className="text-xl font-bold">Custom quests</h2>
          {maps.length ? (
            <div className="max-h-72 overflow-auto grid gap-2">
              {maps.map(([name, cells]) => (
                <Link key={name} className="flex items-center gap-3 bg-slate-800 rounded-xl p-3" href={`/world3d/create?map=${encodeURIComponent(name)}`}>
                  <span className="grid grid-cols-7 gap-px shrink-0" aria-hidden="true">
                    {[...cells].map((c, i) => <i key={i} className="size-1.5" style={{ background: MAP_COLORS[c] ?? '#38bdf8' }} />)}
                  </span>
                  <span className="truncate">{name}</span>
                  {s.verifiedMaps[name] && <span className="ml-auto shrink-0 text-xs font-semibold text-emerald-300">Verified solvable</span>}
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-300">Levels you save in the builder appear here.</p>
          )}
          <Link href="/world3d/create" className="text-sm text-sky-200 underline">Design a level</Link>
        </section>
        <section className={PANEL}>
          <h2 className="text-xl font-bold">Backup</h2>
          <ProfileBackup />
        </section>
      </main>
    </>
  );
}
