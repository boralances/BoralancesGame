import type { Edge } from '@xyflow/react';
import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import {
  makeHandleId,
  type BlueprintFlowNode,
  type BlueprintNodeData,
  type BlueprintNodeKind,
} from '@/engines/blueprints/types';
import type { Lesson } from './types';

function bpBeginPlayOnly(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 80, y: 150 }, 'begin-play', { locked: true }),
  ];
}

function bpBeginAndBranch(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 70, y: 150 }, 'begin-play', { locked: true }),
    createBlueprintNode('branch', { x: 340, y: 140 }, 'branch-1'),
  ];
}

function bpReadyToWirePrint(): { nodes: BlueprintFlowNode[]; edges: Edge[] } {
  const nodes = [
    createBlueprintNode('event_begin_play', { x: 60, y: 150 }, 'begin-play', { locked: true }),
    createBlueprintNode('branch', { x: 310, y: 140 }, 'branch-1'),
    createBlueprintNode('print_string', { x: 600, y: 130 }, 'print-1', {
      values: { message: 'Branch True!' },
    }),
  ];
  const edges: Edge[] = [
    {
      id: 'e-init-1',
      source: 'begin-play',
      sourceHandle: makeHandleId('out', 'exec', 'exec'),
      target: 'branch-1',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
  ];
  return { nodes, edges };
}

function bpReadyToPlay(): { nodes: BlueprintFlowNode[]; edges: Edge[] } {
  const base = bpReadyToWirePrint();
  return {
    nodes: base.nodes,
    edges: [
      ...base.edges,
      {
        id: 'e-init-2',
        source: 'branch-1',
        sourceHandle: makeHandleId('out', 'exec', 'true'),
        target: 'print-1',
        targetHandle: makeHandleId('in', 'exec', 'exec'),
        animated: true,
        style: { stroke: '#ffffff', strokeWidth: 2.6 },
      },
    ],
  };
}

function bpSequenceStarter(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 60, y: 150 }, 'begin-play', { locked: true }),
    createBlueprintNode('print_string', { x: 560, y: 90 }, 'print-a', {
      values: { message: 'Step One!' },
    }),
  ];
}

function bpTwoPrintsWithSeq(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 50, y: 150 }, 'begin-play', { locked: true }),
    createBlueprintNode('sequence', { x: 290, y: 145 }, 'seq-1'),
    createBlueprintNode('print_string', { x: 570, y: 60 }, 'print-a', {
      values: { message: 'Sequence A' },
    }),
    createBlueprintNode('print_string', { x: 570, y: 240 }, 'print-b', {
      values: { message: 'Sequence B' },
    }),
  ];
}

function bpMessyWires(): { nodes: BlueprintFlowNode[]; edges: Edge[] } {
  const nodes = [
    createBlueprintNode('event_begin_play', { x: 60, y: 80 }, 'begin-play', { locked: true }),
    createBlueprintNode('branch', { x: 320, y: 210 }, 'branch-1'),
    createBlueprintNode('print_string', { x: 610, y: 95 }, 'print-1'),
  ];
  const edges: Edge[] = [
    {
      id: 'e-m1',
      source: 'begin-play',
      sourceHandle: makeHandleId('out', 'exec', 'exec'),
      target: 'branch-1',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
    {
      id: 'e-m2',
      source: 'branch-1',
      sourceHandle: makeHandleId('out', 'exec', 'true'),
      target: 'print-1',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
  ];
  return { nodes, edges };
}

function bpBoolDataPin(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 60, y: 100 }, 'begin-play', { locked: true }),
    createBlueprintNode('pure_boolean', { x: 80, y: 240 }, 'bool-1', {
      values: { value: true },
    }),
    createBlueprintNode('branch', { x: 360, y: 140 }, 'branch-1', {
      values: { condition: false },
    }),
  ];
}

