import type { Edge } from '@xyflow/react';
import type { BlueprintFlowNode, BlueprintNodeData, CommentNodeData } from './types';
import type { VariableType } from './wiring';

export const HISTORY_LIMIT = 30;
export const COALESCE_MS = 800;

export interface GraphSnapshot {
  nodes: BlueprintFlowNode[];
  edges: Edge[];
  variables?: Record<string, VariableType>;
}

export interface GraphHistory {
  past: GraphSnapshot[];
  present: GraphSnapshot;
  future: GraphSnapshot[];
  /** Field or selection the last step belongs to; null when the step must stay separate. */
  tag: string | null;
  recordedAt: number;
}

export interface RecordOptions {
  now?: number;
  /** False for edits that must always be their own step, such as a finished drag. */
  coalesce?: boolean;
}

function cleanNode(node: BlueprintFlowNode): BlueprintFlowNode {
  const { selected, dragging, resizing, ...rest } = node;
  void selected;
  void dragging;
  void resizing;
  if (node.type === 'commentNode') {
    const { onTitleChange, ...data } = node.data as CommentNodeData;
    void onTitleChange;
    return { ...rest, data } as BlueprintFlowNode;
  }
  const { isExecuting, onValueChange, toggleBreak, ...data } = node.data as BlueprintNodeData;
  void isExecuting;
  void onValueChange;
  void toggleBreak;
  return { ...rest, data } as BlueprintFlowNode;
}

/** Copies the graph without selection, execution state or callbacks. */
export function takeSnapshot(
  nodes: BlueprintFlowNode[],
  edges: Edge[],
  variables: Record<string, VariableType> = {}
): GraphSnapshot {
  return {
    variables,
    nodes: nodes.map(cleanNode),
    edges: edges.map(({ selected, ...edge }) => {
      void selected;
      return edge;
    }),
  };
}

function wireKey(edge: Edge) {
  return [edge.source, edge.sourceHandle, edge.target, edge.targetHandle];
}

/** Everything the user can edit. Selection, measuring and execution do not change it. */
export function documentKey({ nodes, edges, variables = {} }: GraphSnapshot): string {
  return JSON.stringify([
    nodes.map((node) => [
      node.id,
      node.position.x,
      node.position.y,
      node.width ?? node.style?.width,
      node.height ?? node.style?.height,
      node.data.title,
      node.data.kind,
      node.data.values,
      Boolean(node.data.breakpoint),
    ]),
    edges.map(wireKey),
    variables,
  ]);
}

/** The part of the document that decides what the graph does when it runs. */
export function logicKey({ nodes, edges }: GraphSnapshot): string {
  return JSON.stringify([
    nodes
      .filter((node) => node.type !== 'commentNode')
      .map((node) => [node.id, node.data.kind, node.data.values]),
    edges.map(wireKey),
  ]);
}

/**
 * Names the single field (or set of moved nodes) that differs between two snapshots.
 * Returns null for structural edits, toggles and anything touching several fields.
 */
export function changeTag(before: GraphSnapshot, after: GraphSnapshot): string | null {
  if (before.nodes.length !== after.nodes.length) return null;
  if (JSON.stringify(before.variables) !== JSON.stringify(after.variables)) return null;
  if (JSON.stringify(before.edges.map(wireKey)) !== JSON.stringify(after.edges.map(wireKey))) {
    return null;
  }

  const fields: string[] = [];
  const moved: string[] = [];
  for (const [index, next] of after.nodes.entries()) {
    const prev = before.nodes[index];
    if (prev.id !== next.id) return null;
    if (Boolean(prev.data.breakpoint) !== Boolean(next.data.breakpoint)) return null;
    if (prev.position.x !== next.position.x || prev.position.y !== next.position.y) {
      moved.push(next.id);
    }
    if (prev.data.title !== next.data.title) fields.push(`title:${next.id}`);

    const oldValues = (prev.data.values ?? {}) as BlueprintNodeData['values'];
    const newValues = (next.data.values ?? {}) as BlueprintNodeData['values'];
    for (const key of new Set([...Object.keys(oldValues), ...Object.keys(newValues)])) {
      if (oldValues[key] === newValues[key]) continue;
      if (typeof newValues[key] === 'boolean') return null;
      fields.push(`value:${next.id}:${key}`);
    }
  }

  if (moved.length && !fields.length) return `move:${moved.join(',')}`;
  return fields.length === 1 && !moved.length ? fields[0] : null;
}

export function createHistory(present: GraphSnapshot): GraphHistory {
  return { past: [], present, future: [], tag: null, recordedAt: 0 };
}

/** Records an edit. Returns the same object when the document did not change. */
export function recordHistory(
  history: GraphHistory,
  next: GraphSnapshot,
  { now = Date.now(), coalesce = true }: RecordOptions = {}
): GraphHistory {
  const nextKey = documentKey(next);
  if (nextKey === documentKey(history.present)) return history;

  const tag = coalesce ? changeTag(history.present, next) : null;
  const previous = history.past.at(-1);
  const continuesStep =
    tag !== null && tag === history.tag && now - history.recordedAt <= COALESCE_MS;

  if (continuesStep && previous) {
    // Typing back to the starting value leaves nothing to undo.
    if (nextKey === documentKey(previous)) {
      return { past: history.past.slice(0, -1), present: next, future: [], tag: null, recordedAt: now };
    }
    return { ...history, present: next, future: [], recordedAt: now };
  }

  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    tag,
    recordedAt: now,
  };
}

export function undoHistory(history: GraphHistory): GraphHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    tag: null,
    recordedAt: 0,
  };
}

export function redoHistory(history: GraphHistory): GraphHistory {
  const [next, ...future] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future,
    tag: null,
    recordedAt: 0,
  };
}
