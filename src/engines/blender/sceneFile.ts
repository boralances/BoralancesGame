import { FRAME_COUNT } from './animation';
import { finishes } from './groups';
import { geometryChars, IMPORT_LIMITS, isValidGeometry } from './importedGeometry';
import {
  createDefaultBlenderScene,
  type BlenderMesh,
  type BlenderSceneState,
  type CameraPreset,
  type FaceNormalTuple,
  type ImportedGeometry,
  type MeshKeyframe,
  type MeshPrimitiveType,
  type ShadingMode,
} from './types';

/** Opened files are untrusted: every value is checked and copied, unknown fields are dropped. */
export const SCENE_FORMAT = 'keycraft-scene';
export const SCENE_VERSION = 1;
export const SCENE_FILE_NAME = 'KeyCraft-scene.kcscene.json';
export const SCENE_FILE_TYPES = '.json,.glb,.gltf,model/gltf-binary,model/gltf+json,application/json';
/** Key in glTF `extras` that carries the editable scene inside an exported GLB. */
export const GLTF_SCENE_KEY = 'keycraftScene';

export const FILE_LIMITS = {
  sceneBytes: 8 * 1024 * 1024,
  modelBytes: 20 * 1024 * 1024,
  parts: 200,
  faceEdits: 64,
  coordinate: 1_000_000,
  name: 60,
  nodes: 5000,
  images: 64,
  accessorItems: 3_000_000,
  totalItems: 12_000_000,
  triangles: 1_000_000,
  /** Triangles of all imported parts together, copies included. */
  sceneTriangles: 2_000_000,
};

/** The message is written for the player and shown as it is. */
export class SceneFileError extends Error {}

function fail(message: string): never {
  throw new SceneFileError(message);
}

const MAX_ID = 200;

type Json = Record<string, unknown>;

const TYPES: readonly MeshPrimitiveType[] = [
  'cube', 'sphere', 'cylinder', 'torus', 'cone', 'plane', 'icosphere', 'capsule', 'imported',
];
const SHADINGS: readonly ShadingMode[] = ['solid', 'wireframe', 'material'];
const CAMERAS: readonly CameraPreset[] = ['perspective', 'front', 'right', 'top'];
const FINISHES = finishes.map(([name]) => name);
const FLAGS = [
  'shadeSmooth', 'wireOverlay', 'hidden', 'bevel', 'subdivide', 'mirrorX', 'mirrorY', 'mirrorZ',
] as const;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function object(value: unknown, where: string): Json {
  return isObject(value) ? value : fail(`${where} is not an object.`);
}

function list(value: unknown, where: string, max: number): unknown[] {
  if (!Array.isArray(value)) return fail(`${where} is not a list.`);
  if (value.length > max) return fail(`${where} has ${value.length} entries. The limit is ${max}.`);
  return value;
}

function text(value: unknown, where: string, max: number): string {
  if (typeof value !== 'string' || !value.trim()) return fail(`${where} is missing.`);
  if (value.length > max) return fail(`${where} is longer than ${max} characters.`);
  return value;
}

function number(value: unknown, where: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fail(`${where} is not a number.`);
  if (value < min || value > max) return fail(`${where} is out of range.`);
  return value;
}

function oneOf<T extends string>(value: unknown, where: string, allowed: readonly T[]): T {
  return allowed.includes(value as T) ? (value as T) : fail(`${where} is not supported.`);
}

function flag(value: unknown, where: string): boolean {
  return typeof value === 'boolean' ? value : fail(`${where} is not true or false.`);
}

function vector(value: unknown, where: string, min = -FILE_LIMITS.coordinate): [number, number, number] {
  if (!Array.isArray(value) || value.length !== 3) return fail(`${where} needs three numbers.`);
  const at = (i: number) => number(value[i], where, min, FILE_LIMITS.coordinate);
  return [at(0), at(1), at(2)];
}

/** Face edits only exist on the six cardinal faces. */
function normal(value: unknown, where: string): FaceNormalTuple {
  const n = vector(value, where);
  const cardinal = n.every((v) => v === 0 || Math.abs(v) === 1) && n.filter((v) => v !== 0).length === 1;
  return cardinal ? n : fail(`${where} is not a cube face.`);
}

