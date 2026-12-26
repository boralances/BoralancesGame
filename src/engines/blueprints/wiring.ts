import type { Connection, Edge } from '@xyflow/react';
import { variableNode, type NodeTemplate } from './nodeCatalog';
import {
  PIN_COLORS,
  parseHandlePinType,
  type BlueprintFlowNode,
  type BlueprintNodeData,
  type PinDef,
  type PinType,
} from './types';

export type VariableType = 'float' | 'string' | 'bool';

/** The pin a wire is being dragged from. */
export interface PendingPin {
  nodeId: string;
  handleId: string;
  pinType: PinType;
  direction: 'in' | 'out';
}

/** One variable accessor offered by the node menu. */
export interface VariableAction {
  name: string;
  type: VariableType;
  setter: boolean;
}

type PinOwner = Pick<BlueprintNodeData, 'inputs' | 'outputs'>;

export function createPendingPin(
  nodeId: string | null | undefined,
  handleId: string | null | undefined,
  handleType: 'source' | 'target' | null | undefined
): PendingPin | null {
  const pinType = parseHandlePinType(handleId);
  if (!nodeId || !handleId || !handleType || !pinType) return null;
  return { nodeId, handleId, pinType, direction: handleType === 'source' ? 'out' : 'in' };
}

/** First pin on a node that the dragged wire could plug into. */
export function findMatchingPin(data: PinOwner, pin: PendingPin): PinDef | null {
  const candidates = pin.direction === 'out' ? data.inputs : data.outputs;
  return candidates.find((candidate) => candidate.type === pin.pinType) ?? null;
}

export function templatesForPin(catalog: NodeTemplate[], pin: PendingPin): NodeTemplate[] {
  return catalog.filter((template) => findMatchingPin(template.createData(), pin) !== null);
}

export function variableActionsForPin(
  variables: Record<string, VariableType>,
  pin: PendingPin
): VariableAction[] {
  return Object.entries(variables)
    .flatMap(([name, type]) => [false, true].map((setter) => ({ name, type, setter })))
    .filter(({ name, type, setter }) => {
      const data = variableNode(name, type, setter).data as BlueprintNodeData;
      return findMatchingPin(data, pin) !== null;
    });
}

export function isCompatibleConnection(connection: Connection | Edge): boolean {
  if (connection.source === connection.target) return false;
  const sourceType = parseHandlePinType(connection.sourceHandle);
  const targetType = parseHandlePinType(connection.targetHandle);
  return Boolean(sourceType && targetType && sourceType === targetType);
}

/** Connection between the dragged pin and a freshly spawned node, or null when nothing fits. */
export function connectionForSpawn(pin: PendingPin, node: BlueprintFlowNode): Connection | null {
  if (node.type !== 'blueprintNode') return null;
  const match = findMatchingPin(node.data as BlueprintNodeData, pin);
  if (!match) return null;
  return pin.direction === 'out'
    ? { source: pin.nodeId, sourceHandle: pin.handleId, target: node.id, targetHandle: match.id }
    : { source: node.id, sourceHandle: match.id, target: pin.nodeId, targetHandle: pin.handleId };
}

/** Gives a wire the colour and width of its pin type. */
export function styleWire(edge: Edge): Edge {
  const pinType = parseHandlePinType(edge.sourceHandle) ?? 'exec';
  const isExec = pinType === 'exec';
  return {
    ...edge,
    animated: isExec,
    style: { stroke: PIN_COLORS[pinType], strokeWidth: isExec ? 2.6 : 2 },
  };
}

/**
 * Adds a styled wire. An exec output drives one wire and a data input accepts one wire,
 * so a new connection replaces the wire already occupying that pin.
 */
export function connectPins(edges: Edge[], connection: Connection, stamp = Date.now()): Edge[] {
  const { source, sourceHandle, target, targetHandle } = connection;
  const pinType = parseHandlePinType(sourceHandle) ?? 'exec';
  const isExec = pinType === 'exec';
  const kept = edges.filter((edge) =>
    isExec
      ? edge.source !== source || edge.sourceHandle !== sourceHandle
      : edge.target !== target || edge.targetHandle !== targetHandle
  );
  const wire = styleWire({
    ...connection,
    id: `e-${source}-${sourceHandle}-${target}-${targetHandle}-${stamp}`,
  });
  return [...kept, wire];
}

/**
 * Display-only copy of the wires with the executing one glowing. The input is never mutated,
 * so highlight flags cannot reach saved or emitted graph state.
 */
export function highlightActiveWire(
  edges: Edge[],
  activeEdgeId: string,
  reducedMotion: boolean
): Edge[] {
  if (!activeEdgeId && !reducedMotion) return edges;
  return edges.map((edge) => {
    if (edge.id !== activeEdgeId) {
      return reducedMotion && edge.animated ? { ...edge, animated: false } : edge;
    }
    return {
      ...edge,
      animated: !reducedMotion,
      style: {
        ...edge.style,
        stroke: '#ffdd80',
        strokeWidth: 4,
        filter: 'drop-shadow(0 0 5px #ffa51f)',
      },
    };
  });
}
