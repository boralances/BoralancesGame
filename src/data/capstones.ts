import type { Edge } from '@xyflow/react';
import { createDefaultBlenderScene, type BlenderMesh } from '@/engines/blender/types';
import { finishes } from '@/engines/blender/groups';
import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import type { BlueprintFlowNode, BlueprintNodeKind, BlueprintTestSpec } from '@/engines/blueprints/types';
import type { BlenderChallenge, BlueprintChallenge, CodingChallenge } from './lessons/types';
import { modelChecks, part } from './lessons/workshops';

export const CAPSTONE_IDS = [
  'turret-defense',
  'cyber-vault',
  'hover-pad',
  'loot-chest',
  'solar-relay',
  'reactor-boss',
] as const;
export type CapstoneId = (typeof CAPSTONE_IDS)[number];

export interface Capstone {
  id: CapstoneId;
  title: string;
  summary: string;
  /** What the finished game asks the player to do. */
  goal: string;
  model: BlenderChallenge;
  graph: BlueprintChallenge;
  code: CodingChallenge;
}

export const STAGES = ['Model', 'Blueprint', 'Code', 'Play'] as const;

/* ---------- Stage 1: model ---------- */

const xyz = ([x, up, depth]: number[]) => [x, depth, up].map((n) => +n.toFixed(2)).join(', ');

function finish(mesh: BlenderMesh, name: string): BlenderMesh {
  const [label, color, roughness, metalness] = finishes.find(([key]) => key === name)!;
  return { ...mesh, finish: label, color, roughness, metalness };
}

function describePart(p: BlenderMesh): string {
  const steps = [`Select ${p.name}. Move XYZ (${xyz(p.position)}). Scale XYZ (${xyz(p.scale)}).`];
  if (p.finish) steps.push(`Apply ${p.finish}.`);
  if (p.bevel) steps.push('Turn on Bevel.');
  const mirrors = [p.mirrorX && 'X', p.mirrorY && 'Y', p.mirrorZ && 'Z'].filter(Boolean);
  if (mirrors.length) steps.push(`Mirror ${mirrors.join(' and ')}.`);
  if (p.arrayOffset) steps.push(`Set Array to ${p.arrayCount} with offset XYZ (${xyz(p.arrayOffset)}).`);
  if (p.insets?.length) steps.push('Inset the top face by 0.2.');
  if (p.extrusions.length) steps.push('Extrude the top face by 0.3.');
  return steps.join(' ');
}

/** `todo` parts start as plain blocks beside the finished ones. */
function modelStage(id: CapstoneId, title: string, done: BlenderMesh[], todo: BlenderMesh[]): BlenderChallenge {
  const guide = [...done, ...todo];
  const blocks = todo.map((p, i) => part(p.name, p.type, 0.5, 1, 1, 1, 2.2 + i * 1.4));
  return {
    id: `${id}-model`,
    title,
    track: 'blender',
    instruction: todo.map(describePart).join(' '),
    hint: 'Type exact values in the Inspector. For face edits, press Tab, click the top face, press I or E, enter the number and press Enter.',
    xp: 0,
    shortcutTokens: [],
    initialScene: {
      ...createDefaultBlenderScene(),
      guide,
      meshes: [...structuredClone(done), ...blocks],
      selectedMeshId: todo[0].id,
      shading: 'material',
    },
    validate: (scene) => modelChecks(scene, guide).every(([, ok]) => ok),
  };
}

const insetTop = { insets: [{ id: 'i', normal: [0, 1, 0] as [number, number, number], amount: 0.2 }] };
const extrudeTop = { extrusions: [{ id: 'e', normal: [0, 1, 0] as [number, number, number], depth: 0.3 }] };

/* ---------- Stage 2: Blueprint ---------- */

type Values = Record<string, string | number | boolean>;

/** Records the reference wiring together with the log it must produce. */
class GraphPlan {
  nodes: BlueprintFlowNode[] = [];
  edges: Edge[] = [];
  trace: string[] = [];
  comparison?: [number, number];

  constructor(private id: CapstoneId) {
    this.add('event_begin_play');
  }

