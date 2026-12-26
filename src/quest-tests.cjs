/** 3D Quest: block translation, templates, share codes, filters and crash tips. Run by project-tests.cjs. */
const assert = require('node:assert/strict');

/** Small repeatable generator, so a failure can be replayed. */
function random(seed) {
  let state = seed;
  return (max) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * max);
  };
}

function translation() {
  const { compileBlocks, compilePython, compileJavaScript } = require('./engines/world3d/commandCompiler');
  const { translateBlocks, moveItem } = require('./engines/world3d/blockProgram');
  const { getWorld3DLevel } = require('./data/world3dLevels');
  const { exerciseLevel } = require('./engines/world3d/exercises');
  const { routePlan } = require('./data/lessons/coachSteps');
  const { skills } = require('./engines/world3d/skills');
  const types = ['move', 'turnLeft', 'turnRight', 'jump', 'collect', 'turnAround', 'safeMove', 'jumpGap', 'scan', ...skills.map(([key]) => key)];

  let programs = 0;
  let loops = 0;
  const check = (blocks, label) => {
    const { actions, error } = compileBlocks(blocks);
    assert(!error, label);
    for (const [language, compile] of [['python', compilePython], ['js', compileJavaScript]]) {
      const code = translateBlocks(blocks, language);
      const result = compile(code);
      assert.equal(result.error, undefined, `${label} ${language}\n${code}`);
      assert.deepEqual(result.actions, actions, `${label} ${language}\n${code}`);
      if (code.includes('for ')) loops++;
    }
    programs++;
  };

  // Every command alone, at every repeat count the editor and the compiler allow.
  for (const type of types) for (const count of [undefined, 0, 1, 2, 8, 20, 25]) check([{ type, count }], type + count);
  // Random programs, half of them built from a repeated phrase.
  const pick = random(7);
  for (let n = 0; n < 4000; n++) {
    const block = () => ({ type: types[pick(n % 3 ? 5 : types.length)], count: 1 + pick(n % 4 ? 3 : 8) });
    let blocks = Array.from({ length: 1 + pick(7) }, block);
    if (n % 2) blocks = [...blocks, ...Array.from({ length: 1 + pick(4) }, () => blocks).flat()];
    while (compileBlocks(blocks).error) blocks = blocks.slice(1);
    check(blocks, 'program ' + n);
  }
  // The worked route of every level, in all three exercises.
  for (let n = 1; n <= 2000; n++)
    for (const i of [0, 1, 2]) check(routePlan(exerciseLevel(getWorld3DLevel(n), i), i).map((type) => ({ type })), `level ${n}/${i}`);
  // The longest programs the compiler accepts.
  for (const type of ['move', 'turnLeft']) check(Array(10).fill({ type, count: 20 }), 'long ' + type);
  check(Array.from({ length: 200 }, (_, i) => ({ type: i % 2 ? 'move' : 'scan' })), 'long pair');
  assert.equal(translateBlocks([], 'python'), '');
  assert.equal(translateBlocks(Array(11).fill({ type: 'move', count: 20 }), 'js'), '');
  assert(loops > 1000);

  // It reads like code a person would write.
  const square = Array(4).fill([{ type: 'move', count: 3 }, { type: 'turnLeft' }]).flat();
  assert.equal(translateBlocks(square, 'python'), 'for i in range(4):\n    hero.move(3)\n    hero.turn_left()\n');
  assert.equal(translateBlocks(square, 'js'), 'for (let i = 0; i < 4; i++) {\n  hero.move(3);\n  hero.turnLeft();\n}\n');
  assert.equal(translateBlocks([{ type: 'move' }, { type: 'move' }, { type: 'jumpGap', count: 2 }], 'python'), 'hero.move(2)\nfor i in range(2):\n    hero.jump_gap()\n');

  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveItem(list, 1, 99), ['a', 'c', 'd', 'b']);
  assert.equal(moveItem(list, 2, 2), list);
  assert.equal(moveItem(list, 9, 0), list);
  console.log(`${programs} block programs translate to the same Python and JavaScript actions`);
}

