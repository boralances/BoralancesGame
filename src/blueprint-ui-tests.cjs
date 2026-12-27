/** Blueprint sandbox: the physics and arenas behind Play in 3D, wire styling and undo of opened files. */
const assert = require('node:assert/strict');

/** An arena with its example graph, or without a graph when `doc` is null. */
function openArena(id, doc) {
  const { PieArena } = require('./engines/blueprints/pieArena');
  const { PieWorld } = require('./engines/blueprints/pieWorld');
  const { createBlueprintVm } = require('./engines/blueprints/blueprintVm');
  const { arenaExample } = require('./engines/blueprints/arenaExamples');
  const world = new PieWorld(), tags = [], notes = [], prints = [];
  let arena = null;
  const vm = createBlueprintVm(doc ?? arenaExample(id) ?? { nodes: [], edges: [], variables: {} }, {
    print: (text) => prints.push(text), addImpulse: (...v) => world.addImpulse(...v), setLocation: (...v) => world.setLocation(...v),
    getLocation: () => world.location, onNode() {}, onWire() {}, onVariable() {}, onError: assert.fail,
    onAction: (kind) => world.runCourseAction(kind), spawnPulse: () => arena.spawnPulse(),
  });
  arena = new PieArena(id, world, { overlap: (tag) => { tags.push(tag); vm.overlap(tag); }, note: (note) => notes.push(note) });
  vm.beginPlay();
  return {
    world, arena, vm, tags, notes, prints,
    press(kind) { vm.input(kind); vm.input(kind, 'released'); },
    play(seconds, dt = 1 / 60) { for (let t = 0; t < seconds - 1e-9; t += dt) arena.frame(vm, dt); },
  };
}

function overlaps() {
  const { reachCrystals, CRYSTALS } = require('./engines/blueprints/pieArena');
  // The Free Stage goal-free arena still reports its crystals, once each.
  const free = openArena('free');
  free.world.setLocation(600, 0, 0);
  free.play(1);
  assert.deepEqual(free.tags, ['Crystal', 'Crystal'], 'a glide touches what it passes');
  assert.equal(free.arena.hud, 'Crystals 2/6');
  free.world.setLocation(0, 0, 0);
  free.play(1);
  assert.equal(free.tags.length, 2, 'a collected crystal is gone');
  assert.equal(free.arena.outcome, 'playing', 'the Free Stage has no end');

  // Far too fast for one step: 3 m each, straight through two crystals.
  for (const dt of [1 / 240, 1 / 60, 1 / 10]) {
    const fast = openArena('free');
    fast.world.addImpulse(40000, 0, 0);
    fast.play(0.1, dt);
    assert.deepEqual(fast.tags, ['Crystal', 'Crystal'], 'no tunnelling at ' + dt);
    assert(fast.world.position[0] > 1500);
  }
  // Moves without a glide, as with reduced motion, count the same way.
  const jumpy = openArena('free');
  jumpy.world.position = [900, 0, 0];
  jumpy.play(1 / 60);
  assert.equal(jumpy.arena.collected, 2);
  const seen = new Set();
  assert(reachCrystals([300, 0, 0], seen) && seen.has(0) && CRYSTALS.length === 6);

  // Goal and Hazard: once on begin, silent while touching, again after leaving.
  const pad = openArena('crystals');
  pad.world.place([1100, 0, 0]);
  pad.play(1);
  assert.deepEqual(pad.tags.filter((t) => t === 'Goal'), ['Goal']);
  assert.equal(pad.arena.outcome, 'playing', 'the goal needs every crystal');
  pad.world.addImpulse(0, 0, 500);
  pad.play(0.5);
  assert.equal(pad.arena.goal.touching, false, 'a jump leaves the pad');
  pad.play(3);
  assert.equal(pad.tags.filter((t) => t === 'Goal').length >= 2, true, 'landing touches it again');

  const hazard = openArena('crystals');
  hazard.world.place([400, 75, 0]);
  hazard.play(12);
  assert.equal(hazard.arena.outcome, 'lost');
  assert.deepEqual([hazard.arena.lives, hazard.notes.filter((n) => n === 'hit').length], [0, 3]);
  assert(hazard.tags.filter((t) => t === 'Hazard').length >= 3);
  const stopped = hazard.arena.time;
  hazard.play(1);
  assert.equal(hazard.arena.time, stopped, 'a lost game stands still');
  const again = openArena('crystals');
  assert.deepEqual([again.arena.score, again.arena.lives, again.arena.collected, again.arena.time], [0, 3, 0, 0], 'a new game starts clean');
}

