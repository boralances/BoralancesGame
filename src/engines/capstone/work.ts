import type { Edge } from '@xyflow/react';
import type { Capstone } from '@/data/capstones';
import { modelChecks } from '@/data/lessons/workshops';
import type { BlenderMesh, BlenderSceneState } from '@/engines/blender/types';
import { executeBlueprintGraph } from '@/engines/blueprints/blueprintEvaluator';
import type { BlueprintFlowNode, BlueprintNodeData } from '@/engines/blueprints/types';
import { execute } from '@/lib/codeRunner';

/** What the player built in stages 1–3. Saved with the profile and used by stage 4. */
export interface CapstoneWork {
  meshes?: BlenderMesh[];
  graph?: { nodes: BlueprintFlowNode[]; edges: Edge[] };
  code?: string;
}

/** The player's model, or the reference parts if the saved copy cannot be trusted. */
export function modelFor(project: Capstone, work: CapstoneWork): BlenderMesh[] {
  const scene = project.model.initialScene as BlenderSceneState;
  const guide = scene.guide!;
  try {
    if (work.meshes && modelChecks({ ...scene, meshes: work.meshes }, guide).every(([, ok]) => ok)) return work.meshes;
  } catch {
    // Fall through: an edited backup can hold meshes with missing fields.
  }
  return guide;
}

export interface GraphEffects {
  /** Lines printed by the player's graph, in order. */
  prints: string[];
  /** Up component of the last Add Impulse. */
  impulse: number;
  /** First component of the last Set Actor Location. */
  moveX: number;
  /** Total time spent in Delay nodes, in seconds. */
  delay: number;
  loops: number;
  /** The two inputs of the Float > Float node. */
  compare: [a: number, b: number];
}

/** Run the player's graph once and read what it did. The games take their numbers from here. */
export async function graphEffects(project: Capstone, work: CapstoneWork): Promise<GraphEffects> {
  const reference = project.graph.coachGraph!;
  const { nodes, edges } = work.graph ?? reference;
  const logs = await executeBlueprintGraph(nodes, edges, {
    fast: true,
    onActiveNode: () => {},
    onLog: () => {},
    shouldStop: () => false,
  });
  const effects: GraphEffects = { prints: [], impulse: 0, moveX: 0, delay: 0, loops: 0, compare: [0, 0] };
  const vector = (text: string) => (text.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  for (const { message } of logs) {
    if (message.startsWith('LogBlueprintUserMessages: ')) effects.prints.push(message.slice(26));
    else if (message.startsWith('Applied Physics Impulse')) effects.impulse = vector(message)[2] ?? 0;
    else if (message.startsWith('Actor moved to')) effects.moveX = vector(message)[0] ?? 0;
    else if (message.startsWith('Delay (')) effects.delay += vector(message)[0] ?? 0;
    else if (message.startsWith('ForLoop Iteration')) effects.loops++;
  }
  const gate = nodes.find((node) => (node.data as BlueprintNodeData).kind === 'float_gt');
  if (gate) {
    const { a, b } = (gate.data as BlueprintNodeData).values;
    effects.compare = [Number(a), Number(b)];
  }
  return effects;
}

/**
 * Call the player's function in the code worker, once per argument list.
 * It never runs on the page itself, so an endless loop ends at the worker's time limit.
 */
export async function callFormula(
  project: Capstone,
  code: string,
  calls: (number | string)[][],
  signal?: AbortSignal
): Promise<number[]> {
  const program = `${code}\nfor (const args of ${JSON.stringify(calls)}) console.log(${project.code.title}(...args));`;
  const lines = (await execute('javascript', program, '', signal)).trim().split('\n');
  const values = lines.slice(-calls.length).map(Number);
  if (values.length !== calls.length || !values.every(Number.isFinite))
    throw new Error(`${project.code.title} did not return a number for every call.`);
  return values;
}