function readKeyframes(value: unknown, label: string): MeshKeyframe[] {
  const keys = list(value, `${label} keyframes`, FRAME_COUNT).map((entry, i) => {
    const at = `${label} keyframe ${i + 1}`;
    const raw = object(entry, at);
    const frame = number(raw.frame, `${at} frame`, 1, FRAME_COUNT);
    if (!Number.isInteger(frame)) fail(`${at} frame is not a whole number.`);
    return {
      frame,
      position: vector(raw.position, `${at} position`),
      rotation: vector(raw.rotation, `${at} rotation`),
      scale: vector(raw.scale, `${at} scale`, Number.MIN_VALUE),
    };
  });
  if (new Set(keys.map((key) => key.frame)).size !== keys.length) fail(`${label} has two keyframes on one frame.`);
  return keys.sort((a, b) => a.frame - b.frame);
}

function readGeometries(value: unknown): ImportedGeometry[] {
  if (value === undefined) return [];
  const geometries = list(value, 'Imported models', FILE_LIMITS.parts).map((entry, i) => {
    const at = `Imported model ${i + 1}`;
    const raw = object(entry, at);
    const geometry = {
      vertices: number(raw.vertices, `${at} vertex count`, 1, IMPORT_LIMITS.vertices),
      triangles: number(raw.triangles, `${at} triangle count`, 1, IMPORT_LIMITS.triangles),
      colored: flag(raw.colored, `${at} colors`),
      data: text(raw.data, `${at} data`, IMPORT_LIMITS.sceneChars),
    };
    return isValidGeometry(geometry) ? geometry : fail(`${at} is damaged.`);
  });
  if (geometryChars(geometries) > IMPORT_LIMITS.sceneChars) fail('The imported models in this scene are too large.');
  return geometries;
}

function readMesh(value: unknown, where: string, geometries: ImportedGeometry[]): BlenderMesh {
  const raw = object(value, where);
  const name = text(raw.name, `${where} name`, FILE_LIMITS.name);
  const label = `"${name}"`;
  const color = text(raw.color, `${label} color`, 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) fail(`${label} color is not a hex color.`);
  const mesh: BlenderMesh = {
    id: text(raw.id, `${label} id`, MAX_ID),
    name,
    type: oneOf(raw.type, `${label} shape`, TYPES),
    position: vector(raw.position, `${label} position`),
    rotation: vector(raw.rotation, `${label} rotation`),
    scale: vector(raw.scale, `${label} scale`, Number.MIN_VALUE),
    color,
    extrusions: list(raw.extrusions, `${label} extrusions`, FILE_LIMITS.faceEdits).map((entry, i) => {
      const at = `${label} extrusion ${i + 1}`;
      const e = object(entry, at);
      return {
        id: `ext-${i}`,
        normal: normal(e.normal, `${at} face`),
        depth: number(e.depth, `${at} depth`, 0.001, 100),
      };
    }),
  };
  if (raw.insets !== undefined) {
    mesh.insets = list(raw.insets, `${label} insets`, FILE_LIMITS.faceEdits).map((entry, i) => {
      const at = `${label} inset ${i + 1}`;
      const e = object(entry, at);
      return {
        id: `ins-${i}`,
        normal: normal(e.normal, `${at} face`),
        amount: number(e.amount, `${at} amount`, 0, 1),
      };
    });
  }
  if (raw.roughness !== undefined) mesh.roughness = number(raw.roughness, `${label} roughness`, 0, 1);
  if (raw.metalness !== undefined) mesh.metalness = number(raw.metalness, `${label} metalness`, 0, 1);
  if (raw.finish !== undefined) mesh.finish = oneOf(raw.finish, `${label} finish`, FINISHES);
  if (raw.arrayCount !== undefined) {
    const count = number(raw.arrayCount, `${label} array count`, 1, 6);
    mesh.arrayCount = Number.isInteger(count) ? count : fail(`${label} array count is not a whole number.`);
  }
  if (raw.arrayOffset !== undefined) mesh.arrayOffset = vector(raw.arrayOffset, `${label} array offset`);
  for (const key of FLAGS) if (raw[key] !== undefined) mesh[key] = flag(raw[key], `${label} ${key}`);
  if (raw.keyframes !== undefined) {
    const keyframes = readKeyframes(raw.keyframes, label);
    if (keyframes.length) mesh.keyframes = keyframes;
  }
  if (mesh.type === 'imported') {
    mesh.geometry = (Number.isInteger(raw.geometry) && geometries[raw.geometry as number]) || fail(`${label} has no model data.`);
    // Face edits only fit a cube.
    mesh.extrusions = [];
    delete mesh.insets;
  }
  return mesh;
}

function readMeshes(value: unknown, where: string, geometries: ImportedGeometry[] = []): BlenderMesh[] {
  const meshes = list(value, where, FILE_LIMITS.parts).map((entry, i) => readMesh(entry, `${where} ${i + 1}`, geometries));
  if (new Set(meshes.map((m) => m.id)).size !== meshes.length) fail(`${where} repeats an object id.`);
  const triangles = meshes.reduce((sum, m) => sum + (m.geometry?.triangles ?? 0), 0);
  if (triangles > FILE_LIMITS.sceneTriangles) fail('This scene has too many copies of detailed models.');
  return meshes;
}

