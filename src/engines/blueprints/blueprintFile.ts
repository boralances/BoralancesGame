import type { Edge } from '@xyflow/react';
import {
  LIMITS,
  buildComment,
  buildNode,
  collectVariables,
  isVariableName,
  linkNodes,
  type RawWire,
  type VariableType,
} from './documentParts';
import type { BlueprintFlowNode, BlueprintNodeData } from './types';
import { fromT3D } from './ue5ClipboardSerializer';

export interface BlueprintDocument {
  nodes: BlueprintFlowNode[];
  edges: Edge[];
  variables: Record<string, VariableType>;
}

export const BLUEPRINT_FILE_FORMAT = 'keycraft-blueprint';
export const BLUEPRINT_FILE_VERSION = 1;
export const BLUEPRINT_FILE_EXTENSION = '.kcblueprint.json';

function size(node: BlueprintFlowNode, side: 'width' | 'height', fallback: number): number {
  // The resizer writes node.width; a comment that was never resized only has its style.
  const value = Number(node[side] ?? node.style?.[side] ?? fallback);
  return Number.isFinite(value) ? Math.round(value) : fallback;
}

/** The document as text. Callbacks, selection, measuring and execution state are left out. */
export function serializeBlueprint(doc: BlueprintDocument): string {
  const nodes = doc.nodes.map((node) => {
    const position = { x: node.position.x, y: node.position.y };
    if (node.type === 'commentNode') {
      return {
        id: node.id,
        type: 'comment',
        title: String(node.data.title ?? ''),
        position,
        width: size(node, 'width', 320),
        height: size(node, 'height', 200),
      };
    }
    const data = node.data as BlueprintNodeData;
    return {
      id: node.id,
      type: 'node',
      kind: data.kind,
      position,
      values: { ...data.values },
      ...(data.breakpoint ? { breakpoint: true } : {}),
    };
  });
  const edges = doc.edges.map(({ source, sourceHandle, target, targetHandle }) => ({
    source,
    sourceHandle,
    target,
    targetHandle,
  }));
  return JSON.stringify(
    { format: BLUEPRINT_FILE_FORMAT, version: BLUEPRINT_FILE_VERSION, variables: { ...doc.variables }, nodes, edges },
    null,
    2
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads a KeyCraft Blueprint file, the plain JSON of the sandbox's Copy JSON button, or nodes copied
 * from Unreal Engine. The text is untrusted: everything is checked and rebuilt from the node catalog.
 */
export function parseBlueprintFile(text: string): { doc: BlueprintDocument; warnings: string[] } {
  if (typeof text !== 'string' || !text.trim()) throw new Error('The file is empty.');
  if (text.length > LIMITS.text) throw new Error('The file is too large to be a Blueprint graph.');
  const source = text.replace(/^\uFEFF/, '').trim();
  if (/^Begin Object\b/i.test(source)) return fromT3D(source);

  let file: unknown;
  try {
    file = JSON.parse(source);
  } catch {
    throw new Error('This is not a KeyCraft Blueprint file or Unreal Engine node text.');
  }
  if (!isRecord(file)) throw new Error('This file does not contain a Blueprint graph.');
  if (file.format !== undefined) {
    if (file.format !== BLUEPRINT_FILE_FORMAT) throw new Error('This file does not contain a Blueprint graph.');
    if (!Number.isInteger(file.version) || Number(file.version) < 1) throw new Error('The file has no valid version number.');
    if (Number(file.version) > BLUEPRINT_FILE_VERSION)
      throw new Error('This file was made with a newer version of KeyCraft Studio.');
  }
  const rawNodes = file.nodesData ?? file.nodes;
  const rawEdges = file.edgesData ?? file.edges;
  if (!Array.isArray(rawNodes) || !Array.isArray(rawEdges))
    throw new Error('This file does not contain a Blueprint graph.');
  if (rawNodes.length > LIMITS.nodes) throw new Error(`The graph has more than ${LIMITS.nodes} nodes.`);
  if (rawEdges.length > LIMITS.edges) throw new Error(`The graph has more than ${LIMITS.edges} wires.`);

  const warnings: string[] = [];
  const nodes = rawNodes.map((raw: unknown, index) => {
    if (!isRecord(raw)) throw new Error(`Node ${index + 1} is damaged.`);
    // React Flow nodes keep these fields under data; our own files do not.
    const data = isRecord(raw.data) ? raw.data : raw;
    if (raw.type === 'comment' || raw.type === 'commentNode') {
      const style = isRecord(raw.style) ? raw.style : {};
      return buildComment({
        id: raw.id,
        title: data.title,
        position: raw.position,
        width: raw.width ?? style.width,
        height: raw.height ?? style.height,
      });
    }
    return buildNode(
      { id: raw.id, kind: data.kind, position: raw.position, values: data.values, breakpoint: data.breakpoint === true },
      warnings
    );
  });

  const declared: Record<string, VariableType> = {};
  if (file.variables !== undefined) {
    if (!isRecord(file.variables)) throw new Error('The variable list is damaged.');
    for (const [name, type] of Object.entries(file.variables)) {
      if (!isVariableName(name)) throw new Error(`"${String(name).slice(0, 40)}" is not a valid variable name.`);
      if (type !== 'float' && type !== 'string' && type !== 'bool')
        throw new Error(`Variable "${name}" has an unknown type.`);
      declared[name] = type;
    }
  }
  const variables = collectVariables(nodes, declared);
  const wires = rawEdges.map((raw: unknown, index): RawWire => {
    if (!isRecord(raw)) throw new Error(`Wire ${index + 1} is damaged.`);
    return raw;
  });
  return { doc: { nodes, edges: linkNodes(nodes, wires, warnings), variables }, warnings };
}
