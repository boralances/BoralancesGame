/** 3D Quest code editor: suggestions, error lines, endless loops, the star rule and where commands land. */
const assert = require('node:assert/strict');
if (require.main === module) require('./test-loader.cjs');

/** What Monaco leaves behind when every placeholder keeps its default text. */
const expand = (insert) => {
  let text = insert;
  while (/\$\{\d+:[^${}]*\}/.test(text)) text = text.replace(/\$\{\d+:([^${}]*)\}/g, '$1');
  return text.replace(/\t/g, '    ');
};

module.exports = async function questEditorTests() {
  const { compilePython, compileJavaScript, simulateRun } = require('./engines/world3d/commandCompiler');
  const { CORE_COMMANDS, HELPER_COMMANDS } = require('./engines/world3d/commands');
  const { skills } = require('./engines/world3d/skills');
  const { getWorld3DLevel } = require('./data/world3dLevels');
  const { routePlan } = require('./data/lessons/coachSteps');
  const { translateBlocks } = require('./engines/world3d/blockProgram');
  const H = require('./components/world3d/heroCode');

  const types = [...CORE_COMMANDS, ...HELPER_COMMANDS].map((c) => c.type);
  for (const [skill] of skills) assert(types.includes(skill), skill);
  for (const [language, compile] of [['python', compilePython], ['js', compileJavaScript]]) {
    const commands = H.heroCommands(language);
    assert.deepEqual(commands.map((c) => c.type), types);
    assert.equal(new Set(commands.map((c) => c.name)).size, types.length);
    for (const { type, name, insert, signature, help } of commands) {
      assert.deepEqual(compile('hero.' + expand(insert)), { actions: [type], sources: [1] }, `${language} ${name}`);
      assert(signature.startsWith(`hero.${name}(`) && help);
    }
    for (const { label, insert } of H.HERO_SNIPPETS[language]) {
      if (label === 'hero') continue;
      const result = compile(expand(insert));
      assert.equal(result.error, undefined, label);
      assert.deepEqual(result.actions, Array(4).fill('move'));
    }
  }
  for (const name of ['turn_left', 'turn_right', 'jump', 'collect', 'scan', 'safe_move', 'jump_gap', 'turn_around', 'move'])
    assert(H.heroCommands('python').some((c) => c.name === name), name);

  // The guard changes neither the actions nor the lines they come from.
  for (let n = 1; n <= 2000; n += 7) {
    const code = translateBlocks(routePlan(getWorld3DLevel(n), 0).map((type) => ({ type })), 'js');
    assert.deepEqual(H.compileHero(code, 'js'), compileJavaScript(code), 'level ' + n);
  }
  const tricky = [
    'const n = 2;\nfor (let i = 0; i < n; i++) {\n  hero.move(); // while (true) {}\n}',
    'let i = 0;\nwhile (i++ < 3) hero.jump();',
    'let i = 0;\ndo { hero.scan() } while (++i < 2)',
    'for (const a of [1, 2])\n  move(a)',
    'for (let i = 0, j = 3; i < j; i++, j--) { if (i) { turnLeft() } else { turnRight() } }',
    'function side() { hero.move(2); hero.turnLeft() }\nfor (;;) { side(); break }',
    'const s = "for (;;) {"; hero.move(`${s}`.length ? 1 : 2)',
    'return hero.collect()',
    '',
  ];
  for (const code of tricky) assert.deepEqual(H.compileHero(code, 'js'), compileJavaScript(code), code);

  const error = (language, code, line, words) => {
    const result = H.compileHero(code, language);
    assert.equal(result.errorLine, line, `${code}\n${result.error}`);
    assert.match(result.error, words);
    assert.deepEqual(result.actions, []);
  };
  error('python', 'hero.move()\nhero.fly()', 2, /Unknown Python command/);
  error('python', 'for i in range(3):\nhero.move()', 1, /indented block/);
  error('js', 'hero.move();\n\nhero.fly();', 3, /fly is not a function/);
  error('js', 'hero.move();\nhreo.move();', 2, /hreo is not defined/);
  error('js', 'hero.move(;\nhero.jump();', 1, /./);
  error('js', 'hero.move();\nhero.turnLeft(\nhero.jump();', 2, /never closed/);
  error('js', 'hero.move();\nfor (let i = 0; i < 3; i++) {\n  hero.jump();', 2, /never closed/);
  error('js', 'hero.move();\n}\nhero.jump();', 2, /closes nothing/);
  error('js', 'hero.move();\nlet 9 = 2;\nhero.jump();', 2, /./);
  // An editor that closes brackets for you makes these while you are still typing.
  error('js', 'hero.move();\nwhile (true) {}', 2, /never ends/);
  error('js', 'for (;;) { hero }', 1, /never ends/);
  error('js', 'do {} while (1)', 1, /never ends/);
  assert.match(H.compileHero('while (true) { hero.move() }', 'js').error, /200 actions/);

  // Waiting costs actions but changes nothing else, so it shows where each star ends.
  for (let n = 1; n <= 200; n++) {
    const level = getWorld3DLevel(n);
    for (let extra = 0; extra < 8; extra++) {
      const sim = simulateRun(level, [...Array(extra).fill('scan'), ...level.solution]);
      assert(sim.won);
      assert.equal(H.starsFor(level.solution.length + extra, level.optimalSteps), sim.stars, `level ${n} + ${extra}`);
    }
  }

  assert.deepEqual(H.placeSnippet('', 'hero.move()', 'python'), { text: 'hero.move()', replaceLine: true });
  assert.deepEqual(H.placeSnippet('    ', 'hero.move()', 'python'), { text: '    hero.move()', replaceLine: true });
  assert.deepEqual(H.placeSnippet('for i in range(3):', 'hero.move()\n', 'python'), { text: '\n    hero.move()', replaceLine: false });
  assert.deepEqual(H.placeSnippet('  for (;;) {', 'hero.move();', 'js'), { text: '\n    hero.move();', replaceLine: false });
  assert.deepEqual(H.placeSnippet('  hero.jump();', 'a\n  b', 'js'), { text: '\n  a\n    b', replaceLine: false });
  console.log(`${types.length} commands suggested in 2 languages, all compile; error lines, loop guard and star rule passed`);
};

if (require.main === module) require('./test-loader.cjs').run(module.exports);
