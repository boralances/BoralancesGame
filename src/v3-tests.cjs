// Shortcut chords, keyboard layouts, typing drills, aim trainer, phone link and saved work.
const assert = require('node:assert/strict');
const load = require('./test-loader.cjs');

module.exports = function v3Tests() {
  // A store of its own: other suites leave theirs without storage.
  const file = require.resolve('./store/useGameStore.ts');
  const before = [global.window, require.cache[file]];
  const saved = new Map();
  global.window = { localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) } };
  delete require.cache[file];
  try {
    chords();
    blitzRuns();
    layouts();
    typing();
    aim();
    phoneLink();
    profile();
    creations();
    labels();
  } finally {
    global.window = before[0];
    if (before[1]) require.cache[file] = before[1];
  }
  console.log('Blitz chords, layouts, typing drills, aim, phone link and profile checks passed');
};

const CODES = { Up: 'ArrowUp', Down: 'ArrowDown', '/': 'Slash' };
const press = (key, extra = {}) => ({
  key, code: /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : /^\d$/.test(key) ? 'Digit' + key : key,
  shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...extra,
});
/** The event a browser sends for a shortcut, with Alt changing the letter on a Mac. */
function pressTokens(tokens, os) {
  const key = tokens.at(-1);
  const has = (t) => tokens.includes(t);
  const typed = CODES[key]?.startsWith('Arrow') ? CODES[key] : key === 'Space' ? ' ' : key.startsWith('Numpad') ? key.slice(6) : key;
  const letter = /^[A-Z]$/.test(key);
  return press(letter ? (has('Alt') && os === 'mac' ? '∂' : has('Shift') ? key : key.toLowerCase()) : typed, {
    code: letter ? 'Key' + key : /^\d$/.test(key) ? 'Digit' + key : CODES[key] ?? key,
    shiftKey: has('Shift'), altKey: has('Alt'), ctrlKey: has('Mod') && os === 'windows', metaKey: has('Mod') && os === 'mac',
  });
}

function chords() {
  const { BLITZ_POOL } = require('./data/blitzPrompts.ts');
  const { matchesChord, promptKeys, promptPool, isModifierKey } = require('./lib/blitz.ts');
  const { getHighlightKeyCodes, formatShortcutTokens } = require('./lib/keymap.ts');
  assert(BLITZ_POOL.length >= 75, 'At least 75 prompts');
  assert.equal(new Set(BLITZ_POOL.map((p) => p.id)).size, BLITZ_POOL.length);
  assert.equal(new Set(BLITZ_POOL.map((p) => p.track + p.prompt)).size, BLITZ_POOL.length);
  for (const os of ['windows', 'mac'])
    for (const prompt of BLITZ_POOL) {
      const keys = promptKeys(prompt, os);
      const e = pressTokens(keys, os);
      const name = `${prompt.track}: ${prompt.prompt} on ${os}`;
      assert(matchesChord(e, keys, os), name);
      assert(!matchesChord({ ...e, altKey: !e.altKey }, keys, os), name + ' with the wrong Alt');
      const flipMod = os === 'mac' ? { metaKey: !e.metaKey } : { ctrlKey: !e.ctrlKey };
      assert(!matchesChord({ ...e, ...flipMod }, keys, os), name + ' with the wrong modifier');
      const lit = getHighlightKeyCodes(keys, os);
      assert(lit.targetCodes.length === 1, name + ' lights its key');
      assert.equal(formatShortcutTokens(keys, os).length, keys.length);
    }
  // Within one app a shortcut has one meaning.
  const code = BLITZ_POOL.filter((p) => p.track === 'VS Code').map((p) => p.keys.join('+'));
  assert.equal(new Set(code).size, code.length);
  for (const needed of ['Shift+A', 'Shift+D', 'Alt+Z', 'Alt+G', 'Alt+R', 'Alt+S', 'Mod+D', 'Mod+/', 'Mod+Shift+K', 'Alt+Up', 'Alt+Down', 'Shift+Alt+Down', 'B', 'S', 'D', 'Tab', 'E', 'I', '1', '3', 'Numpad7', 'F12'])
    assert(BLITZ_POOL.some((p) => p.keys.join('+') === needed), needed);
  // Turkish keyboards: ı and İ sit on other keys, / needs Shift.
  assert(matchesChord(press('ı', { code: 'KeyI' }), ['I'], 'windows'));
  assert(matchesChord(press('i', { code: 'Quote' }), ['I'], 'windows'));
  assert(matchesChord(press('/', { code: 'Digit7', shiftKey: true, ctrlKey: true }), ['Mod', '/'], 'windows'));
  // Blender on a Mac uses Ctrl where editors use Command, so both count there, as everywhere in the app.
  assert(matchesChord(press('r', { ctrlKey: true }), ['Mod', 'R'], 'mac'));
  assert(matchesChord(press('1', { code: 'Numpad1' }), ['Numpad1'], 'windows'));
  assert(isModifierKey('Shift') && isModifierKey('AltGraph') && !isModifierKey('a'));
  assert(promptPool('blender').every((p) => p.track === 'Blender'));
  assert.equal(promptPool('survival').length, BLITZ_POOL.length);
}

