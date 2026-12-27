'use client';

import { useCallback, useMemo, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { CheckList, ResetStarter, WorkspaceFrame, type CheckRow } from './WorkspaceFrame';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import { StepCoach } from '@/components/lesson/StepCoach';
import { SandboxHost } from '@/components/lesson/SandboxHost';
import { lessonCues } from '@/data/lessons/coachSteps';
import { modelChecks } from '@/data/lessons/workshops';
import { board, tiers } from '@/data/jobs';
import type { BlueprintGraphState } from '@/engines/blueprints/types';
import type { BlenderSceneState } from '@/engines/blender/types';
import type { CodingEditorState } from '@/engines/coding/types';

interface JobWorkspaceProps {
  job: (typeof board)[number];
  delivered: boolean;
  onBack: () => void;
  onDeliver: (clean: boolean) => void;
}

/** Contracts whose hint was opened this visit. Reopening one does not make it clean again. */
const hinted = new Set<string>();

export function JobWorkspace({ job, delivered, onBack, onDeliver }: JobWorkspaceProps) {
  const project = useMemo(() => job.open(), [job]);
  const cues = useMemo(() => lessonCues(project), [project]);
  const [qa, setQa] = useState<CheckRow[]>([]);
  const [ms, setMs] = useState<number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [hintOpen, setHintOpen] = useState(() => hinted.has(job.id));

  const onGraph = useCallback(
    (state: BlueprintGraphState) => setQa(state.testResults?.map((r) => [r.detail, r.passed]) ?? []),
    []
  );
  const onScene = useCallback(
    (state: BlenderSceneState) => {
      if (project.track !== 'blender') return;
      const start = performance.now();
      setQa(modelChecks(state, project.initialScene!.guide!));
      setMs(performance.now() - start);
    },
    [project]
  );
  const onCode = useCallback(
    (state: CodingEditorState) => {
      if (project.track !== 'coding') return;
      const start = performance.now();
      const results = project.initialFile.test!(state.code);
      setMs(performance.now() - start);
      setQa(
        results.map((r) => [
          `${r.label}: ${Number.isNaN(r.value) ? 'check the syntax' : r.value}, expected ${r.expected}`,
          r.expected === r.value,
        ])
      );
    },
    [project]
  );

  const passed = qa.filter(([, ok]) => ok).length;
  const total = qa.length || (project.track === 'blueprints' ? project.testSpecs?.length ?? 0 : 0);
  const ready = qa.length > 0 && passed === qa.length;
  const level = job.tier + 1;
  const [xp, gems] = [125 * level, 25 * level];

  return (
    <WorkspaceFrame
      backLabel="Contracts"
      onBack={onBack}
      title={project.title}
      detail={`${job.client}, ${tiers[job.tier]}`}
      actions={
        <>
          <Badge role="status" tone={ready ? 'ok' : 'neutral'}>
            <span className="max-sm:sr-only">QA passed: </span>{passed} / {total || '–'}
            {ms !== null && <span className="hidden xl:inline"> in {ms.toFixed(2)} ms</span>}
          </Badge>
          <Button variant="primary" className="max-lg:min-h-10" disabled={!ready || delivered} onClick={() => onDeliver(!hinted.has(job.id))}>
            {delivered ? 'Delivered' : <span>Deliver<span className="max-md:sr-only"> for {xp} XP and {gems} gems</span></span>}
          </Button>
        </>
      }
      panel={
        <>
          <StepCoach challenge={project} compact track={project.track} steps={cues} brief={project.instruction} />
          <CheckList
            title="Client QA"
            checks={qa}
            empty={project.track === 'blueprints' ? 'Compile and play to test the ticket.' : 'Edit the project to run the checks.'}
          />
          {hintOpen ? (
            <StatusCard icon={<Lightbulb />}>{project.hint}</StatusCard>
          ) : (
            <div>
              <Button
                className="max-lg:min-h-10"
                icon={<Lightbulb />}
                onClick={() => {
                  if (!delivered) hinted.add(job.id);
                  setHintOpen(true);
                }}
              >
                Show hint
              </Button>
              {!delivered && <p className="mt-2 text-[13px] text-ink-3">Opening the hint gives up the clean bonus.</p>}
            </div>
          )}
          <ResetStarter
            question="Discard your work on this contract?"
            confirmLabel="Reset workspace"
            onReset={() => {
              setQa([]);
              setMs(null);
              setResetSignal((n) => n + 1);
            }}
          />
        </>
      }
    >
      <SandboxHost
        track={project.track}
        resetSignal={resetSignal}
        blenderInitial={project.track === 'blender' ? project.initialScene : undefined}
        onBlenderState={onScene}
        blueprintInitialNodes={project.track === 'blueprints' ? project.initialNodes : undefined}
        blueprintInitialEdges={project.track === 'blueprints' ? project.initialEdges : undefined}
        blueprintTestSpecs={project.track === 'blueprints' ? project.testSpecs : undefined}
        onBlueprintState={onGraph}
        codingInitialFile={project.track === 'coding' ? project.initialFile : undefined}
        onCodingState={onCode}
      />
    </WorkspaceFrame>
  );
}