  private add(kind: BlueprintNodeKind, values: Values = {}, from?: string, pin = 'exec', logged = true): string {
    const index = this.nodes.length;
    const id = `${this.id}-${index}`;
    this.nodes.push(createBlueprintNode(kind, { x: (index % 3) * 420, y: Math.floor(index / 3) * 270 }, id, { values }));
    if (from) this.wire(from, `out:exec:${pin}`, id, 'in:exec:exec');
    if (logged) this.trace.push(`Visit ${kind}`);
    return id;
  }
  private wire(source: string, sourceHandle: string, target: string, targetHandle: string) {
    this.edges.push({ id: `${this.id}-wire-${this.edges.length}`, source, sourceHandle, target, targetHandle });
  }

  get begin() {
    return this.nodes[0].id;
  }
  print(from: string, pin: string, message: string, logged = true) {
    const id = this.add('print_string', { message }, from, pin, logged);
    if (logged) this.trace.push(`LogBlueprintUserMessages: ${message}`);
    return id;
  }
  delay(from: string, pin: string, duration: number) {
    const id = this.add('delay', { duration }, from, pin);
    this.trace.push(`Delay (${duration}s)...`);
    return id;
  }
  impulse(from: string, pin: string, impulse: string) {
    const id = this.add('add_impulse', { impulse }, from, pin);
    this.trace.push(`Applied Physics Impulse ${impulse}`);
    return id;
  }
  move(from: string, pin: string, location: string) {
    const id = this.add('set_actor_location', { location }, from, pin);
    this.trace.push(`Actor moved to ${location}`);
    return id;
  }
  flipFlop(from: string, pin: string) {
    const id = this.add('flip_flop', {}, from, pin);
    this.trace.push('FlipFlop -> A');
    return id;
  }
  /** A Branch whose Condition is `a > b`. Every use here compares true. */
  compare(from: string, a: number, b: number) {
    const branch = this.add('branch', { condition: false }, from);
    this.trace.push('Branch evaluated Condition = TRUE');
    const compare = this.add('float_gt', { a, b }, undefined, 'exec', false);
    this.wire(compare, 'out:bool:result', branch, 'in:bool:condition');
    this.comparison = [a, b];
    return branch;
  }
  sequence(from: string, pin: string, then0: (id: string) => void, then1: (id: string) => void) {
    const id = this.add('sequence', {}, from, pin);
    this.trace.push('Sequence -> Then 0');
    then0(id);
    this.trace.push('Sequence -> Then 1');
    then1(id);
  }
  loop(from: string, pin: string, count: number, body: (id: string) => void) {
    const id = this.add('for_loop', { lastIndex: count - 1 }, from, pin);
    this.trace.push('ForLoop Iteration 0');
    const start = this.trace.length;
    body(id);
    const once = this.trace.slice(start);
    for (let i = 1; i < count; i++) this.trace.push(`ForLoop Iteration ${i}`, ...once);
    return id;
  }

  challenge(title: string, instruction: string, extra: BlueprintTestSpec[] = []): BlueprintChallenge {
    const id = `${this.id}-graph`;
    return {
      id,
      title,
      track: 'blueprints',
      instruction,
      hint: 'White pins set the order. Drag from a pin until the target pin lights up. One node is missing. Read the brief and add it from the right-click menu. Set its value, then choose Test & Check.',
      xp: 0,
      shortcutTokens: [],
      initialNodes: this.nodes.slice(0,-1),
      // Supply the reference only to the coach. Learners add the final node themselves.
      initialEdges: [],
      coachGraph: { nodes: this.nodes, edges: this.edges },
      testSpecs: [
        { kind: 'scenario', id, label: title, value: JSON.stringify(this.trace), comparison: this.comparison },
        ...extra,
      ],
      validate: (state) => !!state.allTestsPassed,
    };
  }
}

/* ---------- Stage 3: code ---------- */

function codeStage(
  id: CapstoneId,
  signature: string,
  rules: string,
  hint: string,
  cases: [args: string, expected: number][]
): CodingChallenge {
  const name = signature.split('(')[0];
  const code = `/**\n${rules.split('\n').map((line) => ` * ${line}`).join('\n')}\n */\nfunction ${signature} {\n  \n}\n`;
  return {
    id: `${id}-code`,
    title: name,
    track: 'coding',
    instruction: `function ${signature} {\n${rules}`,
    hint,
    xp: 0,
    shortcutTokens: [],
    initialFile: {
      language: 'javascript',
      filename: `${name}.js`,
      code,
      initialCursorLine: code.split('\n').length - 2,
      initialCursorColumn: 3,
      runCases: cases.map(([args, expected]) => ({ label: `${name}(${args})`, expected })),
    },
    validate: (state) => state.lastShortcut === 'runtime-pass',
  };
}

