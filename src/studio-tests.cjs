/** Capstones, saved profiles, daily quests, shared levels and portfolio data. Run by project-tests.cjs. */
const assert = require('node:assert/strict');
const vm = require('node:vm');

async function capstones() {
  const { CAPSTONES, CAPSTONE_IDS } = require('./data/capstones');
  const { modelChecks } = require('./data/lessons/workshops');
  const { executeBlueprintGraph, compileBlueprintGraph, evaluateBlueprintTests } = require('./engines/blueprints/blueprintEvaluator');
  const { graphEffects, modelFor } = require('./engines/capstone/work');
  const { lessonCues } = require('./data/lessons/coachSteps');

  const solutions = {
    'turret-defense': 'return Math.round(base * Math.max(0, 1 - dist / maxRange));',
    'cyber-vault': 'const sum = [...String(code)].reduce((a, d) => a + Number(d), 0); return sum % 10 === checksum ? 1 : 0;',
    'hover-pad': 'return Math.round(impulse * (1 - drag) / mass);',
    'loot-chest': 'return Math.min(5, 1 + Math.floor(luck / 25) + Math.floor(streak / 3));',
    'solar-relay': 'return Math.max(0, Math.round(panels * 25 * Math.cos(angleDeg * Math.PI / 180)));',
    'reactor-boss': 'return Math.max(20, temp + load * 4 - coolant * 3);',
  };
  assert.deepEqual(CAPSTONES.map((p) => p.id), [...CAPSTONE_IDS]);
  assert.equal(CAPSTONES.length, 6);

  const run = async (project, edges) => {
    const { nodes } = project.graph.coachGraph;
    const logs = await executeBlueprintGraph(nodes, edges, { fast: true, onActiveNode() {}, onLog() {}, shouldStop: () => false });
    return evaluateBlueprintTests(nodes, edges, compileBlueprintGraph(nodes, edges).ok, logs, project.graph.testSpecs).passed;
  };

  for (const project of CAPSTONES) {
    // Stage 1: the starter fails, the reference passes, and moving or restyling any part fails again.
    const scene = project.model.initialScene;
    assert(!project.model.validate(scene), project.id + ' starter model must not pass');
    const solved = { ...scene, meshes: structuredClone(scene.guide) };
    assert(project.model.validate(solved), project.id + ' reference model');
    assert.equal(modelChecks(solved, scene.guide).length, 6);
    for (let i = 0; i < solved.meshes.length; i++) {
      const moved = structuredClone(solved);
      // A mouse cannot hit exact values, so a near miss counts. Just past the 0.12 limit does not.
      moved.meshes[i].position[0] += 0.03;
      assert(project.model.validate(moved), project.id + ' accepts a near miss');
      moved.meshes[i].position[0] += 0.1;
      assert(!project.model.validate(moved), project.id + ' refuses a misplaced part');
    }

    // Stage 2: the reference wiring passes; removing any single wire fails.
    const { edges } = project.graph.coachGraph;
    assert(!(await run(project, [])), project.id + ' unwired graph must not pass');
    assert(await run(project, edges), project.id + ' reference graph');
    for (const edge of edges) assert(!(await run(project, edges.filter((e) => e !== edge))), project.id + ' without ' + edge.id);

    // Stage 3: four unit tests; the empty starter fails them, a correct body passes.
    const { initialFile, title } = project.code;
    assert.equal(initialFile.runCases.length, 4);
    const evaluate = (code) => initialFile.runCases.map((c) => vm.runInNewContext(`${code}\n${c.label}`, {}, { timeout: 500 }));
    const expected = initialFile.runCases.map((c) => c.expected);
    assert.notDeepEqual(evaluate(initialFile.code), expected);
    const answer = initialFile.code.replace(/\{\n {2}\n\}/, () => `{\n  ${solutions[project.id]}\n}`);
    assert.notEqual(answer, initialFile.code);
    assert.deepEqual(evaluate(answer), expected, title);

    // Stage 4 reads the player's work, and falls back to the reference when a backup was edited.
    assert.equal(modelFor(project, { meshes: solved.meshes }), solved.meshes);
    assert.equal(modelFor(project, { meshes: [{}] }), scene.guide);
    const effects = await graphEffects(project, { graph: project.graph.coachGraph });
    assert(effects.prints.length > 0);
    for (const stage of [project.model, project.graph, project.code]) assert(lessonCues(stage).length > 1);
  }
  const effects = async (id) => graphEffects(CAPSTONES.find((p) => p.id === id), {});
  assert.deepEqual((await effects('turret-defense')).compare, [30, 18]);
  assert.equal((await effects('cyber-vault')).moveX, 160);
  assert.equal((await effects('hover-pad')).impulse, 900);
  assert.equal((await effects('solar-relay')).loops, 4);
  console.log('6 capstones: models, graphs and code tests passed');
}

