/** Unreal Engine 5 tools: file format, graph VM, Unreal text, C++ and HTML exports. Run by project-tests.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ENGINE = path.join(__dirname, 'engines/blueprints');
const VM_TEXT = path.join(ENGINE, 'vmSource.ts');

/** An engine file as plain JavaScript text for exported games. It may not import anything at run time. */
function compileText(file) {
  const ts = require('typescript');
  const js = ts.transpileModule(fs.readFileSync(path.join(ENGINE, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2021, removeComments: true, newLine: ts.NewLineKind.LineFeed },
  }).outputText;
  assert(!/^import /m.test(js), file + ' must not import anything at run time');
  return js.replace(/^export \{\};\n?/gm, '').replace(/^export /gm, '');
}
const vmModule = () =>
  '// Generated from blueprintVm.ts, pieWorld.ts and pieArena.ts by "node src/ue5-tests.cjs --write-vm". Do not edit.\n' +
  `export const VM_SOURCE = ${JSON.stringify(compileText('blueprintVm.ts'))};\n` +
  `export const WORLD_SOURCE = ${JSON.stringify(compileText('pieWorld.ts'))};\n` +
  `export const ARENA_SOURCE = ${JSON.stringify(compileText('pieArena.ts'))};\n`;

/* ---------- Graphs under test ---------- */

const EVIL = ['</script><script>alert(1)</script>', 'a "quoted" \\ path\\', 'line\nbreak', '\u2028 \u0131\u015f\u0131k \ud83d\ude42', "it's 100% (x, y) = [1], {2}", 'std text // not a comment', ''];

/** Repeatable pseudo random numbers, so a failure can be run again. */
function random(seed) {
  let state = seed * 2654435761;
  const next = () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 1013904223) >>> 0;
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
  };
  return { next, pick: (list) => list[Math.floor(next() * list.length)] };
}

/** A random graph over every node kind. Wires may form loops only when `cycles` is set. */
function randomDocument(seed, cycles = false) {
  const { NODE_CATALOG, createBlueprintNode, variableNode } = require('./engines/blueprints/nodeCatalog');
  const { next, pick } = random(seed + 1);
  const variables = { Zone: 'string', health: 'float', Health2: 'float', isOpen: 'bool', float: 'float' };
  const value = { string: () => pick([...EVIL, 'Gate', 'Boss']), float: () => pick([0, 1, 2.5, -3, 0.3, 40]), bool: () => next() < 0.5 };
  const steer = ['branch', 'sequence', 'flip_flop', 'for_loop', 'delay', 'print_string', 'print_string', 'add_impulse', 'set_actor_location', 'timeline_lerp', 'spawn_energy_pulse'];
  const nodes = [createBlueprintNode('event_begin_play', { x: 0, y: 0 }, 'n0')];
  const size = 4 + Math.floor(next() * 12);
  for (let i = 1; i < size; i++) {
    const position = { x: i * 240, y: Math.floor(next() * 600) - 300 };
    let node;
    if (next() < 0.35) {
      const name = pick(Object.keys(variables));
      node = variableNode(name, variables[name], next() < 0.5, position);
      node.id = 'n' + i;
      // Get nodes of one variable usually agree on its first value, as they do in the editor.
      if (node.data.kind === 'set_var' || next() < 0.2) node.data.values.value = value[variables[name]]();
    } else {
      node = createBlueprintNode(next() < 0.7 ? pick(steer) : next() < 0.25 ? 'vector_lerp' : pick(NODE_CATALOG).kind, position, 'n' + i);
      const { values } = node.data;
      if ('message' in values) values.message = value.string();
      if ('duration' in values) values.duration = pick([0, 0.2, 1.5]);
      if ('lastIndex' in values) values.lastIndex = pick([0, 1, 2, 9, -1]);
      if ('condition' in values) values.condition = next() < 0.5;
      if ('impulse' in values) values.impulse = pick(['(0, 0, 500)', '(-120.5, 40, 1000)', '(1, 2, 3)']);
      if ('from' in values) Object.assign(values, { from: pick(['(0, 0, 0)', '(-7.25, 1.0005, 1000)']), to: pick(['(10, -20, 0.3)', '(1, 2, 3)']), alpha: pick([0, 0.5, 1, 1.75, -0.3]) });
      if ('a' in values) Object.assign(values, { a: value.float(), b: value.float() });
    }
    nodes.push(node);
  }
  const edges = [];
  const wire = (source, sourceHandle, target, targetHandle) =>
    edges.push({ id: 'w' + edges.length, source: source.id, sourceHandle, target: target.id, targetHandle });
  nodes.forEach((node, index) => {
    for (const pin of node.data.outputs.filter((p) => p.type === 'exec')) {
      const targets = nodes.filter((t, j) => t !== node && t.data.inputs.some((p) => p.type === 'exec') && (cycles || j > index));
      if (targets.length && next() < 0.85) wire(node, pin.id, next() < 0.7 ? targets[0] : pick(targets), 'in:exec:exec');
    }
    for (const pin of node.data.inputs.filter((p) => p.type !== 'exec')) {
      const sources = nodes.filter((s) => s !== node && s.data.outputs.some((p) => p.type === pin.type));
      if (!sources.length || next() < 0.4) continue;
      const source = pick(sources);
      wire(source, source.data.outputs.find((p) => p.type === pin.type).id, node, pin.id);
    }
  });
  const used = nodes.filter((n) => n.data.kind.endsWith('_var')).map((n) => n.data.values.name);
  return { nodes, edges, variables: Object.fromEntries(Object.entries(variables).filter(([name]) => used.includes(name))) };
}

function lessonDocuments() {
  const { collectVariables } = require('./engines/blueprints/documentParts');
  const { CAPSTONES } = require('./data/capstones');
  const { scenarios } = require('./data/lessons/workshops');
  const { gameplay } = require('./data/season');
  const { graph } = require('./data/lessons/practice');
  const graphs = [
    ...CAPSTONES.map((p) => p.graph.coachGraph),
    ...scenarios.map(({ lesson, edges }) => ({ nodes: lesson.challenges[0].initialNodes, edges })),
    ...Array.from({ length: 150 }, (_, i) => gameplay(i + 1)).map(({ challenge, edges }) => ({ nodes: challenge.initialNodes, edges })),
    ...Array.from({ length: 60 }, (_, i) => graph(i * 107, i % 3)),
  ];
  return graphs.map(({ nodes, edges }) => ({ nodes, edges, variables: collectVariables(nodes) }));
}

/* ---------- Runners ---------- */

async function evaluate(doc) {
  const { executeBlueprintGraph } = require('./engines/blueprints/blueprintEvaluator');
  const visits = [], wires = [];
  const logs = await executeBlueprintGraph(doc.nodes, doc.edges, {
    fast: true, onActiveNode: (id) => id && visits.push(id), onWire: (id) => wires.push(id), onLog() {}, shouldStop: () => false,
  });
  return { visits, wires, prints: logs.filter((l) => l.type === 'print').map((l) => l.message) };
}

