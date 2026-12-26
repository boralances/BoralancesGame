const { strict: assert } = require('assert');
const fs = require('fs');

const MAX_STEPS = 160;
const lines = (code) => code.split('\n');

/** Presses "Do the next step" until the lesson accepts the scene. Returns how many presses it took. */
function solveModel(c, { nextModelStep, modelGoals }) {
  let scene = structuredClone(c.initialScene);
  assert(!c.validate(scene), `${c.id} starts unsolved`);
  assert(modelGoals(c, scene).some((g) => !g.done), `${c.id} has something left to do`);
  let presses = 0;
  while (!c.validate(scene)) {
    const step = nextModelStep(c, scene);
    assert(step && step.message, `${c.id} is stuck after ${presses} steps`);
    scene = { ...step.scene, guide: scene.guide };
    assert(++presses < MAX_STEPS, `${c.id} never finishes`);
  }
  assert.equal(nextModelStep(c, scene), null);
  const open = modelGoals(c, scene).filter((g) => !g.done);
  assert.deepEqual(open, [], c.id);
  return presses;
}

async function runGraph(c, state, { compileBlueprintGraph, executeBlueprintGraph, evaluateBlueprintTests }) {
  const compiled = compileBlueprintGraph(state.nodes, state.edges).ok;
  const logs = await executeBlueprintGraph(state.nodes, state.edges, {
    fast: true, onActiveNode() {}, onLog() {}, shouldStop: () => false,
  });
  const { results, passed } = evaluateBlueprintTests(state.nodes, state.edges, compiled, logs, c.testSpecs);
  return { ...state, compiled, logs, lastAction: 'compile-and-play', testResults: results, allTestsPassed: passed };
}

async function solveGraph(c, mod, start) {
  const { nextGraphStep, graphGoals } = mod;
  let state = { compiled: false, logs: [], lastAction: null, ...(start ?? { nodes: c.initialNodes, edges: c.initialEdges ?? [] }) };
  if (!start) assert(graphGoals(c, state).some((g) => !g.done), `${c.id} has something left to do`);
  let presses = 0;
  while (!c.validate(state)) {
    const step = nextGraphStep(c, state);
    assert(step.message, c.id);
    if (!step.press) state = { ...state, nodes: step.nodes, edges: step.edges, lastAction: step.lastAction, testResults: undefined, allTestsPassed: false };
    else if (c.testSpecs?.some((t) => t.kind === 'interactive')) {
      assert(mod.controls(state.nodes, state.edges, String(c.testSpecs[0].value).includes('#')), `${c.id} opens the level`);
      return presses;
    } else state = await runGraph(c, state, mod);
    assert(++presses < MAX_STEPS, `${c.id} never finishes`);
  }
  assert.deepEqual(graphGoals(c, state).filter((g) => !g.done), [], c.id);
  return presses;
}

function editorState(code, selections = [], lastShortcut = null) {
  return { code, lines: lines(code), cursorLine: 1, cursorColumn: 1, selections, lastShortcut };
}

/** Returns the finished code. Lessons with a runtime check stop at "run", which the caller verifies. */
function solveCode(c, { nextCodeStep, codeGoals }, start = c.initialFile.code) {
  let code = start;
  let selections = [];
  assert(codeGoals(c, editorState(code), false).some((g) => !g.done), `${c.id} has something left to do`);
  for (let presses = 0; presses < MAX_STEPS; presses++) {
    const runs = c.initialFile.runCases || c.initialFile.output !== undefined || c.initialFile.site !== undefined;
    if (!runs && c.validate(editorState(code, selections))) return code;
    const step = nextCodeStep(c, code, selections.length);
    assert(step.message, c.id);
    if (step.press) return code;
    if (step.code !== undefined) {
      assert.notEqual(step.code, code, `${c.id} changes something`);
      code = step.code;
    }
    selections = step.selections ?? [];
  }
  assert.fail(`${c.id} never finishes`);
}