function bpDualLogPlay(): { nodes: BlueprintFlowNode[]; edges: Edge[] } {
  const nodes = bpTwoPrintsWithSeq();
  const edges: Edge[] = [
    {
      id: 'e-d1',
      source: 'begin-play',
      sourceHandle: makeHandleId('out', 'exec', 'exec'),
      target: 'seq-1',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
    {
      id: 'e-d2',
      source: 'seq-1',
      sourceHandle: makeHandleId('out', 'exec', 'then0'),
      target: 'print-a',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
    {
      id: 'e-d3',
      source: 'seq-1',
      sourceHandle: makeHandleId('out', 'exec', 'then1'),
      target: 'print-b',
      targetHandle: makeHandleId('in', 'exec', 'exec'),
      animated: true,
      style: { stroke: '#ffffff', strokeWidth: 2.6 },
    },
  ];
  return { nodes, edges };
}

/** The starter plus one node of the requested kind. Its values are up to the learner. */
export function withNode(nodes: BlueprintFlowNode[], kind: BlueprintNodeKind, edges: Edge[] = []) {
  return { nodes: [...nodes, createBlueprintNode(kind, { x: 380, y: 150 }, `new-${kind}`, { values: {} })], edges };
}

/** Execution wires between nodes, each as [source, output pin, target]. */
export function withWires(nodes: BlueprintFlowNode[], ...wires: [string, string, string][]) {
  const edges: Edge[] = wires.map(([source, pin, target]) => ({
    id: `wire-${source}-${pin}`,
    source,
    sourceHandle: makeHandleId('out', 'exec', pin),
    target,
    targetHandle: makeHandleId('in', 'exec', 'exec'),
  }));
  return { nodes, edges };
}

export const BLUEPRINT_LESSONS: Lesson[] = [
  {
    id: 'bp-1',
    track: 'blueprints',
    unitNumber: 1,
    unitTitle: 'Unit 1: Flow Control & Hotkey Spawning',
    title: 'Branching & Live Execution',
    subtitle: 'Spawn UE5 nodes with B/D+Click, wire Exec pins, comment logic, and Compile & Play.',
    estimatedMinutes: 5,
    challenges: [
      {
        id: 'bp1-c1',
        track: 'blueprints',
        title: 'Spawn a Branch Node',
        instruction: 'Hold B and Left Click anywhere on the Blueprint grid to spawn a Branch node.',
        shortcutTokens: ['B', 'Click'],
        mouseAction: 'Hold B + Left Click Grid',
        hint: 'Press and hold the B key on your keyboard, then Left Click on the empty dark grid.',
        xp: 20,
        initialNodes: bpBeginPlayOnly(),
        initialEdges: [],
        coachGraph: withNode(bpBeginPlayOnly(), 'branch'),
        validate: (s) =>
          s.nodes.some(
            (n) => n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'branch'
          ),
      },
      {
        id: 'bp1-c2',
        track: 'blueprints',
        title: 'Wire Event BeginPlay to Branch',
        instruction: 'Drag from the white pentagonal Exec pin on Event BeginPlay into the Branch input Exec pin.',
        shortcutTokens: ['Click'],
        mouseAction: 'Drag White Exec Wire',
        hint: 'Click and drag from the white arrow pin on Event BeginPlay to the top-left white pin on Branch.',
        xp: 25,
        initialNodes: bpBeginAndBranch(),
        initialEdges: [],
        coachGraph: withWires(bpBeginAndBranch(), ['begin-play', 'exec', 'branch-1']),
        validate: (s) =>
          s.edges.some(
            (e) =>
              e.source === 'begin-play' &&
              e.target === 'branch-1' &&
              e.sourceHandle?.includes('exec')
          ),
      },
      {
        id: 'bp1-c3',
        track: 'blueprints',
        title: 'Spawn Print String via Context Menu',
        instruction: 'Right Click on the empty Blueprint grid and spawn a Print String node from the Action Menu.',
        shortcutTokens: ['RightClick'],
        mouseAction: 'Right Click → Print String',
        hint: 'Right-click the grid, type "Print" in the search box, and click Print String.',
        xp: 25,
        initialNodes: bpBeginAndBranch(),
        initialEdges: [],
        coachGraph: withNode(bpBeginAndBranch(), 'print_string'),
        validate: (s) =>
          s.nodes.some(
            (n) =>
              n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'print_string'
          ),
      },
      {
        id: 'bp1-c4',
        track: 'blueprints',
        title: 'Wire the True Execution Branch',
        instruction: 'Connect the Branch "True" Exec pin to the Print String input Exec pin.',
        shortcutTokens: ['Click'],
        mouseAction: 'Drag True → Print String',
        hint: 'Drag from the "True" white pin on Branch into the left white pin on Print String.',
        xp: 25,
        initialNodes: bpReadyToWirePrint().nodes,
        initialEdges: bpReadyToWirePrint().edges,
        coachGraph: withWires(bpReadyToWirePrint().nodes, ['begin-play', 'exec', 'branch-1'], ['branch-1', 'true', 'print-1']),
        validate: (s) =>
          s.edges.some(
            (e) =>
              e.source === 'branch-1' &&
              e.sourceHandle === makeHandleId('out', 'exec', 'true') &&
              e.target === 'print-1'
          ),
      },
      {
        id: 'bp1-c5',
        track: 'blueprints',
        title: 'Compile & Play Your Blueprint!',
        instruction: 'Click Compile, then click the green Play button to execute Event BeginPlay and see the Output Log.',
        shortcutTokens: ['Click'],
        mouseAction: 'Click Compile → Play',
        hint: 'Use the toolbar at the top-left of the Blueprint graph: click Compile, then Play.',
        xp: 30,
        initialNodes: bpReadyToPlay().nodes,
        initialEdges: bpReadyToPlay().edges,
        coachGraph: bpReadyToPlay(),
        validate: (s) => s.compiled && s.logs.some((l) => l.type === 'print'),
      },
      {
        id: 'bp1-c6',
        track: 'blueprints',
        title: 'Spawn a Delay Node',
        instruction: 'Hold D and Left Click on the Blueprint grid to spawn a Delay node.',
        shortcutTokens: ['D', 'Click'],
        mouseAction: 'Hold D + Left Click Grid',
        hint: 'Hold D on your keyboard and Left Click empty canvas space.',
        xp: 20,
        initialNodes: bpBeginPlayOnly(),
        initialEdges: [],
        coachGraph: withNode(bpBeginPlayOnly(), 'delay'),
        validate: (s) =>
          s.nodes.some(
            (n) => n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'delay'
          ),
      },
      {
        id: 'bp1-c7',
        track: 'blueprints',
        title: 'Wrap Logic in a Comment Box',
        instruction: 'Press C to wrap your Blueprint nodes inside a resizable UE5 Comment Box.',
        shortcutTokens: ['C'],
        hint: 'Select any node (or just press C directly) to create a Comment Box around your graph.',
        xp: 25,
        initialNodes: bpReadyToPlay().nodes,
        initialEdges: bpReadyToPlay().edges,
        validate: (s) => s.nodes.some((n) => n.type === 'commentNode'),
      },
    ],
  },
  {
    id: 'bp-2',
    track: 'blueprints',
    unitNumber: 2,
    unitTitle: 'Unit 2: Sequences, Data Pins & Graph Polish',
    title: 'Sequences & Typed Data Pins',
    subtitle: 'Spawn Sequences (S+Click), duplicate nodes, align wires (Q), and wire Boolean data.',
    estimatedMinutes: 5,
    challenges: [
      {
        id: 'bp2-c1',
        track: 'blueprints',
        title: 'Spawn a Sequence Node',
        instruction: 'Hold S and Left Click on the Blueprint canvas to spawn a Sequence node.',
        shortcutTokens: ['S', 'Click'],
        mouseAction: 'Hold S + Left Click Grid',
        hint: 'Hold S and Left Click empty space between Event BeginPlay and Print String.',
        xp: 20,
        initialNodes: bpSequenceStarter(),
        initialEdges: [],
        coachGraph: withNode(bpSequenceStarter(), 'sequence'),
        validate: (s) =>
          s.nodes.some(
            (n) => n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'sequence'
          ),
      },
      {
        id: 'bp2-c2',
        track: 'blueprints',
        title: 'Duplicate a Print String Node',
        instruction: 'Click the Print String node to select it, then press Mod + D to duplicate it.',
        shortcutTokens: ['Mod', 'D'],
        mouseAction: 'Select Node → Duplicate',
        hint: 'Click Print String first so it has an amber border, then press Ctrl+D (or ⌘+D).',
        xp: 25,
        initialNodes: bpSequenceStarter(),
        initialEdges: [],
        coachGraph: withNode(bpSequenceStarter(), 'print_string'),
        validate: (s) =>
          s.nodes.filter(
            (n) =>
              n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'print_string'
          ).length >= 2,
      },
      {
        id: 'bp2-c3',
        track: 'blueprints',
        title: 'Wire a Multi-Branch Sequence',
        instruction: 'Wire Event BeginPlay → Sequence, then wire Then 0 → first Print String and Then 1 → second Print String.',
        shortcutTokens: ['Click'],
        mouseAction: 'Connect 3 Exec Wires',
        hint: 'Connect BeginPlay to Sequence, then connect both Then 0 and Then 1 to the two Print String nodes.',
        xp: 35,
        initialNodes: bpTwoPrintsWithSeq(),
        initialEdges: [],
        coachGraph: bpDualLogPlay(),
        validate: (s) => {
          const hasBegin = s.edges.some((e) => e.source === 'begin-play' && e.target === 'seq-1');
          const hasT0 = s.edges.some(
            (e) => e.source === 'seq-1' && e.sourceHandle === makeHandleId('out', 'exec', 'then0')
          );
          const hasT1 = s.edges.some(
            (e) => e.source === 'seq-1' && e.sourceHandle === makeHandleId('out', 'exec', 'then1')
          );
          return hasBegin && hasT0 && hasT1;
        },
      },
      {
        id: 'bp2-c4',
        track: 'blueprints',
        title: 'Straighten Messy Wires',
        instruction: 'Press Q to align your nodes horizontally and straighten the Execution wires.',
        shortcutTokens: ['Q'],
        hint: 'Simply press Q to align the Blueprint nodes into a clean horizontal row.',
        xp: 20,
        initialNodes: bpMessyWires().nodes,
        initialEdges: bpMessyWires().edges,
        validate: (s) => s.lastAction === 'align-wires',
      },
      {
        id: 'bp2-c5',
        track: 'blueprints',
        title: 'Wire a Red Boolean Data Pin',
        instruction: 'Connect the Red "Value" output pin on the green Boolean node into the Red "Condition" pin on Branch.',
        shortcutTokens: ['Click'],
        mouseAction: 'Drag Red Bool Pin',
        hint: 'Drag from the red circle on Boolean to the red Condition circle on Branch.',
        xp: 25,
        initialNodes: bpBoolDataPin(),
        initialEdges: [],
        coachGraph: {
          nodes: bpBoolDataPin(),
          edges: [
            {
              id: 'e-bool',
              source: 'bool-1',
              sourceHandle: makeHandleId('out', 'bool', 'value'),
              target: 'branch-1',
              targetHandle: makeHandleId('in', 'bool', 'condition'),
            },
          ],
        },
        validate: (s) =>
          s.edges.some(
            (e) =>
              e.source === 'bool-1' &&
              e.target === 'branch-1' &&
              e.targetHandle === makeHandleId('in', 'bool', 'condition')
          ),
      },
      {
        id: 'bp2-c6',
        track: 'blueprints',
        title: 'Compile & Verify Multi-Log Output',
        instruction: 'Click Compile & Play to run both Sequence branches and verify 2 Print String messages appear in the Output Log.',
        shortcutTokens: ['Click'],
        mouseAction: 'Click Compile → Play',
        hint: 'Click Compile, then Play, and watch both Sequence A and Sequence B print live.',
        xp: 30,
        initialNodes: bpDualLogPlay().nodes,
        initialEdges: bpDualLogPlay().edges,
        coachGraph: bpDualLogPlay(),
        validate: (s) =>
          s.compiled && s.logs.filter((l) => l.type === 'print').length >= 2,
      },
    ],
  },
];