function sharing() {
  const quest = require('./data/customQuest');
  const { simulateRun } = require('./engines/world3d/commandCompiler');
  const raw = (cells) => 'KC1-' + Buffer.from(cells, 'latin1').toString('base64');

  // Codes made before start directions existed, written out so no later change can move them.
  const oldCodes = [
    ['.......' + '..WW...' + '.......' + '@.*S.BG' + '.......' + '....~~.' + '.......', 'KC1-Li4uLi4uLi4uV1cuLi4uLi4uLi4uQC4qUy5CRy4uLi4uLi4uLi4ufn4uLi4uLi4uLg=='],
    ['@SSB..G' + '.'.repeat(42), 'KC1-QFNTQi4uRy4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLg=='],
    ['@.~A..E' + '.'.repeat(41) + 'G', 'KC1-QC5+QS4uRS4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uRw=='],
  ];
  for (const [cells, code] of oldCodes) {
    assert.equal(quest.encodeQuest(cells), code);
    assert.equal(quest.decodeQuest(code), cells);
    const { start } = quest.customQuest(cells);
    assert.deepEqual(start, { x: cells.indexOf('@') % 7, z: Math.floor(cells.indexOf('@') / 7), dir: 1 });
  }
  // Any map the old alphabet could hold still makes the round trip untouched.
  const pick = random(11);
  for (let n = 0; n < 500; n++) {
    const cells = Array.from({ length: 49 }, () => '.PW~_SB* '[pick(9)]);
    const [start, goal] = [pick(24), 24 + pick(25)];
    cells[start] = '@';
    cells[goal] = 'G';
    const map = cells.join('');
    assert.equal(quest.encodeQuest(map), raw(map));
    assert.equal(quest.decodeQuest(raw(map)), map);
    assert.equal(quest.customQuest(map).start.dir, 1);
    // A direction changes the Start tile and nothing else.
    for (const dir of [0, 1, 2, 3]) {
      const turned = quest.withStartDirection(map, dir);
      assert.equal(turned.length, 49);
      assert.equal(turned.replace(/[@^v<]/, '@'), map);
      const level = quest.customQuest(quest.decodeQuest(quest.encodeQuest(turned)));
      assert.deepEqual(level.start, { x: start % 7, z: Math.floor(start / 7), dir });
      assert.deepEqual(level.tiles, quest.customQuest(map).tiles);
      assert.equal(quest.startDirection(turned), dir);
    }
  }
  assert.throws(() => quest.decodeQuest(raw('@^' + '.'.repeat(46) + 'G')), /one Start/);

  assert.equal(quest.QUEST_TEMPLATES.length, 4);
  assert.equal(new Set(quest.QUEST_TEMPLATES.map((t) => t.cells)).size, 4);
  for (const { id, cells, solution } of quest.QUEST_TEMPLATES) {
    const sim = simulateRun(quest.customQuest(cells), solution);
    assert(sim.won, `${id}: ${sim.failReason}`);
    assert.equal(quest.decodeQuest(quest.encodeQuest(cells)), cells);
  }

  // Painting: single tiles move, and a drag covers every tile on its way.
  const map = quest.QUEST_TEMPLATES[0].cells;
  const moved = quest.paintTile(map, 0, '<');
  assert.equal([...moved].filter(quest.isStartTile).join(''), '<');
  assert.equal(moved[map.indexOf('@')], '.');
  assert.equal(quest.paintTile(map, 0, 'G').split('G').length, 2);
  assert.equal(quest.paintTile(map, 0, 'W').length, 49);
  assert.deepEqual(quest.tilesBetween(0, 24), [0, 8, 16, 24]);
  assert.deepEqual(quest.tilesBetween(6, 4), [6, 5, 4]);
  assert.deepEqual(quest.tilesBetween(9, 9), [9]);
  console.log('Old level codes unchanged, start directions and 4 solvable templates passed');
}

