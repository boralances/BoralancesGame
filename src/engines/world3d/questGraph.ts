import type { Edge, Node } from '@xyflow/react';
import type { WorldAction } from '@/data/world3dLevels';

export interface QuestNodeData extends Record<string, unknown> {
  /** Missing on the start event. */
  action?: WorldAction;
  /** Place in the chain, or 0 while disconnected. */
  order?: number;
  active?: boolean;
}
export type QuestNode = Node<QuestNodeData>;

/** The Blueprints program as drawn: every node with its place, and the wires between them. */
export interface QuestGraph {
  nodes: QuestNode[];
  edges: Edge[];
}

const START_ID = 'bp-start';
export const START_NODE: QuestNode = { id: START_ID, type: 'worldBp', position: { x: 0, y: 0 }, data: {} };
export const EMPTY_GRAPH: QuestGraph = { nodes: [START_NODE], edges: [] };

const PER_ROW = 3;
export const spot = (index: number) => ({ x: (index % PER_ROW) * 212, y: Math.floor(index / PER_ROW) * 104 });

/** Ids of the action nodes reached from the start event, in order. */
export function followChain({ nodes, edges }: QuestGraph): string[] {
  const actions = new Set(nodes.filter((n) => n.data.action).map((n) => n.id));
  const next = new Map<string, string>();
  for (const e of edges) if (!next.has(e.source)) next.set(e.source, e.target);
  const chain: string[] = [];
  for (let at = next.get(START_ID); at && !chain.includes(at) && chain.length < 200; at = next.get(at)) if (actions.has(at)) chain.push(at);
  return chain;
}

export function chainActions(graph: QuestGraph): WorldAction[] {
  const actionOf = new Map(graph.nodes.map((n) => [n.id, n.data.action]));
  return followChain(graph).map((id) => actionOf.get(id)!);
}

/** Adds a node wired to the end of the chain. */
export function appendAction(graph: QuestGraph, action: WorldAction): QuestGraph {
  const id = `bp-n-${1 + Math.max(0, ...graph.nodes.map((n) => Number(n.id.split('-')[2]) || 0))}`;
  const source = followChain(graph).at(-1) ?? START_ID;
  return {
    nodes: [...graph.nodes, { id, type: 'worldBp', position: spot(graph.nodes.length), data: { action } }],
    edges: [...graph.edges, { id: `e-${source}-${id}`, source, target: id }],
  };
}