function blitzRuns() {
  const { shuffledPrompts, recordPace, ghostScore, survivalLimitMs, blitzMultiplier, promptPool } = require('./lib/blitz.ts');
  const deck = shuffledPrompts('coding', undefined);
  assert.equal(new Set(deck.map((p) => p.id)).size, promptPool('coding').length);
  for (let i = 0; i < 40; i++) assert.notEqual(shuffledPrompts('blender', 'b1')[0].id, 'b1');
  const pace = [];
  recordPace(pace, 2500, 50);
  recordPace(pace, 2900, 75);
  recordPace(pace, 4000, 100);
  assert.deepEqual(pace, [50, 50, 100, 100]);
  assert.equal(ghostScore(pace, 500), 25);
  assert.equal(ghostScore(pace, 2500), 75);
  assert.equal(ghostScore(pace, 99999), 100);
  assert.equal(ghostScore([], 500), 0);
  assert(survivalLimitMs(0) === 7000 && survivalLimitMs(1000) === 2000);
  assert.deepEqual([0, 4, 8, 12].map(blitzMultiplier), [1, 2, 3, 5]);

  const { useGameStore } = require('./store/useGameStore.ts');
  const store = useGameStore.getState();
  store.recordBlitzScore(500, 5, 'coding', { score: 500, avgMs: 900, pace: [500] });
  store.recordBlitzScore(200, 5, 'coding', { score: 200, avgMs: 700, pace: [200] });
  store.recordBlitzScore(9000, 5, 'survival', { score: 9000, avgMs: 700, pace: [9000] });
  const after = useGameStore.getState();
  assert.equal(after.blitzRuns.coding.score, 500);
  assert.equal(after.blitzRuns.survival.score, 9000);
  assert.equal(after.blitzHighScore, 500, 'Survival has no clock and does not set the 60 second record');
}

