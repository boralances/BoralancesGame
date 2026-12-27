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
    <div role="status" className="flex h-full w-full flex-col items-center justify-center gap-3 bg-well">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-accent" />
      <div className="ui-body">Loading {label}</div>
    </div>
  );
}

const BlenderSandbox = dynamic(() => import('@/engines/blender/BlenderSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="the Blender viewport" />,
});

const BlueprintSandbox = dynamic(() => import('@/engines/blueprints/BlueprintSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="the Blueprint graph" />,
});

const CodingSandbox = dynamic(() => import('@/engines/coding/CodingSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="the code editor" />,
});

const WritingSandbox = dynamic(() => import('@/engines/writing/WritingSandbox'), {
  ssr: false,
  loading: () => <EngineSkeleton label="the typing room" />,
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
