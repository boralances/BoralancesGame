import { playCourse } from './runner';
import type { Edge } from '@xyflow/react';
import {
  makeHandleId,
  parseHandlePinType,
  type BlueprintActorSim,
  type BlueprintFlowNode,
  type BlueprintLogEntry,
  type BlueprintNodeData,
  type BlueprintTestResult,
  type BlueprintTestSpec,
} from './types';

function nowTime(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export function compileBlueprintGraph(
  nodes: BlueprintFlowNode[],
  edges: Edge[]
): { ok: boolean; message: string } {
  const bpNodes = nodes.filter((n) => n.type === 'blueprintNode');
  const hasBeginPlay = bpNodes.some(
    (n) => (n.data as BlueprintNodeData).kind === 'event_begin_play'
  );

  for (const edge of edges) {
    const srcType = parseHandlePinType(edge.sourceHandle);
    const dstType = parseHandlePinType(edge.targetHandle);
    if (srcType && dstType && srcType !== dstType) {
      return {
        ok: false,
        message: `Compile Error: Incompatible pin wire (${srcType} -> ${dstType}).`,
      };
    }
  }

  if (!hasBeginPlay) {
    return {
      ok: true,
      message: 'Compiled with warning: No Event BeginPlay entry node found.',
    };
  }

  return {
    ok: true,
    message: `Blueprint compiled cleanly (${bpNodes.length} nodes, ${edges.length} wires).`,
  };
}

function resolveDataInput(
  nodeId: string,
  pinKey: string,
  pinType: 'bool' | 'float' | 'string' | 'vector',
  nodes: BlueprintFlowNode[],
  edges: Edge[]
): string | number | boolean {
  const targetHandle = makeHandleId('in', pinType, pinKey);
  const incoming = edges.find(
    (e) => e.target === nodeId && e.targetHandle === targetHandle
  );

  const node = nodes.find((n) => n.id === nodeId);
  const fallback = (node?.data as BlueprintNodeData | undefined)?.values?.[pinKey];

  if (!incoming) {
    return fallback ?? (pinType === 'bool' ? false : pinType === 'float' ? 0 : '');
  }

  const srcNode = nodes.find((n) => n.id === incoming.source);
  if (!srcNode || srcNode.type !== 'blueprintNode') return fallback ?? false;
  const srcData = srcNode.data as BlueprintNodeData;

  if (srcData.kind === 'pure_boolean') {
    return Boolean(srcData.values.value);
  }
  if (srcData.kind === 'float_gt') {
    const a = Number(resolveDataInput(srcNode.id, 'a', 'float', nodes, edges));
    const b = Number(resolveDataInput(srcNode.id, 'b', 'float', nodes, edges));
    return a > b;
  }
  if (srcData.kind === 'get_actor_location') {
    return String(srcData.values.location ?? '(0, 0, 120)');
  }

  return fallback ?? '';
}

export async function executeBlueprintGraph(
  nodes: BlueprintFlowNode[],
  edges: Edge[],
  callbacks: {
    onActiveNode: (nodeId: string | null) => void;
    onLog: (entry: BlueprintLogEntry) => void;
    shouldStop: () => boolean;
  }
): Promise<BlueprintLogEntry[]> {
  const logs: BlueprintLogEntry[] = [];
  const pushLog = (type: BlueprintLogEntry['type'], message: string) => {
    const entry: BlueprintLogEntry = {
      id: `log-${Date.now()}-${Math.random()}`,
      timestamp: nowTime(),
      type,
      message,
    };
    logs.push(entry);
    callbacks.onLog(entry);
  };

  const beginNode = nodes.find(
    (n) => n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === 'event_begin_play'
  );

  if (!beginNode) {
    pushLog('warn', 'No Event BeginPlay node to execute.');
    return logs;
  }

  pushLog('info', '[PIE] Starting Blueprint execution from Event BeginPlay...');

  let steps = 0;
  const MAX_STEPS = 40;

  const findNextByHandle = (nodeId: string, outKey: string): BlueprintFlowNode | null => {
    const handleId = makeHandleId('out', 'exec', outKey);
    const edge = edges.find((e) => e.source === nodeId && e.sourceHandle === handleId);
    if (!edge) return null;
    return nodes.find((n) => n.id === edge.target) ?? null;
  };

  const runNode = async (node: BlueprintFlowNode | null): Promise<void> => {
    if (!node || callbacks.shouldStop() || steps >= MAX_STEPS) return;
    if (node.type !== 'blueprintNode') return;

    steps++;
    const data = node.data as BlueprintNodeData;
    callbacks.onActiveNode(node.id);
    await new Promise((r) => setTimeout(r, 150));

    if (callbacks.shouldStop()) return;

    switch (data.kind) {
      case 'runner_step':
      case 'runner_jump':
      case 'runner_take':
        pushLog('exec',data.kind);
        await runNode(findNextByHandle(node.id,'exec'));
        break;
      case 'event_begin_play': {
        await runNode(findNextByHandle(node.id, 'exec'));
        break;
      }
      case 'branch': {
        const cond = Boolean(resolveDataInput(node.id, 'condition', 'bool', nodes, edges));
        pushLog('exec', `Branch evaluated Condition = ${cond ? 'TRUE' : 'FALSE'}`);
        await runNode(findNextByHandle(node.id, cond ? 'true' : 'false'));
        break;
      }
      case 'sequence': {
        pushLog('exec', 'Sequence -> Then 0');
        await runNode(findNextByHandle(node.id, 'then0'));
        pushLog('exec', 'Sequence -> Then 1');
        await runNode(findNextByHandle(node.id, 'then1'));
        break;
      }
      case 'delay': {
        const rawDur = Number(resolveDataInput(node.id, 'duration', 'float', nodes, edges)) || 0.4;
        const ms = Math.max(200, Math.min(1000, Math.round(rawDur * 1000)));
        pushLog('exec', `Delay (${rawDur}s)...`);
        await new Promise((r) => setTimeout(r, ms));
        await runNode(findNextByHandle(node.id, 'completed'));
        break;
      }
      case 'print_string': {
        const msg = String(resolveDataInput(node.id, 'message', 'string', nodes, edges) || 'Hello UE5!');
        pushLog('print', `LogBlueprintUserMessages: ${msg}`);
        await runNode(findNextByHandle(node.id, 'exec'));
        break;
      }
      case 'add_impulse': {
        const imp = String(resolveDataInput(node.id, 'impulse', 'vector', nodes, edges) || '(0, 0, 500)');
        pushLog('print', `Applied Physics Impulse ${imp}`);
        await runNode(findNextByHandle(node.id, 'exec'));
        break;
      }
      case 'set_actor_location': {
        const loc = String(resolveDataInput(node.id, 'location', 'vector', nodes, edges) || '(100, 0, 250)');
        pushLog('print', `Actor moved to ${loc}`);
        await runNode(findNextByHandle(node.id, 'exec'));
        break;
      }
      case 'flip_flop': {
        pushLog('exec', 'FlipFlop -> A');
        await runNode(findNextByHandle(node.id, 'a'));
        break;
      }
      case 'for_loop': {
        const count = Math.min(5, Math.max(0, Math.round(Number(data.values.lastIndex ?? 2))));
        for (let i = 0; i <= count; i++) {
          if (callbacks.shouldStop()) break;
          pushLog('exec', `ForLoop Iteration ${i}`);
          await runNode(findNextByHandle(node.id, 'body'));
        }
        await runNode(findNextByHandle(node.id, 'completed'));
        break;
      }
      default:
        break;
    }
  };

  await runNode(beginNode);
  callbacks.onActiveNode(null);
  pushLog('info', '[PIE] Execution finished.');
  return logs;
}

export function evaluateBlueprintTests(
  nodes: BlueprintFlowNode[],
  edges: Edge[],
  compiled: boolean,
  logs: BlueprintLogEntry[],
  specs?: BlueprintTestSpec[]
): { passed: boolean; results: BlueprintTestResult[]; actorSim: BlueprintActorSim } {
  const printLogs = logs.filter((l) => l.type === 'print');
  const impulseFired = printLogs.some((l) => l.message.includes('Physics Impulse'));
  const actorMoved = printLogs.some((l) => l.message.includes('Actor moved'));
  const lastPrint = printLogs.length > 0 ? printLogs[printLogs.length - 1].message : null;

  const activeSpecs: BlueprintTestSpec[] =
    specs && specs.length > 0
      ? specs
      : [
          { id: 'def-compile', label: 'Blueprint compiles cleanly', kind: 'compiled' },
          { id: 'def-wire', label: 'At least 1 wire connected', kind: 'minEdges', value: 1 },
          { id: 'def-print', label: 'Execution produces Output Log', kind: 'minPrints', value: 1 },
        ];

  const results: BlueprintTestResult[] = activeSpecs.map((spec) => {
    switch (spec.kind) {
      case 'course': {
        const result = playCourse(String(spec.value),logs);
        return {id:spec.id,label:spec.label,passed:compiled && result.won,detail:result.detail};
      }
      case 'compiled':
        return {
          id: spec.id,
          label: spec.label,
          passed: compiled,
          detail: compiled ? 'Compiled with 0 errors' : 'Fix incompatible wires and Compile',
        };
      case 'hasNode': {
        const kind = String(spec.value ?? '');
        const found = nodes.some(
          (n) => n.type === 'blueprintNode' && (n.data as BlueprintNodeData).kind === kind
        );
        return {
          id: spec.id,
          label: spec.label,
          passed: found,
          detail: found ? `Found ${kind} node` : `Add a ${kind.replace(/_/g, ' ')} node`,
        };
      }
      case 'minEdges': {
        const min = Number(spec.value ?? 1);
        const ok = edges.length >= min;
        return {
          id: spec.id,
          label: spec.label,
          passed: ok,
          detail: ok ? `${edges.length} wire(s) connected` : `Connect at least ${min} wire(s)`,
        };
      }
      case 'minPrints': {
        const min = Number(spec.value ?? 1);
        const ok = printLogs.length >= min;
        return {
          id: spec.id,
          label: spec.label,
          passed: ok,
          detail: ok
            ? `${printLogs.length} runtime output(s) logged`
            : `Wire Event BeginPlay to an action node (Print String / Impulse / Location)`,
        };
      }
      case 'impulseFired':
        return {
          id: spec.id,
          label: spec.label,
          passed: impulseFired,
          detail: impulseFired ? 'Physics Impulse triggered!' : 'Wire Event BeginPlay → Add Impulse',
        };
      case 'actorMoved':
        return {
          id: spec.id,
          label: spec.label,
          passed: actorMoved,
          detail: actorMoved ? 'Actor teleported cleanly!' : 'Wire Event BeginPlay → Set Actor Location',
        };
      case 'hasComment': {
        const found = nodes.some((n) => n.type === 'commentNode');
        return {
          id: spec.id,
          label: spec.label,
          passed: found,
          detail: found ? 'Comment Box documented' : 'Press C to wrap nodes in a Comment Box',
        };
      }
      default:
        return { id: spec.id, label: spec.label, passed: true, detail: 'OK' };
    }
  });

  return {
    passed: results.length > 0 && results.every((r) => r.passed),
    results,
    actorSim: { jumped: impulseFired, moved: actorMoved, lastPrint },
  };
}
