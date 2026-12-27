/** Scene files, untrusted input, keyframes, model import, guide snapping and the 500 CPU levels. Run by project-tests.cjs. */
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

/** A real binary glTF. Each mesh: { p: positions, n?: normals, i: indices, color?, material? }. */
function modelGlb(meshes, nodes) {
  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  const add = (Typed, values, componentType, type, size) => {
    const bytes = Buffer.from(new Typed(values).buffer);
    const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length });
    offset += padded.length;
    chunks.push(padded);
    const accessor = { bufferView: bufferViews.length - 1, componentType, type, count: values.length / size };
    if (type === 'VEC3') {
      const axis = (k) => values.filter((_, i) => i % 3 === k);
      accessor.min = [0, 1, 2].map((k) => Math.min(...axis(k)));
      accessor.max = [0, 1, 2].map((k) => Math.max(...axis(k)));
    }
    return accessors.push(accessor) - 1;
  };
  const json = {
    asset: { version: '2.0', generator: 'test' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    materials: meshes.map((m) => ({ pbrMetallicRoughness: { baseColorFactor: m.color ?? [1, 1, 1, 1], metallicFactor: 0.5, roughnessFactor: 0.25 } })),
    meshes: meshes.map((m, material) => ({
      primitives: [{
        attributes: { POSITION: add(Float32Array, m.p, 5126, 'VEC3', 3), ...(m.n ? { NORMAL: add(Float32Array, m.n, 5126, 'VEC3', 3) } : {}) },
        indices: add(Uint16Array, m.i, 5123, 'SCALAR', 1),
        material,
      }],
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  const text = Buffer.from(JSON.stringify(json));
  const body = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const bin = Buffer.concat(chunks);
  const word = (...values) => Buffer.from(new Uint32Array(values).buffer);
  return new Uint8Array(Buffer.concat([
    word(0x46546c67, 2, 28 + body.length + bin.length, body.length, 0x4e4f534a), body, word(bin.length, 0x004e4942), bin,
  ])).buffer;
}

function animationTests({ part, near, refuse }) {
  const animation = require('./engines/blender/animation');
  const file = require('./engines/blender/sceneFile');
  const { createDefaultBlenderScene } = require('./engines/blender/types');
  const THREE = require('three');
  const key = (frame, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) => ({ frame, position, rotation, scale });

  // On, between and outside keys.
  const keys = [key(10, [0, 1, 2]), key(20, [10, 1, -2], [0, 0, 0], [3, 1, 1]), key(60, [0, 0, 0])];
  assert.deepEqual(animation.poseAt(keys, 10).position, [0, 1, 2]);
  assert.deepEqual(animation.poseAt(keys, 20).scale, [3, 1, 1]);
  assert.deepEqual(animation.poseAt(keys, 15).position, [5, 1, 0]);
  assert.deepEqual(animation.poseAt(keys, 15).scale, [2, 1, 1]);
  near(animation.poseAt(keys, 12.5).position, [2.5, 1, 1]);
  assert.deepEqual(animation.poseAt(keys, 1).position, [0, 1, 2], 'holds before the first key');
  assert.deepEqual(animation.poseAt([key(5, [7, 7, 7])], 60).position, [7, 7, 7], 'holds after the last key');

  // Rotation is a slerp the short way: 170 to -170 degrees passes 180, not 0.
  const deg = Math.PI / 180;
  const turned = animation.poseAt([key(1, [0, 0, 0], [0, 0, 170 * deg]), key(3, [0, 0, 0], [0, 0, -170 * deg])], 2);
  near([Math.abs(turned.rotation[2])], [Math.PI]);
  const a = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.3));
  const b = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0.2, 1.4));
  const mixed = animation.poseAt([key(1, [0, 0, 0], [0.4, 1.1, -0.3]), key(5, [0, 0, 0], [-0.9, 0.2, 1.4])], 2);
  const got = new THREE.Quaternion().setFromEuler(new THREE.Euler(...mixed.rotation));
  assert(Math.abs(got.dot(a.clone().slerp(b, 0.25))) > 1 - 1e-9);
  assert.deepEqual(animation.poseAt([key(1), key(9, [0, 0, 0], [0, 4.71, 0])], 9).rotation, [0, 4.71, 0], 'typed angles survive');

  // Insert, replace, delete; only selected objects change.
  let scene = { ...createDefaultBlenderScene(), meshes: [part(), part({ id: 'b' })], selectedMeshId: 'a', selectedIds: ['a'] };
  const start = scene;
  scene = animation.insertKeyframe(scene);
  assert.equal(start.meshes[0].keyframes, undefined, 'the old scene is untouched, so undo works');
  assert.equal(scene.meshes[1], start.meshes[1]);
  assert.deepEqual(scene.meshes[0].keyframes, [key(1, [1, 0.5, -2], [0, 0.3, 0], [1, 2, 0.25])]);
  const move = (s, position) => ({ ...s, meshes: s.meshes.map((m) => (m.id === 'a' ? { ...m, position } : m)) });
  scene = animation.insertKeyframe(move(animation.sceneAtFrame(scene, 41), [5, 0.5, -2]));
  scene = animation.insertKeyframe(move(animation.sceneAtFrame(scene, 21), [9, 0.5, -2]));
  assert.deepEqual(scene.meshes[0].keyframes.map((k) => k.frame), [1, 21, 41]);
  scene = animation.insertKeyframe(move(scene, [3, 0.5, -2]));
  assert.deepEqual(scene.meshes[0].keyframes.map((k) => k.position[0]), [1, 3, 5], 'one key per frame');
  assert.deepEqual(animation.sceneAtFrame(scene, 11).meshes[0].position, [2, 0.5, -2]);
  assert.equal(animation.sceneAtFrame(scene, 99).frame, 60);
  assert.equal(animation.neighbourKey(scene.meshes, 21, 1), 41);
  assert.equal(animation.neighbourKey(scene.meshes, 1, -1), null);

  // Blender's rule: a change without a key is reported, then lost with the next frame.
  const loose = move(scene, [8, 8, 8]);
  assert(animation.hasUnkeyedChange(loose.meshes[0], 21));
  assert(!animation.hasUnkeyedChange(scene.meshes[0], 21));
  assert(!animation.hasUnkeyedChange(scene.meshes[1], 21));
  assert.deepEqual(animation.sceneAtFrame(loose, 22).meshes[0].position[1], 0.5);

  // A duplicate takes its path along; the original and its keys stay.
  const copy = animation.carryPath({ ...scene.meshes[0], id: 'c', position: [3, 0.5, 0] }, 21);
  assert.deepEqual(copy.keyframes.map((k) => k.position), [[1, 0.5, 0], [3, 0.5, 0], [5, 0.5, 0]]);
  assert.deepEqual(scene.meshes[0].keyframes[0].position, [1, 0.5, -2]);
  assert.equal(animation.carryPath(scene.meshes[0], 21), scene.meshes[0]);

  assert.equal(animation.deleteKeyframe(animation.sceneAtFrame(scene, 30)).meshes[0].keyframes.length, 3, 'no key here');
  let fewer = animation.deleteKeyframe(scene);
  assert.deepEqual(fewer.meshes[0].keyframes.map((k) => k.frame), [1, 41]);
  assert.deepEqual(fewer.meshes[0].position, scene.meshes[0].position);
  for (const frame of [1, 41]) fewer = animation.deleteKeyframe(animation.sceneAtFrame(fewer, frame));
  assert(!('keyframes' in fewer.meshes[0]));
  assert.equal(animation.insertKeyframe({ ...start, selectedMeshId: null }).meshes, start.meshes);

  // The playhead loops and gives every frame the same time.
  near([animation.advancePlayhead(1, 1)], [25]);
  near([animation.advancePlayhead(60.5, 1 / 24)], [1.5]);
  near([animation.advancePlayhead(1, 2.5)], [1]);

  // Array copies and mirror images follow like the still scene draws them.
  const pose = { position: [1, 2, 3], rotation: [0.1, 0.2, 0.3], scale: [1, 2, 1] };
  const group = new THREE.Group();
  animation.placeBody(group, 2, pose, [1, 0, 0.5]);
  assert.deepEqual(group.position.toArray(), [3, 2, 4]);
  animation.placeBody(group, 'mirrorX', pose, [1, 0, 0]);
  assert.deepEqual([group.position.x, group.rotation.y, group.scale.x], [-1, -0.2, -1]);
  const wrapper = new THREE.Group().add(new THREE.Group());
  animation.placeBody(wrapper, 'mirrored', pose, [1, 0, 0]);
  assert.deepEqual([wrapper.position.x, wrapper.children[0].position.x], [0, 1]);

  // Files keep keys and the current frame. Older files have neither.
  const saved = file.parseScene(file.serializeScene(scene));
  assert.deepEqual(saved.meshes, scene.meshes);
  assert.equal(saved.frame, 21);
  assert(!('frame' in file.parseScene(file.serializeScene(start))));
  const change = (edit) => () => {
    const raw = JSON.parse(file.serializeScene(scene));
    edit(raw, raw.meshes[0].keyframes);
    return file.readScene(raw);
  };
  for (const frame of [0, 61, -1, 1e9, null, '3', NaN]) refuse(change((r, k) => { k[0].frame = frame; }), /keyframe 1 frame/, 'frame ' + frame);
  refuse(change((r, k) => { k[0].frame = 2.5; }), /whole number/);
  refuse(change((r, k) => { k[1].frame = 1; }), /two keyframes on one frame/);
  refuse(change((r) => { r.meshes[0].keyframes = Array(61).fill(key(1)); }), /limit is 60/);
  refuse(change((r) => { r.meshes[0].keyframes = { length: 1 }; }), /not a list/);
  refuse(change((r, k) => { k[0] = null; }), /not an object/);
  refuse(change((r, k) => { k[0].position = [0, Infinity, 0]; }), /position/);
  refuse(change((r, k) => { delete k[0].rotation; }), /three numbers/);
  refuse(change((r, k) => { k[0].scale = [1, 0, 1]; }), /scale is out of range/);
  refuse(change((r) => { r.frame = 61; }), /Current frame/);
  refuse(change((r) => { r.frame = 1.5; }), /Current frame/);
  const shuffled = change((r, k) => { k.reverse(); k[0].script = 'x'; })();
  assert.deepEqual(shuffled.meshes[0].keyframes, scene.meshes[0].keyframes, 'sorted, unknown fields dropped');
  assert(!('keyframes' in change((r) => { r.meshes[0].keyframes = []; })().meshes[0]));
}