function profiles() {
  const { STORE_VERSION, MAX_SNAPSHOTS, migrateProfile, sanitizeProfile, inspectProfile, profileData } = require('./store/persistence');
  const { useGameStore } = require('./store/useGameStore');
  assert.equal(STORE_VERSION, 2);
  const defaults = profileData(useGameStore.getInitialState());

  // An old save keeps every value it had, and today's XP seeds the heatmap.
  const old = { xp: 940, streak: 6, avatarName: 'Mira', completedLessonIds: ['a', 'b'], lastPracticeDate: '2026-03-04', todayXp: 120 };
  const upgraded = sanitizeProfile(migrateProfile(old, 0), defaults);
  for (const [key, value] of Object.entries(old)) assert.deepEqual(upgraded[key], value);
  assert.deepEqual(upgraded.dailyXpHistory, { '2026-03-04': 120 });
  assert.deepEqual(upgraded.capstoneStages, {});
  assert.deepEqual(upgraded.capstoneWork, {});
  assert.deepEqual(migrateProfile(upgraded, 2), upgraded);
  const kept = { ...old, dailyXpHistory: { '2026-03-04': 300 } };
  assert.deepEqual(migrateProfile(kept, 1).dailyXpHistory, { '2026-03-04': 300 });

  // Damaged fields fall back one by one.
  assert.deepEqual(migrateProfile(null, 0), {});
  const damaged = sanitizeProfile({ xp: 'lots', streak: 3, themeId: 'nope', capstoneStages: { a: [0], b: 'x' }, capstoneWork: { a: { meshes: [{}] }, b: { code: 'ok' } } }, defaults);
  assert.equal(damaged.xp, defaults.xp);
  assert.equal(damaged.streak, 3);
  assert.equal(damaged.themeId, defaults.themeId);
  assert.deepEqual(damaged.capstoneStages, { a: [0] });
  assert.deepEqual(damaged.capstoneWork, { b: { code: 'ok' } });
  const shot = (i) => ({ id: 's' + i, title: 't', createdAt: 'now', dataUrl: 'data:image/webp;base64,AA' });
  assert.equal(sanitizeProfile({ portfolioSnapshots: Array.from({ length: 30 }, (_, i) => shot(i)) }, defaults).portfolioSnapshots.length, MAX_SNAPSHOTS);

  // An export can be imported again. Anything else is refused.
  const summary = inspectProfile(JSON.stringify(upgraded), defaults);
  assert(summary.ok && summary.text.startsWith('Mira: 940 XP, 2 lessons'));
  for (const bad of ['', '{', '[]', 'null', '{"xp":1}']) assert(!inspectProfile(bad, defaults).ok);
  console.log('Save migration, repair and import checks passed');
}

