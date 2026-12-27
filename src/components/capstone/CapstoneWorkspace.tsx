'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { Check, Lock, Trophy } from 'lucide-react';
import { CheckList, ResetStarter, WorkspaceFrame, type CheckRow } from '@/components/jobs/WorkspaceFrame';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import { SandboxHost } from '@/components/lesson/SandboxHost';
import { StepCoach } from '@/components/lesson/StepCoach';
import { STAGES, type Capstone } from '@/data/capstones';
import { lessonCues } from '@/data/lessons/coachSteps';
import { modelChecks } from '@/data/lessons/workshops';
import type { BlenderSceneState } from '@/engines/blender/types';
import type { BlueprintGraphState } from '@/engines/blueprints/types';
import type { CodingEditorState } from '@/engines/coding/types';
import { modelFor, type CapstoneWork } from '@/engines/capstone/work';
import { playLessonComplete, playStepSuccess } from '@/lib/audio';
import { CAPSTONE_STAGE_COUNT, useGameStore } from '@/store/useGameStore';

const CapstoneGame = dynamic(() => import('@/engines/capstone/CapstoneGame'), {
  ssr: false,
  loading: () => <p role="status" className="ui-body p-6">Loading your game…</p>,
});

interface CapstoneWorkspaceProps {
  project: Capstone;
  stage: number;
  onStage: (stage: number) => void;
  onBack: () => void;
}

const NO_WORK: CapstoneWork = {};

export function CapstoneWorkspace({ project, stage, onStage, onBack }: CapstoneWorkspaceProps) {
  const done = useGameStore((s) => s.capstoneStages[project.id]) ?? [];
  const work = useGameStore((s) => s.capstoneWork[project.id]) ?? NO_WORK;
  const [reward, setReward] = useState<{ xp: number; gems: number } | null>(null);
  const built = [0, 1, 2].every((i) => done.includes(i));

  const finishStage = (index: number, result: CapstoneWork) => {
    const store = useGameStore.getState();
    store.saveCapstoneWork(project.id, result);
    store.completeCapstoneStage(project.id, index);
    playStepSuccess(store.soundEnabled, index + 1);
    const finished = useGameStore.getState().capstoneStages[project.id];
    onStage([0, 1, 2].find((i) => !finished.includes(i)) ?? 3);
  };
  const onWin = useCallback(() => {
    const store = useGameStore.getState();
    const paid = store.completeCapstoneStage(project.id, CAPSTONE_STAGE_COUNT - 1);
    playLessonComplete(store.soundEnabled);
    if (paid) setReward(paid);
  }, [project.id]);

  const frame = {
    backLabel: 'Capstone projects',
    onBack,
    title: project.title,
    tabs: <StageTabs stage={stage} done={done} built={built} onStage={onStage} />,
  };
  const intro = (
    <>
      {reward && (
        <StatusCard role="status" tone="ok" icon={<Trophy />} className="relative">
          <RewardBurst />
          <p className="font-bold text-ink">Project shipped</p>
          <p className="mt-1">
            You earned <CountUp to={reward.xp} /> XP and <CountUp to={reward.gems} /> gems. <Link href="/shop" className="underline underline-offset-2">Claim your capstone trophy</Link>.
          </p>
        </StatusCard>
      )}
      <p className="ui-body">{stage === 3 ? project.goal : project.summary}</p>
    </>
  );

  if (stage === 3 && built)
    return (
      <WorkspaceFrame {...frame} panel={intro}>
        <SandboxErrorBoundary label="Capstone game">
          <CapstoneGame projectId={project.id} work={work} onWin={onWin} onEditCode={() => onStage(2)} />
        </SandboxErrorBoundary>
      </WorkspaceFrame>
    );
  const buildStage = Math.min(stage, 2);
  return (
    <BuildStage
      key={buildStage}
      frame={frame}
      intro={intro}
      project={project}
      stage={buildStage}
      work={work}
      finished={done.includes(buildStage)}
      onFinish={(result) => finishStage(buildStage, result)}
    />
  );
}

interface StageTabsProps {
  stage: number;
  done: number[];
  built: boolean;
  onStage: (stage: number) => void;
}

