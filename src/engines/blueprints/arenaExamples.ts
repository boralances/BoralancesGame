import type { Edge } from '@xyflow/react';
import type { BlueprintDocument } from './blueprintFile';
import { createBlueprintNode, variableNode } from './nodeCatalog';
import type { ArenaId } from './pieArena';
import type { BlueprintFlowNode, BlueprintNodeKind } from './types';

type NodeSpec = [id: string, kind: BlueprintNodeKind, column: number, row: number, values?: Record<string, string | number | boolean>];
/** Source and target pin, each written as "node type:pin". */
type WireSpec = [from: string, to: string];

/** One small graph for each arena with a goal. Each of them can win its arena. */
const EXAMPLES: Record<Exclude<ArenaId, 'free'>, { nodes: NodeSpec[]; wires: WireSpec[] }> = {
  crystals: {
    nodes: [
      ['right', 'input_right', 0, 0],
      ['step', 'runner_step', 1, 0],
      ['back', 'input_back', 0, 1],
      ['return', 'runner_back', 1, 1],
      ['lane', 'input_lane', 0, 2],
      ['switch', 'runner_lane', 1, 2],
      ['jump', 'input_jump', 0, 3],
      ['push', 'add_impulse', 1, 3, { impulse: '(0, 0, 600)' }],
      ['touch', 'event_begin_overlap', 0, 4],
      ['say', 'print_string', 1, 4, { message: 'Touched' }],
    ],
    wires: [
      ['right exec:exec', 'step exec:exec'],
      ['back exec:exec', 'return exec:exec'],
      ['lane exec:exec', 'switch exec:exec'],
      ['jump exec:pressed', 'push exec:exec'],
      ['touch exec:exec', 'say exec:exec'],
      ['touch string:otherTag', 'say string:message'],
    ],
  },
  targets: {
    nodes: [
      ['fire', 'input_collect', 0, 0],
      ['pulse', 'spawn_energy_pulse', 1, 0],
      ['jump', 'input_jump', 0, 1],
      ['push', 'add_impulse', 1, 1, { impulse: '(0, 0, 500)' }],
      ['lane', 'input_lane', 0, 2],
      ['switch', 'runner_lane', 1, 2],
    ],
    wires: [
      ['fire exec:exec', 'pulse exec:exec'],
      ['jump exec:pressed', 'push exec:exec'],
      ['lane exec:exec', 'switch exec:exec'],
    ],
  },
  platforms: {
    nodes: [
      ['jump', 'input_jump', 0, 0],
      ['push', 'add_impulse', 1, 0, { impulse: '(215, 0, 480)' }],
      ['right', 'input_right', 0, 1],
      ['nudge', 'add_impulse', 1, 1, { impulse: '(250, 0, 0)' }],
      ['back', 'input_back', 0, 2],
      ['return', 'add_impulse', 1, 2, { impulse: '(-250, 0, 0)' }],
      ['touch', 'event_begin_overlap', 0, 3],
      ['first', 'branch', 1, 3],
      ['lifted', 'get_var', 0, 4.2, { name: 'Lifted', type: 'bool', value: false }],
      ['remember', 'set_var', 2, 3, { name: 'Lifted', type: 'bool', value: true }],
      ['rise', 'timeline_lerp', 3, 3, { duration: 1.5 }],
      ['move', 'set_actor_location', 4, 3],
      ['path', 'vector_lerp', 2.3, 4.2, { from: '(1200, 0, 150)', to: '(1200, 0, 400)' }],
      ['say', 'print_string', 4, 4.4, { message: 'Lift complete' }],
    ],
    wires: [
      ['jump exec:pressed', 'push exec:exec'],
      ['right exec:exec', 'nudge exec:exec'],
      ['back exec:exec', 'return exec:exec'],
      ['touch exec:exec', 'first exec:exec'],
      ['lifted bool:value', 'first bool:condition'],
      ['first exec:false', 'remember exec:exec'],
      ['remember exec:exec', 'rise exec:exec'],
      ['rise exec:update', 'move exec:exec'],
      ['rise float:alpha', 'path float:alpha'],
      ['path vector:result', 'move vector:location'],
      ['rise exec:finished', 'say exec:exec'],
    ],
  },
};

export function arenaExample(id: ArenaId): BlueprintDocument | null {
  if (id === 'free') return null;
  const { nodes, wires } = EXAMPLES[id];
  return {
    nodes: nodes.map(([name, kind, column, row, values]): BlueprintFlowNode => {
      const position = { x: 60 + column * 340, y: 60 + row * 150 };
      const node = kind.endsWith('_var')
        ? variableNode(String(values?.name), 'bool', kind === 'set_var', position)
        : createBlueprintNode(kind, position);
      node.id = name;
      Object.assign(node.data.values as object, values);
      return node;
    }),
    edges: wires.map(([from, to], index): Edge => {
      const [source, output] = from.split(' ');
      const [target, input] = to.split(' ');
      return { id: `example-${index}`, source, sourceHandle: `out:${output}`, target, targetHandle: `in:${input}` };
    }),
    variables: id === 'platforms' ? { Lifted: 'bool' } : {},
  };
}
