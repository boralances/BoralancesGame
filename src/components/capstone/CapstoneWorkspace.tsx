'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { ArrowLeft, Check, Lock, RotateCcw, X } from 'lucide-react';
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
  loading: () => <p role="status" className="p-6 text-sm text-slate-300">Loading your game…</p>,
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

  const header = (
    <>
      <button type="button" className="studio-tool flex items-center gap-1.5" onClick={onBack}>
        <ArrowLeft className="w-4 h-4" /> Capstone projects
      </button>
      <div>
        <h1 className="text-2xl font-bold">{project.title}</h1>
        <p className="mt-1 text-sm text-slate-300">{stage === 3 ? project.goal : project.summary}</p>
      </div>
      <nav aria-label="Stages">
        <ol className="grid grid-cols-2 gap-2">
          {STAGES.map((label, i) => {
            const locked = i === 3 && !built;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={locked}
                  aria-current={i === stage ? 'step' : undefined}
                  title={locked ? 'Finish the first three stages to play' : undefined}
                  onClick={() => onStage(i)}
                  className="w-full min-h-11 flex items-center gap-2 rounded-xl border border-slate-600 px-3 text-sm font-semibold aria-[current=step]:border-teal-300 aria-[current=step]:bg-teal-300/15 disabled:opacity-60"
                >
                  {done.includes(i) ? (
                    <Check className="w-4 h-4 text-emerald-300" aria-label="Finished" />
                  ) : locked ? (
                    <Lock className="w-4 h-4" aria-label="Locked" />
                  ) : (
                    <span className="w-4 text-center">{i + 1}</span>
                  )}
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {reward && (
        <div role="status" className="relative rounded-xl border border-amber-300/60 bg-amber-400/15 p-4 text-amber-100">
          <RewardBurst />
          <p className="font-bold">Project shipped</p>
          <p className="mt-1 text-sm">
            You earned <CountUp to={reward.xp} /> XP and <CountUp to={reward.gems} /> gems. <Link href="/shop" className="underline">Claim your capstone trophy</Link>.
          </p>
        </div>
      )}
    </>
  );

  if (stage === 3 && built)
    return (
      <Layout panel={header}>
        <SandboxErrorBoundary label="Capstone game">
          <CapstoneGame projectId={project.id} work={work} onWin={onWin} onEditCode={() => onStage(2)} />
        </SandboxErrorBoundary>
      </Layout>
    );
  const buildStage = Math.min(stage, 2);
  return (
    <BuildStage
      key={buildStage}
      header={header}
      project={project}
      stage={buildStage}
      work={work}
      finished={done.includes(buildStage)}
      onFinish={(result) => finishStage(buildStage, result)}
    />
  );
}

function Layout({ panel, children }: { panel: ReactNode; children: ReactNode }) {
  return (
    <main data-workspace className="min-h-dvh lg:h-dvh flex flex-col lg:flex-row bg-[#080f1e]">
      <aside className="lg:w-80 shrink-0 p-5 space-y-4 lg:overflow-auto border-r border-slate-700">{panel}</aside>
      <div className="min-w-0 lg:flex-1 h-[85dvh] lg:h-full">{children}</div>
    </main>
  );
}

interface BuildStageProps {
  header: ReactNode;
  project: Capstone;
  stage: number;
  work: CapstoneWork;
  finished: boolean;
  onFinish: (result: CapstoneWork) => void;
}

function BuildStage({ header, project, stage, work, finished, onFinish }: BuildStageProps) {
  const challenge = [project.model, project.graph, project.code][stage];
  const cues = useMemo(() => lessonCues(challenge), [challenge]);
  // Saving a stage must not reload the editor, so it reads the saved work once, on opening.
  const [saved, setSaved] = useState(work);
  const [resetSignal, setResetSignal] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [checks, setChecks] = useState<[label: string, ok: boolean][]>([]);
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
  return (
    <Layout
      panel={
        <>
          {header}
          <StepCoach challenge={challenge} compact track={challenge.track} steps={cues} brief={challenge.instruction} />
          {!code && (
            <>
              <h2 className="font-bold">Checks</h2>
              <ul aria-live="polite" className="space-y-2 text-sm">
                {checks.map(([label, ok], i) => (
                  <li key={i} className={`flex gap-2 ${ok ? 'text-emerald-300' : 'text-rose-200'}`}>
                    {ok ? <Check className="w-4 h-4 mt-0.5 shrink-0" aria-label="Passed" /> : <X className="w-4 h-4 mt-0.5 shrink-0" aria-label="Failed" />}
                    <span className="min-w-0 break-words">{label}</span>
                  </li>
                ))}
                {!checks.length && <li className="text-slate-300">Choose Test & Check to test your graph.</li>}
              </ul>
            </>
          )}
          {code && !result && <p className="text-sm text-slate-300">Choose Run code. All {project.code.initialFile.runCases!.length} tests must pass.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!result} className="duo-btn duo-btn-cyan px-4 py-3 text-sm disabled:opacity-60" onClick={() => result && onFinish(result)}>
              {finished ? 'Save changes' : `Finish ${STAGES[stage].toLowerCase()}`}
            </button>
            {confirming ? (
              <div role="group" aria-label="Confirm reset" className="flex flex-wrap items-center gap-2 text-sm">
                <span>Go back to the starter?</span>
                <button
                  type="button"
                  className="studio-tool text-rose-200"
                  onClick={() => {
                    passing.current = null;
                    setSaved({});
                    setChecks([]);
                    setResult(null);
                    setResetSignal((n) => n + 1);
                    setConfirming(false);
                  }}
                >
                  Reset stage
                </button>
                <button type="button" autoFocus className="studio-tool" onClick={() => setConfirming(false)}>Keep my work</button>
              </div>
            ) : (
              <button type="button" className="studio-tool flex items-center gap-1.5" onClick={() => setConfirming(true)}>
                <RotateCcw className="w-4 h-4" /> Reset starter
              </button>
            )}
          </div>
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
    </Layout>
  );
}
