import type { BlueprintDocument } from './blueprintFile';
import {
  GraphIndex,
  INPUT_EVENTS,
  PREVIEW_LOOP_LIMIT,
  nodeData,
  previewDifferences,
  variableDefault,
  type VariableType,
} from './documentParts';
import { parseVector } from './blueprintVm';
import { runnerNodes } from './runner';
import type { BlueprintFlowNode, BlueprintNodeData, BlueprintNodeKind } from './types';

/* ---------- Names and literals ---------- */

const CPP_WORDS =
  'alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t char16_t char32_t class compl concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq';
/** Members of AActor and UObject, macros, and names the simulation uses. A variable may not hide them. */
const TAKEN_WORDS =
  'Super Self Class Name Outer Owner Tags Layers Role RemoteRole Instigator Children RootComponent InputComponent PrimaryActorTick Mesh Print Tick BeginPlay EndPlay Destroyed Reset Jump Damage World GetWorld Index DeltaTime AutoReceiveInput InputPriority BlueprintCreatedComponents InstanceComponents InitialLifeSpan CustomTimeDilation RayTracingGroupId SpawnCollisionHandlingMethod NetDormancy NetDriverName NetTag NetPriority NetCullDistanceSquared NetUpdateFrequency MinNetUpdateFrequency OnDestroyed OnEndPlay OnActorHit OnActorBeginOverlap OnActorEndOverlap OnClicked OnReleased HitProxyId AttachmentReplication ReplicatedMovement ActorGuid ActorLabel FolderPath PivotOffset TRUE FALSE TEXT NULL PI check main cout endl string math floor steps PrintText number gameTime limit std int32 FString FVector AActor KeyCraftActor';
const RESERVED = new Set(`${CPP_WORDS} ${TAKEN_WORDS}`.toLowerCase().split(' '));