function pulses() {
  const range = openArena('targets');
  // The first drone is at the side, so a shot now passes behind it.
  range.arena.spawnPulse();
  const drone = range.arena.drones[0];
  assert(Math.abs(drone.position[1]) > 80);
  range.play(0.25);
  assert.equal(drone.gone, false);
  assert.equal(range.arena.score, 0);
  range.play(3);
  assert.equal(range.arena.pulses.length, 0, 'pulses end');

  const at = openArena('targets');
  at.world.place([0, at.arena.drones[0].position[1], 0]);
  at.arena.spawnPulse();
  at.play(0.4);
  assert.deepEqual([at.arena.drones[0].gone, at.arena.score, at.arena.destroyed, at.arena.pulses.length], [true, 100, 1, 0]);
  assert.equal(at.arena.bursts.length + at.notes.filter((n) => n === 'target').length > 0, true);

  // One long step and many short ones meet the same drone.
  for (const dt of [1 / 10, 1 / 30, 1 / 240]) {
    const same = openArena('targets');
    same.world.place([0, same.arena.drones[0].position[1], 0]);
    same.arena.spawnPulse();
    same.play(0.4, dt);
    assert(same.arena.drones[0].gone, 'hit at ' + dt);
  }
  const { PULSE_LIMIT } = require('./engines/blueprints/pieArena');
  const flood = openArena('free');
  for (let i = 0; i < 200; i++) flood.arena.spawnPulse();
  assert.equal(flood.arena.pulses.length, PULSE_LIMIT);
}

function platforms() {
  const ride = openArena('platforms');
  const [, second] = ride.arena.platforms;
  ride.world.place([300, second.position[1], 100]);
  ride.play(1 / 60);
  const offset = ride.world.position[1] - second.position[1];
  ride.play(2);
  assert(Math.abs(second.position[1]) > 50, 'the platform moved');
  assert(Math.abs(ride.world.position[1] - second.position[1] - offset) < 0.5 && ride.world.grounded, 'and carried the actor');
  const lift = ride.arena.platforms[2];
  ride.world.place([600, 0, lift.position[2]]);
  for (let i = 0; i < 300; i++) { ride.play(1 / 60); assert(Math.abs(ride.world.position[2] - lift.position[2]) < 1.5, 'the lift carries the actor up and down'); }

  const under = openArena('platforms');
  under.world.place([0, 0, 100]);
  under.world.addImpulse(0, 0, 300);
  under.play(2);
  assert.equal(under.world.position[2], 100, 'a jump on the spot lands on the platform');
  under.world.addImpulse(0, 3000, 0);
  under.play(2);
  assert.deepEqual([under.world.position, under.notes], [[0, 0, 100], ['fell']], 'the floor sends the actor back');
}

/** Plays each arena the way a person would, with the keys of its example graph. */
function winArenas() {
  const runner = openArena('crystals');
  const keys = [...'RRLRRRLRRRLRLRR'].map((key) => (key === 'L' ? 'input_lane' : 'input_right'));
  while (keys.length) { runner.press(keys.shift()); runner.play(0.4); }
  runner.play(1);
  assert.equal(runner.arena.outcome, 'won', JSON.stringify([runner.arena.hud, runner.notes]));
  assert.equal(runner.arena.hud, 'Score 300  Lives 3  Crystals 6/6');
  assert.deepEqual(runner.prints, runner.tags, 'the graph printed every Other Tag');
  assert(runner.tags.includes('Goal'));

  const range = openArena('targets');
  for (let i = 0; i < 200 && range.arena.outcome === 'playing'; i++) {
    if (i % 20 === 0) range.press('input_jump');
    range.press('input_collect');
    range.play(0.2);
  }
  assert.deepEqual([range.arena.outcome, range.arena.hud], ['won', 'Score 500  Lives 3  Drones 5/5']);

  const { moverAt } = require('./engines/blueprints/pieArena');
  const path = openArena('platforms');
  for (let i = 0; i < 6000 && path.arena.outcome === 'playing'; i++) {
    const { world, arena } = path;
    if (world.grounded && Math.hypot(...world.velocity) < 1) {
      const here = arena.platforms.findIndex((p) => Math.abs(p.position[0] - world.position[0]) <= p.spec.size[0] / 2);
      const next = moverAt(arena.platforms[here + 1].spec, arena.time + 0.92);
      if (Math.abs(next[1] - world.position[1]) < 60) path.press('input_jump');
    }
    path.play(1 / 60);
  }
  assert.equal(path.arena.outcome, 'won');
  assert(!path.notes.includes('fell'));
  assert.equal(path.arena.hud, 'Falls 0');
  let top = 0;
  for (let i = 0; i < 400; i++) { path.play(1 / 60); top = Math.max(top, path.world.position[2]); }
  assert(top > 390, 'the timeline lifts the actor');
  assert.deepEqual(path.prints, ['Lift complete']);

  // The same steps give the same game.
  const replay = () => { const game = openArena('targets'); for (let i = 0; i < 90; i++) { if (i % 9 === 0) game.press('input_collect'); game.play(1 / 50, 1 / 50); } return JSON.stringify([game.arena.score, game.arena.pulses, game.arena.drones, game.world.position]); };
  assert.equal(replay(), replay());
}

