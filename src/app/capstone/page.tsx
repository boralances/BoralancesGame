'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Crosshair, DoorOpen, Gift, Radiation, Rocket, SatelliteDish } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Meter } from '@/components/ui/Progress';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { CapstoneWorkspace } from '@/components/capstone/CapstoneWorkspace';
import { CAPSTONES, STAGES, capstoneById, type CapstoneId } from '@/data/capstones';
import { finishedCapstones } from '@/data/trophies';
import { pushQuery, readQuery } from '@/lib/urlState';
import { CAPSTONE_STAGE_COUNT, useGameStore, useHydrated } from '@/store/useGameStore';

const ICONS: Record<CapstoneId, ReactNode> = {
  'turret-defense': <Crosshair />,
  'cyber-vault': <DoorOpen />,
  'hover-pad': <Rocket />,
  'loot-chest': <Gift />,
  'solar-relay': <SatelliteDish />,
  'reactor-boss': <Radiation />,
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

  const unfinished = CAPSTONES.filter((item) => (stages[item.id]?.length ?? 0) < CAPSTONE_STAGE_COUNT);
  const suggested = unfinished.find((item) => stages[item.id]?.length) ?? unfinished[0];

  return (
    <>
      <StudioPageHeader
        trackBadge={`${finishedCapstones(stages)} of ${CAPSTONES.length} shipped`}
        title="Capstone Projects"
        subtitle="Build one small game across all three engines. Your model, your graph and your code run together in the last stage. Each finished project pays 500 XP and 100 gems."
      />
      <main className="ui-page grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CAPSTONES.map((item) => {
          const done = stages[item.id] ?? [];
          const next = [0, 1, 2].find((i) => !done.includes(i)) ?? 3;
          const shipped = done.length === CAPSTONE_STAGE_COUNT;
          return (
            <article key={item.id} className="ui-card p-5 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="ui-inset grid place-items-center size-10 shrink-0 text-accent-text [&>svg]:size-5">{ICONS[item.id]}</span>
                <h2 className="ui-title min-w-0 flex-1">{item.title}</h2>
                {shipped && <Badge tone="ok" icon={<Check />}>Shipped</Badge>}
              </div>
              <p className="ui-body">{item.summary}</p>
              <div className="mt-auto space-y-3">
                <div className="flex items-center gap-3">
                  <Meter label={`${item.title} stages`} value={done.length} max={CAPSTONE_STAGE_COUNT} tone={shipped ? 'ok' : 'accent'} />
                  <span className="ui-micro shrink-0">{done.length} / {CAPSTONE_STAGE_COUNT}</span>
                </div>
                <ol aria-label="Stages" className="grid grid-cols-4 gap-1 text-[13px]">
                  {STAGES.map((label, i) => (
                    <li key={label} className={`flex items-center gap-1 ${done.includes(i) ? 'text-ink' : 'text-ink-3'}`}>
                      {done.includes(i) && <Check className="size-3.5 shrink-0 text-ok" aria-label="Finished:" />}
                      {label}
                    </li>
                  ))}
                </ol>
                <Button variant={item === suggested ? 'primary' : 'secondary'} className="w-full min-h-10" onClick={() => show(item.id, next)}>
                  {shipped ? 'Play again' : done.length ? `Continue with ${STAGES[next].toLowerCase()}` : 'Start building'}
                </Button>
              </div>
            </article>
          );
        })}
      </main>
    </>
  );
}