/** Unreal compares names without case, so Zone and zone need different names. */
function identifiers(names: string[]): Map<string, string> {
  const used = new Set<string>();
  const result = new Map<string, string>();
  for (const name of names) {
    let base = name.replace(/\W/g, '_').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
    // Generated members end in a number; Var keeps a player's "bFlipFlop1" apart from them.
    if (!base || /^\d/.test(base) || RESERVED.has(base.toLowerCase()) || /^(bFlipFlop|DelayTimer|AfterDelay|Step|On[A-Z]\w*Key)/i.test(base))
      base = `Var_${base}`;
    let unique = base;
    for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${base}_${n}`;
    used.add(unique.toLowerCase());
    result.set(name, unique);
  }
  return result;
}

/** Numeric escapes use three octal digits, because a hex escape would swallow the digits after it. */
function escapeCpp(text: string, unicode: boolean): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (char === '"' || char === '\\') out += `\\${char}`;
    else if (char === '\n') out += '\\n';
    else if (char === '\r') out += '\\r';
    else if (char === '\t') out += '\\t';
    else if (code < 32 || code === 127) out += `\\${code.toString(8).padStart(3, '0')}`;
    else if (!unicode || (code < 127 && char !== '?')) out += char;
    else if (char === '?') out += out.endsWith('?') ? '\\?' : '?';
    else if (code >= 0xd800 && code <= 0xdfff) out += '?';
    else if (code < 0xa0) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += code > 0xffff ? `\\U${code.toString(16).padStart(8, '0')}` : `\\u${code.toString(16).padStart(4, '0')}`;
  }
  return out;
}

function double(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0.0';
  const text = String(n);
  return /[.e]/.test(text) ? text : `${text}.0`;
}

const commentText = (text: string) => text.replace(/[^\x20-\x7e]+/g, ' ').replace(/\\/g, '/').trim().slice(0, 100);

const INPUT_NAMES: Partial<Record<BlueprintNodeKind, string>> = {
  input_jump: 'Jump',
  input_right: 'Right',
  input_back: 'Back',
  input_collect: 'Collect',
  input_lane: 'Lane',
  input_dash: 'Dash',
};

/** The variable's value before the first Set: what the first Get node carries. */
function initialValue(graph: GraphIndex, name: string, type: VariableType) {
  const getter = graph.ofKind('get_var').find((node) => nodeData(node).values.name === name);
  return (getter && nodeData(getter).values.value) ?? variableDefault(type);
}

/* ---------- Control flow shared by both targets ---------- */

interface Target {
  /** Statements of nodes that do not steer execution. `continued` holds the code after a Delay. */
  statement(node: BlueprintFlowNode, id: number): string[];
  delay(node: BlueprintFlowNode, id: number, after: () => string[]): string[];
  condition(node: BlueprintFlowNode): string;
  loop(node: BlueprintFlowNode, id: number): string[];
  /** First line of every function, or nothing. */
  guard?: string;
}

const indent = (lines: string[]) => lines.map((line) => (line ? `    ${line}` : line));
const block = (head: string, body: string[]) => [head, '{', ...indent(body.length ? body : ['// Nothing is connected here.']), '}'];

/**
 * Turns execution wires into nested statements. A node that several wires lead to becomes its own
 * function, which also covers wires that lead back to an earlier node.
 */
class FlowWriter {
  readonly functions = new Map<BlueprintFlowNode, { name: string; body: string[] }>();
  private shared = new Set<BlueprintFlowNode>();
  private number = new Map<BlueprintFlowNode, number>();

  constructor(
    private graph: GraphIndex,
    private target: Target,
    roots: BlueprintFlowNode[],
    everyNode = false
  ) {
    const reached = new Set(roots.flatMap((root) => [...graph.reachable(root)]));
    const uses = new Map<BlueprintFlowNode, number>();
    for (const node of reached) {
      for (const next of graph.followers(node)) uses.set(next, (uses.get(next) ?? 0) + 1);
    }
    graph.nodes.forEach((node, index) => {
      this.number.set(node, index + 1);
      if (reached.has(node) && (everyNode ? !roots.includes(node) : (uses.get(node) ?? 0) > 1)) this.shared.add(node);
    });
  }

  follow(node: BlueprintFlowNode, pin: string): string[] {
    const next = this.graph.next(node, pin);
    if (!next) return [];
    if (!this.shared.has(next)) return this.write(next);
    let fn = this.functions.get(next);
    if (!fn) {
      fn = { name: `Step${this.number.get(next)}`, body: [] };
      this.functions.set(next, fn);
      fn.body = [...(this.target.guard ? [this.target.guard] : []), ...this.write(next)];
    }
    return [`${fn.name}();`];
  }

  private write(node: BlueprintFlowNode): string[] {
    const id = this.number.get(node)!;
    const { kind } = nodeData(node);
    switch (kind) {
      case 'branch': {
        const no = this.follow(node, 'false');
        return [
          ...block(`if (${this.target.condition(node)})`, this.follow(node, 'true')),
          ...(no.length ? block('else', no) : []),
        ];
      }
      case 'sequence':
        return [...this.follow(node, 'then0'), ...this.follow(node, 'then1')];
      case 'flip_flop':
        return [
          `bFlipFlop${id} = !bFlipFlop${id};`,
          ...block(`if (bFlipFlop${id})`, this.follow(node, 'a')),
          ...block('else', this.follow(node, 'b')),
        ];
      case 'for_loop': {
        const head = this.target.loop(node, id);
        return [
          ...head.slice(0, -1),
          ...block(head[head.length - 1], this.follow(node, 'body')),
          ...this.follow(node, 'completed'),
        ];
      }
      case 'delay':
        return this.target.delay(node, id, () => this.follow(node, 'completed'));
      default:
        if (!this.graph.followers(node).length && !['function'].includes(nodeData(node).category) && kind !== 'set_var') return [];
        return [...this.target.statement(node, id), ...this.follow(node, 'exec')];
    }
  }
}

const numbered = (graph: GraphIndex, kind: BlueprintNodeKind, used: Set<BlueprintFlowNode>) =>
  graph.nodes.flatMap((node, index) => (nodeData(node).kind === kind && used.has(node) ? [index + 1] : []));

/* ---------- Unreal C++ ---------- */

export function toUnrealCpp(doc: BlueprintDocument): { header: string; source: string; warnings: string[] } {
  const graph = new GraphIndex(doc);
  const names = identifiers(Object.keys(doc.variables));
  const warnings = previewDifferences(graph);
  const afterDelay: { name: string; body: string[] }[] = [];

  const variable = (node: BlueprintFlowNode) => names.get(String(nodeData(node).values.name)) ?? 'Missing';
  const text = (value: unknown) => `TEXT("${escapeCpp(String(value), true)}")`;
  const number = (node: BlueprintFlowNode, pin: string): string => {
    const source = graph.source(node, 'float', pin);
    if (source && nodeData(source).kind === 'get_var') return variable(source);
    if (source && nodeData(source).kind === 'event_tick') return 'GetWorld()->GetDeltaSeconds()';
    return double(nodeData(node).values[pin]);
  };
  const flag = (node: BlueprintFlowNode, pin: string): string => {
    const source = graph.source(node, 'bool', pin);
    if (!source) return String(Boolean(nodeData(node).values[pin]));
    const { kind, values } = nodeData(source);
    if (kind === 'get_var') return variable(source);
    if (kind === 'float_gt') return `${number(source, 'a')} > ${number(source, 'b')}`;
    return String(Boolean(values.value));
  };
  const string = (node: BlueprintFlowNode, pin: string, fallback = ''): string => {
    const source = graph.source(node, 'string', pin);
    return source ? variable(source) : text(nodeData(node).values[pin] || fallback);
  };
  const vector = (node: BlueprintFlowNode, pin: string, fallback: string): string =>
    graph.source(node, 'vector', pin)
      ? 'GetActorLocation()'
      : `FVector(${parseVector(String(nodeData(node).values[pin] || fallback)).map(double).join(', ')})`;

  const target: Target = {
    statement(node) {
      const { kind, values } = nodeData(node);
      switch (kind) {
        case 'set_var': {
          const value = values.type === 'float' ? number(node, 'value') : values.type === 'bool' ? flag(node, 'value') : string(node, 'value');
          return [`${variable(node)} = ${value};`];
        }
        case 'print_string':
          return [`Print(${string(node, 'message', 'Hello UE5!')});`];
        case 'add_impulse':
          return [`Mesh->AddImpulse(${vector(node, 'impulse', '(0, 0, 500)')}, NAME_None, true);`];
        case 'set_actor_location':
          return [
            `SetActorLocation(${vector(node, 'location', '(100, 0, 250)')}, false, nullptr, ETeleportType::TeleportPhysics);`,
          ];
        default: {
          const title = runnerNodes.find(([action]) => action === kind)?.[1];
          return title ? ['// This course action exists only in KeyCraft.', `Print(TEXT("${title}"));`] : [];
        }
      }
    },
    delay(node, id, after) {
      const body = after();
      if (!afterDelay.some((item) => item.name === `AfterDelay${id}`))
        afterDelay.push({
          name: `AfterDelay${id}`,
          // The timer still counts as active inside its own callback, so clear it before moving on.
          body: [`GetWorldTimerManager().ClearTimer(DelayTimer${id});`, ...body],
        });
      const wired = graph.source(node, 'float', 'duration');
      const seconds = wired
        ? `FMath::Max(static_cast<float>(${number(node, 'duration')}), KINDA_SMALL_NUMBER)`
        : `${double(Math.max(0.0001, Number(nodeData(node).values.duration) || 0.4))}f`;
      return block(`if (!GetWorldTimerManager().IsTimerActive(DelayTimer${id}))`, [
        `GetWorldTimerManager().SetTimer(DelayTimer${id}, this, &AKeyCraftActor::AfterDelay${id}, ${seconds}, false);`,
      ]);
    },
    condition: (node) => flag(node, 'condition'),
    loop(node, id) {
      const last = graph.source(node, 'float', 'lastIndex')
        ? `FMath::RoundToInt32(${number(node, 'lastIndex')})`
        : String(Math.round(Number(nodeData(node).values.lastIndex) || 0));
      return [`for (int32 Index${id} = 0; Index${id} <= ${last}; ++Index${id})`];
    },
  };

  const begin = graph.ofKind('event_begin_play').slice(0, 1);
  const ticks = graph.ofKind('event_tick');
  const inputs = (Object.keys(INPUT_EVENTS) as BlueprintNodeKind[]).flatMap((kind) => {
    const nodes = graph.ofKind(kind);
    const pins = kind === 'input_jump' ? (['pressed', 'released'] as const) : (['exec'] as const);
    return pins
      .filter((pin) => nodes.some((node) => graph.next(node, pin)))
      .map((pin) => ({ nodes, pin, key: INPUT_EVENTS[kind]!.unreal, name: `On${INPUT_NAMES[kind]}${pin === 'released' ? 'Released' : ''}Key`, released: pin === 'released' }));
  });
  const roots = [...begin, ...ticks, ...inputs.flatMap((input) => input.nodes)];
  const used = new Set(roots.flatMap((root) => [...graph.reachable(root)]));
  const flow = new FlowWriter(graph, target, [...new Set(roots)]);

  const beginBody = begin.flatMap((node) => flow.follow(node, 'exec'));
  const tickBody = ticks.flatMap((node) => flow.follow(node, 'exec'));
  const inputBodies = inputs.map((input) => ({ ...input, body: input.nodes.flatMap((node) => flow.follow(node, input.pin)) }));

  const idle = graph.nodes.filter((node) => !used.has(node) && nodeData(node).inputs.some((pin) => pin.type === 'exec')).length;
  if (idle) warnings.push(`${idle} node${idle > 1 ? 's are' : ' is'} not connected to an event and ${idle > 1 ? 'were' : 'was'} left out.`);
  if (graph.ofKind('add_impulse').some((node) => used.has(node)))
    warnings.push('AddImpulse is called with bVelChange = true, so the numbers feel like the preview whatever the mass is.');
  if ([...used].some((node) => nodeData(node).kind.startsWith('runner_')))
    warnings.push('Course actions exist only in KeyCraft. They became Print calls.');
  for (const [name, identifier] of names) if (name !== identifier) warnings.push(`Variable "${name}" is named ${identifier} in C++.`);

  const flips = numbered(graph, 'flip_flop', used);
  const delays = numbered(graph, 'delay', used);
  const functions = [...flow.functions.values()].map(({ name, body }) => ({ name, body }));
  const cppType = { float: 'double', string: 'FString', bool: 'bool' } as const;
  const properties = Object.entries(doc.variables).flatMap(([name, type]) => {
    const value = initialValue(graph, name, type);
    const literal = type === 'float' ? double(value) : type === 'bool' ? String(Boolean(value)) : text(value);
    return ['', '    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "KeyCraft")', `    ${cppType[type]} ${names.get(name)} = ${literal};`];
  });
  const members = [
    ...flips.map((id) => `    bool bFlipFlop${id} = false;`),
    ...delays.map((id) => `    FTimerHandle DelayTimer${id};`),
  ];

  const header = `#pragma once

#include "CoreMinimal.h"
#include "Engine/TimerHandle.h"
#include "GameFramework/Actor.h"
#include "KeyCraftActor.generated.h"

class UStaticMeshComponent;

UCLASS()
class AKeyCraftActor : public AActor
{
    GENERATED_BODY()

public:
    AKeyCraftActor();
${ticks.length ? '\n    virtual void Tick(float DeltaTime) override;\n' : ''}
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "KeyCraft")
    TObjectPtr<UStaticMeshComponent> Mesh;
${properties.join('\n')}${properties.length ? '\n' : ''}
protected:
    virtual void BeginPlay() override;

private:
    void Print(const FString& Message) const;
${[...inputBodies, ...functions, ...afterDelay].map(({ name }) => `    void ${name}();\n`).join('')}${members.length ? `\n${members.join('\n')}\n` : ''}};
`;

  const define = (name: string, body: string[]) => [`void AKeyCraftActor::${name}()`, '{', ...indent(body), '}', ''];
  const comments = doc.nodes.filter((node) => node.type === 'commentNode').map((node) => commentText(String(node.data.title ?? '')));
  const source = [
    '#include "KeyCraftActor.h"',
    '',
    '#include "Components/InputComponent.h"',
    '#include "Components/StaticMeshComponent.h"',
    '#include "Engine/Engine.h"',
    '#include "Engine/StaticMesh.h"',
    '#include "Engine/World.h"',
    '#include "InputCoreTypes.h"',
    '#include "TimerManager.h"',
    '#include "UObject/ConstructorHelpers.h"',
    '',
    ...comments.filter(Boolean).map((comment) => `// Graph comment: ${comment}`),
    ...(comments.some(Boolean) ? [''] : []),
    'AKeyCraftActor::AKeyCraftActor()',
    '{',
    ...indent([
      `PrimaryActorTick.bCanEverTick = ${ticks.length > 0};`,
      ...(inputs.length ? ['AutoReceiveInput = EAutoReceiveInput::Player0;'] : []),
      '',
      'Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));',
      'RootComponent = Mesh;',
      'Mesh->SetSimulatePhysics(true);',
      '',
      'static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));',
      'if (Cube.Succeeded())',
      '{',
      '    Mesh->SetStaticMesh(Cube.Object);',
      '}',
    ]),
    '}',
    '',
    'void AKeyCraftActor::BeginPlay()',
    '{',
    ...indent([
      'Super::BeginPlay();',
      ...(inputBodies.length
        ? [
            '',
            'if (InputComponent)',
            '{',
            ...indent(
              inputBodies.map(
                ({ key, name, released }) =>
                  `InputComponent->BindKey(EKeys::${key}, ${released ? 'IE_Released' : 'IE_Pressed'}, this, &AKeyCraftActor::${name});`
              )
            ),
            '}',
          ]
        : []),
      ...(beginBody.length ? ['', ...beginBody] : []),
    ]),
    '}',
    '',
    ...(ticks.length
      ? ['void AKeyCraftActor::Tick(float DeltaTime)', '{', ...indent(['Super::Tick(DeltaTime);', ...(tickBody.length ? ['', ...tickBody] : [])]), '}', '']
      : []),
    ...[...inputBodies, ...functions, ...afterDelay].flatMap(({ name, body }) => define(name, body)),
    'void AKeyCraftActor::Print(const FString& Message) const',
    '{',
    ...indent([
      'UE_LOG(LogTemp, Log, TEXT("%s"), *Message);',
      'if (GEngine)',
      '{',
      '    GEngine->AddOnScreenDebugMessage(INDEX_NONE, 3.0f, FColor::Cyan, Message);',
      '}',
    ]),
    '}',
    '',
  ].join('\n');
  return { header, source, warnings };
}