function layouts() {
  const { KEYBOARD_LAYOUTS, KEYBOARD_LAYOUT_IDS, keyForChar, keyLegend, isTextKey, pressesChar } = require('./lib/keyboardLayouts.ts');
  const { keyboardRows } = require('./components/keyboard/keyboardLayout.ts');
  const { getFingerForChar } = require('./data/writingCurriculum.ts');
  const at = (char, layout) => getFingerForChar(char, layout);
  const expected = { ğ: 'BracketLeft', ü: 'BracketRight', ş: 'Semicolon', i: 'Quote', ö: 'Comma', ç: 'Period', '.': 'Slash', ',': 'Backslash', ı: 'KeyI' };
  for (const [char, code] of Object.entries(expected)) {
    assert.equal(at(char, 'turkish-q').keyCode, code, char);
    const upper = char.toLocaleUpperCase('tr');
    if (upper !== char) {
      assert.equal(at(upper, 'turkish-q').keyCode, code, upper);
      assert(at(upper, 'turkish-q').needsShift);
      assert.equal(keyLegend(code, 'turkish-q').main, upper, 'Keycap ' + upper);
    }
  }
  assert.equal(at('i', 'ansi').keyCode, 'KeyI');
  assert.equal(at(';', 'ansi').keyCode, 'Semicolon');
  assert.deepEqual([at('{', 'turkish-q').needsAltGr, at('{', 'turkish-q').keyCode], [true, 'Digit7']);
  assert.equal(at('/', 'turkish-q').keyCode, 'Digit7');
  for (const layout of KEYBOARD_LAYOUT_IDS) {
    for (let c = 32; c < 127; c++) assert(keyForChar(String.fromCharCode(c), layout), `${layout} types ${String.fromCharCode(c)}`);
    const rows = keyboardRows(layout);
    const codes = rows.flat().map((k) => k.code);
    assert.equal(codes.includes('IntlBackslash'), layout !== 'ansi');
    for (const code of Object.keys(KEYBOARD_LAYOUTS[layout].legends)) assert(codes.includes(code), `${layout} shows ${code}`);
    assert.equal(new Set(codes).size, codes.length - (layout === 'ansi' ? 0 : 1), 'Only the tall Enter is drawn twice');
  }
  // AltGr arrives as Ctrl+Alt on Windows and types text. Plain Ctrl or Alt does not.
  assert(isTextKey({ key: '{', ctrlKey: true, altKey: true, metaKey: false }));
  assert(!isTextKey({ key: 'c', ctrlKey: true, altKey: false, metaKey: false }));
  assert(!isTextKey({ key: 'z', ctrlKey: false, altKey: true, metaKey: false }));
  assert(isTextKey({ key: '{', ctrlKey: false, altKey: true, metaKey: false }, 'mac'));
  assert(!isTextKey({ key: 'Enter', ctrlKey: false, altKey: false, metaKey: false }));
  assert(pressesChar({ code: 'BracketRight', shiftKey: false, altKey: true }, '~', 'turkish-q'));
  assert(!pressesChar({ code: 'BracketRight', shiftKey: false, altKey: false }, '~', 'turkish-q'));
}

