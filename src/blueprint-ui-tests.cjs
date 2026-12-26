/** Blueprint sandbox: the physics behind Play in 3D, wire styling and undo of opened files. */
const assert = require('node:assert/strict');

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
  console.log('Blueprint 3D play physics, wire styles and file undo passed');
};