function record(create, doc, extra = {}) {
  const { formatVector } = require('./engines/blueprints/blueprintVm');
  const log = { visits: [], wires: [], prints: [], errors: [], variables: [] };
  const location = doc.nodes.find((n) => n.data.kind === 'get_actor_location')?.data.values.location ?? '(0, 0, 120)';
  const vm = create(doc, {
    print: (m) => log.prints.push('LogBlueprintUserMessages: ' + m),
    addImpulse: (...v) => log.prints.push('Applied Physics Impulse ' + formatVector(v)),
    setLocation: (...v) => log.prints.push('Actor moved to ' + formatVector(v)),
    getLocation: () => location.match(/-?[\d.]+/g).map(Number),
    spawnPulse: () => log.prints.push('Spawned an Energy Pulse'),
    onNode: (id) => log.visits.push(id), onWire: (id) => log.wires.push(id),
    onVariable: (name, value) => log.variables.push([name, value]), onError: (m) => log.errors.push(m),
    ...extra,
  });
  return { vm, log };
}

function playToEnd(create, doc) {
  // The evaluator only runs Event BeginPlay, so Event Tick is taken out here. checkVmTiming covers it.
  const { vm, log } = record(create, { ...doc, nodes: doc.nodes.filter((n) => n.data.kind !== 'event_tick') });
  vm.beginPlay();
  for (let i = 0; i < 60 && vm.activeCount; i++) vm.tick(5);
  return log;
}

const embeddedVm = () => vm.runInNewContext('(() => {' + require('./engines/blueprints/vmSource').VM_SOURCE + ';return createBlueprintVm})()');

/* ---------- Checks ---------- */

const plain = (doc) => {
  const index = new Map(doc.nodes.map((n, i) => [n.id, i]));
  return {
    nodes: doc.nodes.map((n) => (n.type === 'commentNode'
      ? ['comment', n.data.title, n.style?.width, n.style?.height]
      : [n.data.kind, n.data.values, Math.round(n.position.x), Math.round(n.position.y)])),
    wires: doc.edges.map((e) => [index.get(e.source), e.sourceHandle, index.get(e.target), e.targetHandle].join(' ')).sort(),
    variables: doc.variables,
  };
};

function checkFiles(docs) {
  const { parseBlueprintFile, serializeBlueprint } = require('./engines/blueprints/blueprintFile');
  const { createBlueprintNode } = require('./engines/blueprints/nodeCatalog');
  for (const doc of docs) {
    const { doc: back, warnings } = parseBlueprintFile(serializeBlueprint(doc));
    assert.deepEqual(plain(back), plain(doc));
    assert.deepEqual(back.nodes.map((n) => n.id), doc.nodes.map((n) => n.id));
    assert.deepEqual(warnings.filter((w) => !w.includes('more than one Event BeginPlay')), []);
    assert.equal(serializeBlueprint(back), serializeBlueprint(doc));
    // The sandbox's older Copy JSON text.
    const old = JSON.stringify({ nodes: doc.nodes.length, edges: doc.edges.length, nodesData: doc.nodes, edgesData: doc.edges });
    assert.deepEqual(plain(parseBlueprintFile(old).doc), plain(back));
  }

  const begin = createBlueprintNode('event_begin_play', { x: 1, y: 2 }, 'a');
  const print = createBlueprintNode('print_string', { x: 300, y: 2 }, 'b', { isExecuting: true, onValueChange() {}, toggleBreak() {}, breakpoint: true });
  const note = { id: 'c', type: 'commentNode', position: { x: 0, y: 0 }, style: { width: 300, height: 200 }, data: { title: 'Note', onTitleChange() {} }, selected: true };
  const text = serializeBlueprint({ nodes: [begin, print, note], edges: [], variables: {} });
  for (const word of ['isExecuting', 'onValueChange', 'toggleBreak', 'onTitleChange', 'selected']) assert(!text.includes(word), word);
  assert.equal(parseBlueprintFile(text).doc.nodes[1].data.breakpoint, true);
  assert.equal(parseBlueprintFile('\ufeff' + text).doc.nodes.length, 3);

  const base = JSON.parse(text);
  const change = (edit) => { const copy = structuredClone(base); edit(copy); return JSON.stringify(copy); };
  const wire = (over) => ({ source: 'a', sourceHandle: 'out:exec:exec', target: 'b', targetHandle: 'in:exec:exec', ...over });
  const variable = (values) => ({ id: 'v', kind: 'get_var', position: { x: 0, y: 0 }, values });
  const bad = [
    ['', /empty/], ['   ', /empty/], ['{', /not a KeyCraft/], ['null', /does not contain/], ['[]', /does not contain/], ['42', /does not contain/],
    ['{"format":"other"}', /does not contain/], ['['.repeat(200000), /not a KeyCraft/], ['x'.repeat(2000001), /too large/],
    [change((f) => { f.version = 99; }), /newer version/], [change((f) => { f.version = 'x'; }), /version number/], [change((f) => { delete f.version; }), /version number/],
    [change((f) => { f.nodes = {}; }), /does not contain/], [change((f) => { f.nodes[0] = null; }), /damaged/],
    [change((f) => { f.nodes[0].kind = '__proto__'; }), /Unknown node/], [change((f) => { f.nodes[0].kind = 'constructor'; }), /Unknown node/],
    [change((f) => { delete f.nodes[0].kind; }), /Unknown node/], [change((f) => { f.nodes[0].id = 7; }), /valid id/], [change((f) => { f.nodes[0].id = 'b'; }), /same id/],
    [change((f) => { f.nodes[0].position.x = null; }), /position/], [change((f) => { delete f.nodes[0].position; }), /position/], [change((f) => { f.nodes[0].position.y = 1e300; }), /position/],
    [change((f) => { f.nodes[1].values.message = { a: 1 }; }), /not a valid text/], [change((f) => { f.nodes[1].values.message = 'x'.repeat(3000); }), /longer/], [change((f) => { f.nodes[1].values = []; }), /damaged/],
    [change((f) => { f.nodes = Array(301).fill(f.nodes[0]); }), /300 nodes/], [change((f) => { f.edges = Array(801).fill(wire()); }), /800 wires/],
    [change((f) => { f.edges = [wire({ target: 'zz' })]; }), /does not exist/], [change((f) => { f.edges = [wire({ targetHandle: 'in:exec:nope' })]; }), /pin that does not exist/],
    [change((f) => { f.edges = [wire({ targetHandle: 'in:string:message' })]; }), /exec pin to a string pin/], [change((f) => { f.edges = [wire({ target: 'c' })]; }), /pin that does not exist/],
    [change((f) => { f.edges = [wire({ source: 'b' })]; }), /itself/], [change((f) => { f.edges = [5]; }), /damaged/],
    [change((f) => { f.variables = { 'a b': 'float' }; }), /variable name/], [change((f) => { f.variables = { a: 'vector' }; }), /unknown type/], [change((f) => { f.variables = []; }), /damaged/],
    [text.replace('"variables": {}', '"variables": {"__proto__": "float"}'), /variable name/],
    [change((f) => { f.nodes.push(variable({ name: 'x;y', type: 'float' })); }), /valid name/], [change((f) => { f.nodes.push(variable({ name: 'x', type: 'object' })); }), /unknown type/],
    [change((f) => { f.nodes.push(variable({ name: 'x', type: 'float', value: 'abc' })); }), /valid number/],
    [change((f) => { f.variables = { x: 'bool' }; f.nodes.push(variable({ name: 'x', type: 'float' })); }), /two different types/],
  ];
  for (const [input, message] of bad) assert.throws(() => parseBlueprintFile(input), (error) => error.constructor === Error && message.test(error.message), String(message));
  const extra = parseBlueprintFile(change((f) => { f.nodes[1].values.hack = 'x'; f.nodes[1].inputs = [{ id: 'evil' }]; f.nodes[1].data = undefined; f.edges = [wire(), wire({ target: 'b' })]; }));
  assert.equal(extra.warnings.length, 2);
  assert.equal(extra.doc.edges.length, 1);
  assert(!('hack' in extra.doc.nodes[1].data.values) && extra.doc.nodes[1].data.inputs.length === 2);
  assert.equal(({}).polluted, undefined);
  console.log(docs.length + ' Blueprint files round-tripped, ' + bad.length + ' damaged files rejected');
}