/* ---------- Simulation for the in-app compiler ---------- */

/** The evaluator visits at most this many nodes, and the simulation has to stop at the same one. */
const EVALUATOR_STEPS = 40;

function countSteps(graph: GraphIndex, start: BlueprintFlowNode): number {
  const known = new Map<BlueprintFlowNode, number>();
  const open = new Set<BlueprintFlowNode>();
  const count = (node: BlueprintFlowNode | undefined): number => {
    if (!node) return 0;
    if (open.has(node)) return Infinity;
    const cached = known.get(node);
    if (cached !== undefined) return cached;
    open.add(node);
    const loop = nodeData(node).kind === 'for_loop';
    const total = loop
      ? 1 + (graph.next(node, 'body') ? (PREVIEW_LOOP_LIMIT + 1) * count(graph.next(node, 'body')) : 0) + count(graph.next(node, 'completed'))
      : graph.followers(node).reduce((sum, next) => sum + count(next), 1);
    open.delete(node);
    known.set(node, total);
    return total;
  };
  return count(start);
}

/**
 * A plain C++ program that prints what the evaluator's Event BeginPlay run prints. It has to stay
 * within what JSCPP understands: no <string>, no classes, no octal escapes.
 */
export function toSimulationCpp(doc: BlueprintDocument): string {
  const graph = new GraphIndex(doc);
  const names = identifiers(Object.keys(doc.variables));
  const begin = graph.ofKind('event_begin_play')[0];
  const guarded = Boolean(begin) && countSteps(graph, begin) > EVALUATOR_STEPS;
  const defaults = new Map(Object.entries(doc.variables).map(([name, type]) => [name, initialValue(graph, name, type)]));
  /** Variables whose Get nodes disagree about the value before the first Set. */
  const flagged = new Set<string>();
  for (const node of graph.ofKind('get_var')) {
    const { name, value } = nodeData(node).values;
    if (value !== defaults.get(String(name))) flagged.add(String(name));
  }

  const quoted = (value: unknown) => `"${escapeCpp(String(value).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ''), false)}"`;
  // Text variables can only end up in Print String, which shows its default for an empty text.
  // Storing that default right away gives the same output without comparing text at run time.
  // JSCPP cannot keep a text with letters outside ASCII in a variable, so those graphs number their texts.
  const variableNodes = graph.nodes.filter((node) => ['get_var', 'set_var'].includes(nodeData(node).kind));
  const byNumber = variableNodes.some(({ data }) => {
    const { type, value } = (data as BlueprintNodeData).values;
    return type === 'string' && /[^\x00-\x7f]/.test(String(value));
  });
  const texts: string[] = [];
  const literal = (value: unknown, type: VariableType) => {
    if (type !== 'string') return type === 'float' ? double(value) : String(Boolean(value));
    const text = quoted(value || 'Hello UE5!');
    if (!byNumber) return text;
    if (!texts.includes(text)) texts.push(text);
    return String(texts.indexOf(text) + 1);
  };
  const read = (source: BlueprintFlowNode, type: VariableType): string => {
    const { name, value } = nodeData(source).values;
    const id = names.get(String(name)) ?? 'Missing';
    return flagged.has(String(name)) ? `(${id}WasSet ? ${id} : ${literal(value, type)})` : id;
  };
  const value = (node: BlueprintFlowNode, type: VariableType, pin: string): string => {
    const source = graph.source(node, type, pin);
    if (!source) return literal(nodeData(node).values[pin], type);
    const { kind, values } = nodeData(source);
    if (kind === 'get_var') return read(source, type);
    if (kind === 'float_gt') return `${value(source, 'float', 'a')} > ${value(source, 'float', 'b')}`;
    if (kind === 'pure_boolean') return String(Boolean(values.value));
    return literal(nodeData(node).values[pin], type);
  };
  const vector = (node: BlueprintFlowNode, pin: string, fallback: string) => {
    const source = graph.source(node, 'vector', pin);
    return String((source ? nodeData(source).values.location : nodeData(node).values[pin]) || fallback);
  };
  const line = (...parts: string[]) => `cout << ${parts.join(' << ')} << endl;`;

  const target: Target = {
    guard: guarded ? `if (steps >= ${EVALUATOR_STEPS}) { return; } steps = steps + 1;` : undefined,
    statement(node) {
      const { kind, values, title } = nodeData(node);
      switch (kind) {
        case 'set_var': {
          const name = String(values.name);
          const id = names.get(name) ?? 'Missing';
          return [`${id} = ${value(node, values.type as VariableType, 'value')};`, ...(flagged.has(name) ? [`${id}WasSet = true;`] : [])];
        }
        case 'print_string': {
          const label = '"LogBlueprintUserMessages: "';
          if (!graph.source(node, 'string', 'message')) return [line(label, quoted(values.message || 'Hello UE5!'))];
          const text = value(node, 'string', 'message');
          return byNumber ? [`cout << ${label};`, `PrintText(${text});`] : [line(label, text)];
        }
        case 'add_impulse':
          return [line(quoted(`Applied Physics Impulse ${vector(node, 'impulse', '(0, 0, 500)')}`))];
        case 'set_actor_location':
          return [line(quoted(`Actor moved to ${vector(node, 'location', '(100, 0, 250)')}`))];
        default:
          return [`// ${commentText(title)}: a course action, nothing to print.`];
      }
    },
    delay(node, _id, after) {
      const seconds = graph.source(node, 'float', 'duration')
        ? value(node, 'float', 'duration')
        : double(Number(nodeData(node).values.duration) || 0.4);
      return [`gameTime = gameTime + ${seconds}; // Delay`, ...after()];
    },
    condition: (node) => value(node, 'bool', 'condition'),
    loop(node, id) {
      const last = `Last${id}`;
      const index = `Index${id}`;
      const head = `for (int ${index} = 0; ${index} <= ${last}; ${index}++)`;
      if (!graph.source(node, 'float', 'lastIndex')) {
        const count = Math.min(PREVIEW_LOOP_LIMIT, Math.max(0, Math.round(Number(nodeData(node).values.lastIndex) || 0)));
        return [head.replace(last, String(count))];
      }
      return [
        `double ${last} = floor(${value(node, 'float', 'lastIndex')} + 0.5);`,
        `if (${last} < 0) { ${last} = 0; }`,
        `if (${last} > ${PREVIEW_LOOP_LIMIT}) { ${last} = ${PREVIEW_LOOP_LIMIT}; }`,
        head,
      ];
    },
  };

  const flow = new FlowWriter(graph, target, begin ? [begin] : [], guarded);
  const body = begin ? flow.follow(begin, 'exec') : [];
  const used = graph.reachable(begin);
  const functions = [...flow.functions.values()];
  const cppType = { float: 'double', string: byNumber ? 'int' : 'const char*', bool: 'bool' };
  const globals = [
    ...Object.entries(doc.variables).flatMap(([name, type]) => [
      `${cppType[type]} ${names.get(name)} = ${literal(defaults.get(name), type)};`,
      ...(flagged.has(name) ? [`bool ${names.get(name)}WasSet = false;`] : []),
    ]),
    ...numbered(graph, 'flip_flop', used).map((id) => `bool bFlipFlop${id} = false;`),
    ...(numbered(graph, 'delay', used).length ? ['double gameTime = 0.0; // seconds spent in Delay nodes'] : []),
    ...(guarded ? [`int steps = 1; // the preview stops after ${EVALUATOR_STEPS} nodes`] : []),
  ];
  const looping = graph.nodes.some((node) => used.has(node) && graph.source(node, 'float', 'lastIndex'));
  const events = graph.nodes.some((node) => nodeData(node).kind === 'event_tick' || nodeData(node).kind.startsWith('input_'));
  const printText = texts.length
    ? [
        '// Text variables hold the number of a text.',
        'void PrintText(int number)',
        '{',
        ...indent(texts.map((text, index) => `if (number == ${index + 1}) { cout << ${text} << endl; }`)),
        '}',
        '',
      ]
    : [];
  return [
    '// KeyCraftActor: what Event BeginPlay does, as a program you can run here.',
    ...(events ? ['// Event Tick and input events need the game window, so they are left out.'] : []),
    '#include <iostream>',
    ...(looping ? ['#include <cmath>'] : []),
    'using namespace std;',
    '',
    ...globals,
    ...(globals.length ? [''] : []),
    ...printText,
    ...functions.map(({ name }) => `void ${name}();`),
    ...(functions.length ? [''] : []),
    ...functions.flatMap(({ name, body: lines }) => [`void ${name}()`, '{', ...indent(lines), '}', '']),
    'void BeginPlay()',
    '{',
    ...indent(body.length ? body : [begin ? '// Nothing is connected to Event BeginPlay.' : '// The graph has no Event BeginPlay.']),
    '}',
    '',
    'int main()',
    '{',
    '    BeginPlay();',
    '    return 0;',
    '}',
    '',
  ].join('\n');
}
