import type { Edge } from '@xyflow/react';
import { NODE_CATALOG, createBlueprintNode, variableNode } from './nodeCatalog';
import {
  PIN_COLORS,
  parseHandlePinType,
  type BlueprintFlowNode,
  type BlueprintNodeData,
  type BlueprintNodeKind,
  type PinType,
} from './types';

/** Checked building blocks shared by the file reader, the Unreal importer and the exporters. */

export type VariableType = 'float' | 'string' | 'bool';
type Value = string | number | boolean;

export const LIMITS = { text: 2_000_000, nodes: 300, edges: 800, variables: 100, value: 2000, position: 1_000_000 };

/** The evaluator never runs a loop past this index. */
export const PREVIEW_LOOP_LIMIT = 5;

/** The keys that fire input events outside the lessons, with Unreal's name for the same key. */
export const INPUT_EVENTS: Partial<Record<BlueprintNodeKind, { code: string; unreal: string; label: string }>> = {
  input_jump: { code: 'Space', unreal: 'SpaceBar', label: 'Space' },
  input_right: { code: 'KeyD', unreal: 'D', label: 'D' },
  input_back: { code: 'KeyA', unreal: 'A', label: 'A' },
  input_collect: { code: 'KeyE', unreal: 'E', label: 'E' },
  input_lane: { code: 'KeyQ', unreal: 'Q', label: 'Q' },
  input_dash: { code: 'ShiftLeft', unreal: 'LeftShift', label: 'Shift' },
};

export function isVariableName(name: unknown): name is string {
  return typeof name === 'string' && /^[A-Za-z_]\w{0,63}$/.test(name) && name !== '__proto__';
}

export const nodeData = (node: BlueprintFlowNode) => node.data as BlueprintNodeData;

const templates = new Map(NODE_CATALOG.map((template) => [template.kind as string, template]));

export const variableDefault = (type: VariableType): Value => (type === 'bool' ? false : type === 'float' ? 0 : '');

function readId(id: unknown): string {
  if (typeof id !== 'string' || !id || id.length > 200) throw new Error('A node has no valid id.');
  return id;
}

function readPosition(position: unknown, name: string): { x: number; y: number } {
  const { x, y } = (position ?? {}) as { x?: unknown; y?: unknown };
  for (const n of [x, y]) {
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > LIMITS.position)
      throw new Error(`"${name}" has an invalid position.`);
  }
  return { x: x as number, y: y as number };
}

function readValue(raw: unknown, type: VariableType, where: string): Value {
  if (type === 'bool') {
    if (typeof raw === 'boolean') return raw;
  } else if (type === 'float') {
    const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    if (typeof n === 'number' && Number.isFinite(n)) return n;
  } else {
    const text = typeof raw === 'number' ? String(raw) : raw;
    if (typeof text === 'string') {
      if (text.length > LIMITS.value) throw new Error(`${where} is longer than ${LIMITS.value} characters.`);
      return text;
    }
  }
  throw new Error(`${where} is not a valid ${type === 'float' ? 'number' : type === 'bool' ? 'true or false value' : 'text'}.`);
}

export interface RawNode {
  id: unknown;
  kind: unknown;
  position: unknown;
  values?: unknown;
  breakpoint?: boolean;
}

/** Rebuilds a node from the catalog, so an imported file cannot bring its own pins or callbacks. */
export function buildNode(raw: RawNode, warnings: string[]): BlueprintFlowNode {
  const id = readId(raw.id);
  const kind = String(raw.kind).slice(0, 40);
  const values = (raw.values ?? {}) as Record<string, unknown>;
  if (typeof values !== 'object' || Array.isArray(values)) throw new Error('A node has damaged values.');

  if (kind === 'get_var' || kind === 'set_var') {
    const { name, type } = values;
    if (!isVariableName(name)) throw new Error('A variable node has no valid name.');
    if (type !== 'float' && type !== 'string' && type !== 'bool')
      throw new Error(`Variable "${name}" has an unknown type.`);
    const node = variableNode(name, type, kind === 'set_var', readPosition(raw.position, name));
    node.id = id;
    if (values.value !== undefined) nodeData(node).values.value = readValue(values.value, type, `The value of "${name}"`);
    if (raw.breakpoint) nodeData(node).breakpoint = true;
    return node;
  }

  const template = templates.get(kind);
  if (!template) throw new Error(`Unknown node type "${kind}".`);
  const known = template.createData().values;
  const clean: Record<string, Value> = { ...known };
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(known, key)) {
      warnings.push(`${template.title}: ignored the unknown value "${key.slice(0, 40)}".`);
      continue;
    }
    const type = typeof known[key] === 'number' ? 'float' : typeof known[key] === 'boolean' ? 'bool' : 'string';
    clean[key] = readValue(value, type, `${template.title}: "${key}"`);
  }
  return createBlueprintNode(template.kind, readPosition(raw.position, template.title), id, {
    values: clean,
    ...(raw.breakpoint ? { breakpoint: true } : {}),
  });
}

