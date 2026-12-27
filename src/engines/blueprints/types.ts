import type { Edge, Node } from '@xyflow/react';

export type PinType = 'exec' | 'bool' | 'float' | 'string' | 'vector';
export type NodeCategory = 'event' | 'function' | 'flow' | 'pure';

export type BlueprintNodeKind =
  | 'input_dash'|'runner_dash'|'input_back'|'runner_back'|'input_lane'|'runner_lane'|'input_right'|'input_collect'|'runner_step' | 'runner_jump' | 'runner_take'
  | 'get_var'|'set_var'|'event_begin_play'
  | 'event_tick'
  | 'input_jump'
  | 'print_string'
  | 'delay'
  | 'add_impulse'
  | 'set_actor_location'
  | 'branch'
  | 'sequence'
  | 'for_loop'
  | 'flip_flop'
  | 'pure_boolean'
  | 'float_gt'
  | 'get_actor_location'
  | 'event_begin_overlap'
  | 'timeline_lerp'
  | 'spawn_energy_pulse'
  | 'vector_lerp';

export interface PinDef {
  id: string;
  label: string;
  type: PinType;
  direction: 'in' | 'out';
  fieldKey?: string;
}

export interface BlueprintNodeData extends Record<string, unknown> {
  kind: BlueprintNodeKind;
  title: string;
  category: NodeCategory;
  inputs: PinDef[];
  outputs: PinDef[];
  values: Record<string, string | number | boolean>;
  breakpoint?:boolean; toggleBreak?:()=>void; locked?: boolean;
  isExecuting?: boolean;
  onValueChange?: (nodeId: string, key: string, value: string | number | boolean) => void;
}

export interface CommentNodeData extends Record<string, unknown> {
  title: string;
  onTitleChange?: (nodeId: string, title: string) => void;
}

export type BlueprintFlowNode = Node<BlueprintNodeData | CommentNodeData>;

export interface BlueprintLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'print' | 'warn' | 'exec';
  message: string;
}

export interface BlueprintTestSpec {
  scratch?:boolean;comparison?:[number,number];
  id: string;
  label: string;
  kind:
    | 'interactive'|'scenario'|'course'
    | 'compiled'
    | 'hasNode'
    | 'minEdges'
    | 'minPrints'
    | 'impulseFired'
    | 'actorMoved'
    | 'hasComment';
  value?: string | number;
}

export interface BlueprintTestResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface BlueprintActorSim {
  jumped: boolean;
  moved: boolean;
  lastPrint: string | null;
}

export interface BlueprintGraphState {
  nodes: BlueprintFlowNode[];
  edges: Edge[];
  compiled: boolean;
  logs: BlueprintLogEntry[];
  lastAction: string | null;
  testResults?: BlueprintTestResult[];
  allTestsPassed?: boolean;
}

export const PIN_COLORS: Record<PinType, string> = {
  exec: '#ffffff',
  bool: '#ef4444',
  float: '#22c55e',
  string: '#ec4899',
  vector: '#eab308',
};

export function makeHandleId(direction: 'in' | 'out', type: PinType, key: string): string {
  return `${direction}:${type}:${key}`;
}

export function parseHandlePinType(handleId?: string | null): PinType | null {
  if (!handleId) return null;
  const parts = handleId.split(':');
  if (parts.length < 2) return null;
  return parts[1] as PinType;
}
