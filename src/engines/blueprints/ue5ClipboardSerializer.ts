import type { BlueprintDocument } from './blueprintFile';
import {
  GraphIndex,
  INPUT_EVENTS,
  LIMITS,
  buildComment,
  buildNode,
  collectVariables,
  isVariableName,
  linkNodes,
  nodeData,
  previewDifferences,
  type RawWire,
  type VariableType,
} from './documentParts';
import { parseVector } from './blueprintVm';
import { runnerNodes } from './runner';
import type { BlueprintFlowNode, BlueprintNodeKind } from './types';

/**
 * Unreal copies graph nodes to the clipboard as text. toT3D writes that text, fromT3D reads it.
 * Class, function, pin and property names were checked against the Unreal Engine 5.7 headers and by
 * pasting exported graphs into a real Blueprint and compiling it.
 */

/* ---------- Unreal names ---------- */

const EVENT = '/Script/BlueprintGraph.K2Node_Event';
const CALL = '/Script/BlueprintGraph.K2Node_CallFunction';
const MACRO = '/Script/BlueprintGraph.K2Node_MacroInstance';
const COMMENT = '/Script/UnrealEd.EdGraphNode_Comment';
const MACROS = '/Engine/EditorBlueprintResources/StandardMacros.StandardMacros';
const MACRO_GUID = { ForLoop: '55C904AF4B45FE1761FB55A8DB9FB801', FlipFlop: 'BFFFAAE4434E166F549665AD1AA89B60' };
const ACTOR = '/Script/Engine.Actor';
const SYSTEM = '/Script/Engine.KismetSystemLibrary';
const MATH = '/Script/Engine.KismetMathLibrary';
const PRIMITIVE = '/Script/Engine.PrimitiveComponent';

const TIMELINE = '/Script/BlueprintGraph.K2Node_Timeline';
const SPAWN = '/Script/BlueprintGraph.K2Node_SpawnActorFromClass';

const ACTION_MARK = 'KeyCraft action: ';
const TIMELINE_MARK = 'KeyCraft Timeline Lerp, seconds: ';

type UePin =
  | 'exec' | 'bool' | 'double' | 'float' | 'int' | 'string' | 'vector' | 'primitive' | 'componentClass'
  | 'actor' | 'actorClass' | 'name' | 'names' | 'transform';

const PIN_TYPE: Record<UePin, [category: string, sub: string, object: string, container?: 'Array']> = {
  exec: ['exec', '', ''],
  bool: ['bool', '', ''],
  double: ['real', 'double', ''],
  float: ['real', 'float', ''],
  int: ['int', '', ''],
  string: ['string', '', ''],
  vector: ['struct', '', "/Script/CoreUObject.ScriptStruct'/Script/CoreUObject.Vector'"],
  primitive: ['object', '', `/Script/CoreUObject.Class'${PRIMITIVE}'`],
  componentClass: ['class', '', "/Script/CoreUObject.Class'/Script/Engine.ActorComponent'"],
  actor: ['object', '', `/Script/CoreUObject.Class'${ACTOR}'`],
  actorClass: ['class', '', `/Script/CoreUObject.Class'${ACTOR}'`],
  name: ['name', '', ''],
  names: ['name', '', '', 'Array'],
  transform: ['struct', '', "/Script/CoreUObject.ScriptStruct'/Script/CoreUObject.Transform'"],
};

/* ---------- Writing ---------- */

interface OutPin {
  name: string;
  out: boolean;
  type: UePin;
  value: string;
  object: string;
  /** Unreal's own default. Without it, a pasted "false" counts as unset and turns back into "true". */
  original: string;
  links: { node: OutNode; pin: OutPin }[];
}

interface OutNode {
  cls: string;
  name: string;
  key: string;
  props: string[];
  pins: OutPin[];
  x: number;
  y: number;
}

/** Stable 128-bit id as 32 hex digits, so the same graph always gives the same text. */
function hexId(text: string): string {
  let id = '';
  for (let part = 0; part < 4; part++) {
    let hash = (0x811c9dc5 ^ (part * 0x9e3779b1)) >>> 0;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b) >>> 0;
    id += ((hash ^ (hash >>> 13)) >>> 0).toString(16).padStart(8, '0');
  }
  return id.toUpperCase();
}

function quote(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/[\0-\x1f\x7f]/g, '');
  return `"${escaped}"`;
}

const vectorText = (value: string) =>
  parseVector(value)
    .map((n) => n.toFixed(6))
    .join(',');

const numberText = (value: unknown) => {
  const n = Number(value) || 0;
  return Number.isInteger(n) && Math.abs(n) < 1e15 ? n.toFixed(6) : String(n);
};