module.exports = async function blueprintUiTests() {
  const { PieWorld, GRAVITY, toScene } = require('./engines/blueprints/pieWorld');
  const near = (actual, expected, tolerance, label) =>
    assert(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not near ${expected}`);
  const run = (world, seconds, dt = 1 / 60) => {
    let peak = 0;
    for (let t = 0; t < seconds; t += dt) {
      world.step(dt);
      peak = Math.max(peak, world.position[2]);
    }
    return peak;
  };

  // The arc follows v^2 / 2g at any frame rate, bounces once or more, then rests on the floor.
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const world = new PieWorld();
    world.addImpulse(200, 0, 500);
    assert(!world.grounded);
    near(run(world, 0.6, dt), 500 ** 2 / (2 * GRAVITY), 4, 'peak');
    near(world.position[0], 200 * 0.6, 200 * dt + 1, 'forward travel');
    run(world, 0.55, dt);
    assert(world.impact > 400, 'the floor reports the landing');
    assert(world.velocity[2] !== 0, 'a fast landing bounces');
    run(world, 4, dt);
    assert.equal(world.position[2], 0);
    assert(world.grounded && world.velocity.every((v) => v === 0), 'the actor comes to rest');
  }

  const mover = new PieWorld();
  mover.setLocation(300, 100, 100);
  assert.deepEqual(mover.location, [300, 100, 100], 'the graph sees the new location at once');
  mover.step(0.05);
  assert(mover.position[0] > 0 && mover.position[0] < 300, 'the view glides there');
  run(mover, 0.4);
  near(mover.position[0], 300, 0.01, 'arrival');
  run(mover, 2);
  assert.equal(mover.position[2], 0, 'then gravity takes over');

  const pinned = new PieWorld();
  for (let i = 0; i < 60; i++) {
    pinned.setLocation(0, 0, 250);
    pinned.step(1 / 60);
  }
  near(pinned.position[2], 250, 1, 'Set Actor Location on Tick arrives and holds');

  const redirected = new PieWorld();
  redirected.setLocation(100, 0, 0);
  redirected.step(0.05);
  redirected.addImpulse(0, 0, 300);
  assert.equal(redirected.position[0], 100, 'an impulse starts from the ordered location');

  const odd = new PieWorld(true);
  odd.addImpulse(NaN, Infinity, 1e12);
  odd.setLocation(5, 6, 7);
  assert.deepEqual(odd.position, [5, 6, 7], 'reduced motion moves at once');
  odd.step(NaN);
  assert(odd.position.every(Number.isFinite));
  assert.deepEqual(toScene([100, 200, 300]), [1, 3, 2]);

  const course = new PieWorld(true);
  for (const kind of ['runner_step', 'runner_dash', 'runner_back', 'runner_lane']) assert(course.runCourseAction(kind));
  assert.deepEqual(course.location, [300, 150, 0]);
  assert(!course.runCourseAction('runner_take'), 'picking up a crystal moves nothing');

  const raised = new PieWorld();
  raised.place([0, 0, 200]);
  raised.addImpulse(0, 0, 100);
  run(raised, 1);
  assert.deepEqual([raised.position[2], raised.grounded], [200, true], 'the actor lands on a raised floor');

  overlaps();
  pulses();
  platforms();
  winArenas();

  const H = require('./engines/blueprints/history');
  const { styleWire } = require('./engines/blueprints/wiring');
  const { createBlueprintNode } = require('./engines/blueprints/nodeCatalog');
  const before = H.takeSnapshot([createBlueprintNode('event_begin_play', { x: 0, y: 0 }, 'a')], [], { Zone: 'string' });
  const opened = H.takeSnapshot([createBlueprintNode('event_tick', { x: 0, y: 0 }, 'b')], [], { Score: 'float' });
  const history = H.recordHistory(H.createHistory(before), opened);
  assert.equal(history.past.length, 1, 'opening a file is one undo step');
  assert.deepEqual(H.undoHistory(history).present.variables, { Zone: 'string' });
  assert.deepEqual(H.redoHistory(H.undoHistory(history)).present.variables, { Score: 'float' });
  const declared = { ...before, variables: { Zone: 'string', Lives: 'float' } };
  assert.equal(H.recordHistory(H.createHistory(before), declared).past.length, 1, 'adding a variable can be undone');

  const wire = { id: 'w', source: 'a', target: 'b', targetHandle: 'x' };
  assert.equal(styleWire({ ...wire, sourceHandle: 'out:exec:exec' }).animated, true);
  assert.equal(styleWire({ ...wire, sourceHandle: 'out:float:value' }).style.stroke, '#22c55e');
  console.log('Blueprint 3D play physics, four arenas, wire styles and file undo passed');
};

if (require.main === module) require('./test-loader.cjs').run(module.exports);
