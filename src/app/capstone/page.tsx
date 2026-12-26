'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Crosshair, DoorOpen, Gift, Radiation, Rocket, SatelliteDish } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { CapstoneWorkspace } from '@/components/capstone/CapstoneWorkspace';
import { CAPSTONES, STAGES, capstoneById, type CapstoneId } from '@/data/capstones';
import { finishedCapstones } from '@/data/trophies';
import { pushQuery, readQuery } from '@/lib/urlState';
import { CAPSTONE_STAGE_COUNT, useGameStore, useHydrated } from '@/store/useGameStore';

const ICONS: Record<CapstoneId, ReactNode> = {
  'turret-defense': <Crosshair className="w-8 h-8 text-orange-300" />,
  'cyber-vault': <DoorOpen className="w-8 h-8 text-sky-300" />,
  'hover-pad': <Rocket className="w-8 h-8 text-emerald-300" />,
  'loot-chest': <Gift className="w-8 h-8 text-amber-300" />,
  'solar-relay': <SatelliteDish className="w-8 h-8 text-cyan-300" />,
  'reactor-boss': <Radiation className="w-8 h-8 text-rose-300" />,
};

export default function CapstonePage() {
  const hydrated = useHydrated();
  const saved = useGameStore((s) => s.capstoneStages);
  const stages = hydrated ? saved : {};
  const [open, setOpen] = useState<{ id: string; stage: number } | null>(null);

  // The address owns the open project and stage, so Back and reload work.
  useEffect(() => {
    const sync = () => {
      const params = readQuery();
      const id = params.get('project') ?? '';
      if (!capstoneById.has(id)) return setOpen(null);
      const done = useGameStore.getState().capstoneStages[id] ?? [];
      const next = [0, 1, 2].find((i) => !done.includes(i)) ?? 3;
      const wanted = Number(params.get('stage')) - 1;
      setOpen({ id, stage: params.has('stage') && [0, 1, 2, 3].includes(wanted) ? wanted : next });
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const show = (id: string, stage: number) => {
    pushQuery({ project: id, stage: String(stage + 1) });
    setOpen({ id, stage });
    window.scrollTo(0, 0);
  };

  const project = open && capstoneById.get(open.id);
  if (project && hydrated)
    return (
      <CapstoneWorkspace
        key={project.id}
        project={project}
        stage={open.stage}
        onStage={(stage) => show(project.id, stage)}
        onBack={() => {
          pushQuery({});
          setOpen(null);
        }}
      />
    );

  return (
    <>
      <StudioPageHeader
        trackBadge={`${finishedCapstones(stages)} of ${CAPSTONES.length} shipped`}
        title="Capstone Projects"
        subtitle="Build one small game across all three engines. Your model, your graph and your code run together in the last stage. Each finished project pays 500 XP and 100 gems."
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CAPSTONES.map((item) => {
          const done = stages[item.id] ?? [];
          const next = [0, 1, 2].find((i) => !done.includes(i)) ?? 3;
          const shipped = done.length === CAPSTONE_STAGE_COUNT;
          return (
            <article key={item.id} className="studio-panel bg-slate-900 p-5 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                {ICONS[item.id]}
                <h2 className="text-xl font-bold">{item.title}</h2>
              </div>
              <p className="text-sm text-slate-300">{item.summary}</p>
              <ol aria-label="Stages" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {STAGES.map((label, i) => (
                  <li key={label} className={`flex items-center gap-1 ${done.includes(i) ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {done.includes(i) && <Check className="w-4 h-4" aria-label="Finished:" />}
                    {label}
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => show(item.id, next)} className={`duo-btn mt-auto px-4 py-2.5 text-sm ${shipped ? 'duo-btn-slate' : 'duo-btn-cyan'}`}>
                {shipped ? 'Play again' : done.length ? `Continue with ${STAGES[next].toLowerCase()}` : 'Start building'}
              </button>
            </article>
          );
        })}
      </main>
    </>
  );
}