function StageTabs({ stage, done, built, onStage }: StageTabsProps) {
  return (
    <nav aria-label="Stages">
      <ol className="ui-tabs max-lg:flex">
        {STAGES.map((label, i) => {
          const locked = i === 3 && !built;
          return (
            <li key={label} className="max-lg:flex-1">
              <button
                type="button"
                disabled={locked}
                aria-current={i === stage ? 'step' : undefined}
                title={locked ? 'Finish the first three stages to play' : undefined}
                onClick={() => onStage(i)}
                className="ui-tab w-full max-lg:min-h-10 max-sm:px-2 aria-[current=step]:bg-surface-3 aria-[current=step]:border-line aria-[current=step]:text-ink aria-[current=step]:shadow-[inset_0_-2px_0_var(--accent)]"
              >
                {done.includes(i) ? (
                  <Check className="text-ok" aria-label="Finished" />
                ) : locked ? (
                  <Lock aria-label="Locked" />
                ) : (
                  <span className="ui-num max-sm:hidden">{i + 1}</span>
                )}
                {label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface BuildStageProps {
  frame: { backLabel: string; onBack: () => void; title: string; tabs: ReactNode };
  intro: ReactNode;
  project: Capstone;
  stage: number;
  work: CapstoneWork;
  finished: boolean;
  onFinish: (result: CapstoneWork) => void;
}

function BuildStage({ frame, intro, project, stage, work, finished, onFinish }: BuildStageProps) {
  const challenge = [project.model, project.graph, project.code][stage];
  const cues = useMemo(() => lessonCues(challenge), [challenge]);
  // Saving a stage must not reload the editor, so it reads the saved work once, on opening.
  const [saved, setSaved] = useState(work);
  const [resetSignal, setResetSignal] = useState(0);
  const [checks, setChecks] = useState<CheckRow[]>([]);
  const [result, setResult] = useState<CapstoneWork | null>(null);

  const scene = useMemo(
    () => (saved.meshes ? { ...project.model.initialScene!, meshes: modelFor(project, saved) } : project.model.initialScene!),
    [project, saved]
  );
  const file = useMemo(() => ({ ...project.code.initialFile, code: saved.code ?? project.code.initialFile.code }), [project, saved]);

  const onScene = useCallback(
    (state: BlenderSceneState) => {
      const list = modelChecks(state, project.model.initialScene!.guide!);
      setChecks(list);
      setResult(list.every(([, ok]) => ok) ? { meshes: state.meshes } : null);
    },
    [project]
  );
  // The model editor reports only edits, so check the scene it opens with here.
  useEffect(() => {
    if (stage === 0) onScene(scene);
  }, [stage, scene, onScene]);
  const onGraph = useCallback((state: BlueprintGraphState) => {
    setChecks(state.testResults?.map((r) => [r.detail, r.passed]) ?? []);
    setResult(state.allTestsPassed ? { graph: { nodes: state.nodes, edges: state.edges } } : null);
  }, []);
  const passing = useRef<string | null>(null);
  const onCode = useCallback((state: CodingEditorState) => {
    // Only the snapshot right after a run says "runtime-pass". Moving the cursor must not undo it.
    if (state.lastShortcut === 'runtime-pass') passing.current = state.code;
    setResult(passing.current === state.code ? { code: state.code } : null);
  }, []);

  const code = stage === 2;
  const passed = checks.filter(([, ok]) => ok).length;
  return (
    <WorkspaceFrame
      {...frame}
      actions={
        <>
          {checks.length > 0 && !code && (
            <Badge tone={result ? 'ok' : 'neutral'}><span className="max-sm:sr-only">Checks </span>{passed} / {checks.length}</Badge>
          )}
          <Button variant="primary" className="max-lg:min-h-10" disabled={!result} onClick={() => result && onFinish(result)}>
            {finished ? 'Save changes' : <span>Finish<span className="max-sm:sr-only"> {STAGES[stage].toLowerCase()}</span></span>}
          </Button>
        </>
      }
      panel={
        <>
          {intro}
          <StepCoach challenge={challenge} compact track={challenge.track} steps={cues} brief={challenge.instruction} />
          {!code && <CheckList title="Checks" checks={checks} empty="Choose Test & Check to test your graph." />}
          {code && !result && (
            <p className="ui-body">Choose Run &amp; Test. All <span className="ui-num">{project.code.initialFile.runCases!.length}</span> tests must pass.</p>
          )}
          <ResetStarter
            question="Go back to the starter?"
            confirmLabel="Reset stage"
            onReset={() => {
              passing.current = null;
              setSaved({});
              setChecks([]);
              setResult(null);
              setResetSignal((n) => n + 1);
            }}
          />
        </>
      }
    >
      <SandboxHost
        track={challenge.track}
        resetSignal={resetSignal}
        blenderInitial={stage === 0 ? scene : undefined}
        onBlenderState={onScene}
        blueprintInitialNodes={stage === 1 ? saved.graph?.nodes ?? project.graph.initialNodes : undefined}
        blueprintInitialEdges={stage === 1 ? saved.graph?.edges ?? project.graph.initialEdges : undefined}
        blueprintTestSpecs={stage === 1 ? project.graph.testSpecs : undefined}
        onBlueprintState={onGraph}
        codingInitialFile={code ? file : undefined}
        onCodingState={onCode}
      />
    </WorkspaceFrame>
  );
}
