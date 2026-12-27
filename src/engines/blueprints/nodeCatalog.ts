import { runnerNodes } from './runner';
import {
  makeHandleId,
  type BlueprintFlowNode,
  type BlueprintNodeData,
  type BlueprintNodeKind,
  type NodeCategory,
} from './types';

export interface NodeTemplate {
  kind: BlueprintNodeKind;
  title: string;
  category: NodeCategory;
  shortcut?: string;
  createData: (overrides?: Partial<BlueprintNodeData>) => BlueprintNodeData;
}

export const NODE_CATALOG: NodeTemplate[] = [
  ...(['input_right','input_collect','input_lane','input_dash','input_back'] as const).map<NodeTemplate>(kind=>{
    const title=kind==='input_dash'?'Input Dash':kind==='input_back'?'Input Back':kind==='input_right'?'Input Right':kind==='input_lane'?'Input Lane':'Input Collect';
    return {kind,title,category:'event',createData:()=>({kind,title,category:'event',values:{},inputs:[],outputs:[{id:'out:exec:exec',label:'',type:'exec',direction:'out'}]})};
  }),
  ...runnerNodes.map<NodeTemplate>(([kind,title])=>({
    kind,title,category:'function',
    createData:overrides=>({
      kind,title,category:'function',values:{},
      inputs:[{id:makeHandleId('in','exec','exec'),label:'',type:'exec',direction:'in'}],
      outputs:[{id:makeHandleId('out','exec','exec'),label:'',type:'exec',direction:'out'}],
      ...overrides
    })
  })),
  {
    kind: 'event_begin_play',
    title: 'Event BeginPlay',
    category: 'event',
    createData: (overrides) => ({
      kind: 'event_begin_play',
      title: 'Event BeginPlay',
      category: 'event',
      inputs: [],
      outputs: [{ id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' }],
      values: {},
      ...overrides,
    }),
  },
  {
    kind: 'event_tick',
    title: 'Event Tick',
    category: 'event',
    createData: (overrides) => ({
      kind: 'event_tick',
      title: 'Event Tick',
      category: 'event',
      inputs: [],
      outputs: [
        { id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'float', 'delta'), label: 'Delta Seconds', type: 'float', direction: 'out' },
      ],
      values: { delta: 0.016 },
      ...overrides,
    }),
  },
  {
    kind: 'input_jump',
    title: 'InputAction Jump',
    category: 'event',
    createData: (overrides) => ({
      kind: 'input_jump',
      title: 'InputAction Jump',
      category: 'event',
      inputs: [],
      outputs: [
        { id: makeHandleId('out', 'exec', 'pressed'), label: 'Pressed', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'released'), label: 'Released', type: 'exec', direction: 'out' },
      ],
      values: {},
      ...overrides,
    }),
  },
  {
    kind: 'branch',
    title: 'Branch',
    category: 'flow',
    shortcut: 'B + Click',
    createData: (overrides) => ({
      kind: 'branch',
      title: 'Branch',
      category: 'flow',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'bool', 'condition'), label: 'Condition', type: 'bool', direction: 'in', fieldKey: 'condition' },
      ],
      outputs: [
        { id: makeHandleId('out', 'exec', 'true'), label: 'True', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'false'), label: 'False', type: 'exec', direction: 'out' },
      ],
      values: { condition: true },
      ...overrides,
    }),
  },
  {
    kind: 'sequence',
    title: 'Sequence',
    category: 'flow',
    shortcut: 'S + Click',
    createData: (overrides) => ({
      kind: 'sequence',
      title: 'Sequence',
      category: 'flow',
      inputs: [{ id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' }],
      outputs: [
        { id: makeHandleId('out', 'exec', 'then0'), label: 'Then 0', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'then1'), label: 'Then 1', type: 'exec', direction: 'out' },
      ],
      values: {},
      ...overrides,
    }),
  },
  {
    kind: 'delay',
    title: 'Delay',
    category: 'function',
    shortcut: 'D + Click',
    createData: (overrides) => ({
      kind: 'delay',
      title: 'Delay',
      category: 'function',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'float', 'duration'), label: 'Duration', type: 'float', direction: 'in', fieldKey: 'duration' },
      ],
      outputs: [{ id: makeHandleId('out', 'exec', 'completed'), label: 'Completed', type: 'exec', direction: 'out' }],
      values: { duration: 0.4 },
      ...overrides,
    }),
  },
  {
    kind: 'flip_flop',
    title: 'FlipFlop',
    category: 'flow',
    createData: (overrides) => ({
      kind: 'flip_flop',
      title: 'FlipFlop',
      category: 'flow',
      inputs: [{ id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' }],
      outputs: [
        { id: makeHandleId('out', 'exec', 'a'), label: 'A', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'b'), label: 'B', type: 'exec', direction: 'out' },
      ],
      values: {},
      ...overrides,
    }),
  },
  {
    kind: 'for_loop',
    title: 'ForLoop',
    category: 'flow',
    createData: (overrides) => ({
      kind: 'for_loop',
      title: 'ForLoop',
      category: 'flow',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'float', 'lastIndex'), label: 'Last Index', type: 'float', direction: 'in', fieldKey: 'lastIndex' },
      ],
      outputs: [
        { id: makeHandleId('out', 'exec', 'body'), label: 'Loop Body', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'completed'), label: 'Completed', type: 'exec', direction: 'out' },
      ],
      values: { lastIndex: 2 },
      ...overrides,
    }),
  },
  {
    kind: 'print_string',
    title: 'Print String',
    category: 'function',
    createData: (overrides) => ({
      kind: 'print_string',
      title: 'Print String',
      category: 'function',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'string', 'message'), label: 'In String', type: 'string', direction: 'in', fieldKey: 'message' },
      ],
      outputs: [{ id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' }],
      values: { message: 'Hello UE5!' },
      ...overrides,
    }),
  },
  {
    kind: 'add_impulse',
    title: 'Add Impulse',
    category: 'function',
    createData: (overrides) => ({
      kind: 'add_impulse',
      title: 'Add Impulse',
      category: 'function',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'vector', 'impulse'), label: 'Impulse', type: 'vector', direction: 'in', fieldKey: 'impulse' },
      ],
      outputs: [{ id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' }],
      values: { impulse: '(0, 0, 500)' },
      ...overrides,
    }),
  },
  {
    kind: 'set_actor_location',
    title: 'Set Actor Location',
    category: 'function',
    createData: (overrides) => ({
      kind: 'set_actor_location',
      title: 'Set Actor Location',
      category: 'function',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'vector', 'location'), label: 'New Location', type: 'vector', direction: 'in', fieldKey: 'location' },
      ],
      outputs: [{ id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' }],
      values: { location: '(100, 0, 250)' },
      ...overrides,
    }),
  },
  {
    kind: 'pure_boolean',
    title: 'Boolean',
    category: 'pure',
    createData: (overrides) => ({
      kind: 'pure_boolean',
      title: 'Boolean',
      category: 'pure',
      inputs: [],
      outputs: [{ id: makeHandleId('out', 'bool', 'value'), label: 'Value', type: 'bool', direction: 'out', fieldKey: 'value' }],
      values: { value: true },
      ...overrides,
    }),
  },
  {
    kind: 'float_gt',
    title: 'Float > Float',
    category: 'pure',
    createData: (overrides) => ({
      kind: 'float_gt',
      title: 'Float > Float',
      category: 'pure',
      inputs: [
        { id: makeHandleId('in', 'float', 'a'), label: 'A', type: 'float', direction: 'in', fieldKey: 'a' },
        { id: makeHandleId('in', 'float', 'b'), label: 'B', type: 'float', direction: 'in', fieldKey: 'b' },
      ],
      outputs: [{ id: makeHandleId('out', 'bool', 'result'), label: 'Result', type: 'bool', direction: 'out' }],
      values: { a: 100, b: 50 },
      ...overrides,
    }),
  },
  {
    kind: 'get_actor_location',
    title: 'Get Actor Location',
    category: 'pure',
    createData: (overrides) => ({
      kind: 'get_actor_location',
      title: 'Get Actor Location',
      category: 'pure',
      inputs: [],
      outputs: [{ id: makeHandleId('out', 'vector', 'location'), label: 'Return Value', type: 'vector', direction: 'out' }],
      values: { location: '(0, 0, 120)' },
      ...overrides,
    }),
  },
  {
    kind: 'event_begin_overlap',
    title: 'Event ActorBeginOverlap',
    category: 'event',
    createData: (overrides) => ({
      kind: 'event_begin_overlap',
      title: 'Event ActorBeginOverlap',
      category: 'event',
      inputs: [],
      outputs: [
        { id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'string', 'otherTag'), label: 'Other Tag', type: 'string', direction: 'out' },
      ],
      values: {},
      ...overrides,
    }),
  },
  {
    kind: 'timeline_lerp',
    title: 'Timeline Lerp (0 → 1)',
    category: 'function',
    createData: (overrides) => ({
      kind: 'timeline_lerp',
      title: 'Timeline Lerp (0 → 1)',
      category: 'function',
      inputs: [
        { id: makeHandleId('in', 'exec', 'exec'), label: 'Play from Start', type: 'exec', direction: 'in' },
        { id: makeHandleId('in', 'float', 'duration'), label: 'Duration', type: 'float', direction: 'in', fieldKey: 'duration' },
      ],
      outputs: [
        { id: makeHandleId('out', 'exec', 'update'), label: 'Update', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'exec', 'finished'), label: 'Finished', type: 'exec', direction: 'out' },
        { id: makeHandleId('out', 'float', 'alpha'), label: 'Alpha', type: 'float', direction: 'out' },
      ],
      values: { duration: 1 },
      ...overrides,
    }),
  },
  {
    kind: 'vector_lerp',
    title: 'Lerp (Vector)',
    category: 'pure',
    createData: (overrides) => ({
      kind: 'vector_lerp',
      title: 'Lerp (Vector)',
      category: 'pure',
      inputs: [
        { id: makeHandleId('in', 'vector', 'from'), label: 'A', type: 'vector', direction: 'in', fieldKey: 'from' },
        { id: makeHandleId('in', 'vector', 'to'), label: 'B', type: 'vector', direction: 'in', fieldKey: 'to' },
        { id: makeHandleId('in', 'float', 'alpha'), label: 'Alpha', type: 'float', direction: 'in', fieldKey: 'alpha' },
      ],
      outputs: [{ id: makeHandleId('out', 'vector', 'result'), label: 'Return Value', type: 'vector', direction: 'out' }],
      values: { from: '(0, 0, 0)', to: '(0, 0, 200)', alpha: 0 },
      ...overrides,
    }),
  },
  {
    kind: 'spawn_energy_pulse',
    title: 'Spawn Energy Pulse',
    category: 'function',
    createData: (overrides) => ({
      kind: 'spawn_energy_pulse',
      title: 'Spawn Energy Pulse',
      category: 'function',
      inputs: [{ id: makeHandleId('in', 'exec', 'exec'), label: '', type: 'exec', direction: 'in' }],
      outputs: [{ id: makeHandleId('out', 'exec', 'exec'), label: '', type: 'exec', direction: 'out' }],
      values: {},
      ...overrides,
    }),
  },
];

export function createBlueprintNode(
  kind: BlueprintNodeKind,
  position: { x: number; y: number },
  id?: string,
  overrides?: Partial<BlueprintNodeData>
): BlueprintFlowNode {
  const tpl = NODE_CATALOG.find((t) => t.kind === kind) ?? NODE_CATALOG[0];
  return {
    id: id ?? `${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: 'blueprintNode',
    position,
    data: tpl.createData(overrides),
  };
}

export function variableNode(name:string,type:'bool'|'float'|'string',setter:boolean,position={x:80,y:240}):BlueprintFlowNode{
 const n=createBlueprintNode('print_string',position);
 const d=n.data as BlueprintNodeData;
 d.kind=setter?'set_var':'get_var';
 d.title=(setter?'Set ':'Get ')+name;
 d.values={name,type,value:type==='bool'?false:type==='float'?0:''};
 const pin=(direction:'in'|'out')=>({direction,type,id:makeHandleId(direction,type,'value'),label:name,fieldKey:setter?'value':undefined});
 d.inputs=setter?[...d.inputs.filter(p=>p.type==='exec'),pin('in')]:[];
 d.outputs=setter?d.outputs:[pin('out')];
 return n;
}