export function buildComment(raw: {
  id: unknown;
  title: unknown;
  position: unknown;
  width?: unknown;
  height?: unknown;
}): BlueprintFlowNode {
  const side = (value: unknown, fallback: number) => {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? Math.min(20_000, Math.max(140, Math.round(n))) : fallback;
  };
  return {
    id: readId(raw.id),
    type: 'commentNode',
    position: readPosition(raw.position, 'Comment'),
    style: { width: side(raw.width, 320), height: side(raw.height, 200) },
    zIndex: -1,
    data: { title: String(raw.title ?? 'Comment').slice(0, LIMITS.value) },
  };
}

export function collectVariables(
  nodes: BlueprintFlowNode[],
  declared: Record<string, VariableType> = {}
): Record<string, VariableType> {
  const variables = { ...declared };
  for (const node of nodes) {
    const { kind, values } = nodeData(node);
    if (kind !== 'get_var' && kind !== 'set_var') continue;
    const name = String(values.name);
    const type = values.type as VariableType;
    if (Object.hasOwn(variables, name) && variables[name] !== type)
      throw new Error(`Variable "${name}" is used with two different types.`);
    variables[name] = type;
  }
  if (Object.keys(variables).length > LIMITS.variables)
    throw new Error(`The graph has more than ${LIMITS.variables} variables.`);
  return variables;
}

export interface RawWire {
  source?: unknown;
  sourceHandle?: unknown;
  target?: unknown;
  targetHandle?: unknown;
}

/** Checks every wire against the real pins. A pin that already has its one wire keeps the first. */
export function linkNodes(nodes: BlueprintFlowNode[], wires: RawWire[], warnings: string[]): Edge[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  if (byId.size !== nodes.length) throw new Error('Two nodes share the same id.');
  const begins = nodes.filter((node) => nodeData(node).kind === 'event_begin_play').length;
  if (begins > 1) warnings.push('The graph has more than one Event BeginPlay. Only the first one runs.');

  const taken = new Set<string>();
  const edges: Edge[] = [];
  wires.forEach((wire, index) => {
    const where = `Wire ${index + 1}`;
    const source = byId.get(wire.source as string);
    const target = byId.get(wire.target as string);
    if (!source || !target) throw new Error(`${where} is connected to a node that does not exist.`);
    if (source === target) throw new Error(`${where} connects a node to itself.`);
    const from = nodeData(source).outputs?.find((pin) => pin.id === wire.sourceHandle);
    const to = nodeData(target).inputs?.find((pin) => pin.id === wire.targetHandle);
    if (!from || !to) throw new Error(`${where} is connected to a pin that does not exist.`);
    if (from.type !== to.type) throw new Error(`${where} connects a ${from.type} pin to a ${to.type} pin.`);
    const slot = from.type === 'exec' ? `out ${source.id} ${from.id}` : `in ${target.id} ${to.id}`;
    if (taken.has(slot)) {
      warnings.push(`"${(from.type === 'exec' ? source : target).data.title}" had two wires on one pin. The first one was kept.`);
      return;
    }
    taken.add(slot);
    const exec = from.type === 'exec';
    edges.push({
      id: `import-${edges.length}`,
      source: source.id,
      sourceHandle: from.id,
      target: target.id,
      targetHandle: to.id,
      animated: exec,
      style: { stroke: PIN_COLORS[from.type], strokeWidth: exec ? 2.6 : 2 },
    });
  });
  return edges;
}

/** Looks up wires the way the evaluator does: the first wire on a pin counts. */
export class GraphIndex {
  readonly nodes: BlueprintFlowNode[];
  private byId: Map<string, BlueprintFlowNode>;
  private outgoing = new Map<string, Edge>();
  private incoming = new Map<string, Edge>();