async function importTests({ near, refuse }) {
  const file = require('./engines/blender/sceneFile');
  const { loadModel, toReference } = require('./engines/blender/referenceModel');
  const { bakeModel, importedPart } = require('./engines/blender/importModel');
  const packed = require('./engines/blender/importedGeometry');
  const { createDefaultBlenderScene } = require('./engines/blender/types');
  const THREE = require('three');
  const load = async (bytes) => {
    const opened = file.readSceneFile(bytes, true);
    assert.equal(opened.kind, 'model');
    return loadModel(opened.bytes);
  };
  const triangle = { p: [0, 0, 0, 1, 0, 0, 0, 1, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2] };
  const box = new THREE.BoxGeometry(2, 4, 1);
  const boxMesh = { p: [...box.attributes.position.array], n: [...box.attributes.normal.array], i: [...box.index.array] };

  // Two meshes with node transforms become one part, centred and 2 m long.
  const loaded = await load(modelGlb(
    [{ ...boxMesh, color: [1, 0, 0, 1] }, { ...triangle, color: [0, 0, 1, 1] }],
    [{ mesh: 0, translation: [100, 0, 0], scale: [10, 10, 10] }, { mesh: 1, translation: [100, 20, 0] }]
  ));
  const baked = bakeModel(loaded.root);
  assert.equal(baked.geometry.triangles, 13);
  assert(baked.geometry.colored);
  assert.equal(baked.color, '#ffffff');
  assert.deepEqual([baked.roughness, baked.metalness, baked.smooth, baked.textured], [0.25, 0.5, true, false]);
  near(baked.size, [20 * (2 / 41), 2, 10 * (2 / 41)]);
  const shape = packed.decodeGeometry(baked.geometry);
  near(shape.boundingBox.min.toArray(), baked.size.map((v) => -v / 2), 1e-4);
  near(shape.boundingBox.max.toArray(), baked.size.map((v) => v / 2), 1e-4);
  const red = shape.getAttribute('color');
  near([red.getX(0), red.getY(0), red.getZ(0)], [1, 0, 0]);
  const part = importedPart(baked, 'Crate', 'imported-1', 0.5);
  near(part.position, [0.5 + 0.5 + baked.size[0] / 2, 1, 0], 1e-3);
  assert.equal(importedPart(baked, 'Crate', 'x', null).position[0], 0);

  // One material: a plain colour that the material panel can change.
  const single = bakeModel((await load(modelGlb([{ ...boxMesh, color: [1, 0, 0, 1] }], [{ mesh: 0 }]))).root);
  assert.deepEqual([single.geometry.colored, single.color, single.geometry.vertices], [false, '#ff0000', 24]);

  // Triangles face outwards, also in a mirrored node.
  for (const scale of [[1, 1, 1], [-1, 1, 1], [-2, -1, -3]]) {
    const g = packed.decodeGeometry(bakeModel((await load(modelGlb([boxMesh], [{ mesh: 0, scale }]))).root).geometry);
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    for (let t = 0; t < g.index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, g.index.getX(t + k)));
      const facing = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      assert(facing.dot(a.clone().add(b).add(c)) > 0, 'winding for scale ' + scale);
      assert(facing.dot(new THREE.Vector3().fromBufferAttribute(n, g.index.getX(t))) > 0.99, 'normal for scale ' + scale);
    }
  }

  // No normals: they are computed, and the part starts flat as glTF asks.
  const bare = bakeModel((await load(modelGlb([{ p: triangle.p, i: triangle.i }], [{ mesh: 0 }]))).root);
  assert.equal(bare.smooth, false);
  near([Math.abs(packed.decodeGeometry(bare.geometry).getAttribute('normal').getZ(0))], [1]);

  // A skinned mesh is baked in the pose of its bones.
  const skinGeometry = new THREE.BoxGeometry(1, 1, 1);
  skinGeometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(24 * 4), 4));
  skinGeometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: 96 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const bone = new THREE.Bone();
  const skinned = new THREE.SkinnedMesh(skinGeometry, new THREE.MeshStandardMaterial());
  skinned.add(bone);
  skinned.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton([bone]));
  bone.scale.set(1, 3, 1);
  near(bakeModel(new THREE.Group().add(skinned)).size, [2 / 3, 2, 2 / 3]);

  // Instances, hidden nodes, empty files and damaged positions.
  const many = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial(), 3);
  for (let i = 0; i < 3; i++) many.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 5, 0, 0));
  assert.equal(bakeModel(new THREE.Group().add(many)).geometry.triangles, 36);
  refuse(() => bakeModel(new THREE.Group()), /no visible geometry/);
  const lone = (positions) => new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))));
  refuse(() => bakeModel(lone([0, 0, 0, 0, 0, 0, 0, 0, 0])), /no visible geometry/);
  refuse(() => bakeModel(lone([0, 0, 0, Infinity, 0, 0, 0, 1, 0])), /damaged/);
  await assert.rejects(load(glb({ asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{}] })), /no visible geometry/);

  // Above the editing limit the model stays a reference.
  const dense = new THREE.Group().add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 250, 250)));
  assert.equal(bakeModel(dense), null);
  near([toReference({ root: dense, triangles: 125000, dispose() {} }).width], [3]);
  assert.equal(bakeModel(new THREE.Group().add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 200, 200)))).geometry.triangles, 80000);

  // Saved once, however many copies there are, and hostile data is refused.
  const scene = { ...createDefaultBlenderScene(), meshes: [part, { ...structuredClone(part), id: 'copy' }], selectedMeshId: 'copy', selectedIds: ['copy'] };
  const source = file.serializeScene(scene);
  assert.equal(source.split(part.geometry.data).length, 2);
  assert.deepEqual(file.parseScene(source).meshes, scene.meshes);
  assert.equal(packed.geometryChars(scene.meshes.map((m) => m.geometry)), part.geometry.data.length);
  const change = (edit) => () => {
    const raw = JSON.parse(source);
    edit(raw, raw.geometries[0]);
    return file.readScene(raw);
  };
  refuse(change((r) => { delete r.geometries; }), /no model data/);
  refuse(change((r) => { r.meshes[0].geometry = 1; }), /no model data/);
  refuse(change((r) => { r.meshes[0].geometry = '__proto__'; }), /no model data/);
  refuse(change((r, g) => { g.vertices = 1e9; }), /vertex count/);
  refuse(change((r, g) => { g.triangles = 0; }), /triangle count/);
  refuse(change((r, g) => { g.triangles += 1; }), /damaged/);
  refuse(change((r, g) => { g.vertices = 2.5; }), /damaged/);
  refuse(change((r, g) => { g.colored = false; }), /damaged/);
  refuse(change((r, g) => { g.data = '!'.repeat(g.data.length); }), /damaged/);
  refuse(change((r, g) => { g.data = 5; }), /data is missing/);
  const outside = packed.encodeGeometry({ positions: Array(9).fill(0), normals: Array(9).fill(0), colors: null, indices: [0, 1, 3] });
  refuse(change((r) => { r.geometries[0] = outside; }), /damaged/, 'an index past the last vertex');
  refuse(change((r) => { r.guide = [r.meshes[0]]; }), /no model data/);
  const tidy = change((r) => { r.meshes[0].extrusions = [{ normal: [0, 1, 0], depth: 1 }]; r.geometries.push(r.geometries[0]); })();
  assert.deepEqual(tidy.meshes[0].extrusions, []);
  const plain = change((r) => { r.meshes[0].type = 'cube'; })();
  assert(!('geometry' in plain.meshes[0]));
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
  refuse(() => file.parseScene(' '.repeat(file.FILE_LIMITS.sceneBytes + 1)), /8 MB/);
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

  const near = (actual, expected, slack = 1e-6) => {
    assert.equal(actual.length, expected.length);
    actual.forEach((v, i) => assert(Math.abs(v - expected[i]) <= slack, `${actual} is not ${expected}`));
  };
  animationTests({ part, near, refuse });
  await importTests({ near, refuse });
  assert.equal(file.readSceneFile(glb(ours()), true).kind, 'model', 'importing adds our own GLB as a part');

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
  console.log('Scene files, keyframes, model import, hostile input, guide snapping and 500 CPU levels passed');
};

module.exports.modelGlb = modelGlb;

if (require.main === module) require('./test-loader.cjs').run(module.exports);