async function checkVm(docs) {
  const { createBlueprintVm } = require('./engines/blueprints/blueprintVm');
  const embedded = embeddedVm();
  const { GraphIndex } = require('./engines/blueprints/documentParts');
  let compared = 0, overlapping = 0, timelines = 0;
  for (const [index, doc] of docs.entries()) {
    const expected = await evaluate(doc);
    const graph = new GraphIndex(doc);
    const kinds = new Set([...graph.reachable(graph.ofKind('event_begin_play')[0])].map((n) => n.data.kind));
    if (kinds.has('timeline_lerp')) timelines++;
    // In real time a Delay and a timeline run side by side. The evaluator has no clock, so only the errors compare.
    if (kinds.has('timeline_lerp') && kinds.has('delay')) {
      overlapping++;
      if (expected.visits.length < 40) for (const create of [createBlueprintVm, embedded]) assert.deepEqual(playToEnd(create, doc).errors, []);
      continue;
    }
    for (const create of [createBlueprintVm, embedded]) {
      const actual = playToEnd(create, doc);
      // The evaluator gives up after 40 nodes. Until then both must do the same.
      const capped = expected.visits.length >= 40;
      const cut = (list, like) => (capped ? list.slice(0, like.length) : list);
      assert.deepEqual(cut(actual.visits, expected.visits), expected.visits, 'visits of graph ' + index);
      assert.deepEqual(cut(actual.prints, expected.prints), expected.prints, 'output of graph ' + index);
      if (!capped) {
        assert.deepEqual(actual.wires, expected.wires);
        assert.deepEqual(actual.errors, []);
      }
    }
    if (expected.prints.length) compared++;
  }
  assert(compared > docs.length / 2);
  assert(timelines - overlapping > 30, 'enough graphs with a timeline were compared');
  console.log(docs.length - overlapping + ' graphs ran the same in the evaluator and in real time');
}

function graphBuilder() {
  const { createBlueprintNode, variableNode } = require('./engines/blueprints/nodeCatalog');
  const doc = { nodes: [], edges: [], variables: {} };
  return {
    doc,
    node(kind, values, id = 'n' + doc.nodes.length) {
      const node = createBlueprintNode(kind, { x: doc.nodes.length * 250, y: 0 }, id);
      Object.assign(node.data.values, values);
      doc.nodes.push(node);
      return id;
    },
    variable(name, type, setter, value) {
      const node = variableNode(name, type, setter);
      node.id = 'n' + doc.nodes.length;
      if (value !== undefined) node.data.values.value = value;
      doc.variables[name] = type;
      doc.nodes.push(node);
      return node.id;
    },
    exec(source, pin, target) {
      doc.edges.push({ id: 'e' + doc.edges.length, source, sourceHandle: 'out:exec:' + pin, target, targetHandle: 'in:exec:exec' });
    },
    data(source, type, from, target, to) {
      doc.edges.push({ id: 'e' + doc.edges.length, source, sourceHandle: 'out:' + type + ':' + from, target, targetHandle: 'in:' + type + ':' + to });
    },
  };
}

function checkVmTiming() {
  const { createBlueprintVm, parseVector, formatVector } = require('./engines/blueprints/blueprintVm');
  assert.deepEqual(['(1, -2.5, 3e2)', '(X=1.000,Y=2,Z=-3)', '4', 'abc', '(1e999, 2, 3)'].map(parseVector), [[1, -2.5, 300], [1, 2, -3], [4, 0, 0], [0, 0, 0], [0, 2, 3]]);
  assert.equal(formatVector([1.23456, -0, 1e-9]), '(1.235, 0, 0)');

  // Two delays wait at the same time, one started by BeginPlay and one by a key.
  const g = graphBuilder();
  const begin = g.node('event_begin_play'), jump = g.node('input_jump');
  const slow = g.node('delay', { duration: 1 }), quick = g.node('delay', { duration: 0.3 });
  const a = g.node('print_string', { message: 'slow' }), b = g.node('print_string', { message: 'quick' }), up = g.node('print_string', { message: 'up' });
  g.exec(begin, 'exec', slow); g.exec(slow, 'completed', a); g.exec(jump, 'pressed', quick); g.exec(quick, 'completed', b); g.exec(jump, 'released', up);
  const { vm: play, log } = record(createBlueprintVm, g.doc);
  play.input('input_jump');
  play.tick(1);
  assert.deepEqual([log.prints.length, play.activeCount], [0, 0], 'nothing runs before beginPlay');
  play.beginPlay();
  play.input('input_jump');
  assert.equal(play.activeCount, 2);
  play.tick(0.2);
  play.input('input_jump'); // Ignored while the same Delay waits, as in Unreal.
  assert.equal(play.activeCount, 2);
  play.tick(0.15);
  play.input('input_jump', 'released');
  play.tick(NaN); play.tick(-5); play.tick(0.6);
  assert.deepEqual(log.prints.map((p) => p.slice(26)), ['quick', 'up']);
  play.tick(0.1);
  assert.deepEqual(log.prints.map((p) => p.slice(26)), ['quick', 'up', 'slow']);
  play.beginPlay();
  play.stop();
  play.tick(5);
  assert.deepEqual([log.prints.length, play.activeCount], [3, 0]);

  // Event Tick passes the real delta, and variables report every change.
  const t = graphBuilder();
  const tick = t.node('event_tick'), set = t.variable('dt', 'float', true), get = t.variable('dt', 'float', false, 7);
  const gt = t.node('float_gt', { b: 0.05 }), gate = t.node('branch'), move = t.node('set_actor_location'), here = t.node('get_actor_location');
  t.exec(tick, 'exec', set); t.data(tick, 'float', 'delta', set, 'value'); t.exec(set, 'exec', gate);
  t.data(get, 'float', 'value', gt, 'a'); t.data(gt, 'bool', 'result', gate, 'condition'); t.exec(gate, 'true', move); t.data(here, 'vector', 'location', move, 'location');
  const moves = [];
  const ticking = record(createBlueprintVm, t.doc, { getLocation: () => [1, 2, 3.5], setLocation: (...v) => moves.push(v) });
  assert.deepEqual({ ...ticking.vm.variables }, { dt: 7 });
  ticking.vm.beginPlay(); ticking.vm.tick(0.01); ticking.vm.tick(0.1);
  assert.deepEqual(ticking.log.variables, [['dt', 0.01], ['dt', 0.1]]);
  assert.deepEqual(moves, [[1, 2, 3.5]]);
  assert.equal(ticking.vm.variables.dt, 0.1);

  // A wire back to an earlier node stops with a message. With a Delay in between it is a normal timer.
  const loop = graphBuilder();
  const start = loop.node('event_begin_play'), p1 = loop.node('print_string'), p2 = loop.node('sequence');
  loop.exec(start, 'exec', p1); loop.exec(p1, 'exec', p2); loop.exec(p2, 'then0', p1); loop.exec(p2, 'then1', p1);
  const stuck = record(createBlueprintVm, loop.doc);
  stuck.vm.beginPlay();
  assert.equal(stuck.log.errors.length, 1);
  assert.match(stuck.log.errors[0], /Infinite loop/);
  stuck.vm.tick(1);
  assert.equal(stuck.log.errors.length, 1);
  const clock = graphBuilder();
  const go = clock.node('event_begin_play'), beat = clock.node('print_string'), rest = clock.node('delay', { duration: 0.5 });
  clock.exec(go, 'exec', beat); clock.exec(beat, 'exec', rest); clock.exec(rest, 'completed', beat);
  const timer = record(createBlueprintVm, clock.doc);
  timer.vm.beginPlay();
  for (let i = 0; i < 5000; i++) timer.vm.tick(0.5);
  assert.deepEqual([timer.log.prints.length, timer.log.errors.length, timer.vm.activeCount], [5001, 0, 1]);
  console.log('Delays, ticks, input, variables and the loop guard passed');
}