  constructor(doc: { nodes: BlueprintFlowNode[]; edges: Edge[] }) {
    this.nodes = doc.nodes.filter((node) => node.type === 'blueprintNode');
    this.byId = new Map(this.nodes.map((node) => [node.id, node]));
    for (const edge of doc.edges) {
      const out = `${edge.source} ${edge.sourceHandle}`;
      const into = `${edge.target} ${edge.targetHandle}`;
      if (parseHandlePinType(edge.sourceHandle) === 'exec' && !this.outgoing.has(out)) this.outgoing.set(out, edge);
      if (parseHandlePinType(edge.targetHandle) !== 'exec' && !this.incoming.has(into)) this.incoming.set(into, edge);
    }
  }

  ofKind(kind: BlueprintNodeKind): BlueprintFlowNode[] {
    return this.nodes.filter((node) => nodeData(node).kind === kind);
  }

  next(node: BlueprintFlowNode, pin: string): BlueprintFlowNode | undefined {
    const edge = this.outgoing.get(`${node.id} out:exec:${pin}`);
    return edge && this.byId.get(edge.target);
  }

  /** Every node an execution output of this node leads to, in pin order. */
  followers(node: BlueprintFlowNode): BlueprintFlowNode[] {
    return nodeData(node)
      .outputs.filter((pin) => pin.type === 'exec')
      .flatMap((pin) => this.next(node, pin.id.split(':')[2]) ?? []);
  }

  source(node: BlueprintFlowNode, type: PinType, pin: string): BlueprintFlowNode | undefined {
    const edge = this.incoming.get(`${node.id} in:${type}:${pin}`);
    return edge && this.byId.get(edge.source);
  }

  reachable(start: BlueprintFlowNode | undefined): Set<BlueprintFlowNode> {
    const seen = new Set<BlueprintFlowNode>();
    const queue = start ? [start] : [];
    for (let node = queue.pop(); node; node = queue.pop()) {
      if (seen.has(node)) continue;
      seen.add(node);
      queue.push(...this.followers(node));
    }
    return seen;
  }
}

/** What a control does on screen: an input wired straight to Spawn Energy Pulse fires. */
export function inputLabel(graph: GraphIndex, kind: BlueprintNodeKind, label: string): string {
  const fires = graph.ofKind(kind).some((node) => graph.followers(node).some((next) => nodeData(next).kind === 'spawn_energy_pulse'));
  return fires ? 'Fire' : label;
}

/** Places where a real Unreal project behaves differently from the preview. */
export function previewDifferences(graph: GraphIndex): string[] {
  const notes: string[] = [];
  // Only a loop without a Delay is a problem: a Delay or a Timeline hands the frame back.
  const instantNext = (node: BlueprintFlowNode) =>
    ['delay', 'timeline_lerp'].includes(nodeData(node).kind) ? [] : graph.followers(node);
  const loopsBack = (start: BlueprintFlowNode) => {
    const seen = new Set<BlueprintFlowNode>();
    const queue = instantNext(start);
    for (let node = queue.pop(); node; node = queue.pop()) {
      if (node === start) return true;
      if (seen.has(node)) continue;
      seen.add(node);
      queue.push(...instantNext(node));
    }
    return false;
  };
  if (graph.nodes.some(loopsBack))
    notes.push('A wire leads back to an earlier node without a Delay in between. Unreal stops such a graph as an infinite loop, and the C++ version does not compile.');
  const hasDelay = (start?: BlueprintFlowNode) =>
    [...graph.reachable(start)].some((node) => nodeData(node).kind === 'delay');
  if (graph.ofKind('sequence').some((node) => graph.next(node, 'then1') && hasDelay(graph.next(node, 'then0'))))
    notes.push('A Delay runs under Sequence Then 0. Unreal starts Then 1 without waiting for it, so the order differs from the preview.');
  if (graph.ofKind('for_loop').some((node) => hasDelay(graph.next(node, 'body'))))
    notes.push('A Delay runs inside a ForLoop body. Unreal does not pause the loop, so the Delay finishes only once.');
  if (
    graph
      .ofKind('for_loop')
      .some((node) => !graph.source(node, 'float', 'lastIndex') && Number(nodeData(node).values.lastIndex) > PREVIEW_LOOP_LIMIT)
  )
    notes.push(`The preview stops a ForLoop at index ${PREVIEW_LOOP_LIMIT}. Unreal runs it to its full Last Index.`);
  return notes;
}