/** The part of the scene worth keeping: no undo, no half-finished transform, no reference model. */
export function sceneToFile(scene: BlenderSceneState): Json {
  // Repeated duplication keeps lengthening ids and names.
  const shortId = (id: string) => {
    if (id.length <= MAX_ID) return id;
    return `part-${scene.meshes.findIndex((m) => m.id === id)}-${id.slice(-MAX_ID / 2)}`;
  };
  const geometries: ImportedGeometry[] = [];
  const geometryIndex = (geometry: ImportedGeometry) => {
    const known = geometries.findIndex((g) => g.data === geometry.data);
    return known >= 0 ? known : geometries.push(geometry) - 1;
  };
  const meshes = scene.meshes.map(({ geometry, ...m }) => ({
    ...m,
    id: shortId(m.id),
    name: m.name.slice(0, FILE_LIMITS.name),
    ...(geometry ? { geometry: geometryIndex(geometry) } : {}),
  }));
  return {
    format: SCENE_FORMAT,
    version: SCENE_VERSION,
    meshes,
    ...(geometries.length ? { geometries } : {}),
    ...(scene.frame && scene.frame !== 1 ? { frame: scene.frame } : {}),
    ...(scene.guide ? { guide: scene.guide } : {}),
    selectedMeshId: scene.selectedMeshId && shortId(scene.selectedMeshId),
    selectedIds: (scene.selectedIds ?? []).map(shortId),
    shading: scene.shading,
    cameraPreset: scene.cameraPreset,
    xray: Boolean(scene.xray),
  };
}

export function serializeScene(scene: BlenderSceneState): string {
  return JSON.stringify(sceneToFile(scene), null, 2);
}

export function readScene(value: unknown): BlenderSceneState {
  const raw = object(value, 'The file');
  if (raw.format !== SCENE_FORMAT) fail('This JSON file is not a KeyCraft scene.');
  if (raw.version !== SCENE_VERSION) {
    fail(
      typeof raw.version === 'number' && raw.version > SCENE_VERSION
        ? 'This scene was saved by a newer version of KeyCraft Studio.'
        : 'The scene version is not supported.'
    );
  }
  const meshes = readMeshes(raw.meshes, 'Object', readGeometries(raw.geometries));
  const ids = new Set(meshes.map((m) => m.id));
  const frame = raw.frame === undefined ? 1 : number(raw.frame, 'Current frame', 1, FRAME_COUNT);
  if (!Number.isInteger(frame)) fail('Current frame is not a whole number.');
  const primary = raw.selectedMeshId;
  const selected = typeof primary === 'string' && ids.has(primary) ? primary : null;
  const group = Array.isArray(raw.selectedIds)
    ? [...new Set(raw.selectedIds)].filter((id): id is string => typeof id === 'string' && ids.has(id))
    : [];
  return {
    ...createDefaultBlenderScene(),
    meshes,
    ...(frame === 1 ? {} : { frame }),
    ...(raw.guide === undefined ? {} : { guide: readMeshes(raw.guide, 'Guide part') }),
    selectedMeshId: selected,
    selectedIds: selected ? group : [],
    shading: raw.shading === undefined ? 'solid' : oneOf(raw.shading, 'Shading', SHADINGS),
    cameraPreset: raw.cameraPreset === undefined ? 'perspective' : oneOf(raw.cameraPreset, 'Camera view', CAMERAS),
    xray: raw.xray === undefined ? false : flag(raw.xray, 'X-Ray'),
    lastAction: 'open-file',
  };
}

function parseJson(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch {
    return fail('The file is damaged: it is not valid JSON.');
  }
}

export function parseScene(source: string): BlenderSceneState {
  if (source.length > FILE_LIMITS.sceneBytes) fail('The scene file is larger than 8 MB.');
  return readScene(parseJson(source));
}

/** Returns the JSON part of a binary glTF after checking the container lengths. */
function glbJson(bytes: ArrayBuffer): string {
  const view = new DataView(bytes);
  if (bytes.byteLength < 20 || view.getUint32(4, true) !== 2) return fail('Only glTF 2.0 files can be opened.');
  const length = view.getUint32(12, true);
  const isJson = view.getUint32(16, true) === 0x4e4f534a;
  if (view.getUint32(8, true) > bytes.byteLength || !isJson || 20 + length > bytes.byteLength) {
    return fail('The GLB file is damaged or incomplete.');
  }
  return new TextDecoder().decode(new Uint8Array(bytes, 20, length));
}

