'use client';

import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, Check, Lightbulb, RotateCcw, X } from 'lucide-react';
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
  const [qa, setQa] = useState<[label: string, passed: boolean][]>([]);
  const [ms, setMs] = useState<number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [confirming, setConfirming] = useState(false);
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

  return (
    <main data-workspace className="min-h-dvh lg:h-dvh flex flex-col lg:flex-row bg-[#080f1e]">
      <aside className="lg:w-80 shrink-0 p-5 space-y-4 lg:overflow-auto border-r border-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="studio-tool flex items-center gap-1.5" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" /> Contracts
          </button>
          <span
            role="status"
            className={`rounded-full px-3 py-1 text-xs font-bold ${ready ? 'bg-emerald-400/20 text-emerald-200' : 'bg-slate-700/60 text-slate-200'}`}
          >
            QA passed: {passed} / {total || '–'}
            {ms !== null && ` in ${ms.toFixed(2)} ms`}
          </span>
        </div>
        <div>
          <p className="text-sm text-cyan-300">{job.client}, {tiers[job.tier]}</p>
          <h1 className="font-bold text-2xl">{project.title}</h1>
        </div>
        <StepCoach challenge={project} compact track={project.track} steps={cues} brief={project.instruction} />

        {hintOpen ? (
          <p className="text-sm text-slate-300">{project.hint}</p>
        ) : (
          <button
            type="button"
            className="studio-tool flex items-center gap-1.5"
            onClick={() => {
              if (!delivered) hinted.add(job.id);
              setHintOpen(true);
            }}
          >
            <Lightbulb className="w-4 h-4" /> Show hint{delivered ? '' : ' (gives up the clean bonus)'}
          </button>
        )}

        <h2 className="font-bold">Client QA</h2>
        <ul aria-live="polite" className="space-y-2 text-sm">
          {qa.map(([label, ok], i) => (
            <li className={`flex gap-2 ${ok ? 'text-emerald-300' : 'text-rose-200'}`} key={i}>
              {ok ? <Check className="w-4 h-4 mt-0.5 shrink-0" aria-label="Passed" /> : <X className="w-4 h-4 mt-0.5 shrink-0" aria-label="Failed" />}
              <span className="min-w-0 break-words">{label}</span>
            </li>
          ))}
          {!qa.length && (
            <li className="text-slate-300">
              {project.track === 'blueprints' ? 'Compile and play to test the ticket.' : 'Edit the project to run the checks.'}
            </li>
          )}
        </ul>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="duo-btn duo-btn-cyan px-4 py-3 text-sm disabled:opacity-60"
            disabled={!ready || delivered}
            onClick={() => onDeliver(!hinted.has(job.id))}
          >
            {delivered ? 'Delivered' : `Deliver for ${125 * level} XP and ${25 * level} gems`}
          </button>
          {confirming ? (
            <div role="group" aria-label="Confirm reset" className="flex flex-wrap items-center gap-2 text-sm">
              <span>Discard your work on this contract?</span>
              <button
                type="button"
                className="studio-tool text-rose-200"
                onClick={() => {
                  setQa([]);
                  setMs(null);
                  setResetSignal((n) => n + 1);
                  setConfirming(false);
                }}
              >
                Reset workspace
              </button>
              <button type="button" autoFocus className="studio-tool" onClick={() => setConfirming(false)}>Keep my work</button>
            </div>
          ) : (
            <button type="button" className="studio-tool flex items-center gap-1.5" onClick={() => setConfirming(true)}>
              <RotateCcw className="w-4 h-4" /> Reset starter
            </button>
          )}
        </div>
      </aside>
      <div className="min-w-0 lg:flex-1 h-[85dvh] lg:h-full">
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
      </div>
    </main>
  );
}