function checkGameplayNodes() {
  const { createBlueprintVm } = require('./engines/blueprints/blueprintVm');
  for (const create of [createBlueprintVm, embeddedVm()]) {
    // Other Tag stays readable behind a Delay until the next overlap.
    const g = graphBuilder();
    const touch = g.node('event_begin_overlap'), now = g.node('print_string'), wait = g.node('delay', { duration: 1 }), later = g.node('print_string');
    g.exec(touch, 'exec', now); g.exec(now, 'exec', wait); g.exec(wait, 'completed', later);
    g.data(touch, 'string', 'otherTag', now, 'message'); g.data(touch, 'string', 'otherTag', later, 'message');
    const over = record(create, g.doc);
    over.vm.overlap('Crystal');
    assert.equal(over.log.prints.length, 0, 'nothing runs before beginPlay');
    over.vm.beginPlay();
    over.vm.overlap('Crystal'); over.vm.overlap('Goal'); over.vm.tick(1);
    assert.deepEqual(over.log.prints.map((p) => p.slice(26)), ['Crystal', 'Goal', 'Goal']);
    over.vm.stop(); over.vm.overlap('Hazard');
    assert.equal(over.log.prints.length, 3);

    // Update on every tick, then Finished once, at exactly 1. The sequence goes on without waiting.
    const t = graphBuilder();
    const jump = t.node('input_jump'), order = t.node('sequence'), line = t.node('timeline_lerp', { duration: 1 }), first = t.node('print_string', { message: 'started' });
    const move = t.node('set_actor_location'), path = t.node('vector_lerp', { from: '(0, 0, 0)', to: '(100, -50, 8)' }), end = t.node('print_string', { message: 'finished' });
    t.exec(jump, 'pressed', order); t.exec(order, 'then0', line); t.exec(order, 'then1', first); t.exec(line, 'update', move); t.exec(line, 'finished', end);
    t.data(line, 'float', 'alpha', path, 'alpha'); t.data(path, 'vector', 'result', move, 'location');
    const x = [];
    const time = record(create, t.doc, { setLocation: (...v) => x.push(v) });
    const said = () => time.log.prints.map((p) => p.slice(26));
    time.vm.beginPlay();
    time.vm.input('input_jump');
    assert.deepEqual([x.length, said(), time.vm.activeCount], [0, ['started'], 1]);
    time.vm.tick(0.25); time.vm.tick(0.5);
    assert.deepEqual(x, [[25, -12.5, 2], [75, -37.5, 6]]);
    time.vm.input('input_jump');
    time.vm.tick(0.5);
    assert.deepEqual(x.at(-1), [50, -25, 4], 'starting it again plays from the start');
    time.vm.tick(30);
    assert.deepEqual(x.at(-1), [100, -50, 8], 'a long frame ends at 1');
    assert.deepEqual(said(), ['started', 'started', 'finished']);
    const count = x.length;
    time.vm.tick(1);
    assert.deepEqual([x.length, time.vm.activeCount], [count, 0], 'a finished timeline is quiet');

    for (const duration of [0, -2, NaN]) {
      const z = graphBuilder();
      const begin = z.node('event_begin_play'), quick = z.node('timeline_lerp', { duration }), up = z.node('print_string', { message: 'update' }), done = z.node('print_string', { message: 'finished' });
      z.exec(begin, 'exec', quick); z.exec(quick, 'update', up); z.exec(quick, 'finished', done);
      const zero = record(create, z.doc);
      zero.vm.beginPlay();
      for (let i = 0; i < 3; i++) zero.vm.tick(0.016);
      assert.deepEqual(zero.log.prints.map((p) => p.slice(26)), ['update', 'finished'], 'duration ' + duration);
    }

    // Finished back into the timeline is a repeating timer, not an infinite loop. Two lerps in a circle end too.
    const r = graphBuilder();
    const go = r.node('event_begin_play'), again = r.node('timeline_lerp', { duration: 0.5 }), beat = r.node('print_string');
    r.exec(go, 'exec', again); r.exec(again, 'finished', beat); r.exec(beat, 'exec', again);
    const a = r.node('vector_lerp'), b = r.node('vector_lerp'), put = r.node('set_actor_location');
    r.data(a, 'vector', 'result', b, 'from'); r.data(b, 'vector', 'result', a, 'from'); r.data(a, 'vector', 'result', put, 'location'); r.exec(again, 'update', put);
    const repeat = record(create, r.doc, { setLocation() {} });
    repeat.vm.beginPlay();
    for (let i = 0; i < 100; i++) repeat.vm.tick(0.25);
    assert.deepEqual([repeat.log.prints.length, repeat.log.errors], [50, []]);

    const s = graphBuilder();
    const tick = s.node('event_tick'), shoot = s.node('spawn_energy_pulse'), after = s.node('print_string');
    s.exec(tick, 'exec', shoot); s.exec(shoot, 'exec', after);
    const fire = record(create, s.doc);
    fire.vm.beginPlay(); fire.vm.tick(0.1);
    assert.equal(fire.log.prints[0], 'Spawned an Energy Pulse');
    assert.equal(fire.log.prints.length, 2, 'the pulse passes execution on');
  }
  console.log('Overlap, timeline and energy pulse nodes passed');
}

