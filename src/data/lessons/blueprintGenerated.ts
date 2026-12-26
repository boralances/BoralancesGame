import type { Edge } from '@xyflow/react';
import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import {
  makeHandleId,
  type BlueprintFlowNode,
  type BlueprintNodeData,
  type BlueprintNodeKind,
  type BlueprintTestSpec,
} from '@/engines/blueprints/types';
import type { BlueprintChallenge, Lesson } from './types';
import { withNode, withWires } from './blueprintLessons';
import { getLessonTier } from './briefingHelper';

const CHAPTERS = [
  'Chapter 1: Hotkey Node Spawning',
  'Chapter 2: Execution Flow Wiring',
  'Chapter 3: True/False Branch Logic',
  'Chapter 4: Timed Delays & Sequencing',
  'Chapter 5: Pure Math & Data Pins',
  'Chapter 6: Physics & Actor Actions',
  'Chapter 7: Loops & FlipFlop Flow',
  'Chapter 8: Graph Cleanup & Comments',
  'Chapter 9: Gameplay Systems',
  'Chapter 10: Master UE5 Blueprint Trials',
  'Chapter 11: Event Tick & Input Flows',
  'Chapter 12: Multi-Branch State Machines',
  'Chapter 13: Physics & Impulse Combos',
  'Chapter 14: Grandmaster UE5 Architecture',
  'Chapter 15: Combat Loop Execution Graphs',
  'Chapter 16: AI Perception & Trigger Logic',
  'Chapter 17: UI HUD Event Dispatching',
  'Chapter 18: Inventory & Pickup Pipelines',
  'Chapter 19: Audio & VFX Trigger Chains',
  'Chapter 20: SaveGame & Checkpoint Flow',
  'Chapter 21: Boss Phase State Machines',
  'Chapter 22: Co-op & Multiplayer Event Routing',
  'Chapter 23: Graph Optimization & Readability',
  'Chapter 24: Studio Gameplay Prototyping',
  'Chapter 25: Principal UE5 Architect Capstone',
  'Build Lab 26: Hello Logger & Print Systems',
  'Build Lab 27: Conditional Branch Gates',
  'Build Lab 28: Physics Impulse & Launchers',
  'Build Lab 29: Actor Teleport & Multi-Sequence',
  'Build Lab 30: Full Gameplay Blueprint Certification',
  'Build Lab 31: Dash Cooldown Systems',
  'Build Lab 32: Double-Jump Impulse Chains',
  'Build Lab 33: Shield Regeneration Loops',
  'Build Lab 34: Keycard Door Triggers',
  'Build Lab 35: Turret Target Locks',
  'Build Lab 36: Checkpoint Respawn Flows',
  'Build Lab 37: Loot Rarity Branching',
  'Build Lab 38: Boss Enrage Transitions',
  'Build Lab 39: Health Potion Pickups',
  'Build Lab 40: Trap Floor Delay Timers',
  'Build Lab 41: Elevator Sequence Motion',
  'Build Lab 42: Quest Objective Loggers',
  'Build Lab 43: Stealth Detection Gates',
  'Build Lab 44: Stamina Drain Monitors',
  'Build Lab 45: Combo Score Multipliers',
  'Build Lab 46: Portal Teleportation Systems',
  'Build Lab 47: Weather & Lighting Triggers',
  'Build Lab 48: Dialogue Event Dispatchers',
  'Build Lab 49: Co-op Ready Checks',
  'Build Lab 50: 500-Level UE5 Principal Capstone',
  'Build Lab 51: Crafting & Recipe Evaluators',
  'Build Lab 52: Skill Tree Unlock Graphs',
  'Build Lab 53: Day-Night Cycle Dispatchers',
  'Build Lab 54: Boss Weakpoint Multipliers',
  'Build Lab 55: Ragdoll Impulse Reactions',
  'Build Lab 56: Dynamic Quest Waypoints',
  'Build Lab 57: Vehicle Boost & Drift Loops',
  'Build Lab 58: Minimap Radar Ping Systems',
  'Build Lab 59: Endgame Raid Mechanics',
  'Build Lab 60: 600-Level UE5 Legend Capstone',
];

