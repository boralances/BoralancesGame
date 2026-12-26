import type { Edge } from '@xyflow/react';
import type { BlueprintFlowNode, BlueprintGraphState, BlueprintNodeData } from '@/engines/blueprints/types';
import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import type { Goal } from './assist';
import { clashes, controlGraph, matchGraph, requiredValues, sameWire, type GraphRef } from './graphPlan';
import type { BlueprintChallenge } from './types';

/** `press` names the toolbar button that finishes the step, by its data-guide value. */
export interface GraphStep {
  message: string;
  nodes?: BlueprintFlowNode[];
  edges?: Edge[];
  lastAction?: string;
  press?: 'play' | 'test';
}

const dataOf = (n: BlueprintFlowNode) => n.data as BlueprintNodeData;
export const levelMap = (c: BlueprintChallenge) => c.testSpecs?.find((t) => t.kind === 'interactive')?.value;

export function graphReference(c: BlueprintChallenge): GraphRef | undefined {
  const map = levelMap(c);
  return map ? controlGraph(String(map)) : c.coachGraph;
}

const pinName = (handle?: string | null) => {
  const key = handle?.split(':').pop() ?? '';
  return key === 'exec' ? '' : ` ${key.replace(/^then/, 'then ')}`;
};
export const wireLabel = (ref: GraphRef, e: Edge) => {
  const title = (id: string) => ref.nodes.find((n) => n.id === id)?.data.title ?? 'node';
  return `${title(e.source)}${pinName(e.sourceHandle)} → ${title(e.target)}${pinName(e.targetHandle)}`;
};

/** A free spot near where the reference puts the node, so nothing lands on the learner's own nodes. */
function freeSpot(wanted: { x: number; y: number }, nodes: BlueprintFlowNode[]) {
  const spot = { ...wanted };
  while (nodes.some((n) => Math.abs(n.position.x - spot.x) < 230 && Math.abs(n.position.y - spot.y) < 130)) spot.y += 150;
  return spot;
}

function addNode(n: BlueprintFlowNode, nodes: BlueprintFlowNode[]): BlueprintFlowNode {
  const id = nodes.some((x) => x.id === n.id) ? `${n.id}-new${nodes.length}` : n.id;
  const position = freeSpot(n.position, nodes);
  const { kind, values } = dataOf(n);
  if (kind === 'get_var' || kind === 'set_var') return { ...structuredClone(n), id, position };
  const node = createBlueprintNode(kind, position, id);
  return { ...node, data: { ...node.data, values: { ...dataOf(node).values, ...values } } };
}

export const describeValues = (ref: GraphRef, n: BlueprintFlowNode) =>
  requiredValues(ref, n).filter(({ value }) => value !== '').map(({ label, value }) => `${label} ${value}`).join(', ');

function nextReferenceStep(ref: GraphRef, nodes: BlueprintFlowNode[], edges: Edge[], failed: boolean): GraphStep | null {
  const match = matchGraph(ref, nodes, edges);
  for (const n of ref.nodes) {
    const mine = match.get(n.id);
    if (!mine) {
      const values = describeValues(ref, n);
      return { message: `Added ${n.data.title}${values ? ` with ${values}` : ''}.`, nodes: [...nodes, addNode(n, nodes)], edges, lastAction: 'add-node' };
    }
    const wrong = requiredValues(ref, n).filter(({ key, value }) => String(dataOf(mine).values[key]) !== String(value));
    if (wrong.length) {
      const values = { ...dataOf(mine).values, ...Object.fromEntries(wrong.map(({ key, value }) => [key, value])) };
      return {
        message: `Set ${n.data.title}: ${wrong.map(({ label, value }) => `${label} ${value}`).join(', ')}.`,
        nodes: nodes.map((x) => (x === mine ? { ...x, data: { ...x.data, values } } : x)),
        edges,
        lastAction: 'edited',
      };
    }
    for (const e of ref.edges) {
      if (e.source !== n.id && e.target !== n.id) continue;
      const a = match.get(e.source);
      const b = match.get(e.target);
      const [out, input] = [e.sourceHandle!, e.targetHandle!];
      if (!a || !b || edges.some((l) => sameWire(l, a.id, b.id, out, input))) continue;
      const kept = edges.filter((l) => !clashes(l, a.id, b.id, out, input));
      const wire: Edge = {
        id: `help-${a.id}-${out}-${b.id}-${input}`, source: a.id, sourceHandle: out, target: b.id, targetHandle: input,
        ...(out.includes(':exec:') ? { animated: true, style: { stroke: '#ffffff', strokeWidth: 2.6 } } : {}),
      };
      return {
        message: `Wired ${wireLabel(ref, e)}.${kept.length < edges.length ? ' The wire that was in its way is gone.' : ''}`,
        nodes, edges: [...kept, wire], lastAction: 'connect-pin',
      };
    }
  }
  if (!failed) return null;
  // Everything the brief asks for is here, so something added on top of it changes the result.
  const mapped = new Set([...match.values()].map((n) => n.id));
  const wanted = (l: Edge) =>
    ref.edges.some((e) => sameWire(l, match.get(e.source)?.id ?? '', match.get(e.target)?.id ?? '', e.sourceHandle!, e.targetHandle!));
  const stray = edges.find((l) => !wanted(l));
  if (stray) return { message: 'Removed a wire that the brief does not use.', nodes, edges: edges.filter((l) => l !== stray), lastAction: 'delete-node' };
  const spare = nodes.find((n) => n.type === 'blueprintNode' && !mapped.has(n.id));
  return spare ? { message: `Removed ${spare.data.title}. The brief does not use it.`, nodes: nodes.filter((n) => n !== spare), edges, lastAction: 'delete-node' } : null;
}