const optionalList = (value: unknown, where: string, max: number) =>
  value === undefined ? [] : list(value, where, max).map((entry) => object(entry, where));

/**
 * Refuses what the loader cannot handle safely: files that need the network or a decoder, and
 * sizes or node loops that would freeze the page.
 */
function checkGltf(gltf: Json): void {
  if (!isObject(gltf.asset) || !String(gltf.asset.version).startsWith('2')) fail('Only glTF 2.0 files can be opened.');
  const buffers = optionalList(gltf.buffers, 'Buffers', 64);
  const images = optionalList(gltf.images, 'Images', FILE_LIMITS.images);
  for (const { uri } of [...buffers, ...images]) {
    if (uri !== undefined && !(typeof uri === 'string' && /^data:/i.test(uri))) {
      fail('This model keeps its data in separate files. Export it as a single .glb and open that.');
    }
  }
  const required = gltf.extensionsRequired === undefined ? [] : list(gltf.extensionsRequired, 'Extensions', 64);
  const compressed = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'];
  if (required.some((name) => compressed.includes(String(name)))) {
    fail('This model is compressed. Export it again without mesh or texture compression.');
  }
  let items = 0;
  for (const { count } of optionalList(gltf.accessors, 'Accessors', 20_000)) {
    items += number(count, 'Vertex data size', 0, Number.MAX_SAFE_INTEGER);
    if ((count as number) > FILE_LIMITS.accessorItems || items > FILE_LIMITS.totalItems) {
      fail('This model is too detailed. Reduce it to under 1 million triangles.');
    }
  }
  const nodes = optionalList(gltf.nodes, 'Nodes', FILE_LIMITS.nodes);
  const hasParent = new Set<unknown>();
  for (const node of nodes) {
    for (const child of node.children === undefined ? [] : list(node.children, 'Node children', FILE_LIMITS.nodes)) {
      if (!Number.isInteger(child) || !nodes[child as number] || hasParent.has(child)) {
        fail('The model hierarchy is damaged.');
      }
      hasParent.add(child);
    }
  }
  for (const scene of optionalList(gltf.scenes, 'Scenes', 64)) {
    const roots = scene.nodes === undefined ? [] : list(scene.nodes, 'Scene nodes', FILE_LIMITS.nodes);
    if (roots.some((root) => !nodes[root as number] || hasParent.has(root))) fail('The model hierarchy is damaged.');
  }
}

/** Other editors may keep our extras while changing the geometry, so only our exporter is trusted. */
function embeddedScene(gltf: Json): BlenderSceneState | null {
  const generator = isObject(gltf.asset) ? gltf.asset.generator : null;
  if (typeof generator !== 'string' || !generator.startsWith('THREE.GLTFExporter')) return null;
  for (const node of optionalList(gltf.nodes, 'Nodes', FILE_LIMITS.nodes)) {
    if (isObject(node.extras) && GLTF_SCENE_KEY in node.extras) return readScene(node.extras[GLTF_SCENE_KEY]);
  }
  return null;
}

export type OpenedFile =
  | { kind: 'scene'; scene: BlenderSceneState }
  | { kind: 'model'; bytes: ArrayBuffer };

/**
 * Tells scenes and models apart by content, because file names can lie.
 * `asModel` skips the editable scene inside our own GLB files, to add it to the open scene as one part.
 */
export function readSceneFile(bytes: ArrayBuffer, asModel = false): OpenedFile {
  if (bytes.byteLength > FILE_LIMITS.modelBytes) fail('The file is larger than 20 MB.');
  if (bytes.byteLength < 2) fail('The file is empty.');
  const isGlb = bytes.byteLength >= 4 && new DataView(bytes).getUint32(0, true) === 0x46546c67;
  const source = isGlb ? glbJson(bytes) : new TextDecoder().decode(bytes);
  if (!isGlb && !/^\uFEFF?\s*\{/.test(source)) {
    fail('This file type cannot be opened. Choose a .kcscene.json, .glb or .gltf file.');
  }
  const json = object(parseJson(source.replace(/^\uFEFF/, '')), 'The file');
  if (!isGlb && json.asset === undefined) {
    if (bytes.byteLength > FILE_LIMITS.sceneBytes) fail('The scene file is larger than 8 MB.');
    return { kind: 'scene', scene: readScene(json) };
  }
  const scene = asModel ? null : embeddedScene(json);
  if (scene) return { kind: 'scene', scene };
  checkGltf(json);
  return { kind: 'model', bytes };
}