const SPAWN_DRILLS: Array<{
  kind: BlueprintNodeKind;
  title: string;
  key: string;
  label: string;
}> = [
  { kind: 'branch', title: 'Branch', key: 'B', label: 'Hold B + Left Click' },
  { kind: 'sequence', title: 'Sequence', key: 'S', label: 'Hold S + Left Click' },
  { kind: 'delay', title: 'Delay', key: 'D', label: 'Hold D + Left Click' },
];

const LOG_MESSAGES = [
  'Player Spawned!',
  'Shield Activated!',
  'Jump Impulse Fired!',
  'Checkpoint Reached!',
  'Boss Aggro Triggered!',
  'Loot Chest Opened!',
  'Stamina Recharged!',
  'Portal Unlocked!',
  'Combo Multiplier x3!',
  'Level Complete!',
];

function execEdge(id: string, source: string, outKey: string, target: string): Edge {
  return {
    id,
    source,
    sourceHandle: makeHandleId('out', 'exec', outKey),
    target,
    targetHandle: makeHandleId('in', 'exec', 'exec'),
    animated: true,
    style: { stroke: '#ffffff', strokeWidth: 2.6 },
  };
}

function buildReference(start: BlueprintFlowNode[], kind: BlueprintNodeKind) {
  const { nodes } = withNode(start, kind);
  return withWires(nodes, [start[0].id, 'exec', nodes[1].id]);
}

const BP_BOSSES = [
  { name: 'The Execution Hydra', title: 'Keeper of White Exec Pins', taunt: 'Wire every branch cleanly or watch PIE crash!' },
  { name: 'Null Pointer Specter', title: 'Phantom of Broken Data Pins', taunt: 'Compile with zero errors to banish me!' },
  { name: 'Infinite Loop Golem', title: 'Titan of Flow Control', taunt: 'Build, wire, and pass every automated test!' },
  { name: 'Physics Warden', title: 'Master of Impulse & Gravity', taunt: 'Launch the PIE Actor before time expires!' },
  { name: 'Blueprint Archon', title: 'Principal UE5 Boss', taunt: 'Only true UE5 architects defeat the Archon!' },
];