export function toT3D(doc: BlueprintDocument): { text: string; warnings: string[] } {
  const graph = new GraphIndex(doc);
  const warnings = previewDifferences(graph);
  const counts = new Map<string, number>();
  const all: OutNode[] = [];
  /** Our node id and handle → the Unreal pin that stands for it. */
  const pinOf = new Map<string, { node: OutNode; pin: OutPin }>();

  const add = (cls: string, key: string, x: number, y: number, props: string[]): OutNode => {
    const short = cls.split('.')[1];
    const number = counts.get(short) ?? 0;
    counts.set(short, number + 1);
    const node = { cls, key, name: `${short}_${number}`, props, pins: [], x: Math.round(x), y: Math.round(y) };
    all.push(node);
    return node;
  };
  const pin = (node: OutNode, out: boolean, type: UePin, name: string, value = '', object = '', original = ''): OutPin => {
    const created = { name, out, type, value, object, original, links: [] };
    node.pins.push(created);
    return created;
  };
  const link = (a: { node: OutNode; pin: OutPin }, b: { node: OutNode; pin: OutPin }) => {
    a.pin.links.push(b);
    b.pin.links.push(a);
  };
  const functionRef = (owner: string, name: string) =>
    `FunctionReference=(MemberParent="/Script/CoreUObject.Class'${owner}'",MemberName="${name}")`;
  const selfFunctionRef = (name: string) =>
    // An Actor function called on this Blueprint itself.
    `FunctionReference=(MemberParent="/Script/CoreUObject.Class'${ACTOR}'",MemberName="${name}",bSelfContext=False)`;

  const convert = (source: BlueprintFlowNode) => {
    const { kind, values } = nodeData(source);
    const { x, y } = source.position;
    const make = (cls: string, props: string[]) => add(cls, source.id, x, y, props);
    const map = (handle: string, node: OutNode, target: OutPin) =>
      pinOf.set(`${source.id} ${handle}`, { node, pin: target });
    const execIn = (node: OutNode) => map('in:exec:exec', node, pin(node, false, 'exec', 'execute'));
    const execOut = (node: OutNode) => map('out:exec:exec', node, pin(node, true, 'exec', 'then'));

    const input = INPUT_EVENTS[kind];
    if (input) {
      const node = make('/Script/BlueprintGraph.K2Node_InputKey', [`InputKey=${input.unreal}`]);
      map(kind === 'input_jump' ? 'out:exec:pressed' : 'out:exec:exec', node, pin(node, true, 'exec', 'Pressed'));
      map('out:exec:released', node, pin(node, true, 'exec', 'Released'));
      return;
    }
    switch (kind) {
      case 'event_begin_play':
      case 'event_tick': {
        const tick = kind === 'event_tick';
        const node = make(EVENT, [
          `EventReference=(MemberParent="/Script/CoreUObject.Class'${ACTOR}'",MemberName="${tick ? 'ReceiveTick' : 'ReceiveBeginPlay'}")`,
          'bOverrideFunction=True',
        ]);
        execOut(node);
        if (tick) map('out:float:delta', node, pin(node, true, 'float', 'DeltaSeconds'));
        return;
      }
      case 'event_begin_overlap': {
        const node = make(EVENT, [
          `EventReference=(MemberParent="/Script/CoreUObject.Class'${ACTOR}'",MemberName="ReceiveActorBeginOverlap")`,
          'bOverrideFunction=True',
        ]);
        execOut(node);
        const other = pin(node, true, 'actor', 'OtherActor');
        if (!doc.edges.some((edge) => edge.source === source.id && edge.sourceHandle === 'out:string:otherTag')) return;
        // Unreal passes the other actor. Its first tag is what KeyCraft calls Other Tag.
        const tags = add('/Script/BlueprintGraph.K2Node_VariableGet', `${source.id} tags`, x + 40, y + 130, [
          `VariableReference=(MemberParent="/Script/CoreUObject.Class'${ACTOR}'",MemberName="Tags")`,
          'SelfContextInfo=NotSelfContext',
        ]);
        link({ node, pin: other }, { node: tags, pin: pin(tags, false, 'actor', 'self') });
        const first = add('/Script/BlueprintGraph.K2Node_GetArrayItem', `${source.id} first`, x + 200, y + 130, ['bReturnByRefDesired=False']);
        link({ node: tags, pin: pin(tags, true, 'names', 'Tags') }, { node: first, pin: pin(first, false, 'names', 'Array') });
        pin(first, false, 'int', 'Dimension 1', '0');
        const text = add(CALL, `${source.id} text`, x + 330, y + 130, ['bIsPureFunc=True', functionRef('/Script/Engine.KismetStringLibrary', 'Conv_NameToString')]);
        link({ node: first, pin: pin(first, true, 'name', 'Output') }, { node: text, pin: pin(text, false, 'name', 'InName') });
        map('out:string:otherTag', text, pin(text, true, 'string', 'ReturnValue'));
        return;
      }
      case 'timeline_lerp': {
        // Pasting this makes Unreal create an empty timeline. Its track cannot travel in the text, but
        // the Alpha pin keeps its wire until a track with that name exists.
        const node = make(TIMELINE, [
          `TimelineName="TimelineLerp_${counts.get('K2Node_Timeline') ?? 0}"`,
          `TimelineGuid=${hexId(`timeline ${source.id}`)}`,
          `NodeComment=${quote(TIMELINE_MARK + (Number(values.duration) || 0))}`,
          'bCommentBubbleVisible=True',
        ]);
        map('in:exec:exec', node, pin(node, false, 'exec', 'PlayFromStart'));
        map('out:exec:update', node, pin(node, true, 'exec', 'Update'));
        map('out:exec:finished', node, pin(node, true, 'exec', 'Finished'));
        map('out:float:alpha', node, pin(node, true, 'float', 'Alpha'));
        return;
      }
      case 'spawn_energy_pulse': {
        const node = make(SPAWN, [`NodeComment=${quote(ACTION_MARK + kind)}`, 'bCommentBubbleVisible=True']);
        execIn(node);
        execOut(node);
        pin(node, false, 'actorClass', 'Class', '', ACTOR);
        const where = pin(node, false, 'transform', 'SpawnTransform');
        pin(node, true, 'actor', 'ReturnValue');
        const find = add(CALL, `${source.id} transform`, x - 260, y + 90, ['bIsPureFunc=True', 'bIsConstFunc=True', selfFunctionRef('GetTransform')]);
        link({ node: find, pin: pin(find, true, 'transform', 'ReturnValue') }, { node, pin: where });
        return;
      }
      case 'vector_lerp': {
        const node = make(CALL, ['bIsPureFunc=True', functionRef(MATH, 'VLerp')]);
        map('in:vector:from', node, pin(node, false, 'vector', 'A', vectorText(String(values.from))));
        map('in:vector:to', node, pin(node, false, 'vector', 'B', vectorText(String(values.to))));
        map('in:float:alpha', node, pin(node, false, 'float', 'Alpha', numberText(values.alpha)));
        map('out:vector:result', node, pin(node, true, 'vector', 'ReturnValue'));
        return;
      }
      case 'branch': {
        const node = make('/Script/BlueprintGraph.K2Node_IfThenElse', []);
        execIn(node);
        map('in:bool:condition', node, pin(node, false, 'bool', 'Condition', values.condition ? 'true' : 'false', '', 'true'));
        map('out:exec:true', node, pin(node, true, 'exec', 'then'));
        map('out:exec:false', node, pin(node, true, 'exec', 'else'));
        return;
      }
      case 'sequence': {
        const node = make('/Script/BlueprintGraph.K2Node_ExecutionSequence', []);
        execIn(node);
        map('out:exec:then0', node, pin(node, true, 'exec', 'then_0'));
        map('out:exec:then1', node, pin(node, true, 'exec', 'then_1'));
        return;
      }
      case 'delay': {
        const node = make(CALL, [functionRef(SYSTEM, 'Delay')]);
        execIn(node);
        map('out:exec:completed', node, pin(node, true, 'exec', 'then'));
        map('in:float:duration', node, pin(node, false, 'float', 'Duration', numberText(Number(values.duration) || 0.4), '', '0.2'));
        return;
      }
      case 'for_loop':
      case 'flip_flop': {
        const macro = kind === 'for_loop' ? 'ForLoop' : 'FlipFlop';
        const node = make(MACRO, [
          `MacroGraphReference=(MacroGraph="/Script/Engine.EdGraph'${MACROS}:${macro}'",GraphBlueprint="/Script/Engine.Blueprint'${MACROS}'",GraphGuid=${MACRO_GUID[macro]})`,
        ]);
        if (kind === 'flip_flop') {
          // This macro input has no name in Unreal, and a wrong name would drop the wire.
          map('in:exec:exec', node, pin(node, false, 'exec', ''));
          map('out:exec:a', node, pin(node, true, 'exec', 'A'));
          map('out:exec:b', node, pin(node, true, 'exec', 'B'));
          pin(node, true, 'bool', 'IsA');
          return;
        }
        execIn(node);
        pin(node, false, 'int', 'FirstIndex', '0');
        const last = pin(node, false, 'int', 'LastIndex', String(Math.round(Number(values.lastIndex) || 0)));
        map('out:exec:body', node, pin(node, true, 'exec', 'LoopBody'));
        pin(node, true, 'int', 'Index');
        map('out:exec:completed', node, pin(node, true, 'exec', 'Completed'));
        if (graph.source(source, 'float', 'lastIndex')) {
          // LastIndex is an integer in Unreal, so a float wire has to pass through Round.
          const round = add(CALL, `${source.id} round`, x - 200, y + 110, ['bIsPureFunc=True', functionRef(MATH, 'Round')]);
          map('in:float:lastIndex', round, pin(round, false, 'double', 'A'));
          link({ node: round, pin: pin(round, true, 'int', 'ReturnValue') }, { node, pin: last });
        }
        return;
      }
      case 'print_string': {
        const node = make(CALL, [functionRef(SYSTEM, 'PrintString')]);
        execIn(node);
        execOut(node);
        map('in:string:message', node, pin(node, false, 'string', 'InString', String(values.message || 'Hello UE5!'), '', 'Hello'));
        return;
      }
      case 'add_impulse': {
        const node = make(CALL, [functionRef(PRIMITIVE, 'AddImpulse')]);
        execIn(node);
        execOut(node);
        const target = pin(node, false, 'primitive', 'self');
        map('in:vector:impulse', node, pin(node, false, 'vector', 'Impulse', vectorText(String(values.impulse || '(0, 0, 500)'))));
        // The preview treats an impulse as a change of velocity, which is what this flag asks for.
        pin(node, false, 'bool', 'bVelChange', 'true');
        // AddImpulse belongs to a component. This finds the actor's first physics-capable one.
        const find = add(CALL, `${source.id} component`, x - 260, y + 90, [
          'bIsPureFunc=True',
          'bIsConstFunc=True',
          selfFunctionRef('GetComponentByClass'),
        ]);
        pin(find, false, 'componentClass', 'ComponentClass', '', PRIMITIVE);
        link({ node: find, pin: pin(find, true, 'primitive', 'ReturnValue') }, { node, pin: target });
        return;
      }
      case 'set_actor_location': {
        const node = make(CALL, [selfFunctionRef('K2_SetActorLocation')]);
        execIn(node);
        execOut(node);
        map('in:vector:location', node, pin(node, false, 'vector', 'NewLocation', vectorText(String(values.location || '(100, 0, 250)'))));
        pin(node, false, 'bool', 'bSweep', 'false');
        pin(node, false, 'bool', 'bTeleport', 'true');
        return;
      }
      case 'get_actor_location': {
        const node = make(CALL, ['bIsPureFunc=True', 'bIsConstFunc=True', selfFunctionRef('K2_GetActorLocation')]);
        map('out:vector:location', node, pin(node, true, 'vector', 'ReturnValue'));
        return;
      }
      case 'float_gt': {
        const node = make(CALL, ['bIsPureFunc=True', functionRef(MATH, 'Greater_DoubleDouble')]);
        map('in:float:a', node, pin(node, false, 'double', 'A', numberText(values.a)));
        map('in:float:b', node, pin(node, false, 'double', 'B', numberText(values.b)));
        map('out:bool:result', node, pin(node, true, 'bool', 'ReturnValue'));
        return;
      }
      case 'pure_boolean': {
        const node = make(CALL, ['bIsPureFunc=True', functionRef(SYSTEM, 'MakeLiteralBool')]);
        pin(node, false, 'bool', 'Value', values.value ? 'true' : 'false');
        map('out:bool:value', node, pin(node, true, 'bool', 'ReturnValue'));
        return;
      }
      case 'get_var':
      case 'set_var': {
        const set = kind === 'set_var';
        const name = String(values.name);
        const type = values.type as VariableType;
        const uePin: UePin = type === 'float' ? 'double' : type;
        const value = type === 'float' ? numberText(values.value) : type === 'bool' ? String(Boolean(values.value)) : String(values.value ?? '');
        const node = make(`/Script/BlueprintGraph.K2Node_Variable${set ? 'Set' : 'Get'}`, [
          `VariableReference=(MemberName="${name}",bSelfContext=True)`,
        ]);
        if (set) {
          execIn(node);
          execOut(node);
          map(`in:${type}:value`, node, pin(node, false, uePin, name, value));
          pin(node, true, uePin, 'Output_Get');
        } else map(`out:${type}:value`, node, pin(node, true, uePin, name, value));
        return;
      }
      default: {
        // Course actions have no Unreal function. A Print String keeps the graph compiling, and the
        // comment lets fromT3D restore the original node.
        const title = runnerNodes.find(([action]) => action === kind)?.[1] ?? kind;
        const node = make(CALL, [
          functionRef(SYSTEM, 'PrintString'),
          `NodeComment=${quote(ACTION_MARK + kind)}`,
          'bCommentBubbleVisible=True',
        ]);
        execIn(node);
        execOut(node);
        pin(node, false, 'string', 'InString', title);
      }
    }
  };

  for (const node of doc.nodes) {
    if (node.type !== 'commentNode') {
      convert(node);
      continue;
    }
    add(COMMENT, node.id, node.position.x, node.position.y, [
      `NodeWidth=${Math.round(Number(node.width ?? node.style?.width ?? 320)) || 320}`,
      `NodeHeight=${Math.round(Number(node.height ?? node.style?.height ?? 200)) || 200}`,
      `NodeComment=${quote(String(node.data.title ?? ''))}`,
    ]);
  }

  const taken = new Set<string>();
  for (const { source, sourceHandle, target, targetHandle } of doc.edges) {
    const from = pinOf.get(`${source} ${sourceHandle}`);
    const to = pinOf.get(`${target} ${targetHandle}`);
    const slot = String(sourceHandle).startsWith('out:exec') ? `${source} ${sourceHandle}` : `${target} ${targetHandle}`;
    if (!from || !to || taken.has(slot)) continue;
    taken.add(slot);
    link(from, to);
  }

  const kinds = new Set<BlueprintNodeKind>(graph.nodes.map((node) => nodeData(node).kind));
  const names = Object.entries(doc.variables).map(([name, type]) => `${name} (${{ float: 'Float', string: 'String', bool: 'Boolean' }[type]})`);
  if (names.length) warnings.push(`Create these variables in the Unreal Blueprint before you compile: ${names.join(', ')}.`);
  if (kinds.has('add_impulse'))
    warnings.push('Add Impulse needs an Actor with a Static Mesh that has Simulate Physics turned on. "Vel Change" is on, so mass does not matter.');
  if (Object.keys(INPUT_EVENTS).some((kind) => kinds.has(kind as BlueprintNodeKind)))
    warnings.push('Input keys only reach an Actor when its Auto Receive Input is set to Player 0.');
  if ([...kinds].some((kind) => kind.startsWith('runner_')))
    warnings.push('Course actions exist only in KeyCraft. They were exported as Print String nodes.');
  const timelines = graph.ofKind('timeline_lerp');
  if (timelines.length) {
    const lengths = [...new Set(timelines.map((node) => Number(nodeData(node).values.duration) || 0))].join(', ');
    warnings.push(
      `Unreal cannot paste the curve of a Timeline. Open each pasted Timeline, set its length to the seconds in its comment (${lengths}), and add a float track named Alpha with a key of 0 at the start and 1 at the end. The Alpha wire reconnects then. Until you do, Unreal shows an error on the node.`
    );
    if (timelines.some((node) => graph.source(node, 'float', 'duration')))
      warnings.push('A Timeline has no Duration pin in Unreal, so the wire on Duration was left out.');
  }
  if (kinds.has('spawn_energy_pulse'))
    warnings.push('Spawn Energy Pulse became Spawn Actor from Class. Make a projectile Blueprint with a Projectile Movement component and choose it as the Class. It has to destroy your targets itself.');
  if (kinds.has('event_begin_overlap'))
    warnings.push('Event ActorBeginOverlap needs Generate Overlap Events on both actors and an Overlap response. Give each crystal, drone and goal an Actor Tag: Crystal, Hazard or Goal.');
  if (graph.ofKind('event_begin_play').length > 1)
    warnings.push('Unreal allows one Event BeginPlay. Only the first one runs here, so remove the others.');

  const pinId = (node: OutNode, target: OutPin) => hexId(`pin ${node.key} ${node.name} ${target.out ? 'out' : 'in'} ${target.name}`);
  const writePin = (node: OutNode, item: OutPin) => {
    const [category, sub, object, container = 'None'] = PIN_TYPE[item.type];
    const parts = [
      `PinId=${pinId(node, item)}`,
      ...(item.name ? [`PinName=${quote(item.name)}`] : []),
      ...(item.out ? ['Direction="EGPD_Output"'] : []),
      `PinType.PinCategory="${category}"`,
      `PinType.PinSubCategory="${sub}"`,
      `PinType.PinSubCategoryObject=${object ? quote(object) : 'None'}`,
      'PinType.PinSubCategoryMemberReference=()',
      'PinType.PinValueType=()',
      `PinType.ContainerType=${container}`,
      'PinType.bIsReference=False',
      'PinType.bIsConst=False',
      'PinType.bIsWeakPointer=False',
      'PinType.bIsUObjectWrapper=False',
      'PinType.bSerializeAsSinglePrecisionFloat=False',
      ...(item.value ? [`DefaultValue=${quote(item.value)}`] : []),
      ...(item.original ? [`AutogeneratedDefaultValue=${quote(item.original)}`] : []),
      ...(item.object ? [`DefaultObject=${quote(item.object)}`] : []),
      ...(item.links.length ? [`LinkedTo=(${item.links.map((to) => `${to.node.name} ${pinId(to.node, to.pin)},`).join('')})`] : []),
      `PersistentGuid=${'0'.repeat(32)}`,
      'bHidden=False',
      'bNotConnectable=False',
      'bDefaultValueIsReadOnly=False',
      'bDefaultValueIsIgnored=False',
      'bAdvancedView=False',
      'bOrphanedPin=False',
    ];
    return `   CustomProperties Pin (${parts.join(',')},)`;
  };
  const text = all
    .map((node) =>
      [
        `Begin Object Class=${node.cls} Name="${node.name}"`,
        ...node.props.map((prop) => `   ${prop}`),
        `   NodePosX=${node.x}`,
        `   NodePosY=${node.y}`,
        `   NodeGuid=${hexId(`node ${node.key} ${node.name}`)}`,
        ...node.pins.map((item) => writePin(node, item)),
        'End Object',
      ].join('\n')
    )
    .join('\n');
  return { text: text ? `${text}\n` : '', warnings };
}