/** The three example graphs through every exporter. */
function checkArenaExports() {
  const { arenaExample } = require('./engines/blueprints/arenaExamples');
  const { parseBlueprintFile, serializeBlueprint } = require('./engines/blueprints/blueprintFile');
  const { toT3D, fromT3D } = require('./engines/blueprints/ue5ClipboardSerializer');
  const { toUnrealCpp } = require('./engines/blueprints/ue5CppTranspiler');
  const docs = Object.fromEntries(['crystals', 'targets', 'platforms'].map((id) => [id, arenaExample(id)]));
  for (const doc of Object.values(docs)) {
    const file = parseBlueprintFile(serializeBlueprint(doc));
    assert.deepEqual([plain(file.doc), file.warnings], [plain(doc), []]);
    const copy = fromT3D(toT3D(doc).text);
    assert.deepEqual(copy.warnings, []);
    assert.deepEqual(plain(copy.doc).nodes.map(unrealValues), plain(doc).nodes.map(unrealValues));
    assert.deepEqual(plain(copy.doc).wires, plain(doc).wires);
  }

  const overlap = toT3D(docs.crystals), pulse = toT3D(docs.targets), timeline = toT3D(docs.platforms);
  for (const part of ['MemberName="ReceiveActorBeginOverlap"', 'PinName="OtherActor"', 'MemberName="Tags"', 'K2Node_GetArrayItem', 'PinType.ContainerType=Array', 'MemberName="Conv_NameToString"']) assert(overlap.text.includes(part), part);
  for (const part of ['K2Node_SpawnActorFromClass', 'PinName="SpawnTransform"', 'MemberName="GetTransform"', 'DefaultObject="/Script/Engine.Actor"']) assert(pulse.text.includes(part), part);
  for (const part of ['K2Node_Timeline ', 'PinName="PlayFromStart"', 'PinName="Update"', 'PinName="Finished"', 'PinName="Alpha"', 'seconds: 1.5"', 'MemberName="VLerp"']) assert(timeline.text.includes(part), part);
  assert(overlap.warnings.some((w) => /Actor Tag/.test(w)) && pulse.warnings.some((w) => /projectile/.test(w)) && timeline.warnings.some((w) => /track named Alpha/.test(w)));
  // A Timeline that was made in Unreal has no length in its text.
  const foreign = fromT3D(timeline.text.replace(/ *NodeComment=.*\n/g, '').replace(/PinName="Alpha",Direction/, 'PinName="Height",Direction'));
  assert(foreign.warnings.some((w) => /length of a Timeline/.test(w)));
  assert(foreign.doc.edges.some((e) => e.sourceHandle === 'out:float:alpha'));

  const cpp = Object.fromEntries(Object.entries(docs).map(([id, doc]) => [id, toUnrealCpp(doc)]));
  for (const part of ['virtual void NotifyActorBeginOverlap(AActor* OtherActor) override;', 'FString LastOverlapTag;']) assert(cpp.crystals.header.includes(part), part);
  for (const part of ['Super::NotifyActorBeginOverlap(OtherActor);', 'OtherActor->Tags[0].ToString()', 'Print(LastOverlapTag);', 'SetGenerateOverlapEvents(true)']) assert(cpp.crystals.source.includes(part), part);
  for (const part of ['#include "Templates/SubclassOf.h"', 'TSubclassOf<AActor> EnergyPulseClass;']) assert(cpp.targets.header.includes(part), part);
  assert(cpp.targets.source.includes('GetWorld()->SpawnActor<AActor>(EnergyPulseClass, Muzzle, GetActorRotation(), Params);'));
  assert(cpp.targets.source.includes('bCanEverTick = false'));
  assert(/float Timeline(\d+)Length = 1\.5f;[^]*bool bTimeline\1Playing = false;/.test(cpp.platforms.header));
  assert(cpp.platforms.header.includes('virtual void Tick(float DeltaTime) override;'));
  for (const part of ['bCanEverTick = true', '+= DeltaTime;', 'FMath::Lerp(FVector(1200.0, 0.0, 150.0), FVector(1200.0, 0.0, 400.0), Timeline']) assert(cpp.platforms.source.includes(part), part);
  console.log('Arena examples passed the file, Unreal text and C++ exports');
}

/** Values as Unreal receives them: empty texts and zero delays become the defaults the preview uses. */
function unrealValues([kind, values, ...rest]) {
  if (kind === 'comment') return [kind, values, ...rest];
  const { parseVector } = require('./engines/blueprints/blueprintVm');
  const vector = (text) => '(' + parseVector(text).join(', ') + ')';
  const v = { ...values };
  if (kind === 'print_string') v.message ||= 'Hello UE5!';
  if (kind === 'delay') v.duration ||= 0.4;
  if (kind === 'add_impulse') v.impulse = vector(v.impulse);
  if (kind === 'set_actor_location') v.location = vector(v.location);
  if (kind === 'vector_lerp') Object.assign(v, { from: vector(v.from), to: vector(v.to) });
  if (kind === 'for_loop') v.lastIndex = Math.round(v.lastIndex);
  // These hold display values that Unreal has no place for.
  if (kind === 'get_actor_location') delete v.location;
  if (kind === 'event_tick') delete v.delta;
  return [kind, v, ...rest];
}

function pinsOf(text) {
  const pins = new Map();
  let node = '';
  for (const line of text.split('\n')) {
    node = /^Begin Object .*Name="(\w+)"/.exec(line)?.[1] ?? node;
    const pin = /CustomProperties Pin \(PinId=([0-9A-F]{32}),(?:PinName="([^"]*)",)?(Direction="EGPD_Output",)?.*?PinCategory="(\w+)"/.exec(line);
    if (!pin) continue;
    const links = /LinkedTo=\(([^)]*)\)/.exec(line)?.[1].split(',').filter(Boolean) ?? [];
    assert(!pins.has(node + ' ' + pin[1]), 'duplicate pin id');
    pins.set(node + ' ' + pin[1], { node, name: pin[2], out: Boolean(pin[3]), type: pin[4], links, line });
  }
  return pins;
}

