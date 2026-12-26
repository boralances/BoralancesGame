/** Scene files, untrusted input, guide snapping and the 500 CPU levels. Run by project-tests.cjs. */
const assert = require('node:assert/strict');

const bytesOf = (text) => new TextEncoder().encode(text).buffer;

function glb(json, { version = 2, length } = {}) {
  let text = typeof json === 'string' ? json : JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const body = Buffer.from(text);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(version, 4);
  head.writeUInt32LE(20 + body.length, 8);
  head.writeUInt32LE(length ?? body.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  return new Uint8Array(Buffer.concat([head, body])).buffer;
}

module.exports = async function blenderTests() {
  const file = require('./engines/blender/sceneFile');
  const snap = require('./engines/blender/guideSnap');
  const { createDefaultBlenderScene } = require('./engines/blender/types');
  const { finishes } = require('./engines/blender/groups');
  const { modelChecks, modeling } = require('./data/lessons/workshops');
  const { CAPSTONES } = require('./data/capstones');

  // Round trip: every field a player can set comes back.
  const part = (over = {}) => ({
    id: 'a', name: 'Hull', type: 'cube', position: [1, 0.5, -2], rotation: [0, 0.3, 0], scale: [1, 2, 0.25],
    color: '#34d399', extrusions: [], ...over,
  });
  const [finish, , roughness, metalness] = finishes[3];
  const scene = {
    ...createDefaultBlenderScene(),
    meshes: [
      part({
        extrusions: [{ id: 'ext-0', normal: [0, 1, 0], depth: 0.3 }],
        insets: [{ id: 'ins-0', normal: [-1, 0, 0], amount: 0.2 }],
        finish, roughness, metalness, bevel: true, subdivide: false, mirrorX: true, mirrorY: false, mirrorZ: true,
        shadeSmooth: false, wireOverlay: true, hidden: false, arrayCount: 3, arrayOffset: [0.4, 0, 0],
      }),
      part({ id: 'b', name: 'Gövde ✓', type: 'torus' }),
    ],
    guide: [part({ id: 'g', name: 'Target' })],
    selectedMeshId: 'b', selectedIds: ['a', 'b'], shading: 'material', cameraPreset: 'top', xray: true,
  };
  const back = file.parseScene(file.serializeScene(scene));
  for (const key of ['meshes', 'guide', 'selectedMeshId', 'selectedIds', 'shading', 'cameraPreset', 'xray']) {
    assert.deepEqual(back[key], scene[key], key);
  }
  assert.equal(back.mode, 'object');
  const reread = file.readSceneFile(bytesOf('\uFEFF' + file.serializeScene(scene)));
  assert.equal(reread.kind, 'scene');
  assert.deepEqual(reread.scene.meshes, scene.meshes);

  // Everything the site itself builds can be saved and opened, and still passes its own check.
  for (const [start, guide] of [
    ...modeling.map((l) => [l.challenges[0].initialScene, l.challenges[0].initialScene.guide]),
    ...CAPSTONES.map((p) => [p.model.initialScene, p.model.initialScene.guide]),
  ]) {
    const solved = file.parseScene(file.serializeScene({ ...start, meshes: structuredClone(guide) }));
    assert(modelChecks(solved, guide).every(([, ok]) => ok));
  }

  // Duplicating duplicates makes ids and names grow without limit; the file must still open.
  const long = { ...scene, meshes: [part({ id: 'x'.repeat(900), name: 'n'.repeat(300) }), part({ id: 'y' + 'x'.repeat(899) })], selectedMeshId: 'x'.repeat(900), selectedIds: [] };
  const shortened = file.parseScene(file.serializeScene(long));
  assert.equal(shortened.meshes.length, 2);
  assert.equal(shortened.selectedMeshId, shortened.meshes[0].id);

  // Malformed and hostile files are refused with a message for the player.
  const refuse = (run, pattern, label) =>
    assert.throws(run, (e) => e instanceof file.SceneFileError && pattern.test(e.message), label);
  const good = () => JSON.parse(file.serializeScene(scene));
  const change = (edit) => () => {
    const raw = good();
    edit(raw);
    file.readScene(raw);
  };
  refuse(() => file.parseScene('{'), /not valid JSON/);
  refuse(() => file.parseScene('[]'), /not an object/);
  refuse(() => file.parseScene('{}'), /not a KeyCraft scene/);
  refuse(() => file.parseScene(' '.repeat(file.FILE_LIMITS.sceneBytes + 1)), /512 KB/);
  refuse(change((r) => { r.version = 2; }), /newer version/);
  refuse(change((r) => { r.version = '1'; }), /not supported/);
  refuse(change((r) => { delete r.meshes; }), /not a list/);
  refuse(change((r) => { r.meshes = Array(201).fill(r.meshes[0]); }), /limit is 200/);
  refuse(change((r) => { r.meshes[1].id = 'a'; }), /repeats an object id/);
  refuse(change((r) => { r.meshes[0] = null; }), /not an object/);
  refuse(change((r) => { r.meshes[0].type = 'script'; }), /"Hull" shape/);
  refuse(change((r) => { r.meshes[0].type = '__proto__'; }), /shape/);
  refuse(change((r) => { r.meshes[0].name = 7; }), /name is missing/);
  refuse(change((r) => { r.meshes[0].color = 'url(x)'; }), /hex color/);
  for (const bad of [null, 'x', NaN, Infinity, 1e9]) {
    refuse(change((r) => { r.meshes[0].position[1] = bad; }), /position/, 'position ' + bad);
  }
  refuse(change((r) => { r.meshes[0].rotation = [0, 0]; }), /three numbers/);
  refuse(change((r) => { r.meshes[0].scale[2] = 0; }), /scale is out of range/);
  refuse(change((r) => { r.meshes[0].scale[2] = -1; }), /scale is out of range/);
  refuse(change((r) => { r.meshes[0].extrusions[0].depth = -1; }), /depth/);
  refuse(change((r) => { r.meshes[0].extrusions[0].normal = [1, 1, 0]; }), /cube face/);
  refuse(change((r) => { r.meshes[0].extrusions = Array(65).fill(r.meshes[0].extrusions[0]); }), /limit is 64/);
  refuse(change((r) => { r.meshes[0].insets = {}; }), /insets is not a list/);
  refuse(change((r) => { r.meshes[0].roughness = 2; }), /roughness/);
  refuse(change((r) => { r.meshes[0].finish = 'Lava'; }), /finish/);
  refuse(change((r) => { r.meshes[0].arrayCount = 2.5; }), /whole number/);
  refuse(change((r) => { r.meshes[0].hidden = 1; }), /true or false/);
  refuse(change((r) => { r.shading = 'raytraced'; }), /Shading/);
  refuse(change((r) => { r.guide = [{}]; }), /Guide part 1 name/);
  const extra = good();
  extra.meshes[0].onClick = 'alert(1)';
  extra.selectedMeshId = 'gone';
  extra.reference = { id: 'x' };
  const cleaned = file.readScene(extra);
  assert(!('onClick' in cleaned.meshes[0]));
  assert(!('reference' in cleaned));
  assert.equal(cleaned.selectedMeshId, null);
  assert.deepEqual(cleaned.selectedIds, []);

  // GLB: ours comes back editable, others are models, unsafe ones are refused.
  const ours = (over = {}) => ({
    asset: { version: '2.0', generator: 'THREE.GLTFExporter r180' },
    nodes: [{ extras: { [file.GLTF_SCENE_KEY]: file.sceneToFile(scene) } }],
    ...over,
  });
  const editable = file.readSceneFile(glb(ours()));
  assert.equal(editable.kind, 'scene');
  assert.deepEqual(editable.scene.meshes, scene.meshes);
  assert.equal(file.readSceneFile(glb(ours({ asset: { version: '2.0', generator: 'Khronos glTF Blender I/O' } }))).kind, 'model');
  refuse(() => file.readSceneFile(glb(ours({ nodes: [{ extras: { [file.GLTF_SCENE_KEY]: { format: 'keycraft-scene', version: 1, meshes: 4 } } }] }))), /not a list/);
  const model = (over) => ({ asset: { version: '2.0' }, ...over });
  assert.equal(file.readSceneFile(bytesOf(JSON.stringify(model({ buffers: [{ uri: 'data:application/octet-stream;base64,AA==', byteLength: 1 }] })))).kind, 'model');
  for (const uri of ['scene.bin', 'https://example.com/a.bin', '//example.com/a.bin', 'file:///c:/a.bin', 'blob:x', 5]) {
    refuse(() => file.readSceneFile(glb(model({ buffers: [{ uri }] }))), /separate files/, String(uri));
    refuse(() => file.readSceneFile(glb(model({ images: [{ uri }] }))), /separate files/, String(uri));
  }
  refuse(() => file.readSceneFile(glb(model({ extensionsRequired: ['KHR_draco_mesh_compression'] }))), /compressed/);
  refuse(() => file.readSceneFile(glb(model({ accessors: [{ count: 1e9 }] }))), /too detailed/);
  refuse(() => file.readSceneFile(glb(model({ nodes: [{ children: [1] }, { children: [0] }], scenes: [{ nodes: [0] }] }))), /hierarchy/);
  refuse(() => file.readSceneFile(glb(model({ nodes: [{ children: [0] }] , scenes: [{ nodes: [0] }] }))), /hierarchy/);
  refuse(() => file.readSceneFile(glb(model({ nodes: [{ children: [9] }] }))), /hierarchy/);
  refuse(() => file.readSceneFile(glb({ asset: { version: '1.0' } })), /glTF 2\.0/);
  refuse(() => file.readSceneFile(glb(ours(), { version: 1 })), /glTF 2\.0/);
  refuse(() => file.readSceneFile(glb(ours(), { length: 1e6 })), /damaged/);
  refuse(() => file.readSceneFile(glb('nope')), /not valid JSON/);
  refuse(() => file.readSceneFile(new ArrayBuffer(0)), /empty/);
  refuse(() => file.readSceneFile(bytesOf('PK\u0003\u0004zip')), /cannot be opened/);
  refuse(() => file.readSceneFile(new ArrayBuffer(file.FILE_LIMITS.modelBytes + 1)), /20 MB/);

  // Guide snapping: only moving axes, only in range, exact landing.
  const target = part({ position: [1, 0.8, -1.5], scale: [0.34, 1.8, 0.1] });
  assert.deepEqual(snap.snapPosition([1.1, 0.75, 0], target, [0, 1]), { value: [1, 0.8, 0], cue: { guideId: 'a', label: 'X Z' } });
  assert.deepEqual(snap.snapPosition([1.1, 0.75, -1.45], target, snap.axesOf('y', [0, 1])).value, [1.1, 0.75, -1.5]);
  assert.equal(snap.snapPosition([1.2, 0.6, -1.5], target, [0, 1]).cue, null);
  assert.deepEqual(snap.snapPosition([1.2, 0.6, -1.5], target, [0, 1]).value, [1.2, 0.6, -1.5]);
  assert.equal(snap.snapScale([0.3, 1, 0.1], target, [0, 1, 2], true).cue, null, 'uniform scale keeps its proportions');
  assert.deepEqual(snap.snapScale([0.3, 1.78, 0.12], target, [0, 1, 2], true).value, target.scale);
  assert.deepEqual(snap.snapScale([0.3, 1, 0.5], target, snap.axesOf('x', [])).value, [0.34, 1, 0.5]);
  assert.deepEqual([snap.axesOf('x'), snap.axesOf('y'), snap.axesOf('z')], [[0], [2], [1]]);
  // Grid steps of 0.25 always stop within half a step of the guide.
  for (let at = -1; at <= 1; at += 0.01) {
    const step = Math.round(at / 0.25) * 0.25;
    assert.equal(snap.snapPosition([step, 0, 0], part({ position: [at, 9, 9] }), [0], 0.125).value[0], at);
  }

  // Every CPU level has a program that starts, ends and stays on the board.
  const { CPU_COUNT, getCPU, traceComputeProgram } = require('./data/computeItLevels');
  for (let id = 1; id <= CPU_COUNT; id++) {
    const level = getCPU(id);
    const steps = traceComputeProgram(level);
    const lines = new Set(level.codeLines.map((l) => l.lineId));
    assert(steps.length > 0, 'level ' + id);
    for (const s of steps) {
      assert(lines.has(s.lineId), 'level ' + id + ' highlights a visible line');
      assert(level.colors[s.toY]?.[s.toX], 'level ' + id + ' stays on the board');
    }
  }
  console.log('Scene files, hostile input, guide snapping and 500 CPU levels passed');
};
