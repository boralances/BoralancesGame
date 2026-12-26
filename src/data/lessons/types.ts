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

export interface BaseChallenge {
  id: string;
  title: string;
  instruction: string;
  shortcutTokens: string[];
  mouseAction?: string | null;
  hint: string;
  xp: number;
}

export interface BlenderChallenge extends BaseChallenge {
  track: 'blender';
  initialScene?: BlenderSceneState;
  validate: (state: BlenderSceneState) => boolean;
}

export interface BlueprintChallenge extends BaseChallenge {
  track: 'blueprints';
  initialNodes?: BlueprintFlowNode[];
  initialEdges?: Edge[];
  coachGraph?:{nodes:BlueprintFlowNode[];edges:Edge[]};
  testSpecs?: BlueprintTestSpec[];
  validate: (state: BlueprintGraphState) => boolean;
}

export interface CodingChallenge extends BaseChallenge {
  track: 'coding';
  initialFile: CodingInitialFile;
  /** A complete answer. The help panel reveals it one line at a time. */
  solution?: string;
  validate: (state: CodingEditorState) => boolean;
}

export interface WritingChallenge extends BaseChallenge {
  track: 'writing';
  writingConfig: WritingChallengeConfig;
  validate: (state: WritingState) => boolean;
}

export type LessonChallenge =
  | BlenderChallenge
  | BlueprintChallenge
  | CodingChallenge
  | WritingChallenge;

export type TierName =
  | 'Foundations'
  | 'Production'
  | 'Advanced'
  | 'Studio Pro'
  | 'Grandmaster';

export interface LessonConceptItem {
  label: string;
  shortcutTokens?: string[];
  explanation: string;
}

export interface LessonQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonBriefing {
  headline: string;
  whyItMatters: string;
  stepsSummary: string[];
  concepts: LessonConceptItem[];
  proTip: string;
  quiz: LessonQuiz;
}

export interface BossMeta {
  name: string;
  title: string;
  timeLimitSec: number;
  bonusXp: number;
  taunt: string;
}

export interface Lesson {
  id: string;
  track: TrackId;
  unitNumber: number;
  unitTitle: string;
  tier?: TierName;
  isBoss?: boolean;
  bossMeta?: BossMeta;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  briefing?: LessonBriefing;
  challenges: LessonChallenge[];
}

export interface TrackMeta {
  id: TrackId;
  name: string;
  shortName: string;
  tagline: string;
  accentHex: string;
  badgeClass: string;
  btnClass: string;
}