function filters() {
  const F = require('./components/world3d/questFilters');
  const { getWorld3DLevel } = require('./data/world3dLevels');
  for (let n = 1; n <= 2000; n++) assert.equal(F.isBossLevel(n), getWorld3DLevel(n).isBoss, 'boss ' + n);

  const stars = { 1: 3, 2: 1, 3: 2, 10: 1, 101: 3, 2000: 2 };
  assert.deepEqual(F.levelsInWorld(1, 'improve', stars), [2, 3, 10]);
  assert.deepEqual(F.levelsInWorld(1, 'bosses', stars), [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100]);
  assert.equal(F.levelsInWorld(1, 'all', stars).length, 100);
  assert(!F.levelsInWorld(1, 'unfinished', stars).some((n) => stars[n]));
  for (const { id } of F.QUEST_FILTERS) {
    const worlds = F.summarizeWorlds(id, stars);
    assert.equal(worlds.length, 20);
    worlds.forEach(({ matches }, i) => assert.equal(matches, F.levelsInWorld(i + 1, id, stars).length));
    assert.equal(F.parseFilter(id), id);
  }
  assert.equal(F.summarizeWorlds('unfinished', stars).reduce((sum, w) => sum + w.matches, 0), 1994);
  assert.equal(F.summarizeWorlds('all', stars)[0].done, 4);
  for (const bad of [null, '', 'nope']) assert.equal(F.parseFilter(bad), 'all');
  for (const [text, world] of [['3', 3], ['20', 20], ['21', null], ['0', null], ['x', null], [null, null], ['1.5', null]]) assert.equal(F.parseWorld(text), world);
  console.log('Level filters checked over 2000 levels');
}

function crashes() {
  const { crashReport, describeTile, isGateLocked } = require('./engines/world3d/questInfo');
  const { simulateRun } = require('./engines/world3d/commandCompiler');
  const { customQuest } = require('./data/customQuest');
  const level = customQuest(['@W~_B*G', '...S...', '.......', '.......', '.......', '.......', '.......'].join(''));
  const report = (...actions) => crashReport(level, simulateRun(level, actions));
  const at = (result) => [result.x, result.z];
  assert.deepEqual(at(report('move')), [1, 0]);
  assert.match(report('move').title, /wall/);
  assert.deepEqual(at(report('turnLeft', 'move')), [0, -1]);
  assert.match(report('turnLeft', 'move').title, /ends/);
  assert.deepEqual(at(report('jump')), [2, 0]);
  assert.match(report('jump').title, /landed in water/);
  assert.match(report('turnLeft', 'jump').title, /edge/);
  const down = ['turnRight', 'move', 'turnLeft', 'move'];
  assert.match(report(...down, 'move', 'turnLeft', 'move').title, /water/);
  const nearBridge = ['turnRight', 'move', 'move', 'turnLeft', 'move', 'move', 'move', 'move', 'turnLeft', 'move', 'move'];
  assert.match(report(...nearBridge).title, /bridge is still down/);
  assert.deepEqual(at(report(...nearBridge)), [4, 0]);
  assert.equal(report('turnLeft'), null);

  const state = (bridgeActive, ...collected) => ({ bridgeActive, collected: new Set(collected), visited: new Set() });
  assert.match(describeTile(level, 6, 0, state(false)).title, /locked/);
  assert.match(describeTile(level, 6, 0, state(true, '5,0')).title, /open/);
  assert.equal(describeTile(level, 5, 0, state(false)).title, 'Gem');
  assert.equal(describeTile(level, 5, 0, state(false, '5,0')).title, 'Floor');
  assert.equal(describeTile(level, 9, 9, state(false)), null);
  assert(isGateLocked(level, 0, true) && isGateLocked(level, 1, false) && !isGateLocked(level, 1, true));
  console.log('Crash tips, tile notes and the exit lock passed');
}

/** "Use Jump" is only good advice when the jump would land. Checked at every edge of the first 300 levels. */
function jumpAdvice() {
  const { crashReport } = require('./engines/world3d/questInfo');
  const { simulateRun } = require('./engines/world3d/commandCompiler');
  const { getWorld3DLevel } = require('./data/world3dLevels');
  const ways = [['move'], ['turnRight', 'move'], ['turnLeft', 'move'], ['turnAround', 'move']];
  let advised = 0;
  for (let n = 1; n <= 300; n++) {
    const level = getWorld3DLevel(n);
    for (let i = 0; i < level.solution.length; i++) {
      for (const way of ways) {
        const route = [...level.solution.slice(0, i), ...way];
        const tip = crashReport(level, simulateRun(level, route));
        if (!tip?.hint.startsWith('Use Jump')) continue;
        advised++;
        assert(!simulateRun(level, [...route.slice(0, -1), 'jump']).crashed, `level ${n}: ${route.join(' ')}`);
      }
    }
  }
  assert(advised > 100, 'the advice still appears');
}

module.exports = async function questTests() {
  translation();
  sharing();
  filters();
  crashes();
  jumpAdvice();
};
if (require.main === module) throw new Error('Run node src/project-tests.cjs');