/* ---------- Projects ---------- */

function turretDefense(): Capstone {
  const id = 'turret-defense';
  const plan = new GraphPlan(id);
  const inRange = plan.compare(plan.begin, 30, 18);
  plan.sequence(
    inRange,
    'true',
    (seq) => plan.print(seq, 'then0', 'Fire plasma'),
    (seq) => plan.print(plan.print(plan.delay(seq, 'then1', 0.4), 'completed', 'Reloaded'), 'exec', 'Arm next shot')
  );
  return {
    id,
    title: 'Autonomous Plasma Turret',
    summary: 'Build a twin-barrel plasma turret, wire its range check, and write its damage falloff.',
    goal: 'Shoot down six drones before three of them reach your turret.',
    model: modelStage(
      id,
      'Twin-barrel turret',
      [part('Base', 'cylinder', 0.3, 1.6, 0.6), part('Neck', 'cylinder', 0.68, 0.9, 0.2)],
      [
        finish(part('Cab', 'sphere', 1.05, 1.2, 0.9), 'Brushed Aluminum'),
        finish({ ...part('Barrel', 'cube', 1.1, 0.2, 0.2, 1.4, 0.35, 0.9), mirrorX: true }, 'Carbon'),
      ]
    ),
    graph: plan.challenge(
      'Range check and firing',
      'Start at BeginPlay. Connect 30 > 18 to Branch Condition. From True, run Sequence. Then 0 prints Fire plasma. Then 1 delays 0.4 s, then prints Reloaded followed by Arm next shot.'
    ),
    code: codeStage(
      id,
      'calcFalloffDamage(base, dist, maxRange)',
      'Return full base damage at distance 0.\nDamage falls in a straight line and reaches 0 at maxRange.\nReturn 0 beyond maxRange. Round to a whole number.',
      'The share of damage left is 1 - dist / maxRange. Keep it at 0 or more with Math.max, multiply by base, then use Math.round.',
      [['100, 0, 30', 100], ['100, 15, 30', 50], ['80, 10, 40', 60], ['100, 45, 30', 0]]
    ),
  };
}

function cyberVault(): Capstone {
  const id = 'cyber-vault';
  const plan = new GraphPlan(id);
  const flip = plan.flipFlop(plan.begin, 'exec');
  const opened = plan.print(plan.move(flip, 'a', '(160, 0, 0)'), 'exec', 'Airlock open');
  plan.sequence(opened,'exec',seq=>plan.print(seq,'then0','Lock outer door'),
    seq=>plan.print(plan.delay(seq,'then1',0.3),'completed','Pressure stable'));
  return {
    id,
    title: 'Biometric Airlock Door',
    summary: 'Model a mirrored airlock, wire the door toggle, and verify access codes.',
    goal: 'Crack three locks by entering codes your own verifier accepts.',
    model: modelStage(
      id,
      'Mirrored airlock',
      [part('West post', 'cube', 1.2, 0.4, 2.4, 0.6, -1.7), part('East post', 'cube', 1.2, 0.4, 2.4, 0.6, 1.7)],
      [
        finish({ ...part('Lintel', 'cube', 2.6, 3.8, 0.4, 0.7), bevel: true }, 'Carbon'),
        finish({ ...part('Slab', 'cube', 1.2, 1.5, 2.4, 0.25, 0.75), mirrorX: true }, 'Brushed Aluminum'),
      ]
    ),
    graph: plan.challenge(
      'Door toggle',
      'Start at BeginPlay. Trigger FlipFlop. From A, set the actor location to (160, 0, 0), then print Airlock open. Follow with a Sequence. Then 0 prints Lock outer door. Then 1 waits 0.3 s before printing Pressure stable.'
    ),
    code: codeStage(
      id,
      'verifyAccessToken(code, checksum)',
      'Add the digits of code.\nReturn 1 when the last digit of that sum equals checksum.\nReturn 0 otherwise.',
      'String(code) lets you loop over the digits. Turn each one back into a number, add them, then compare sum % 10 with checksum.',
      [['4821, 5', 1], ['4821, 6', 0], ['9007, 6', 1], ['1000, 1', 1]]
    ),
  };
}