/* ---------- Reading ---------- */

interface InPin {
  id: string;
  name: string;
  out: boolean;
  category: string;
  value: string | undefined;
  links: string[];
}

interface InNode {
  cls: string;
  name: string;
  props: Map<string, string>;
  pins: InPin[];
}

/** Splits "a=1,b=(c,d),e=\"x,y\"" at its top-level commas. */
function splitFields(text: string): string[] {
  const fields: string[] = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '\\') i++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (char === ',' && depth === 0) {
      fields.push(text.slice(start, i));
      start = i + 1;
    }
  }
  fields.push(text.slice(start));
  return fields.map((field) => field.trim()).filter(Boolean);
}

function unquote(text: string): string {
  if (!text.startsWith('"')) return text;
  return text
    .slice(1, text.endsWith('"') && text.length > 1 ? -1 : undefined)
    .replace(/\\(.)/g, (_, char: string) => ({ n: '\n', r: '\r', t: '\t' })[char] ?? char);
}

function readFields(text: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const field of splitFields(text)) {
    const equals = field.indexOf('=');
    if (equals > 0) fields.set(field.slice(0, equals).trim(), field.slice(equals + 1).trim());
  }
  return fields;
}

function readObjects(text: string): InNode[] {
  const objects: InNode[] = [];
  let current: InNode | null = null;
  let depth = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^Begin Object\b/i.test(line)) {
      // Nested objects are templates that belong to the node around them.
      if (++depth > 1) continue;
      const cls = /\bClass=("?)([^\s"]+)\1/.exec(line)?.[2] ?? '';
      const name = /\bName="?([^\s"]+)"?/.exec(line)?.[1] ?? '';
      if (!cls || !name) throw new Error('The Unreal text has a node without a class or a name.');
      current = { cls: cls.replace(/^.*[./]/, '').replace(/'$/, ''), name, props: new Map(), pins: [] };
      objects.push(current);
      if (objects.length > LIMITS.nodes * 2) throw new Error(`The graph has more than ${LIMITS.nodes} nodes.`);
    } else if (/^End Object\b/i.test(line)) {
      if (--depth < 0) throw new Error('The Unreal text is damaged: an End Object has no beginning.');
      if (depth === 0) current = null;
    } else if (current && depth === 1) {
      // The s flag matters: a text value can hold U+2028.
      const pin = /^CustomProperties Pin \(([\s\S]*)\)$/.exec(line);
      if (pin) {
        const fields = readFields(pin[1]);
        const links = fields.get('LinkedTo');
        current.pins.push({
          id: (fields.get('PinId') ?? '').toUpperCase(),
          name: unquote(fields.get('PinName') ?? ''),
          out: unquote(fields.get('Direction') ?? '') === 'EGPD_Output',
          category: unquote(fields.get('PinType.PinCategory') ?? ''),
          value: fields.has('DefaultValue') ? unquote(fields.get('DefaultValue')!) : undefined,
          links: links
            ? splitFields(links.replace(/^\(|\)$/g, '')).map((item) => {
                const [node, id = ''] = item.split(/\s+/);
                return `${node} ${id.toUpperCase()}`;
              })
            : [],
        });
      } else {
        const equals = line.indexOf('=');
        if (equals > 0) current.props.set(line.slice(0, equals).trim(), line.slice(equals + 1).trim());
      }
    }
  }
  if (depth !== 0) throw new Error('The Unreal text is cut off. Copy the nodes again.');
  return objects;
}