function checkTolerance({ ALL_LESSONS, sculptures, modelChecks, matchesParts, modelAdvice, alignPartToGuide, FIT_TOLERANCE, fitTolerance }) {
  const lab = ALL_LESSONS.find((l) => l.id === 'modeling-0').challenges[0];
  const guide = lab.initialScene.guide;
  const exact = { ...lab.initialScene, meshes: structuredClone(guide) };
  const blade = guide.findIndex((p) => p.name === 'Blade');
  const shifted = (key, axis, by) => {
    const scene = structuredClone(exact);
    scene.meshes[blade][key][axis] += by;
    return scene;
  };
  assert(modelChecks(exact, guide).every(([, ok]) => ok));
  assert(modelChecks(shifted('position', 0, 0.11), guide).every(([, ok]) => ok), 'a mouse-sized miss is accepted');
  assert(!modelChecks(shifted('position', 0, 0.13), guide).every(([, ok]) => ok), 'a visible miss is not');
  assert(!modelChecks(shifted('scale', 2, 0.11), guide).every(([, ok]) => ok), 'a blade twice as thick is the wrong shape');
  const ball = structuredClone(exact);
  ball.meshes[blade].type = 'sphere';
  assert(!modelChecks(ball, guide).every(([, ok]) => ok));
  // The coach and the checks agree: no advice about a value that already counts.
  const advise = (scene) => modelAdvice(scene, true, false, guide[blade].id, lab);
  assert.equal(advise(shifted('position', 0, 0.11)).index, 999);
  assert.equal(advise(shifted('position', 0, 0.2)).target, 'position0');

  for (const { challenges: [c] } of sculptures) {
    const parts = c.initialScene.guide;
    for (const p of parts) {
      assert(fitTolerance(p, parts).position <= FIT_TOLERANCE);
      for (const q of parts)
        if (p !== q && p.type === q.type) assert(!modelChecks({ ...c.initialScene, meshes: [{ ...q, id: p.id }] }, [p])[1][1], `${p.name} is not ${q.name}`);
    }
    const doubled = structuredClone(parts);
    doubled[1] = { ...structuredClone(doubled[0]), id: 'twice' };
    assert(!matchesParts({ ...c.initialScene, meshes: doubled }, parts), 'one shape cannot stand for two parts');
  }

  const off = shifted('position', 0, 0.6);
  const aligned = alignPartToGuide(off, guide[blade].id);
  assert.deepEqual(aligned.meshes[blade].position, guide[blade].position);
  assert.equal(aligned.meshes[0], off.meshes[0], 'other parts are untouched');
  assert.equal(alignPartToGuide(aligned, guide[blade].id), aligned);
  const unguided = { ...off, guide: undefined };
  assert.equal(alignPartToGuide(unguided), unguided);
}

function checkStore() {
  const saved = new Map();
  const file = require.resolve('./store/useGameStore');
  const before = global.window;
  global.window = { localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) } };
  const reload = () => {
    delete require.cache[file];
    return require(file).useGameStore.getState();
  };
  const xp = reload().xp;
  assert.equal(reload().claimStudioBonus('code-1', 75), 75);
  assert.equal(reload().claimStudioBonus('code-1', 75), 0, 'the bonus is paid once, even after a reload');
  assert.equal(reload().xp, xp + 75);
  reload().saveCodingStep('code-1', [900], 20);
  reload().saveCodingStep('legacy:code-1', [900], 20, true);
  reload().completeLesson('code-1', { accuracy: 100, avgMs: 900, xpEarned: 20 }, 'code-1');
  assert.equal(reload().codingProgress['code-1'], undefined);
  assert.deepEqual(reload().codingProgress['legacy:code-1'], { step: 1, times: [900], xp: 20, helped: true }, 'the other mode keeps its place');
  reload().markCodingHelp('legacy:code-1');
  reload().markCodingHelp('code-2');
  assert.equal(reload().codingProgress['legacy:code-1'].helpedStep, 1);
  assert.deepEqual(reload().codingProgress['code-2'], { step: 0, times: [], xp: 0, helped: true, helpedStep: 0 }, 'help survives a reload');
  reload().saveCodingStep('code-2', [900], 10, true);
  assert.deepEqual(reload().codingProgress['code-2'], { step: 1, times: [900], xp: 10, helped: true }, 'the next step starts clean');
  reload().resetProgress();
  assert.deepEqual(reload().studioBonusIds, []);
  delete require.cache[file];
  global.window = before;
}

