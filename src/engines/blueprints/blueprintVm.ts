import type { BlueprintDocument } from './blueprintFile';

// This file also runs inside exported games. vmSource.ts holds its compiled text, so keep it free of
// runtime imports and run "node src/ue5-tests.cjs --write-vm" after every change.

export type VmValue = string | number | boolean;

export interface BlueprintVmHost {
  print(msg: string): void;
  addImpulse(x: number, y: number, z: number): void;
  setLocation(x: number, y: number, z: number): void;
  getLocation(): [number, number, number];
  onNode(id: string): void;
  onWire(edgeId: string): void;
  onVariable(name: string, value: VmValue): void;
  onError(msg: string): void;
  /** Course nodes such as runner_step. Without it they only pass execution on. */
  onAction?(kind: string): void;
}

export interface BlueprintVm {
  /** Starts from a clean state, so it also works as a restart. */
  beginPlay(): void;
  tick(dt: number): void;
  /** kind is the event node's kind, such as 'input_jump'. Only input_jump has a released pin. */
  input(kind: string, phase?: 'pressed' | 'released'): void;
  stop(): void;
  readonly variables: Record<string, VmValue>;
  /** Delay nodes that are still waiting. */
  readonly activeCount: number;
}

/** Work left to do on one execution path. A loop frame repeats its body until it passes `last`. */
type Frame = { node: string } | { node: string; then: string } | { node: string; index: number; last: number };

interface Waiting {
  node: string;
  left: number;
  frames: Frame[];
}

const FRAME_BUDGET = 5000;
const STACK_LIMIT = 1000;

