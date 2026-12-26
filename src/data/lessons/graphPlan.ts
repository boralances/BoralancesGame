import type { Edge } from '@xyflow/react';
import type { BlueprintFlowNode, BlueprintNodeData, BlueprintNodeKind } from '@/engines/blueprints/types';
import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';

export interface GraphRef {
  nodes: BlueprintFlowNode[];
  edges: Edge[];
}

const dataOf = (n: BlueprintFlowNode) => n.data as BlueprintNodeData;

export const sameWire = (a: Edge, source: string, target: string, out: string, input: string) =>
  a.source === source && a.target === target && a.sourceHandle === out && a.targetHandle === input;

/** An execution output drives one wire and a reference input takes one, so either is a conflict. */
export const clashes = (e: Edge, source: string, target: string, out: string, input: string) =>
  (e.target === target && e.targetHandle === input) ||
  (e.source === source && e.sourceHandle === out && out.includes(':exec:'));

/** Pairs each reference node with the learner's node that plays its part, whatever its id. */
export function matchGraph(ref: GraphRef, nodes: BlueprintFlowNode[], edges: Edge[]): Map<string, BlueprintFlowNode> {
  const match = new Map<string, BlueprintFlowNode>();
  const used = new Set<string>();
  for (const n of ref.nodes) {
    const free = nodes.filter((x) => x.data.kind === n.data.kind && !used.has(x.id));
    const linked = (x: BlueprintFlowNode) =>
      ref.edges.some((e) => e.target === n.id && edges.some((l) => l.source === match.get(e.source)?.id && l.target === x.id));
    const found = free.find((x) => x.id === n.id) ?? free.find(linked) ?? free[0];
    if (!found) continue;
    used.add(found.id);
    match.set(n.id, found);
  }
  return match;
}

/** Values the learner has to type. Pins fed by a wire take their value from it. */
export function requiredValues(ref: GraphRef, n: BlueprintFlowNode) {
  const d = dataOf(n);
  return [...d.inputs, ...d.outputs].flatMap((pin) => {
    const key = pin.fieldKey;
    const wired = ref.edges.some((e) => e.target === n.id && e.targetHandle === pin.id);
    return !key || d.values[key] === undefined || wired ? [] : [{ key, label: pin.label || key, value: d.values[key] }];
  });
}

const CONTROLS: [string, BlueprintNodeKind, BlueprintNodeKind, string][] = [
  ['.', 'input_right', 'runner_step', 'exec'],
  ['~', 'input_jump', 'runner_jump', 'pressed'],
  ['*', 'input_collect', 'runner_take', 'exec'],
  ['#', 'input_lane', 'runner_lane', 'exec'],
  ['~~', 'input_dash', 'runner_dash', 'exec'],
];

/** The control graph that a playable level needs. Every level steps, leaps and collects. */
export function controlGraph(map: string): GraphRef {
  const needed = CONTROLS.filter(([tile], i) => i < 3 || map.includes(tile));
  return {
    nodes: needed.flatMap(([, input, action], i) => [
      createBlueprintNode(input, { x: 60, y: 40 + i * 150 }, `play-${input}`),
      createBlueprintNode(action, { x: 400, y: 40 + i * 150 }, `play-${action}`),
    ]),
    edges: needed.map(([, input, action, pin]) => ({
      id: `play-wire-${input}`,
      source: `play-${input}`,
      sourceHandle: `out:exec:${pin}`,
      target: `play-${action}`,
      targetHandle: 'in:exec:exec',
    })),
  };
}
