/** Sounds, Blender starter kits, capstone names and the Play in 3D arena. Run by project-tests.cjs. */
const assert = require('node:assert/strict');

/** Records what the sound engine builds, without playing anything. */
function fakeAudio() {
  const log = { sources: [], buffers: 0, contexts: 0, pans: [] };
  const param = () => {
    const p = { value: 0, first: undefined };
    for (const name of ['setValueAtTime', 'exponentialRampToValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime'])
      p[name] = (value, time) => {
        assert(Number.isFinite(value) && Number.isFinite(time) && time >= 0, name);
        if (name.startsWith('exponential')) assert(value > 0, 'an exponential ramp cannot reach zero');
        p.first ??= value;
      };
    return p;
  };
  class Ctx {
    constructor() { log.contexts++; this.currentTime = 1; this.sampleRate = 8000; this.state = 'running'; this.destination = { out: [] }; }
    node(extra) {
      const node = { out: [], connect(to) { this.out.push(to); }, disconnect() {}, ...extra };
      return node;
    }
    source(kind, extra) {
      const node = this.node({ ...extra, kind, start(at) { this.begin = at; log.sources.push(this); }, stop(at) { assert(at > this.begin); this.end = at; } });
      return node;
    }
    createGain() { return this.node({ gain: param() }); }
    createBiquadFilter() { return this.node({ frequency: param(), Q: param() }); }
    createDynamicsCompressor() { return this.node({ compressor: true, threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createStereoPanner() { const node = this.node({ pan: param() }); log.pans.push(node.pan); return node; }
    createOscillator() { return this.source('tone', { frequency: param(), detune: param() }); }
    createBufferSource() { return this.source('noise', {}); }
    createBuffer(_, length) { log.buffers++; const data = new Float32Array(length); return { getChannelData: () => data }; }
  }
  return { Ctx, log };
}

function sounds() {
  const { Ctx, log } = fakeAudio();
  const previous = global.window;
  global.window = { AudioContext: Ctx };
  const file = require.resolve('./lib/audio');
  delete require.cache[file];
  const audio = require('./lib/audio');
  const reaches = (node, test) => test(node) || (node.out ?? []).some((next) => reaches(next, test));
  try {
    const plain = ['playLessonComplete', 'playSecretUnlock', 'playError', 'playChestClaim', 'playWireSnap', 'playMenuOpen', 'playGizmoGrab', 'playGridSnap', 'playFaceSlide', 'playToggleLatch', 'playPieWhoosh', 'playCameraShutter', 'playPinHover', 'playCompileChime', 'playHeroJump', 'playHeroLand', 'playGemCollect', 'playSwitchActivate', 'playPortalWarp', 'playCompileStart', 'playKeyClick', 'playStepSuccess'];
    for (const name of plain) audio[name](false);
    audio.playTestResults(false, 1, 1);
    assert.equal(log.contexts, 0, 'muted sounds must not even open an audio device');

    // The muted pin tick above started the pause between ticks.
    const realNow = Date.now;
    Date.now = () => realNow() + 1000;
    for (const name of plain) {
      log.sources.length = 0;
      audio[name](true);
      assert(log.sources.length, name);
      for (const source of log.sources) assert(reaches(source, (n) => n.compressor), `${name} skips the compressor`);
    }
    log.sources.length = 0;
    audio.playPinHover(true);
    Date.now = realNow;
    assert.equal(log.sources.length, 0, 'pin ticks are limited');

    for (let i = 0; i < 300; i++) audio.playKeyClick(true, false, 'thock', i % 2 ? 9 : -1);
    const pitches = log.sources.filter((s) => s.kind === 'tone').map((s) => s.frequency.first);
    assert(Math.min(...pitches) >= 250 * 0.975 - 1e-6 && Math.max(...pitches) <= 250 * 1.025 + 1e-6);
    assert(Math.max(...pitches) - Math.min(...pitches) > 3, 'clicks must vary');
    assert(log.pans.every((p) => Math.abs(p.value) <= 0.35 + 1e-9));
    assert.equal(log.buffers, 2, 'noise is made once and shared');
    assert.equal(log.contexts, 1);

    log.sources.length = 0;
    audio.playHeroLand(true, 0.29);
    assert(log.sources.every((s) => s.begin >= 1.29 - 1e-9), 'a delayed cue waits');

    const voices = (passed, total) => { log.sources.length = 0; audio.playTestResults(true, passed, total); return log.sources.length; };
    assert.equal(voices(3, 3), 6);
    assert.equal(voices(3, 4), 4);
    assert.equal(voices(0, 2), 1);
    assert.equal(voices(500, 500), 11);
    assert.equal(voices(0, 0), 0);

    for (let i = 1; i < 11; i++) assert(audio.comboFrequency(i + 1) > audio.comboFrequency(i));
    const step = (combo) => { log.sources.length = 0; audio.playStepSuccess(true, combo); return log.sources.length; };
    assert(step(audio.OVERDRIVE_COMBO) > step(audio.OVERDRIVE_COMBO - 1), 'the shimmer starts at 5x');
    const { getComboMultiplier } = require('./store/useGameStore');
    assert.equal(getComboMultiplier(audio.OVERDRIVE_COMBO), 5);
    assert.notEqual(getComboMultiplier(audio.OVERDRIVE_COMBO - 1), 5);

    audio.setAmbientSynthPlaying(true);
    audio.setAmbientSynthPlaying(true);
    audio.setAmbientSynthPlaying(false);
  } finally {
    delete require.cache[file];
    if (previous === undefined) delete global.window;
    else global.window = previous;
  }
}

function ideSound() {
  const { savedSound } = require('./components/ide/savedSound');
  const previous = Object.getOwnPropertyDescriptor(global, 'localStorage');
  const read = (text) => {
    Object.defineProperty(global, 'localStorage', { configurable: true, value: { getItem: () => text } });
    return savedSound();
  };
  try {
    assert.deepEqual(read(null), { soundEnabled: true, volume: 1 });
    assert.deepEqual(read('{broken'), { soundEnabled: true, volume: 1 });
    assert.deepEqual(read(JSON.stringify({ state: { soundEnabled: false, audioVolume: 40 } })), { soundEnabled: false, volume: 0.4 });
  } finally {
    if (previous) Object.defineProperty(global, 'localStorage', previous);
    else delete global.localStorage;
  }
}

function kits() {
  const { STARTER_KITS, kitMeshes } = require('./engines/blender/starterKits');
  assert.deepEqual(STARTER_KITS.map((k) => k.label), ['Symmetry Mech Base', 'Temple Archway', 'Low-Poly Rocket', 'Stylized Sword']);
  for (const kit of STARTER_KITS) {
    const meshes = kitMeshes(kit);
    assert(meshes.length >= 5, kit.id);
    assert.equal(new Set(meshes.map((m) => m.id)).size, meshes.length);
    assert.equal(new Set(meshes.map((m) => m.name)).size, meshes.length);
    for (const m of meshes) {
      assert(m.scale.every((v) => v > 0) && /^#[0-9a-f]{6}$/.test(m.color) && Array.isArray(m.extrusions), m.name);
      assert(m.position[1] - m.scale[1] / 2 > -0.01, `${m.name} is below the floor`);
      // Mirrors use Blender axes: Z is up, so mirroring over it would bury the copy.
      assert(!m.mirrorZ, m.name);
    }
    // Editing one copy must not change the kit itself.
    meshes[0].position[0] = 99;
    assert.notEqual(kitMeshes(kit)[0].position[0], 99);
  }
}

function arena() {
  const { CRYSTALS, TARGETS, reachCrystals, onTarget } = require('./engines/blueprints/pieArena');
  const { PieWorld } = require('./engines/blueprints/pieWorld');
  const walk = (world, taken, seconds = 3) => {
    for (let t = 0; t < seconds; t += 1 / 60) { world.step(1 / 60); reachCrystals(world.position, taken); }
  };
  const still = new Set();
  walk(new PieWorld(), still);
  assert.equal(still.size, 0, 'standing at the start collects nothing');

  const jump = new PieWorld();
  const up = new Set();
  jump.addImpulse(0, 0, 600);
  walk(jump, up);
  assert.deepEqual([...up], [4], 'a jump on the spot reaches the crystal overhead');

  const all = new Set();
  for (const [x, y, z] of CRYSTALS) reachCrystals([x, y, Math.max(0, z - 95)], all);
  assert.equal(all.size, CRYSTALS.length);
  assert.equal(reachCrystals([...CRYSTALS[0].slice(0, 2), 0], all), false, 'a crystal counts once');
  for (const spot of TARGETS) assert(onTarget(spot, spot) && !onTarget([spot[0], spot[1], 200], spot));
}

/** <shaderMaterial uniforms> copies its values, so every animated shader must go through LiveShader. */
function shaders() {
  const fs = require('node:fs');
  const path = require('node:path');
  const scan = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const file = path.join(dir, e.name);
    return e.isDirectory() ? scan(file) : /\.tsx$/.test(e.name) && /<shaderMaterial[\s>]/.test(fs.readFileSync(file, 'utf8').replace(/\/\*[^]*?\*\//g, '')) ? [e.name] : [];
  });
  assert.deepEqual(scan(__dirname), ['LiveShader.tsx']);
}

module.exports = async () => {
  shaders();
  sounds();
  ideSound();
  kits();
  arena();
  const { CAPSTONES } = require('./data/capstones');
  assert.deepEqual(CAPSTONES.map((c) => c.title).sort(), ['Anti-Grav Launch Pad', 'Arcane Relic Chest', 'Autonomous Plasma Turret', 'Biometric Airlock Door', 'Orbital Solar Relay', 'Singularity Core Boss']);
  console.log('Sounds, starter kits, arena and capstone names passed');
};

if (require.main === module) require('./test-loader.cjs').run(module.exports);