const memberName = (reference = '') => /\bMemberName="?([^",)]+)"?/.exec(reference)?.[1] ?? '';

/** Converters and helpers that have no KeyCraft node. A wire continues on their other side. */
const PASS_THROUGH: Record<string, [input: string, output: string]> = {
  Round: ['A', 'ReturnValue'],
  FTrunc: ['A', 'ReturnValue'],
  FFloor: ['A', 'ReturnValue'],
  Conv_DoubleToFloat: ['InDouble', 'ReturnValue'],
  Conv_FloatToDouble: ['InFloat', 'ReturnValue'],
  Conv_NameToString: ['InName', 'ReturnValue'],
};

/** Nodes that only find the target of Add Impulse or the place to spawn. KeyCraft always uses the actor itself. */
const TARGET_HELPERS = ['GetComponentByClass', 'K2_GetRootComponent', 'GetTransform'];

const VECTOR_FALLBACK = '(0, 0, 0)';

export function fromT3D(text: string): { doc: BlueprintDocument; warnings: string[] } {
  if (typeof text !== 'string' || !text.trim()) throw new Error('There is no text to import.');
  if (text.length > LIMITS.text) throw new Error('The Unreal text is too large to import.');
  const objects = readObjects(text);
  if (!objects.length) throw new Error('This is not Unreal Engine node text. Select nodes in Unreal and press Ctrl+C.');

  const warnings: string[] = [];
  const skipped = new Map<string, number>();
  const nodes: BlueprintFlowNode[] = [];
  /** Unreal node and pin id → our node and handle. */
  const handles = new Map<string, { node: string; handle: string }>();
  /** Unreal pin → the pin on the other side of a pass-through node. */
  const through = new Map<string, string>();
  const names = new Set<string>();

  const convert = (item: InNode) => {
    if (names.has(item.name)) throw new Error(`The Unreal text has two nodes named "${item.name.slice(0, 60)}".`);
    names.add(item.name);
    const number = (key: string) => Number(item.props.get(key) ?? 0);
    const position = { x: number('NodePosX'), y: number('NodePosY') };
    const id = `ue-${item.name}`.slice(0, 200);
    const pin = (name: string, out = false) =>
      item.pins.find((entry) => entry.out === out && entry.name.toLowerCase() === name.toLowerCase());
    const key = (entry: InPin) => `${item.name} ${entry.id}`;
    const skip = (label: string) => void skipped.set(label, (skipped.get(label) ?? 0) + 1);
    const pass = (input: string, output: string) => {
      const a = pin(input);
      const b = pin(output, true);
      if (a && b) through.set(key(a), key(b)).set(key(b), key(a));
    };
    const ignored = (name: string, note: string, out = true) => {
      if (pin(name, out)?.links.length) warnings.push(note);
    };
    const vector = (name: string) => {
      const value = pin(name)?.value;
      return value ? `(${parseVector(value).join(', ')})` : VECTOR_FALLBACK;
    };
    const real = (name: string, fallback: number) => {
      const value = Number(pin(name)?.value || fallback);
      return Number.isFinite(value) ? value : fallback;
    };
    const flag = (name: string) => pin(name)?.value?.toLowerCase() === 'true';
    /** pins: [our handle, Unreal pin name] */
    const make = (kind: BlueprintNodeKind, values: Record<string, unknown>, pins: [string, string][]) => {
      nodes.push(buildNode({ id, kind, position, values }, warnings));
      for (const [handle, name] of pins) {
        const target = pin(name, handle.startsWith('out:'));
        if (target) handles.set(key(target), { node: id, handle });
      }
    };
    const execution: [string, string][] = [
      ['in:exec:exec', 'execute'],
      ['out:exec:exec', 'then'],
    ];

    switch (item.cls) {
      case 'EdGraphNode_Comment':
        nodes.push(
          buildComment({
            id,
            position,
            title: unquote(item.props.get('NodeComment') ?? '"Comment"'),
            width: item.props.get('NodeWidth') ?? 400,
            height: item.props.get('NodeHeight') ?? 100,
          })
        );
        return;
      case 'K2Node_Knot':
        return pass('InputPin', 'OutputPin');
      case 'K2Node_Event': {
        const event = memberName(item.props.get('EventReference'));
        if (event === 'ReceiveBeginPlay') return make('event_begin_play', {}, [['out:exec:exec', 'then']]);
        if (event === 'ReceiveTick')
          return make('event_tick', {}, [
            ['out:exec:exec', 'then'],
            ['out:float:delta', 'DeltaSeconds'],
          ]);
        if (event === 'ReceiveActorBeginOverlap')
          return make('event_begin_overlap', {}, [
            ['out:exec:exec', 'then'],
            ['out:string:otherTag', 'OtherActor'],
          ]);
        return skip(event ? `Event ${event.replace(/^Receive/, '')}` : 'Event');
      }
      case 'K2Node_InputAction':
        if (/jump/i.test(item.props.get('InputActionName') ?? ''))
          return make('input_jump', {}, [
            ['out:exec:pressed', 'Pressed'],
            ['out:exec:released', 'Released'],
          ]);
        return skip('Input Action');
      case 'K2Node_InputKey': {
        const name = unquote(item.props.get('InputKey') ?? '');
        const kind = Object.entries(INPUT_EVENTS).find(([, input]) => input.unreal === name)?.[0] as BlueprintNodeKind;
        if (!kind) return skip(`Input key ${name}`);
        if (kind !== 'input_jump') ignored('Released', `The Released pin of key ${name} was left out.`);
        return make(kind, {}, [
          [kind === 'input_jump' ? 'out:exec:pressed' : 'out:exec:exec', 'Pressed'],
          ...(kind === 'input_jump' ? ([['out:exec:released', 'Released']] as [string, string][]) : []),
        ]);
      }
      case 'K2Node_IfThenElse':
        return make('branch', { condition: pin('Condition')?.value === undefined || flag('Condition') }, [
          ['in:exec:exec', 'execute'],
          ['in:bool:condition', 'Condition'],
          ['out:exec:true', 'then'],
          ['out:exec:false', 'else'],
        ]);
      case 'K2Node_ExecutionSequence':
        if (item.pins.some((entry) => /^then_(?!0$|1$)/i.test(entry.name) && entry.links.length))
          warnings.push('A Sequence had more than two connected outputs. Only Then 0 and Then 1 were kept.');
        return make('sequence', {}, [
          ['in:exec:exec', 'execute'],
          ['out:exec:then0', 'then_0'],
          ['out:exec:then1', 'then_1'],
        ]);
      case 'K2Node_MacroInstance': {
        const macro = /StandardMacros:(\w+)/.exec(item.props.get('MacroGraphReference') ?? '')?.[1] ?? 'custom';
        if (macro === 'FlipFlop') {
          ignored('IsA', 'The Is A pin of a FlipFlop was left out.');
          const input = item.pins.find((entry) => !entry.out && entry.category === 'exec');
          return make('flip_flop', {}, [
            ['in:exec:exec', input?.name ?? 'execute'],
            ['out:exec:a', 'A'],
            ['out:exec:b', 'B'],
          ]);
        }
        if (macro !== 'ForLoop') return skip(`${macro} macro`);
        ignored('Index', 'The Index pin of a ForLoop was left out.');
        if (real('FirstIndex', 0) !== 0 || pin('FirstIndex')?.links.length)
          warnings.push('A ForLoop did not start at 0. KeyCraft loops always do.');
        return make('for_loop', { lastIndex: real('LastIndex', 0) }, [
          ['in:exec:exec', 'execute'],
          ['in:float:lastIndex', 'LastIndex'],
          ['out:exec:body', 'LoopBody'],
          ['out:exec:completed', 'Completed'],
        ]);
      }
      case 'K2Node_GetArrayItem':
        return pass('Array', 'Output');
      case 'K2Node_SpawnActorFromClass':
        if (unquote(item.props.get('NodeComment') ?? '') !== `${ACTION_MARK}spawn_energy_pulse`) return skip('SpawnActorFromClass');
        return make('spawn_energy_pulse', {}, execution);
      case 'K2Node_Timeline': {
        const comment = unquote(item.props.get('NodeComment') ?? '');
        const ours = comment.startsWith(TIMELINE_MARK);
        if (!ours) warnings.push('Unreal does not copy the length of a Timeline. Set the Duration of each Timeline Lerp.');
        const track = pin('Alpha', true) ?? item.pins.find((entry) => entry.out && entry.category === 'real');
        const start = pin('PlayFromStart')?.links.length ? 'PlayFromStart' : 'Play';
        return make('timeline_lerp', { duration: ours ? Number(comment.slice(TIMELINE_MARK.length)) || 0 : 1 }, [
          ['in:exec:exec', start],
          ['out:exec:update', 'Update'],
          ['out:exec:finished', 'Finished'],
          ...(track ? ([['out:float:alpha', track.name]] as [string, string][]) : []),
        ]);
      }
      case 'K2Node_VariableGet':
      case 'K2Node_VariableSet': {
        const set = item.cls === 'K2Node_VariableSet';
        const original = memberName(item.props.get('VariableReference'));
        // The Tags of the other actor in an overlap.
        if (!set && original === 'Tags' && pin('self')?.links.length) return pass('self', 'Tags');
        const entry = pin(original, !set);
        const type = ({ real: 'float', float: 'float', double: 'float', int: 'float', string: 'string', bool: 'bool' } as const)[
          entry?.category ?? ''
        ];
        if (!type) return skip(`Variable ${original || 'without a name'}`);
        const name = original.replace(/\W/g, '_').replace(/^(?=\d)/, '_').slice(0, 64);
        if (!isVariableName(name)) return skip(`Variable ${original}`);
        if (name !== original) warnings.push(`Variable "${original}" was renamed to "${name}".`);
        if (entry!.category === 'int') warnings.push(`Variable "${name}" is an integer in Unreal. It was imported as a float.`);
        if (set) ignored('Output_Get', `The output value of Set ${name} was left out. Use a Get node.`);
        const value = type === 'float' ? real(original, 0) : type === 'bool' ? entry!.value?.toLowerCase() === 'true' : (entry!.value ?? '');
        const handle: [string, string] = [`${set ? 'in' : 'out'}:${type}:value`, original];
        // real() and flag() read input pins; a Get node keeps its value on the output pin.
        const kept = !set && type === 'float' ? Number(entry!.value) || 0 : value;
        return make(set ? 'set_var' : 'get_var', { name, type, value: kept }, set ? [...execution, handle] : [handle]);
      }
      case 'K2Node_PromotableOperator':
      case 'K2Node_CommutativeAssociativeBinaryOperator':
      case 'K2Node_CallFunction': {
        const name = memberName(item.props.get('FunctionReference'));
        const comment = unquote(item.props.get('NodeComment') ?? '');
        if (comment.startsWith(ACTION_MARK)) {
          const action = runnerNodes.find(([kind]) => kind === comment.slice(ACTION_MARK.length).trim())?.[0];
          if (action) return make(action, {}, execution);
        }
        if (Object.hasOwn(PASS_THROUGH, name)) return pass(...PASS_THROUGH[name]);
        if (TARGET_HELPERS.includes(name)) return;
        switch (name) {
          case 'PrintString':
            return make('print_string', { message: (pin('InString')?.value ?? '').slice(0, LIMITS.value) }, [
              ...execution,
              ['in:string:message', 'InString'],
            ]);
          case 'Delay':
            return make('delay', { duration: real('Duration', 0.2) }, [
              ['in:exec:exec', 'execute'],
              ['in:float:duration', 'Duration'],
              ['out:exec:completed', 'then'],
            ]);
          case 'AddImpulse':
            return make('add_impulse', { impulse: vector('Impulse') }, [...execution, ['in:vector:impulse', 'Impulse']]);
          case 'K2_SetActorLocation':
            return make('set_actor_location', { location: vector('NewLocation') }, [
              ...execution,
              ['in:vector:location', 'NewLocation'],
            ]);
          case 'VLerp':
            return make('vector_lerp', { from: vector('A'), to: vector('B'), alpha: real('Alpha', 0) }, [
              ['in:vector:from', 'A'],
              ['in:vector:to', 'B'],
              ['in:float:alpha', 'Alpha'],
              ['out:vector:result', 'ReturnValue'],
            ]);
          case 'K2_GetActorLocation':
            return make('get_actor_location', {}, [['out:vector:location', 'ReturnValue']]);
          case 'MakeLiteralBool':
            return make('pure_boolean', { value: flag('Value') }, [['out:bool:value', 'ReturnValue']]);
          case 'Greater_DoubleDouble':
          case 'Greater_FloatFloat':
          case 'Greater_IntInt':
            return make('float_gt', { a: real('A', 0), b: real('B', 0) }, [
              ['in:float:a', 'A'],
              ['in:float:b', 'B'],
              ['out:bool:result', 'ReturnValue'],
            ]);
        }
        return skip(name.replace(/^K2_/, '') || 'Function call');
      }
      default:
        return skip(item.cls.replace(/^K2Node_/, '') || 'Unknown node');
    }
  };
  objects.forEach(convert);
  if (!nodes.length) throw new Error('None of these Unreal nodes exist in KeyCraft.');
  if (nodes.length > LIMITS.nodes) throw new Error(`The graph has more than ${LIMITS.nodes} nodes.`);
  for (const [label, count] of skipped)
    warnings.push(`Skipped ${count > 1 ? `${count} × ` : ''}"${label.slice(0, 60)}": KeyCraft has no matching node.`);

  // Unreal writes every wire on both of its pins. Reading both also covers text that lost one side.
  const linked = new Map<string, Set<string>>();
  const connect = (a: string, b: string) => {
    if (!linked.has(a)) linked.set(a, new Set());
    linked.get(a)!.add(b);
  };
  for (const item of objects)
    for (const entry of item.pins)
      for (const other of entry.links) {
        connect(`${item.name} ${entry.id}`, other);
        connect(other, `${item.name} ${entry.id}`);
      }

  const wires: RawWire[] = [];
  let mismatched = 0;
  for (const [start, from] of handles) {
    if (!from.handle.startsWith('out:')) continue;
    const seen = new Set<string>();
    const queue = [...(linked.get(start) ?? [])];
    for (let i = 0; i < queue.length; i++) {
      const key = queue[i];
      if (seen.has(key)) continue;
      seen.add(key);
      const to = handles.get(key);
      const exit = through.get(key);
      if (exit) queue.push(...(linked.get(exit) ?? []));
      if (!to || !to.handle.startsWith('in:')) continue;
      if (to.node === from.node || to.handle.split(':')[1] !== from.handle.split(':')[1]) mismatched++;
      else wires.push({ source: from.node, sourceHandle: from.handle, target: to.node, targetHandle: to.handle });
    }
  }
  if (mismatched) warnings.push(`${mismatched} wire${mismatched > 1 ? 's' : ''} could not be connected in KeyCraft.`);
  if (wires.length > LIMITS.edges) throw new Error(`The graph has more than ${LIMITS.edges} wires.`);
  const variables = collectVariables(nodes);
  return { doc: { nodes, edges: linkNodes(nodes, wires, warnings), variables }, warnings: [...new Set(warnings)] };
}