function typing() {
  const { typeChar, eraseChar, paceSamples, keyHeat, weakestChars, buildDrill, DRILL_LENGTH } = require('./lib/typing.ts');
  const { CODE_COURSES } = require('./data/codeTyping.ts');
  const { getWritingChapter, CODE_FLOW } = require('./data/writingCurriculum.ts');
  const pages = CODE_COURSES.flatMap((c) => c.pages.map(([title, text]) => ({ course: c.id, title, text })));
  assert(pages.length >= 40, 'At least 40 code pages');
  for (const { course, title, text } of pages) {
    assert(/^[\x20-\x7e\n]+$/.test(text), `${course} ${title} uses plain characters`);
    assert(!/ \n| $|\n$/.test(text), `${course} ${title} has no trailing space`);
    // Typing it key by key, with Enter for each line, ends exactly at the page text.
    let typed = '';
    let keys = 0;
    while (typed.length < text.length) {
      typed = typeChar(text, typed, text[typed.length]);
      keys++;
    }
    assert.equal(typed, text);
    const indents = text.split('\n').slice(1).reduce((n, line) => n + /^ */.exec(line)[0].length, 0);
    assert.equal(keys, text.length - indents, `${course} ${title} never asks for indentation`);
  }
  for (const ch of CODE_FLOW.chapters) {
    const { pages: own, part } = getWritingChapter(ch.id);
    assert(part.isCode && own.length === ch.pageCount && own.length === 10);
    assert(own.every((p, i) => !i || p.targetWpm > own[i - 1].targetWpm));
    assert(own.at(-1).text.length > own[0].text.length * 3, 'Pages grow');
  }
  const ts = require('typescript');
  for (const { title, text } of pages.filter((p) => p.course === 'code-typescript'))
    assert.equal(ts.transpileModule(text, { reportDiagnostics: true, compilerOptions: { module: 'esnext', target: 'es2022' } }).diagnostics.length, 0, title);

  const target = 'a:\n    b';
  assert.equal(typeChar(target, 'a:', '\n'), 'a:\n    ');
  assert.equal(typeChar(target, 'a:', 'x'), 'a:x    ', 'A wrong key at a line end still lines up with the page');
  assert.equal(eraseChar(target, 'a:\n    '), 'a:');
  assert.equal(eraseChar(target, 'a:\n    b'), 'a:\n    ');
  assert.equal(eraseChar('a b', 'a '), 'a');

  const samples = paceSamples([{ correct: 5, errors: 0 }, { correct: 10, errors: 0 }, { correct: 15, errors: 5 }, { correct: 15, errors: 5 }]);
  assert.deepEqual(samples.map((s) => s.wpm), [60, 60, 60, 40]);
  assert.deepEqual(samples.map((s) => s.accuracy), [100, 100, 75, 75]);

  // 30 right keys in 2.4 seconds: the last point matches the whole page, not a full third second.
  assert.equal(paceSamples([{ correct: 12, errors: 0 }, { correct: 25, errors: 0 }, { correct: 30, errors: 0 }], 2.4).at(-1).wpm, 150);

  const heat = keyHeat({ a: 3, A: 1, 'ş': 1 }, { a: 1, 'ş': 1 }, 'turkish-q');
  assert.deepEqual(heat.get('KeyA'), { hits: 4, misses: 1, rate: 0.2 });
  assert.equal(heat.get('Semicolon').rate, 0.5);
  assert.deepEqual(weakestChars({ a: 48, b: 2 }, { a: 2, b: 2, '\n': 5 }), ['b', 'a']);
  assert.deepEqual(weakestChars({ a: 9 }, {}), []);

  for (const weak of [['q'], ['{', '}', ';'], ['p', 'Z', '7'], [' '], []])
    for (let i = 0; i < 30; i++) {
      const text = buildDrill(weak);
      assert.equal(text.length, DRILL_LENGTH);
      assert(!/ {2}|^ | $/.test(text), JSON.stringify(text));
      for (const c of weak) assert(text.includes(c), `Drill has ${c}`);
    }
  const drill = buildDrill(['q', 'z']);
  assert([...drill].filter((c) => 'qz'.includes(c)).length > 25, 'Weak keys come up far more than in ordinary text');
}

function aim() {
  const { nextTarget, isAimHit, aimStats, aimReward, clickReward, clickRhythm } = require('./lib/aim.ts');
  let last;
  const kinds = new Set();
  for (let i = 0; i < 300; i++) {
    const target = nextTarget(i, last);
    assert(target.x >= 0.1 && target.x <= 0.9 && target.y >= 0.1 && target.y <= 0.9);
    kinds.add(target.kind);
    last = target;
  }
  assert.equal(kinds.size, 3);
  const target = { kind: 'pin', x: 0.5, y: 0.5, radius: 15, variant: 0, bornAt: 0 };
  assert(isAimHit(target, 210, 105, 400, 200) && !isAimHit(target, 216, 100, 400, 200));
  assert.deepEqual(aimStats({ hits: 30, misses: 10, reactionMs: 15000 }, 30), { hitsPerSecond: 1, accuracy: 75, reactionMs: 500 });
  assert.deepEqual(aimReward({ hits: 5, misses: 50, reactionMs: 0 }), { xp: 0, gems: 0 }, 'Spraying clicks earns nothing');
  assert(aimReward({ hits: 500, misses: 0, reactionMs: 0 }).xp <= 40);
  assert.deepEqual(clickReward(12, 1), { xp: 0, gems: 0 });
  assert(clickReward(99999, 30).gems <= 3);
  assert.equal(clickRhythm([0, 100, 200, 300, 400]).steadiness, 100);
  assert(clickRhythm([0, 20, 300, 330, 700]).steadiness < 50);
  assert.equal(clickRhythm([0, 1]), null);
}