export function generateExtraBlueprintLessons(): Lesson[] {
  const lessons: Lesson[] = [];

  for (let i = 0; i < 748; i++) {
    const levelNum = i + 3; // bp-3 .. bp-750
    const chapterIdx = Math.min(CHAPTERS.length - 1, Math.floor(i / 10));
    const stageInChapter = (i % 10) + 1;
    const isBuildLab = levelNum >= 251;
    const isBoss = levelNum % 10 === 0;
    const bossPick = BP_BOSSES[Math.floor(levelNum / 10) % BP_BOSSES.length];
    const spawn = SPAWN_DRILLS[i % SPAWN_DRILLS.length];
    const logMsg = LOG_MESSAGES[i % LOG_MESSAGES.length];
    const idPrefix = `bp${levelNum}`;

    const beginOnly: BlueprintFlowNode[] = [
      createBlueprintNode('event_begin_play', { x: 80, y: 150 }, `${idPrefix}-begin`, {
        locked: true,
      }),
    ];

    const playableNodes: BlueprintFlowNode[] = [
      createBlueprintNode('event_begin_play', { x: 60, y: 150 }, `${idPrefix}-p-begin`, {
        locked: true,
      }),
      createBlueprintNode('branch', { x: 310, y: 140 }, `${idPrefix}-p-branch`, {
        values: { condition: true },
      }),
      createBlueprintNode('print_string', { x: 600, y: 130 }, `${idPrefix}-p-print`, {
        values: { message: logMsg },
      }),
    ];

    const playableEdges: Edge[] = [
      execEdge(`${idPrefix}-e1`, `${idPrefix}-p-begin`, 'exec', `${idPrefix}-p-branch`),
      execEdge(`${idPrefix}-e2`, `${idPrefix}-p-branch`, 'true', `${idPrefix}-p-print`),
    ];

    const wireStarterNodes: BlueprintFlowNode[] = [
      createBlueprintNode('event_begin_play', { x: 70, y: 150 }, `${idPrefix}-w-begin`, {
        locked: true,
      }),
      createBlueprintNode(
        chapterIdx === 5 ? 'add_impulse' : 'print_string',
        { x: 380, y: 145 },
        `${idPrefix}-w-target`,
        chapterIdx === 5 ? undefined : { values: { message: logMsg } }
      ),
    ];

    const challenges: BlueprintChallenge[] = [
      // Challenge 1: Hotkey spawn
      {
        id: `${idPrefix}-c1`,
        track: 'blueprints',
        title: `Spawn ${spawn.title} Node`,
        instruction: `Hold ${spawn.key} and Left Click on the Blueprint grid to spawn a ${spawn.title} node.`,
        shortcutTokens: [spawn.key, 'Click'],
        mouseAction: spawn.label,
        hint: `Hold down ${spawn.key} and Left Click empty canvas space.`,
        xp: 20 + chapterIdx * 2,
        initialNodes: beginOnly,
        initialEdges: [],
        coachGraph: withNode(beginOnly, spawn.kind),
        validate: (s) =>
          s.nodes.some(
            (n) =>
              n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === spawn.kind
          ),
      },
      // Challenge 2: Wire execution flow
      {
        id: `${idPrefix}-c2`,
        track: 'blueprints',
        title: 'Wire Execution Flow',
        instruction: `Connect Event BeginPlay's white Exec pin into the ${chapterIdx === 5 ? 'Add Impulse' : 'Print String'} input Exec pin.`,
        shortcutTokens: ['Click'],
        mouseAction: 'Drag White Exec Wire',
        hint: 'Drag from the white arrow pin on Event BeginPlay to the left white pin on the target node.',
        xp: 25,
        initialNodes: wireStarterNodes,
        initialEdges: [],
        coachGraph: withWires(wireStarterNodes, [`${idPrefix}-w-begin`, 'exec', `${idPrefix}-w-target`]),
        validate: (s) =>
          s.edges.some(
            (e) =>
              e.source === `${idPrefix}-w-begin` && e.target === `${idPrefix}-w-target`
          ),
      },
      // Challenge 3: Comment / Align / Duplicate polish
      chapterIdx % 2 === 0
        ? {
            id: `${idPrefix}-c3`,
            track: 'blueprints',
            title: 'Wrap Logic in Comment Box (C)',
            instruction: 'Press C to wrap your Blueprint nodes inside a UE5 Comment Box.',
            shortcutTokens: ['C'],
            hint: 'Press C to automatically frame the Blueprint graph in a Comment Box.',
            xp: 22,
            initialNodes: playableNodes,
            initialEdges: playableEdges,
            validate: (s) => s.nodes.some((n) => n.type === 'commentNode'),
          }
        : {
            id: `${idPrefix}-c3`,
            track: 'blueprints',
            title: 'Straighten Wires (Q)',
            instruction: 'Press Q to align your Blueprint nodes horizontally and straighten wires.',
            shortcutTokens: ['Q'],
            hint: 'Tap Q to snap the nodes into a clean horizontal line.',
            xp: 22,
            initialNodes: [
              createBlueprintNode('event_begin_play', { x: 60, y: 80 }, `${idPrefix}-q-begin`, {
                locked: true,
              }),
              createBlueprintNode('branch', { x: 320, y: 215 }, `${idPrefix}-q-branch`),
              createBlueprintNode('print_string', { x: 600, y: 105 }, `${idPrefix}-q-print`),
            ],
            initialEdges: [
              execEdge(`${idPrefix}-qe1`, `${idPrefix}-q-begin`, 'exec', `${idPrefix}-q-branch`),
              execEdge(`${idPrefix}-qe2`, `${idPrefix}-q-branch`, 'true', `${idPrefix}-q-print`),
            ],
            validate: (s) => s.lastAction === 'align-wires',
          },
      // Challenge 4: Live Compile & Play
      {
        id: `${idPrefix}-c4`,
        track: 'blueprints',
        title: 'Compile & Play Blueprint',
        instruction: `Click Compile and Play to verify "${logMsg}" prints live in the UE5 Output Log.`,
        shortcutTokens: ['Click'],
        mouseAction: 'Click Compile → Play',
        hint: 'Click Compile, then click the green Play button in the top-left Blueprint toolbar.',
        xp: 30,
        initialNodes: playableNodes,
        initialEdges: playableEdges,
        coachGraph: { nodes: playableNodes, edges: playableEdges },
        validate: (s) => s.compiled && s.logs.some((l) => l.type === 'print'),
      },
    ];

    const buildLabChallenges: BlueprintChallenge[] = isBuildLab
      ? [
          {
            id: `${idPrefix}-lab1`,
            track: 'blueprints',
            title: `Build & Test: ${logMsg.replace('!', '')} Logger`,
            instruction:
              'Build a working Blueprint from scratch: click "+ Add Node" (or Right Click) to spawn a Print String node, wire Event BeginPlay → Print String, then click "Test & Check"!',
            shortcutTokens: ['Click'],
            mouseAction: '+ Add Node → Wire → Test & Check',
            hint: 'Spawn Print String, drag the white Exec arrow from Event BeginPlay to Print String, and click Test & Check.',
            xp: 40,
            initialNodes: beginOnly,
            initialEdges: [],
            coachGraph: buildReference(beginOnly, 'print_string'),
            testSpecs: [
              { id: 't1', label: 'Spawn Print String node', kind: 'hasNode', value: 'print_string' },
              { id: 't2', label: 'Wire Event BeginPlay Exec pin', kind: 'minEdges', value: 1 },
              { id: 't3', label: 'Compile & log live output', kind: 'minPrints', value: 1 },
            ] as BlueprintTestSpec[],
            validate: (s) => Boolean(s.allTestsPassed),
          },
          {
            id: `${idPrefix}-lab2`,
            track: 'blueprints',
            title: 'Build & Test: Physics Impulse Launcher',
            instruction:
              'Spawn an Add Impulse node (+ Add Node or Right Click), wire Event BeginPlay → Add Impulse, and click "Test & Check" to launch the PIE Actor!',
            shortcutTokens: ['Click'],
            mouseAction: 'Add Impulse → Wire → Test & Check',
            hint: 'Use + Add Node → Add Impulse, connect Event BeginPlay to Add Impulse, then click Test & Check.',
            xp: 45,
            initialNodes: beginOnly,
            initialEdges: [],
            coachGraph: buildReference(beginOnly, 'add_impulse'),
            testSpecs: [
              { id: 't1', label: 'Spawn Add Impulse node', kind: 'hasNode', value: 'add_impulse' },
              { id: 't2', label: 'Wire Event BeginPlay → Add Impulse', kind: 'minEdges', value: 1 },
              { id: 't3', label: 'PIE Actor Physics Impulse fires', kind: 'impulseFired' },
            ] as BlueprintTestSpec[],
            validate: (s) => Boolean(s.allTestsPassed),
          },
        ]
      : [];

    lessons.push({
      id: `bp-${levelNum}`,
      track: 'blueprints',
      unitNumber: chapterIdx + 3,
      unitTitle: CHAPTERS[chapterIdx],
      tier: getLessonTier(Math.min(249, levelNum - 1)),
      isBoss,
      bossMeta: isBoss
        ? {
            name: bossPick.name,
            title: bossPick.title,
            timeLimitSec: 120,
            bonusXp: 150,
            taunt: bossPick.taunt,
          }
        : undefined,
      title: isBoss
        ? `BOSS LV ${levelNum}: ${bossPick.name}`
        : isBuildLab
        ? `Build Lab ${levelNum}: ${CHAPTERS[chapterIdx].split(': ')[1] ?? 'System'} #${stageInChapter}`
        : `Level ${levelNum}: ${spawn.title} Flow #${stageInChapter}`,
      subtitle: `${CHAPTERS[chapterIdx]} — Blueprint Scenario ${stageInChapter} of 10.`,
      estimatedMinutes: isBuildLab ? 4 : 3,
      challenges: isBuildLab ? buildLabChallenges : challenges,
    });
  }

  return lessons;
}