function checkUnrealText(docs) {
  const { toT3D, fromT3D } = require('./engines/blueprints/ue5ClipboardSerializer');
  const { parseBlueprintFile } = require('./engines/blueprints/blueprintFile');
  for (const doc of docs) {
    const { text } = toT3D(doc);
    assert.equal(toT3D(structuredClone(doc)).text, text);
    const pins = pinsOf(text);
    for (const [key, pin] of pins)
      for (const other of pin.links) {
        const to = pins.get(other);
        assert(to && to.links.includes(key) && to.out !== pin.out, 'wires are written on both pins');
      }
    const guids = [...text.matchAll(/NodeGuid=(\S+)/g)].map((m) => m[1]);
    assert(guids.every((g) => /^[0-9A-F]{32}$/.test(g)) && new Set(guids).size === guids.length);
    const back = parseBlueprintFile(text).doc;
    const want = plain(doc), got = plain(back);
    assert.deepEqual(got.nodes.map(unrealValues), want.nodes.map(unrealValues));
    // Unreal's Timeline has no Duration pin.
    const timelines = new Set(doc.nodes.flatMap((n, i) => (n.data.kind === 'timeline_lerp' ? [i] : [])));
    assert.deepEqual(got.wires, want.wires.filter((w) => !(w.endsWith(' in:float:duration') && timelines.has(Number(w.split(' ')[2])))));
  }

  // Every kind, spelled the way Unreal spells it.
  const { NODE_CATALOG } = require('./engines/blueprints/nodeCatalog');
  const g = graphBuilder();
  const id = Object.fromEntries(NODE_CATALOG.map(({ kind }) => [kind, g.node(kind)]));
  const set = g.variable('Zone', 'string', true, 'A'), get = g.variable('Lives', 'float', false, 3);
  g.exec(id.event_begin_play, 'exec', id.branch); g.exec(id.branch, 'true', id.sequence); g.exec(id.branch, 'false', set);
  g.exec(id.sequence, 'then0', id.delay); g.exec(id.delay, 'completed', id.for_loop); g.data(get, 'float', 'value', id.for_loop, 'lastIndex');
  g.exec(id.sequence, 'then1', id.add_impulse); g.data(id.get_actor_location, 'vector', 'location', id.add_impulse, 'impulse');
  g.doc.nodes.push({ id: 'note', type: 'commentNode', position: { x: -50, y: -50 }, style: { width: 500, height: 300 }, data: { title: 'Say "hi"' } });
  const { text, warnings } = toT3D(g.doc);
  for (const part of [
    'Class=/Script/BlueprintGraph.K2Node_Event ', 'MemberName="ReceiveBeginPlay"', 'MemberName="ReceiveTick"', 'K2Node_IfThenElse', 'K2Node_ExecutionSequence', 'StandardMacros:ForLoop', 'StandardMacros:FlipFlop',
    'KismetSystemLibrary\'",MemberName="PrintString"', 'MemberName="Delay"', 'PrimitiveComponent\'",MemberName="AddImpulse"', 'MemberName="K2_SetActorLocation"', 'MemberName="K2_GetActorLocation"', 'KismetMathLibrary\'",MemberName="Greater_DoubleDouble"',
    'InputKey=SpaceBar', 'Class=/Script/UnrealEd.EdGraphNode_Comment', 'NodeComment="Say \\"hi\\""', 'VariableReference=(MemberName="Zone",bSelfContext=True)', 'DefaultValue="100.000000,0.000000,250.000000"',
  ]) assert(text.includes(part), part);
  const names = new Set([...pinsOf(text).values()].map((p) => p.name));
  for (const name of ['execute', 'then', 'else', 'Condition', 'then_0', 'then_1', 'InString', 'Duration', 'NewLocation', 'Impulse', 'LastIndex', 'LoopBody', 'Completed', 'A', 'B', 'ReturnValue', 'DeltaSeconds', 'Pressed', 'Released', 'self']) assert(names.has(name), name);
  // Unreal silently turns a pasted "false" into its own default, and drops wires on unknown pin names.
  const condition = [...pinsOf(text).values()].find((p) => p.name === 'Condition');
  assert(condition.line.includes('AutogeneratedDefaultValue="true"'));
  const flip = text.slice(text.indexOf(':FlipFlop')).split('\n').find((line) => line.includes('CustomProperties Pin'));
  assert(!flip.includes('PinName'), 'the FlipFlop input has no name');
  const target = [...pinsOf(text).values()].find((p) => p.name === 'self');
  assert.equal(target.links.length, 1, 'Add Impulse has a component to act on');
  for (const pattern of [/variables/, /Simulate Physics/, /Auto Receive Input/, /Course actions/]) assert(warnings.some((w) => pattern.test(w)), String(pattern));

  // Text copied from Unreal: extra fields, an unknown node, a reroute node and one-sided wires.
  const pin = (id, name, more = '') => '   CustomProperties Pin (PinId=' + String(id).padStart(32, '0') + ',PinName="' + name + '",PinFriendlyName=NSLOCTEXT("K2Node", "x, (y", "a \\"b\\""),' + more + 'PersistentGuid=0,)';
  const link = (node, id) => 'LinkedTo=(' + node + ' ' + String(id).padStart(32, '0') + ',),';
  const out = 'Direction="EGPD_Output",PinType.PinCategory="exec",', into = 'PinType.PinCategory="exec",';
  const foreign = [
    'Begin Object Class=/Script/BlueprintGraph.K2Node_Event Name="E" ExportPath="/Script/BlueprintGraph.K2Node_Event\'/Game/A.A:EventGraph.E\'"', '   Begin Object Class=/Script/Engine.Foo Name="Inner"', '   End Object',
    '   EventReference=(MemberParent=Class\'"/Script/Engine.Actor"\',MemberName="ReceiveBeginPlay")', '   NodePosX=-16', pin(1, 'OutputDelegate', 'Direction="EGPD_Output",PinType.PinCategory="delegate",'), pin(2, 'then', out + link('Knot', 3)), 'End Object',
    'Begin Object Class=/Script/BlueprintGraph.K2Node_Knot Name="Knot"', pin(3, 'InputPin', into), pin(4, 'OutputPin', out + link('P', 5)), 'End Object',
    'Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="P"', '   FunctionReference=(MemberParent=Class\'"/Script/Engine.KismetSystemLibrary"\',MemberName="PrintString")', '   NodePosX=256', pin(5, 'execute', into), pin(6, 'then', out + link('S', 8)), pin(7, 'InString', 'PinType.PinCategory="string",DefaultValue="Hi, \\"you\\" (all)",'), 'End Object',
    'Begin Object Class=/Script/BlueprintGraph.K2Node_SpawnActorFromClass Name="S"', pin(8, 'execute', into), 'End Object', '',
  ].join('\r\n');
  const read = fromT3D(foreign);
  assert.deepEqual(read.doc.nodes.map((n) => [n.data.kind, n.position.x]), [['event_begin_play', -16], ['print_string', 256]]);
  assert.equal(read.doc.nodes[1].data.values.message, 'Hi, "you" (all)');
  assert.equal(read.doc.edges.length, 1);
  assert(read.warnings.some((w) => w.includes('SpawnActorFromClass')));

  const object = 'Begin Object Class=/Script/BlueprintGraph.K2Node_ExecutionSequence Name="Q"\nEnd Object\n';
  for (const [input, message] of [
    ['', /no text/], ['hello', /not Unreal/], ['Begin Object Name="x"\nEnd Object', /without a class/], ['Begin Object Class=/Script/A.B Name="x"\n', /cut off/], ['End Object', /damaged/],
    [object + object, /two nodes named/], ['Begin Object Class=/Script/A.Unknown Name="x"\nEnd Object', /None of these/], [Array.from({ length: 301 }, (_, i) => object.replace('"Q"', '"Q' + i + '"')).join(''), /300 nodes/],
    [object.replace('\n', '\nNodePosX=NaN\n'), /position/], ['x'.repeat(2000001), /too large/],
  ]) assert.throws(() => fromT3D(input), message);
  console.log(docs.length + ' graphs round-tripped through Unreal text');
}