/** Drills that ask for one graph-wide command rather than a particular node or wire. */
function commandStep(c: BlueprintChallenge, nodes: BlueprintFlowNode[], edges: Edge[]): GraphStep | null {
  const real = nodes.filter((n) => n.type === 'blueprintNode');
  const xs = real.map((n) => n.position.x);
  const ys = real.map((n) => n.position.y);
  const box: BlueprintFlowNode = {
    id: `comment-${nodes.length}`, type: 'commentNode', zIndex: -1, data: { title: 'Blueprint Logic' },
    position: { x: Math.min(...xs) - 40, y: Math.min(...ys) - 60 },
    style: { width: Math.max(...xs) - Math.min(...xs) + 300, height: Math.max(...ys) - Math.min(...ys) + 240 },
  };
  const y = Math.round(ys.reduce((sum, v) => sum + v, 0) / Math.max(1, ys.length));
  const moves: GraphStep[] = [
    { message: 'Wrapped the nodes in a comment box (C).', nodes: [box, ...nodes], edges, lastAction: 'comment-box' },
    { message: 'Lined the nodes up in a row (Q).', nodes: nodes.map((n) => (n.type === 'blueprintNode' ? { ...n, position: { ...n.position, y } } : n)), edges, lastAction: 'align-wires' },
  ];
  return moves.find((s) => c.validate({ nodes: s.nodes!, edges, compiled: false, logs: [], lastAction: s.lastAction! })) ?? null;
}

export function nextGraphStep(c: BlueprintChallenge, state: Pick<BlueprintGraphState, 'nodes' | 'edges' | 'testResults' | 'allTestsPassed'>): GraphStep {
  const { nodes, edges } = state;
  const ref = graphReference(c);
  const failed = !!state.testResults?.length && !state.allTestsPassed;
  const step = ref ? nextReferenceStep(ref, nodes, edges, failed) : commandStep(c, nodes, edges);
  if (step) return step;
  if (levelMap(c)) return { message: 'Your controls are wired. Opened your level.', press: 'play' };
  return c.testSpecs ? { message: 'The graph matches the brief. Started Test & Check.', press: 'test' } : { message: 'Compiled the graph and pressed Play.', press: 'play' };
}

export function graphGoals(c: BlueprintChallenge, state: BlueprintGraphState): Goal[] {
  const ref = graphReference(c);
  const passed = c.validate(state);
  if (!ref) return [{ label: c.title, done: passed }];
  const check = (nodes: BlueprintFlowNode[], edges: Edge[]) => {
    const match = matchGraph(ref, nodes, edges);
    return (n: BlueprintFlowNode) => {
      const mine = match.get(n.id);
      const incoming = ref.edges.filter((e) => e.target === n.id);
      const wired = incoming.every((e) =>
        edges.some((l) => sameWire(l, match.get(e.source)?.id ?? '', mine?.id ?? '', e.sourceHandle!, e.targetHandle!))
      );
      const set = !!mine && requiredValues(ref, n).every(({ key, value }) => String(dataOf(mine).values[key]) === String(value));
      return { present: !!mine, done: set && wired };
    };
  };
  const before = check(c.initialNodes ?? [], c.initialEdges ?? []);
  const now = check(state.nodes, state.edges);
  const steps = ref.nodes.filter((n) => !before(n).done).map((n) => {
    const from = ref.edges.filter((e) => e.target === n.id);
    const values = describeValues(ref, n);
    const label = before(n).present && from.length
      ? from.map((e) => wireLabel(ref, e)).join(' and ')
      : `${n.data.title}${values ? ` (${values})` : ''}${from.length ? `, wired from ${from.map((e) => ref.nodes.find((x) => x.id === e.source)?.data.title).join(' and ')}` : ''}`;
    return { label, done: passed || now(n).done };
  });
  const last = levelMap(c) ? 'Reach the portal with every crystal' : c.testSpecs ? 'Test & Check passes' : steps.length ? '' : 'Compile and Play prints to the log';
  return last ? [...steps, { label: last, done: passed }] : steps;
}