function dailyQuests() {
  const { useGameStore, getDailySnapshot, getTodayIso } = require('./store/useGameStore');
  const { DAILY_QUESTS, questStatus } = require('./data/dailyQuests');
  const store = useGameStore;
  // Node has no localStorage, and zustand warns about that on every write.
  const { warn } = console;
  console.warn = () => {};
  store.setState(store.getInitialState(), true);
  const today = getTodayIso();
  assert(!store.getState().claimDailyQuest('daily-xp'));
  assert(!store.getState().claimDailyQuest('no-such-quest'));

  store.setState({ lastPracticeDate: today, todayXp: 500, dailyXpGoal: 50, dailyActivityDate: today });
  const gems = store.getState().gems;
  assert(store.getState().claimDailyQuest('daily-xp'));
  assert.equal(store.getState().gems, gems + 25);
  assert(!store.getState().claimDailyQuest('daily-xp'), 'a quest pays once a day');

  // The next day starts from zero, and yesterday's claim does not carry over.
  const tomorrow = new Date(Date.parse(today + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
  const next = getDailySnapshot(store.getState(), tomorrow);
  assert.deepEqual([next.todayXp, next.lessons, next.jobs, next.cpu, next.bestCombo, next.claimed], [0, 0, 0, 0, 0, []]);
  assert(DAILY_QUESTS.every((quest) => !questStatus(quest, next).ready));

  // Capstone stages pay once, and only the last one pays the project reward.
  const id = 'loot-chest';
  for (const stage of [0, 1, 2]) store.getState().completeCapstoneStage(id, stage);
  const before = store.getState();
  assert.deepEqual(before.completeCapstoneStage(id, 3), { xp: 500, gems: 100 });
  assert.equal(store.getState().xp, before.xp + 500);
  assert.equal(store.getState().gems, before.gems + 100);
  assert.equal(store.getState().completeCapstoneStage(id, 3), null);
  store.getState().saveCapstoneWork(id, { graph: { nodes: [{ id: 'n', position: { x: 0, y: 0 }, data: { onChange() {} } }], edges: [] } });
  store.getState().saveCapstoneWork(id, { code: 'x' });
  assert.deepEqual(store.getState().capstoneWork[id], { graph: { nodes: [{ id: 'n', position: { x: 0, y: 0 }, data: {} }], edges: [] }, code: 'x' });
  store.setState(store.getInitialState(), true);
  console.warn = warn;
  console.log('Daily quest rollover and capstone rewards passed');
}

function trophies() {
  const { TROPHY_GROUPS } = require('./data/trophies');
  const { heatmapDays } = require('./lib/portfolioStats');
  const ids = TROPHY_GROUPS.flatMap((group) => group.trophies.map((t) => t.id));
  assert.equal(TROPHY_GROUPS.length, 4);
  assert.equal(ids.length, 24);
  assert.equal(new Set(ids).size, 24);
  const days = heatmapDays({ '2026-03-01': 260 }, '2026-03-02');
  assert.equal(days.length, 91);
  assert.deepEqual(days.slice(-2), [{ iso: '2026-03-01', xp: 260, tier: 3 }, { iso: '2026-03-02', xp: 0, tier: 0 }]);
  console.log('24 trophies and the activity heatmap passed');
}

function sharedLevels() {
  const { encodeQuest, decodeQuest, previewQuest, questCodeFrom, questShareLink } = require('./data/customQuest');
  const map = '@.~A..E' + '.'.repeat(41) + 'G';
  const lone = map.replace('E', '.');
  const code = encodeQuest(map);
  assert.equal(code, 'KC1-' + Buffer.from(map).toString('base64'));
  assert.equal(encodeQuest(decodeQuest(code)), code);
  const raw = (cells) => 'KC1-' + Buffer.from(cells).toString('base64');
  for (const bad of ['', 'KC1-', 'KC1-!!', 'KC2-' + code.slice(4), raw(lone), raw(map.replace('@', '.')), raw(map.replace('G', '.')), raw(map.slice(1)), raw(map.replace('~', '?'))])
    assert.throws(() => decodeQuest(bad), bad);

  // The builder can preview half a portal. It stays plain floor until the exit is placed.
  const half = previewQuest(lone);
  assert.equal(half.warning, 'Place Warp out (E) to finish the portal');
  assert.equal(half.level.tiles[0][3], 'floor');
  assert.equal(previewQuest(map).warning, null);
  for (const page of ['https://example.com/world3d/create', 'file:///C:/KeyCraft-Studio.html'])
    assert.equal(questCodeFrom(questShareLink(code, new URL(page))), code);
  console.log('Shared level codes and unpaired portals passed');
}

function blueprintEditor() {
  const { createBlueprintNode, variableNode, NODE_CATALOG } = require('./engines/blueprints/nodeCatalog');
  const W = require('./engines/blueprints/wiring');
  const H = require('./engines/blueprints/history');
  const begin = createBlueprintNode('event_begin_play', { x: 0, y: 0 }, 'begin');
  const print = createBlueprintNode('print_string', { x: 300, y: 0 }, 'print');

  // Dropping a wire on empty canvas offers only nodes that can take it.
  const out = W.createPendingPin('begin', 'out:exec:exec', 'source');
  const kinds = W.templatesForPin(NODE_CATALOG, out).map((t) => t.kind);
  assert(kinds.includes('branch') && !kinds.includes('event_tick') && !kinds.includes('pure_boolean'));
  assert.deepEqual(W.templatesForPin(NODE_CATALOG, W.createPendingPin('b', 'in:bool:condition', 'target')).map((t) => t.kind), ['pure_boolean', 'float_gt']);
  const message = W.createPendingPin('print', 'in:string:message', 'target');
  assert.deepEqual(W.variableActionsForPin({ Zone: 'string', HP: 'float' }, message), [{ name: 'Zone', type: 'string', setter: false }]);

  // An exec output holds one wire, so a second one replaces the first.
  let edges = W.connectPins([], W.connectionForSpawn(out, print), 1);
  edges = W.connectPins(edges, W.connectionForSpawn(out, createBlueprintNode('delay', { x: 0, y: 0 }, 'delay')), 2);
  assert.deepEqual(edges.map((e) => [e.source, e.target, e.targetHandle]), [['begin', 'delay', 'in:exec:exec']]);
  assert.equal(W.connectionForSpawn(message, variableNode('Zone', 'string', false)).sourceHandle, 'out:string:value');

  // Undo groups typing, ignores selection, and keeps a bounded number of steps.
  const typed = (text) => H.takeSnapshot([begin, { ...print, data: { ...print.data, values: { message: text } } }], edges);
  let history = H.createHistory(typed(''));
  history = H.recordHistory(history, typed('a'), { now: 1000 });
  history = H.recordHistory(history, typed('ab'), { now: 1200 });
  assert.equal(history.past.length, 1);
  assert.equal(H.undoHistory(history).present.nodes[1].data.values.message, '');
  const selected = { ...history.present, nodes: history.present.nodes.map((n) => ({ ...n, selected: true })) };
  assert.equal(H.recordHistory(history, selected), history);
  for (let i = 0; i < 40; i++) history = H.recordHistory(history, typed('v' + i), { now: 1e4 + i * 5000 });
  assert.equal(H.HISTORY_LIMIT, 30);
  assert.equal(history.past.length, 30);
  const undone = H.undoHistory(history);
  assert.equal(H.documentKey(H.redoHistory(undone).present), H.documentKey(history.present));
  assert.equal(H.recordHistory(undone, typed('new'), { now: 9e9 }).future.length, 0);
  console.log('Blueprint wire menu and undo history passed');
}

module.exports = async function studioTests() {
  profiles();
  dailyQuests();
  trophies();
  sharedLevels();
  blueprintEditor();
  await capstones();
};
if (require.main === module) throw new Error('Run node src/project-tests.cjs');