async function checkCpp(docs) {
  const { toUnrealCpp, toSimulationCpp } = require('./engines/blueprints/ue5CppTranspiler');
  const JSCPP = require('JSCPP');
  const done = new Set();
  for (const doc of docs) {
    const code = toSimulationCpp(doc);
    if (done.has(code)) continue;
    done.add(code);
    const expected = await evaluate(doc);
    let output = '';
    try {
      // The app's C++ worker removes these prefixes before it runs a program.
      JSCPP.run(code.replace(/\bstd::(?=cout|cin|endl|cerr|fixed|setprecision)/g, ''), '', { stdio: { write: (s) => { output += s; } } });
    } catch (error) {
      assert.fail(String(error).slice(0, 300) + '\n' + code);
    }
    assert.equal(output, expected.prints.map((line) => line + '\n').join(''), code);
  }
  for (const doc of docs) {
    const { header, source } = toUnrealCpp(doc);
    const text = (header + source).replace(/"(?:\\.|[^"\\\n])*"/g, '""');
    for (const [open, close] of ['{}', '()']) assert.equal(text.split(open).length, text.split(close).length);
    for (const [, name] of header.matchAll(/void (\w+)\(\);/g)) if (name !== 'BeginPlay') assert(source.includes('void AKeyCraftActor::' + name + '()'), name);
    assert(!/undefined|NaN|\[object/.test(text));
  }

  const g = graphBuilder();
  const begin = g.node('event_begin_play'), tick = g.node('event_tick'), jump = g.node('input_jump'), flip = g.node('flip_flop'), delay = g.node('delay', { duration: 0.75 });
  const say = g.node('print_string', { message: 'A "b" \\ \u0131\n' }), move = g.node('set_actor_location'), push = g.node('add_impulse'), set = g.variable('float', 'bool', true, true);
  g.variable('Owner', 'string', false, 'me'); g.variable('owner', 'float', false, 2);
  g.exec(begin, 'exec', delay); g.exec(delay, 'completed', say); g.exec(tick, 'exec', move); g.exec(jump, 'pressed', flip); g.exec(flip, 'a', push); g.exec(flip, 'b', set); g.exec(set, 'exec', say);
  g.doc.nodes.push({ id: 'note', type: 'commentNode', position: { x: 0, y: 0 }, data: { title: 'two\nlines \\' } });
  const { header, source, warnings } = toUnrealCpp(g.doc);
  for (const part of ['#include "KeyCraftActor.generated.h"', 'UCLASS()', 'class AKeyCraftActor : public AActor', 'GENERATED_BODY()', 'UPROPERTY(EditAnywhere, BlueprintReadWrite', 'bool Var_float = false;', 'FString Var_Owner = TEXT("me");', 'double Var_owner_2 = 2.0;', 'FTimerHandle DelayTimer5;', 'bool bFlipFlop4 = false;', 'virtual void Tick(float DeltaTime) override;']) assert(header.includes(part), part);
  for (const part of ['#include "KeyCraftActor.h"', 'SetTimer(DelayTimer5, this, &AKeyCraftActor::AfterDelay5, 0.75f, false)', 'GEngine->AddOnScreenDebugMessage', 'SetActorLocation(FVector(100.0, 0.0, 250.0)', 'BindKey(EKeys::SpaceBar, IE_Pressed, this, &AKeyCraftActor::OnJumpKey)', 'Print(TEXT("A \\"b\\" \\\\ \\u0131\\n"));', '// Graph comment: two lines /\n', 'Var_float = true;', 'AutoReceiveInput = EAutoReceiveInput::Player0;']) assert(source.includes(part), part);
  assert.equal(source.match(/void AKeyCraftActor::Step\d+\(\)/g).length, 1, 'a node with two wires becomes one function');
  assert(warnings.some((w) => w.includes('Var_float')));
  console.log(done.size + ' simulations compiled and matched the evaluator');
}