function phoneLink() {
  const { readMessage } = require('./components/writing/tipChannel.ts');
  const f = require('./components/writing/fingers.ts');
  const tip = { x: 3.25, y: 1, finger: 'left-index', side: 'left', motion: 0 };
  // Computer side: takes tips, answers pings, ignores junk.
  const got = [], sent = [], info = [];
  const computer = { receive: (t) => got.push(t), onInfo: (i) => info.push(i), layout: 'turkish-q' };
  readMessage(JSON.stringify([tip]), computer, (m) => sent.push(m));
  readMessage(JSON.stringify({ ping: 100, rtt: 12 }), computer, (m) => sent.push(m));
  for (const junk of ['{', 'null', '5', '[{"x":1}]', '{"ping":"x"}', 'x'.repeat(4000), 7]) readMessage(junk, computer, () => assert.fail('Junk was answered'));
  assert.equal(got.length, 1);
  assert.deepEqual(sent, [{ pong: 100, layout: 'turkish-q' }]);
  assert.deepEqual(info, [{ latencyMs: 12 }]);
  // Phone side: half the round trip, and only known layouts.
  const seen = [];
  const phone = { onInfo: (i) => seen.push(i) };
  readMessage(JSON.stringify({ pong: 100, layout: 'turkish-q' }), phone, () => assert.fail(), 130);
  readMessage(JSON.stringify({ pong: 100, layout: 'evil' }), phone, () => assert.fail(), 130);
  assert.deepEqual(seen, [{ latencyMs: 15, layout: 'turkish-q' }, { latencyMs: 15, layout: undefined }]);

  const points = [{ x: 0.1, y: 0.3 }, { x: 0.8, y: 0.32 }, { x: 0.16, y: 0.6 }, { x: 0.86, y: 0.62 }];
  const outlines = f.keyOutlines(points);
  const back = f.keyboard(points);
  for (const { key, corners } of outlines) {
    assert.equal(corners.length, 4);
    const centre = back({ x: corners.reduce((n, c) => n + c.x, 0) / 4, y: corners.reduce((n, c) => n + c.y, 0) / 4 });
    const at = f.keyPosition(key);
    assert(Math.hypot(centre.x - at.x, centre.y - at.y) < 0.02, 'Outline of ' + key);
  }
  assert.deepEqual(f.keyOutlines(points.slice(0, 3)), []);
  assert.deepEqual(['q', 'p', 'z', '/', '[', ';'].map((k) => f.printedKey(k, 'turkish-q')), ['Q', 'P', 'Z', '.', 'Ğ', 'Ş']);
  assert.equal(f.printedKey('/', 'ansi'), '/');

  const other = { x: 6.25, y: 1, finger: 'right-index', side: 'right', motion: 0 };
  const hover = f.hoverReading([other, tip]);
  assert.equal(hover.key, 'j');
  assert.equal(f.hoverReading([tip, other], hover).key, 'j', 'Resting hands keep the same finger');
  assert.equal(f.hoverReading([{ ...tip, motion: 0.3 }, other], hover).key, 'f', 'A moving finger takes over');
  assert.equal(f.hoverReading([{ ...tip, x: 40 }]), undefined);
  assert.equal(f.fingerName(tip), 'Left Index');
  assert.equal(f.fingerName({ ...tip, finger: 'thumb' }), 'Left Thumb');
}