function hoverPad(): Capstone {
  const id = 'hover-pad';
  const plan = new GraphPlan(id);
  const overlap = plan.compare(plan.begin, 2, 1);
  const ready = plan.print(plan.delay(plan.impulse(overlap, 'true', '(0, 0, 900)'), 'exec', 0.5), 'completed', 'Pad recharged');
  const pulse = plan.loop(ready,'exec',3,body=>plan.print(body,'body','Pulse'));
  plan.print(pulse,'completed','Launch cleared');
  return {
    id,
    title: 'Anti-Grav Launch Pad',
    summary: 'Shape a launch pad, wire its overlap trigger, and calculate boost speed.',
    goal: 'Launch the hover-pod through four rings, each with a different cargo load.',
    model: modelStage(
      id,
      'Launch pad',
      [part('Foundation', 'cylinder', 0.1, 3.2, 0.2)],
      [
        finish({ ...part('Pad', 'cube', 0.35, 2, 0.3, 2), bevel: true, ...insetTop }, 'Brushed Aluminum'),
        finish(part('Core', 'cylinder', 0.56, 0.9, 0.12), 'Emissive Neon'),
      ]
    ),
    graph: plan.challenge(
      'Overlap trigger and boost',
      'Start at BeginPlay. The trigger radius is 2 and the pod is 1 away. Connect 2 > 1 to Branch Condition. From True, apply Impulse (0, 0, 900). Delay 0.5 s, then print Pad recharged. Loop three times, printing Pulse in the body. Print Launch cleared from Completed.'
    ),
    code: codeStage(
      id,
      'computeBoostVelocity(mass, impulse, drag)',
      'Divide impulse by mass to get the launch speed.\nDrag is a share between 0 and 1 that is lost to the air.\nReturn the speed that is left, rounded to a whole number.',
      'The share that is left is 1 - drag. Multiply impulse by it, divide by mass, then use Math.round.',
      [['2, 900, 0.1', 405], ['3, 900, 0', 300], ['5, 1000, 0.5', 100], ['4, 600, 0.2', 120]]
    ),
  };
}

function lootChest(): Capstone {
  const id = 'loot-chest';
  const plan = new GraphPlan(id);
  const hasKey = plan.compare(plan.begin, 1, 0);
  const loot = plan.print(hasKey, 'true', 'Loot tier: Epic');
  plan.sequence(loot,'exec',seq=>plan.print(seq,'then0','Consume key'),seq=>plan.print(seq,'then1','Save inventory'));
  plan.print(hasKey, 'false', 'Chest locked', false);
  return {
    id,
    title: 'Arcane Relic Chest',
    summary: 'Build a golden chest, wire its key check, and roll the relic multiplier.',
    goal: 'Collect 18 relics from five chests by stopping the luck meter near the top.',
    model: modelStage(
      id,
      'Golden chest',
      [part('Foot', 'cube', 0.06, 1.9, 0.12, 1.3), part('Lid', 'cube', 1.17, 1.9, 0.26, 1.3, 0, 0, '#8b5a3c')],
      [
        finish({ ...part('Body', 'cube', 0.47, 1.8, 0.7, 1.2), ...extrudeTop }, 'Matte Clay'),
        finish(part('Trim', 'cube', 0.75, 1.9, 0.14, 1.3), 'Anodized Gold'),
      ]
    ),
    graph: plan.challenge(
      'Key check and loot tier',
      'Start at BeginPlay. The player holds 1 key. Connect 1 > 0 to Branch Condition. From True, print Loot tier: Epic. Follow with a Sequence. Then 0 prints Consume key and Then 1 prints Save inventory. From False, print Chest locked.',
      [{ id: `${id}-both`, label: 'Both Branch outputs are wired', kind: 'minEdges', value: plan.edges.length }]
    ),
    code: codeStage(
      id,
      'rollRelicMultiplier(luck, streak)',
      'Start at 1.\nAdd 1 for every full 25 points of luck.\nAdd 1 for every full 3 chests in streak.\nThe result never goes above 5.',
      'Math.floor(luck / 25) counts the full steps. Do the same for streak with 3, add both to 1, then cap the total with Math.min.',
      [['0, 0', 1], ['50, 3', 4], ['80, 1', 4], ['100, 30', 5]]
    ),
  };
}