/** Reads "(1, 2, 3)", "1,2,3" and "(X=1,Y=2,Z=3)". Missing parts are 0. */
export function parseVector(text: string): [number, number, number] {
  const parts = (text.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  const part = (index: number) => (Number.isFinite(parts[index]) ? parts[index] : 0);
  return [part(0), part(1), part(2)];
}

export function formatVector(vector: readonly number[]): string {
  return `(${vector.map((n) => String(Math.round(n * 1000) / 1000 || 0)).join(', ')})`;
}

/**
 * Runs a graph in real time with the evaluator's semantics: a Delay holds only its own execution path,
 * so Sequence and ForLoop wait for it, while ticks and input events start paths of their own.
 * As in Unreal, reaching a Delay that is already waiting does nothing.
 */
export function createBlueprintVm(doc: BlueprintDocument, host: BlueprintVmHost): BlueprintVm {
  interface VmNode {
    kind: string;
    values: Record<string, VmValue>;
  }
  const nodes = new Map<string, VmNode>();
  const order: string[] = [];
  for (const node of doc.nodes) {
    if (node.type !== 'blueprintNode' || nodes.has(node.id)) continue;
    nodes.set(node.id, node.data as unknown as VmNode);
    order.push(node.id);
  }
  const outgoing = new Map<string, { id: string; target: string }>();
  const incoming = new Map<string, string>();
  for (const edge of doc.edges) {
    const out = edge.source + ' ' + edge.sourceHandle;
    const into = edge.target + ' ' + edge.targetHandle;
    if (!outgoing.has(out)) outgoing.set(out, { id: edge.id, target: edge.target });
    if (!incoming.has(into)) incoming.set(into, edge.source);
  }

  const variables: Record<string, VmValue> = {};
  let assigned = new Map<string, VmValue>();
  let flipped = new Set<string>();
  let waiting: Waiting[] = [];
  let running = false;
  let budget = FRAME_BUDGET;
  let delta = -1;

  const resetVariables = () => {
    for (const name of Object.keys(variables)) delete variables[name];
    for (const [name, type] of Object.entries(doc.variables))
      variables[name] = type === 'bool' ? false : type === 'float' ? 0 : '';
    // A Get node carries the value the variable has before the first Set.
    for (const id of [...order].reverse()) {
      const { kind, values } = nodes.get(id)!;
      if (kind === 'get_var') variables[String(values.name)] = values.value;
    }
  };
  resetVariables();

  const fail = (message: string) => {
    running = false;
    waiting = [];
    host.onError(message);
  };

  const read = (id: string, type: string, pin: string, depth = 0): VmValue => {
    const fallback = nodes.get(id)?.values?.[pin];
    const sourceId = incoming.get(id + ' in:' + type + ':' + pin);
    if (sourceId === undefined) return fallback ?? (type === 'bool' ? false : type === 'float' ? 0 : '');
    const source = nodes.get(sourceId);
    if (!source || depth > 16) return fallback ?? false;
    switch (source.kind) {
      case 'get_var':
        return assigned.get(String(source.values.name)) ?? source.values.value;
      case 'pure_boolean':
        return Boolean(source.values.value);
      case 'float_gt':
        return Number(read(sourceId, 'float', 'a', depth + 1)) > Number(read(sourceId, 'float', 'b', depth + 1));
      case 'get_actor_location':
        return formatVector(host.getLocation());
      case 'event_tick':
        return delta >= 0 ? delta : (fallback ?? 0);
      default:
        return fallback ?? '';
    }
  };

  /** The frame behind an execution pin, or nothing when the pin has no wire. */
  const follow = (id: string, pin: string): Frame[] => {
    const wire = outgoing.get(id + ' out:exec:' + pin);
    if (!wire) return [];
    host.onWire(wire.id);
    return nodes.has(wire.target) ? [{ node: wire.target }] : [];
  };

  const visit = (id: string, frames: Frame[]): 'wait' | undefined => {
    const { kind, values } = nodes.get(id)!;
    host.onNode(id);
    if (!running) return;
    switch (kind) {
      case 'set_var': {
        const name = String(values.name);
        const value = read(id, String(values.type), 'value');
        assigned.set(name, value);
        variables[name] = value;
        host.onVariable(name, value);
        break;
      }
      case 'branch':
        frames.push(...follow(id, read(id, 'bool', 'condition') ? 'true' : 'false'));
        return;
      case 'sequence':
        frames.push({ node: id, then: 'then1' }, ...follow(id, 'then0'));
        return;
      case 'flip_flop':
        if (flipped.delete(id)) frames.push(...follow(id, 'b'));
        else {
          flipped.add(id);
          frames.push(...follow(id, 'a'));
        }
        return;
      case 'for_loop': {
        const last = Math.min(5, Math.max(0, Math.round(Number(read(id, 'float', 'lastIndex')))));
        frames.push({ node: id, index: 0, last });
        return;
      }
      case 'delay': {
        if (waiting.some((item) => item.node === id)) return;
        const left = Math.max(0, Number(read(id, 'float', 'duration')) || 0.4);
        waiting.push({ node: id, left, frames });
        return 'wait';
      }
      case 'print_string':
        host.print(String(read(id, 'string', 'message') || 'Hello UE5!'));
        break;
      case 'add_impulse':
        host.addImpulse(...parseVector(String(read(id, 'vector', 'impulse') || '(0, 0, 500)')));
        break;
      case 'set_actor_location':
        host.setLocation(...parseVector(String(read(id, 'vector', 'location') || '(100, 0, 250)')));
        break;
      case 'event_begin_play':
        break;
      default:
        if (!kind.startsWith('runner_')) return;
        host.onAction?.(kind);
    }
    if (running) frames.push(...follow(id, 'exec'));
  };

  const run = (frames: Frame[]) => {
    while (running && frames.length) {
      const frame = frames.pop()!;
      if (--budget < 0 || frames.length > STACK_LIMIT) {
        fail(
          'Infinite loop detected: too many nodes ran in one frame. Look for a wire that leads back to an earlier node, or add a Delay.'
        );
        return;
      }
      if ('then' in frame) frames.push(...follow(frame.node, frame.then));
      else if ('index' in frame) {
        if (frame.index > frame.last || Number.isNaN(frame.last)) frames.push(...follow(frame.node, 'completed'));
        else frames.push({ ...frame, index: frame.index + 1 }, ...follow(frame.node, 'body'));
      } else if (visit(frame.node, frames) === 'wait') return;
    }
  };

  const fire = (kind: string, pin: string) => {
    for (const id of order) {
      if (!running) return;
      if (nodes.get(id)!.kind !== kind) continue;
      host.onNode(id);
      if (running) run(follow(id, pin));
    }
  };

  return {
    variables,
    get activeCount() {
      return waiting.length;
    },
    beginPlay() {
      assigned = new Map();
      flipped = new Set();
      waiting = [];
      budget = FRAME_BUDGET;
      delta = -1;
      resetVariables();
      running = true;
      const begin = order.find((id) => nodes.get(id)!.kind === 'event_begin_play');
      if (begin !== undefined) run([{ node: begin }]);
    },
    tick(dt) {
      if (!running) return;
      delta = Number.isFinite(dt) && dt > 0 ? dt : 0;
      budget = FRAME_BUDGET;
      for (const item of waiting) item.left -= delta;
      const ready = waiting.filter((item) => item.left <= 1e-9).sort((a, b) => a.left - b.left);
      waiting = waiting.filter((item) => item.left > 1e-9);
      for (const item of ready) run([...item.frames, ...follow(item.node, 'completed')]);
      fire('event_tick', 'exec');
    },
    input(kind, phase = 'pressed') {
      if (kind === 'input_jump') fire(kind, phase);
      else if (kind.startsWith('input_') && phase === 'pressed') fire(kind, 'exec');
    },
    stop() {
      running = false;
      waiting = [];
    },
  };
}
