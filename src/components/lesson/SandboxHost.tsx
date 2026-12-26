'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { Edge } from '@xyflow/react';
import type { TrackId } from '@/store/useGameStore';
import type { BlenderSceneState } from '@/engines/blender/types';
import type {
  BlueprintFlowNode,
  BlueprintGraphState,
  BlueprintTestSpec,
} from '@/engines/blueprints/types';
import type { CodingEditorState, CodingInitialFile } from '@/engines/coding/types';
import type { WritingChallengeConfig, WritingState } from '@/engines/writing/types';

import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';

function EngineSkeleton({ label }: { label: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#0b1020] text-slate-300">
      <div className="w-10 h-10 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
      <div className="text-xs font-mono text-slate-400">Initializing {label}...</div>
    </div>
  );
}

const BlenderSandbox = dynamic(() => import('@/engines/blender/BlenderSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="Blender 4.x WebGL Viewport" />,
});

const BlueprintSandbox = dynamic(() => import('@/engines/blueprints/BlueprintSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="UE5 Blueprint Event Graph" />,
});

const CodingSandbox = dynamic(() => import('@/engines/coding/CodingSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="VS Code Monaco Editor" />,
});

const WritingSandbox = dynamic(() => import('@/engines/writing/WritingSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="Writing & Copycraft Studio" />,
});

interface SandboxHostProps {
  track: TrackId;
  resetSignal?: number;
  blenderInitial?: BlenderSceneState;
  blueprintInitialNodes?: BlueprintFlowNode[];
  blueprintInitialEdges?: Edge[];
  blueprintTestSpecs?: BlueprintTestSpec[];
  codingInitialFile?: CodingInitialFile;
  writingInitialConfig?: WritingChallengeConfig;
  onBlenderState?: (state: BlenderSceneState) => void;
  onBlueprintState?: (state: BlueprintGraphState) => void;
  onCodingState?: (state: CodingEditorState) => void;
  onWritingState?: (state: WritingState) => void;
}

const ENGINE_LABELS: Record<TrackId, string> = {
  blender: 'Blender viewport',
  blueprints: 'Blueprint graph',
  coding: 'Code editor',
  writing: 'Typing room',
};

export function SandboxHost(props: SandboxHostProps) {
  return (
    <SandboxErrorBoundary label={ENGINE_LABELS[props.track]}>
      <Engine {...props} />
    </SandboxErrorBoundary>
  );
}

function Engine({
  track,
  resetSignal,
  blenderInitial,
  blueprintInitialNodes,
  blueprintInitialEdges,
  blueprintTestSpecs,
  codingInitialFile,
  writingInitialConfig,
  onBlenderState,
  onBlueprintState,
  onCodingState,
  onWritingState,
}: SandboxHostProps) {
  if (track === 'blender') {
    return (
      <BlenderSandbox
        initialScene={blenderInitial}
        resetSignal={resetSignal}
        onStateChange={onBlenderState}
      />
    );
  }

  if (track === 'blueprints') {
    return (
      <BlueprintSandbox
        initialNodes={blueprintInitialNodes}
        initialEdges={blueprintInitialEdges}
        testSpecs={blueprintTestSpecs}
        resetSignal={resetSignal}
        onStateChange={onBlueprintState}
      />
    );
  }

  if (track === 'writing') {
    return (
      <WritingSandbox
        initialConfig={writingInitialConfig}
        resetSignal={resetSignal}
        onStateChange={onWritingState}
      />
    );
  }

  return (
    <CodingSandbox
      initialFile={codingInitialFile}
      resetSignal={resetSignal}
      onStateChange={onCodingState}
    />
  );
}