function profile() {
  const { avatarId, AVATARS } = require('./data/avatars.ts');
  const { sanitizeProfile } = require('./store/persistence.ts');
  const { useGameStore } = require('./store/useGameStore.ts');
  const { StudioIcon } = require('./components/icons/StudioIcons.tsx');
  const { renderToStaticMarkup } = require('react-dom/server');
  const React = require('react');
  const old = ['⚡', '🚀', '🎮', '🎨', '✍️', '🧙', '🤖', '🦊'].map(avatarId);
  assert.equal(new Set(old).size, 8, 'Every old avatar has its own emblem');
  for (const { id } of AVATARS) {
    assert.equal(avatarId(id), id);
    assert(renderToStaticMarkup(React.createElement(StudioIcon, { name: id })).includes(`aria-label="${id}"`), id + ' is drawn');
  }
  assert.equal(avatarId('<img>'), 'bolt');
  const base = useGameStore.getState();
  const saved = sanitizeProfile({ avatarIcon: '🚀', keyboardLayout: 'turkish-q', uiLanguage: 'tr', typingMisses: { a: 2, b: 'x' }, blitzRuns: { all: { score: 5, avgMs: 2, pace: [1] }, blender: { score: 'x' } } }, base);
  assert.equal(saved.avatarIcon, 'rocket');
  assert.equal(saved.keyboardLayout, 'turkish-q');
  assert.equal(saved.uiLanguage, 'tr');
  assert.deepEqual(saved.typingMisses, { a: 2 });
  assert.deepEqual(Object.keys(saved.blitzRuns), ['all']);
  const bad = sanitizeProfile({ keyboardLayout: 'dvorak', uiLanguage: 5 }, base);
  assert.equal(bad.keyboardLayout, base.keyboardLayout);
  assert.equal(bad.uiLanguage, base.uiLanguage);

  base.recordTypingKeys({ a: 2 }, { b: 1 });
  base.recordTypingKeys({ a: 3 }, {});
  assert.equal(useGameStore.getState().typingHits.a, 5);
  base.recordPractice(3, 1, { key: 'aim', value: 2 });
  base.recordPractice(3, 1, { key: 'aim', value: 1 });
  assert.equal(useGameStore.getState().practiceRecords.aim, 2);
}

function creations() {
  const { addCreation, MAX_CREATIONS } = require('./lib/creations.ts');
  const make = (id, name, track = 'blender') => ({ id, name, track, savedAt: 1, data: {} });
  const list = addCreation(addCreation(addCreation([], make('1', 'Boat')), make('2', 'Boat', 'coding')), make('3', 'Boat'));
  assert.deepEqual(list.map((c) => c.id), ['3', '2'], 'Same name replaces only within one sandbox');
  let many = [];
  for (let i = 0; i < MAX_CREATIONS + 5; i++) many = addCreation(many, make(String(i), 'n' + i));
  assert.equal(many.length, MAX_CREATIONS);
}

function labels() {
  const { translate, TURKISH } = require('./lib/i18n.ts');
  const { studioNavigation, COURSE_LABELS } = require('./data/navigation.tsx');
  const { getFingerForChar } = require('./data/writingCurriculum.ts');
  const PRODUCT_NAMES = ['KeyCraft IDE', '3D Quest 2K', 'Compute It!', 'Blitz 60s', 'Blender', 'Unreal Blueprints', 'VS Code'];
  const shown = [...studioNavigation('blender').flatMap((g) => [g.group, ...g.items.map((i) => i.label)]), ...Object.values(COURSE_LABELS)];
  for (const text of shown) assert(TURKISH[text] || PRODUCT_NAMES.includes(text), 'Turkish for ' + text);
  for (const c of 'asdfghjkl;ASL 1') assert.notEqual(translate(getFingerForChar(c).label, 'tr'), getFingerForChar(c).label, c);
  assert.equal(translate('Left Pinky + Shift', 'tr'), 'Sol serçe parmak + Shift');
  assert.equal(translate('Portfolio', 'en'), 'Portfolio');
  assert.equal(translate('Unknown text', 'tr'), 'Unknown text');
}

if (require.main === module) load.run(module.exports);