function solarRelay(): Capstone {
  const id = 'solar-relay';
  const plan = new GraphPlan(id);
  const loop = plan.loop(plan.begin, 'exec', 4, (body) =>
    plan.print(plan.delay(body, 'body', 0.2), 'completed', 'Telemetry packet')
  );
  plan.sequence(loop,'completed',seq=>plan.print(seq,'then0','Verify checksum'),seq=>plan.print(seq,'then1','Uplink complete'));
  return {
    id,
    title: 'Orbital Solar Relay',
    summary: 'Assemble a satellite with an array of panels, wire its telemetry loop, and calculate its signal.',
    goal: 'Turn the satellite toward the sun and hold a 100% signal until every packet is sent.',
    model: modelStage(
      id,
      'Relay satellite',
      [part('Dish', 'cone', 2.35, 0.8, 0.5), part('Spine', 'cube', 1.2, 4.2, 0.08, 0.08, 0, -0.35)],
      [
        finish(part('Core', 'capsule', 1.2, 1, 1.2), 'Brushed Aluminum'),
        finish({ ...part('Wing', 'cube', 1.2, 0.9, 1.3, 0.06, -1.8, -0.42), arrayCount: 4, arrayOffset: [1.2, 0, 0] }, 'Carbon'),
      ]
    ),
    graph: plan.challenge(
      'Telemetry loop',
      'Start at BeginPlay. Loop 4 times. Body delays 0.2 s, then prints Telemetry packet. Completed runs a Sequence. Then 0 prints Verify checksum and Then 1 prints Uplink complete.'
    ),
    code: codeStage(
      id,
      'calcSignalStrength(panels, angleDeg)',
      'Each panel gives 25 percent when it faces the sun.\nMultiply by the cosine of angleDeg, which is in degrees.\nReturn a whole number that never drops below 0.',
      'Math.cos needs radians, so use angleDeg * Math.PI / 180. Round panels * 25 * cosine, and keep the result at 0 or more with Math.max.',
      [['4, 0', 100], ['4, 60', 50], ['2, 0', 50], ['4, 120', 0]]
    ),
  };
}

function reactorBoss(): Capstone {
  const id = 'reactor-boss';
  const plan = new GraphPlan(id);
  const overheated = plan.compare(plan.begin, 900, 750);
  plan.sequence(
    overheated,
    'true',
    (seq) => { const pump=plan.loop(seq,'then0',3,body=>plan.print(body,'body','Coolant pulse')); plan.print(pump,'completed','Emergency coolant on'); },
    (seq) => plan.print(plan.delay(seq, 'then1', 0.5), 'completed', 'Core stable')
  );
  return {
    id,
    title: 'Singularity Core Boss',
    summary: 'Build a mirrored reactor core, wire the overheat alarm, and simulate its heat.',
    goal: 'Keep the core between 300 and 750 degrees for 20 seconds while the load changes.',
    model: modelStage(
      id,
      'Mirrored reactor',
      [
        part('Floor', 'cylinder', 0.1, 3.4, 0.2),
        part('Service strut', 'cube', 1.1, 0.3, 1.8, 0.3, -1, -1),
      ],
      [
        finish(part('Core', 'icosphere', 1.2, 1.3, 1.3), 'Emissive Neon'),
        finish({ ...part('Strut', 'cube', 1.1, 0.3, 1.8, 0.3, 1, 1), mirrorX: true, mirrorY: true }, 'Brushed Aluminum'),
      ]
    ),
    graph: plan.challenge(
      'Overheat response',
      'Start at BeginPlay. Connect 900 > 750 to Branch Condition. From True, run Sequence. Then 0 loops three times, printing Coolant pulse in the body. Completed prints Emergency coolant on. Then 1 delays 0.5 s, then prints Core stable.'
    ),
    code: codeStage(
      id,
      'stepThermalBalance(temp, coolant, load)',
      'Return the temperature after one second.\nEach point of load adds 4 degrees.\nEach point of coolant removes 3 degrees.\nThe result never drops below 20.',
      'Start from temp, add load * 4 and subtract coolant * 3. Math.max(20, result) sets the floor.',
      [['700, 50, 60', 790], ['900, 100, 20', 680], ['100, 100, 0', 20], ['750, 80, 60', 750]]
    ),
  };
}

export const CAPSTONES: Capstone[] = [
  turretDefense(),
  cyberVault(),
  hoverPad(),
  lootChest(),
  solarRelay(),
  reactorBoss(),
];

export const capstoneById = new Map<string, Capstone>(CAPSTONES.map((project) => [project.id, project]));