function checkGames(docs) {
  const { exportGameHtml } = require('./engines/blueprints/exportExecutableHtml');
  for (const doc of docs) {
    for (const title of ['Turret', EVIL[0] + ' & "co"']) {
      const html = exportGameHtml(doc, title);
      assert.equal(html.match(/<script/gi).length, 1);
      assert.equal(html.match(/<\/script/gi).length, 1);
      assert(!html.includes('<!--') && !/[\u2028\u2029]/.test(html));
      const script = /<script>([\s\S]*)<\/script>/.exec(html)[1];
      new vm.Script(script);
      const data = vm.runInNewContext('(' + /const DATA = (.*);\n/.exec(script)[1] + ')');
      assert.deepEqual(JSON.parse(JSON.stringify(data.doc.variables)), doc.variables);
      assert.deepEqual(JSON.parse(JSON.stringify(data.doc.nodes.map((n) => n.data.values ?? null))), doc.nodes.map((n) => n.data.values ?? null));
      const shell = html.replace(script, '');
      assert(!/(?:https?:)?\/\/[\w.-]+\.\w/.test(shell) && !/https?:|@import|\bfetch\(|XMLHttpRequest|WebSocket|import\(/.test(html.replace(/const DATA = .*;\n/, '')));
      assert(html.includes("default-src 'none'"));
    }
  }
  console.log(docs.length * 2 + ' exported games parsed, with no outside address');
}

/** Runs an exported game without a browser. Returns what it printed, its page and a way to press keys. */
function playGame(doc, seconds, onFrame = () => {}, arena) {
  const { exportGameHtml } = require('./engines/blueprints/exportExecutableHtml');
  const html = exportGameHtml(doc, 'Test', arena);
  const listeners = {}, elements = new Map(), prints = [];
  let queue = [];
  const element = (id) => {
    const self = {
      style: {}, dataset: {}, hidden: false, clientWidth: 800, clientHeight: 600, namespaceURI: 'svg',
      append(...items) { if (id === 'messages') for (const item of items) prints.push(item); },
      prepend() {}, remove() {}, setAttribute() {}, focus() {}, addEventListener() {},
      querySelector: () => element('svg'),
      getContext: () => new Proxy({}, { get: (_, key) => (key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }),
    };
    return self;
  };
  const get = (id) => { if (!elements.has(id)) elements.set(id, element(id)); return elements.get(id); };
  const context = {
    document: { getElementById: get, createElement: () => element(), createElementNS: () => element(), querySelectorAll: () => [], addEventListener() {}, hidden: false },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    matchMedia: () => ({ matches: false }), requestAnimationFrame: (callback) => queue.push(callback), setTimeout() {}, devicePixelRatio: 1,
  };
  vm.runInNewContext(/<script>([\s\S]*)<\/script>/.exec(html)[1], context);
  const key = (type, code) => { let used = false; listeners[type]({ code, target: {}, preventDefault() { used = true; } }); return used; };
  for (let i = 0; i <= seconds * 60 + 1; i++) {
    onFrame(i, key);
    const now = queue;
    queue = [];
    now.forEach((callback) => callback((i * 1000) / 60));
  }
  return { html, prints: prints.map((item) => item.textContent), hud: get('hud').textContent, result: get('result'), resultText: get('result-text').textContent };
}

function checkGameWorld() {
  const { PieWorld, GRAVITY } = require('./engines/blueprints/pieWorld');
  const { createBlueprintVm } = require('./engines/blueprints/blueprintVm');
  const { WORLD_SOURCE } = require('./engines/blueprints/vmSource');
  const Embedded = vm.runInNewContext('(() => {' + WORLD_SOURCE + ';return PieWorld})()');
  // The exported world and the one behind Play in 3D give the same numbers, frame by frame.
  const g = graphBuilder();
  const begin = g.node('event_begin_play'), push = g.node('add_impulse', { impulse: '(120, -40, 500)' }), wait = g.node('delay', { duration: 2.5 }), move = g.node('set_actor_location', { location: '(100, 0, 250)' });
  g.exec(begin, 'exec', push); g.exec(push, 'exec', wait); g.exec(wait, 'completed', move);
  const track = (World) => {
    const world = new World(), path = [];
    const host = { print() {}, onNode() {}, onWire() {}, onVariable() {}, onError() {}, addImpulse: (...v) => world.addImpulse(...v), setLocation: (...v) => world.setLocation(...v), getLocation: () => world.location };
    const machine = createBlueprintVm(g.doc, host);
    path.push([...world.location]);
    machine.beginPlay();
    for (let i = 0; i < 300; i++) { machine.tick(1 / 60); world.step(1 / 60); path.push([...world.location]); }
    return path;
  };
  const path = track(PieWorld);
  assert.deepEqual(track(Embedded), path);
  assert.deepEqual(path[0], [0, 0, 0], 'the actor starts with its feet on the floor');
  assert.equal(GRAVITY, 980);
  assert(Math.abs(Math.max(...path.slice(0, 60).map((p) => p[2])) - 500 ** 2 / (2 * 980)) < 1, 'Add Impulse changes the velocity');
  assert.equal(path.at(-1)[2], 0);
}

function checkGameInput() {
  const quiet = graphBuilder();
  const start = quiet.node('event_begin_play'), hello = quiet.node('print_string', { message: 'start' });
  quiet.exec(start, 'exec', hello);
  const codes = ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyQ', 'ShiftLeft'];
  const used = [];
  const game = playGame(quiet.doc, 0.5, (i, key) => { if (i === 5) used.push(...codes.filter((code) => key('keydown', code))); });
  assert.deepEqual(used, [], 'no key is taken over without an input event');
  assert.deepEqual(game.prints, ['start']);
  assert.match(game.html, /<p>This graph has no input events/);
  assert(!game.html.includes('<button type="button" data-action='));

  const g = graphBuilder();
  const jump = g.node('input_jump'), right = g.node('input_right'), a = g.node('print_string', { message: 'pressed' }), b = g.node('print_string', { message: 'released' }), c = g.node('print_string', { message: 'right' });
  g.exec(jump, 'pressed', a); g.exec(jump, 'released', b); g.exec(right, 'exec', c);
  const taken = [];
  const live = playGame(g.doc, 0.5, (i, key) => {
    if (i === 5) taken.push(...codes.filter((code) => key('keydown', code)));
    if (i === 10) key('keyup', 'Space');
  });
  assert.deepEqual(taken, ['Space', 'KeyD', 'ArrowRight']);
  assert.deepEqual(live.prints, ['pressed', 'right', 'released']);
  assert(!live.html.includes('no input events'));
  assert.deepEqual([...live.html.matchAll(/data-action="(\w+)"/g)].map((m) => m[1]), ['input_jump', 'input_right']);
  console.log('Exported games share the 3D play world and only use keys the graph handles');
}

/** The exported file and Play in 3D, given the same keys on the same frames, end with the same score. */
function checkGameArenas() {
  const { arenaExample } = require('./engines/blueprints/arenaExamples');
  const { PieArena, ARENAS } = require('./engines/blueprints/pieArena');
  const { PieWorld } = require('./engines/blueprints/pieWorld');
  const { createBlueprintVm } = require('./engines/blueprints/blueprintVm');
  const events = { KeyD: 'input_right', KeyQ: 'input_lane', KeyE: 'input_collect', Space: 'input_jump' };
  const every = (gap, code, from = 10) => (i) => (i >= from && (i - from) % gap === 0 ? [code] : []);
  const shoot = every(12, 'KeyE'), hop = every(240, 'Space');
  const scripts = {
    crystals: (i) => (i >= 10 && (i - 10) % 24 === 0 ? [{ R: 'KeyD', L: 'KeyQ' }[ 'RRLRRRLRRRLRLRR'[(i - 10) / 24] ]].filter(Boolean) : []),
    targets: (i) => [...shoot(i), ...hop(i)],
    // Jumps found by watching the platforms, written down as frame numbers.
    platforms: every(97, 'Space'),
  };
  for (const [id, script] of Object.entries(scripts)) {
    const doc = arenaExample(id), seconds = 20;
    const game = playGame(doc, seconds, (i, key) => { for (const code of script(i)) { key('keydown', code); key('keyup', code); } }, id);

    const world = new PieWorld();
    let arena = null, outcome;
    const machine = createBlueprintVm(doc, {
      print() {}, onNode() {}, onWire() {}, onVariable() {}, onError: assert.fail, addImpulse: (...v) => world.addImpulse(...v), setLocation: (...v) => world.setLocation(...v),
      getLocation: () => world.location, onAction: (kind) => world.runCourseAction(kind), spawnPulse: () => arena.spawnPulse(),
    });
    arena = new PieArena(id, world, { overlap: (tag) => machine.overlap(tag), note: (note) => { if (note === 'won' || note === 'lost') outcome = note; } });
    machine.beginPlay();
    // The page starts its clock on the first frame, and the first step follows on the second.
    for (let i = 0; i <= seconds * 60 + 1; i++) {
      for (const code of script(i)) { machine.input(events[code]); machine.input(events[code], 'released'); }
      if (i) arena.frame(machine, Math.min(0.05, (i * 1000) / 60 / 1000 - ((i - 1) * 1000) / 60 / 1000));
    }
    assert.equal(game.hud, arena.hud, id + ' score');
    assert.equal(game.resultText, { won: 'You won!', lost: 'No lives left.' }[outcome], id + ' result');
    if (id !== 'platforms') assert.equal(outcome, 'won', id + ' is won from the exported file');
    const preset = ARENAS.find((a) => a.id === id);
    assert(game.html.includes(preset.goalText) && game.html.includes('"arena":"' + id + '"'));
  }
  const fire = playGame(arenaExample('targets'), 0, undefined, 'targets');
  assert.match(fire.html, /data-action="input_collect">Fire </);
  assert.match(playGame(arenaExample('targets'), 0).html, /id="bar"><span><strong>Free Stage[^]*"arena":"free"/, 'the Free Stage is the default');
  console.log('Exported arenas play like Play in 3D');
}

module.exports = async function ue5Tests() {
  assert.equal(fs.readFileSync(VM_TEXT, 'utf8').replace(/\r\n/g, '\n'), vmModule(), 'vmSource.ts is out of date: run node src/ue5-tests.cjs --write-vm');
  const lessons = lessonDocuments();
  const mixed = Array.from({ length: 300 }, (_, i) => randomDocument(i));
  const cyclic = Array.from({ length: 60 }, (_, i) => randomDocument(1000 + i, true));
  checkFiles([...lessons.slice(0, 100), ...mixed]);
  await checkVm([...lessons, ...mixed, ...cyclic]);
  checkVmTiming();
  checkGameplayNodes();
  checkArenaExports();
  checkUnrealText([...lessons.slice(0, 100), ...mixed, ...cyclic]);
  await checkCpp([...lessons, ...mixed, ...cyclic]);
  checkGameWorld();
  checkGameInput();
  checkGameArenas();
  checkGames([...lessons.slice(0, 8), ...mixed.slice(0, 40)]);
};

if (require.main === module) {
  if (process.argv.includes('--write-vm')) fs.writeFileSync(VM_TEXT, vmModule());
  else require('./test-loader.cjs').run(module.exports);
}