module.exports = async function lessonUxTests() {
  const { ALL_LESSONS } = require('./data/lessons/index.ts');
  const { labs, sculptures } = require('./data/lessons/studioProjects.ts');
  const { practiceLesson, projectTitle } = require('./data/lessons/practice.ts');
  const { CAPSTONES } = require('./data/capstones.ts');
  const assist = require('./data/lessons/assist.ts');
  const graph = {
    ...require('./data/lessons/graphAssist.ts'),
    ...require('./engines/blueprints/blueprintEvaluator.ts'),
    ...require('./engines/blueprints/runner.ts'),
  };
  const code = require('./data/lessons/codeAssist.ts');

  checkTolerance({ ALL_LESSONS, sculptures, ...require('./data/lessons/workshops.ts'), ...require('./data/lessons/liveCoach.ts'), ...assist });
  checkStore();

  const count = { blender: 0, blueprints: 0, coding: 0 };
  const solve = async (c) => {
    if (c.track === 'blender') solveModel(c, assist);
    else if (c.track === 'blueprints') await solveGraph(c, graph);
    else if (c.track === 'coding') {
      const done = solveCode(c, code);
      const { test, runCases } = c.initialFile;
      if (test) assert(test(done).every((r) => r.value === r.expected), `${c.id}\n${done}`);
      assert(test || runCases || c.initialFile.site !== undefined || c.initialFile.output !== undefined || c.validate(editorState(done, Array(9).fill({}))));
    } else return;
    count[c.track]++;
  };
  for (const lesson of [...ALL_LESSONS, ...labs]) for (const c of lesson.challenges) await solve(c);
  // Every seventh studio build reaches each template with varied seeds.
  for (const [i, lesson] of ALL_LESSONS.entries()) if (i % 7 === 0 && lesson.track !== 'writing') for (const c of practiceLesson(lesson).challenges) await solve(c);
  for (const { model, graph: wires } of CAPSTONES) {
    await solve(model);
    await solve(wires);
  }
  console.log('Help tier 3 alone finishes every exercise', count);

  // Every roadmap stop opens something real, and no lesson is listed twice.
  const { codingRoadmap } = require('./data/lessons/roadmap.ts');
  const { getLessonById, getCodingLessonsByLanguage } = require('./data/lessons/index.ts');
  const { tracks } = require('./data/lessons/studioProjects.ts');
  for (const lang of ['python', 'go', 'web', 'cpp']) {
    const stages = codingRoadmap(lang);
    assert.equal(stages.length, 5);
    const stops = stages.flatMap((s) => s.stops);
    assert(stops.every((s) => (s.id.startsWith('capstone-') ? CAPSTONES.some((c) => `capstone-${c.id}` === s.id) : getLessonById(s.id))));
    const lessons = stops.filter((s) => !s.id.startsWith('capstone-')).map((s) => s.id);
    assert.equal(new Set(lessons).size, lessons.length);
    assert.equal(lessons.length, getCodingLessonsByLanguage(lang).length + tracks[lang].length, `${lang} roadmap covers every lesson`);
  }

  // Help repairs mistakes and keeps what was already right.
  const flow = ALL_LESSONS.find((l) => l.id === 'studio-blueprints-5').challenges[0];
  const ref = flow.coachGraph;
  const messy = [...ref.edges.slice(1), { ...ref.edges[0], id: 'wrong', target: ref.nodes.at(-1).id }];
  await solveGraph(flow, graph, { nodes: structuredClone(ref.nodes), edges: messy });

  const loop = practiceLesson(ALL_LESSONS.find((l) => l.id === 'code-python-1')).challenges[2];
  const [signature] = lines(loop.instruction);
  const kept = solveCode(loop, code, `${signature}\n    answer = 99\n    return answer`);
  assert(kept.includes('# answer = 99'), 'a conflicting line survives as a comment');
  assert(loop.initialFile.test(kept).every((r) => r.value === r.expected));
  const shop = labs.find((l) => l.id === 'lab-site-1').challenges[0];
  const half = lines(shop.solution).slice(0, 6).join('\n');
  assert(solveCode(shop, code, `${half}\n<p>My note</p>`).includes('<!-- <p>My note</p> -->'));

  // Titles and log messages read like a person wrote them.
  for (const lesson of ALL_LESSONS) {
    if (lesson.track === 'writing') continue;
    assert(!/·\s*\d{3,}|\/\s*\d/.test(projectTitle(lesson)), projectTitle(lesson));
    for (const c of practiceLesson(lesson).challenges) assert(!/ \/ \d|\|/.test(c.instruction), c.instruction);
  }
  console.log('Fit tolerance, studio bonus, repairs and plain titles passed');
};

/** Runs every worked answer in the real offline runtimes. Needs a built public/KeyCraft-Studio.html. */
async function runSolutions() {
  const { execute, html } = require('./offline-execution-tests.cjs');
  const { tracks } = require('./data/lessons/studioProjects.ts');
  const start = html.indexOf('function makeProgram(');
  const wrap = require('vm').runInNewContext(`${html.slice(start, html.indexOf('function assess(', start))}\nmakeProgram`);
  let ok = 0;
  for (const lang of ['python', 'cpp', 'go', 'web'])
    for (const { challenges: [c] } of tracks[lang]) {
      const f = c.initialFile;
      if (f.site !== undefined) continue;
      const source = f.runCases ? wrap(f.language, c.solution, f.runCases.map((r) => r.label)) : c.solution;
      const out = await execute(f.language, source, f.stdin);
      assert.equal(out.trim(), f.runCases ? f.runCases.map((r) => r.expected).join('\n') : f.output, `${c.id}\n${c.solution}`);
      ok++;
    }
  console.log(`${ok} worked answers pass in the real runtimes`);
}

if (require.main === module) {
  eval(fs.readFileSync(`${__dirname}/project-tests.cjs`, 'utf8').split('const {functionLabs}')[0].replace(/^const ts=.*$/m, "const ts=require('typescript'),path=require('path');"));
  module.exports().then(runSolutions).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
}
