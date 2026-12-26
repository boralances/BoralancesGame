import type { AxisLock, BlenderMesh, BlenderSceneState, MeshPrimitiveType } from '@/engines/blender/types';
import type { BlenderChallenge } from './types';
import { inspectorXyz, partDetails, shapeName } from './partSpec';
import { fitsGuide, modelChecks } from './workshops';

/**
 * Pure helpers behind the lesson help panel. Each `next…Step` returns the single change that
 * unblocks the learner and leaves everything else in their work alone.
 */
export interface Goal {
  label: string;
  done: boolean;
}

export interface ModelStep {
  message: string;
  scene: BlenderSceneState;
}

/* ---------- Guided parts ---------- */

/** The guide part a mesh stands for: the one it was made for, or the nearest free one of its type. */
export function guidePartFor(scene: BlenderSceneState, mesh: BlenderMesh): BlenderMesh | undefined {
  const guide = scene.guide ?? [];
  const own = guide.find((p) => p.id === mesh.id);
  if (own) return own;
  const others = scene.meshes.filter((m) => m.id !== mesh.id);
  const free = guide.filter((p) => p.type === mesh.type && !others.some((m) => m.type === p.type && fitsGuide(p, m, guide)));
  const distance = (p: BlenderMesh) => Math.hypot(...p.position.map((v, i) => v - mesh.position[i]));
  return free.sort((a, b) => distance(a) - distance(b))[0];
}

function patchMesh(scene: BlenderSceneState, id: string, patch: Partial<BlenderMesh>, lastAction: string): BlenderSceneState {
  return {
    ...scene,
    lastAction,
    selectedMeshId: id,
    selectedIds: [id],
    meshes: scene.meshes.map((m) => (m.id === id ? { ...m, ...structuredClone(patch) } : m)),
  };
}

const placement = ({ position, scale, rotation }: BlenderMesh) => ({ position, scale, rotation });

/**
 * Put one part exactly on its outline: position, scale and rotation. Finish and modifiers stay as they are.
 * Uses the selected part when no id is given. Returns the same scene when there is nothing to align.
 */
export function alignPartToGuide(scene: BlenderSceneState, partId = scene.selectedMeshId ?? undefined): BlenderSceneState {
  const mesh = scene.meshes.find((m) => m.id === partId);
  const target = mesh && guidePartFor(scene, mesh);
  if (!mesh || !target) return scene;
  const same = (['position', 'scale', 'rotation'] as const).every((k) => target[k].every((v, i) => v === mesh[k][i]));
  return same ? scene : patchMesh(scene, mesh.id, placement(target), 'align-guide');
}

type CheckRow = 'finish' | 'modifiers' | 'faces';

/** Which requirements of one guide part a mesh meets. */
function partState(scene: BlenderSceneState, p: BlenderMesh, m: BlenderMesh) {
  const rows = modelChecks({ ...scene, meshes: [{ ...m, id: p.id }] }, [p]).map(([, ok]) => ok);
  return { visible: rows[0], placed: rows[1], finish: rows[2], modifiers: rows[3], faces: rows[4], done: rows.every(Boolean) };
}

const startsEmpty = (c: BlenderChallenge) => !c.initialScene?.meshes.length;

/** Pairs guide parts with meshes: by id in a prepared scene, by shape in a scene built from scratch. */
function pairParts(c: BlenderChallenge, scene: BlenderSceneState) {
  const parts = c.initialScene?.guide ?? [];
  const full = { ...scene, guide: parts };
  const left = new Set(scene.meshes);
  const pairs = new Map<string, BlenderMesh>();
  const take = (p: BlenderMesh, accept: (m: BlenderMesh) => boolean) => {
    if (pairs.has(p.id)) return;
    const m = [...left].find((x) => x.type === p.type && (startsEmpty(c) || x.id === p.id) && accept(x));
    if (!m) return;
    left.delete(m);
    pairs.set(p.id, m);
  };
  parts.forEach((p) => take(p, (m) => partState(full, p, m).done));
  parts.forEach((p) => take(p, (m) => fitsGuide(p, m, parts)));
  parts.forEach((p) => take(p, (m) => m.name === p.name));
  parts.forEach((p) => take(p, () => true));
  return { parts, full, pairs, extra: [...left] };
}

function nextGuidedStep(c: BlenderChallenge, scene: BlenderSceneState): ModelStep | null {
  const { parts, full, pairs, extra } = pairParts(c, scene);
  for (const p of parts) {
    const m = pairs.get(p.id);
    if (!m) {
      const id = scene.meshes.some((x) => x.id === p.id) ? `${p.id}-new` : p.id;
      const mesh: BlenderMesh = {
        id, name: p.name, type: p.type, position: [0, 0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#94a3b8', extrusions: [],
      };
      return {
        message: `Added a ${shapeName(p.type)} for ${p.name}. Next, line it up with its outline.`,
        scene: { ...scene, mode: 'object', lastAction: `add-${p.type}`, meshes: [...scene.meshes, mesh], selectedMeshId: id, selectedIds: [id] },
      };
    }
    const state = partState(full, p, m);
    if (state.done) continue;
    if (!state.visible) return { message: `Showed ${m.name} again.`, scene: patchMesh(scene, m.id, { hidden: false }, 'unhide') };
    if (!state.placed)
      return {
        message: `Moved ${p.name} to XYZ ${inspectorXyz(p.position).join(', ')} at scale ${inspectorXyz(p.scale).join(', ')}.`,
        scene: patchMesh(scene, m.id, placement(p), 'align-guide'),
      };
    if (!state.finish) {
      const { color, finish, roughness, metalness } = p;
      return {
        message: `Applied ${finish ?? color} to ${p.name}.`,
        scene: patchMesh(scene, m.id, finish ? { color, finish, roughness, metalness } : { color }, 'material-finish'),
      };
    }
    if (!state.modifiers) {
      const { mirrorX = false, mirrorY = false, mirrorZ = false, bevel = false, subdivide = false, arrayCount = 1, arrayOffset } = p;
      const names = partDetails({ ...p, finish: undefined, insets: [], extrusions: [] });
      return {
        message: `${p.name} modifiers: ${names.join(', ') || 'all off'}.`,
        scene: patchMesh(
          scene, m.id, { mirrorX, mirrorY, mirrorZ, bevel, subdivide, arrayCount, ...(arrayOffset ? { arrayOffset } : {}) }, 'modifier'
        ),
      };
    }
    const faces = [p.insets?.length ? 'inset 0.2' : '', p.extrusions.length ? 'extruded 0.3' : ''].filter(Boolean);
    return {
      message: faces.length ? `Top face of ${p.name}: ${faces.join(', then ')}.` : `Removed the extra face edits from ${p.name}.`,
      scene: patchMesh(scene, m.id, { insets: p.insets ?? [], extrusions: p.extrusions }, 'face-edit'),
    };
  }
  if (!extra.length) return null;
  const meshes = scene.meshes.filter((m) => m !== extra[0]);
  return {
    message: `Deleted ${extra[0].name}. The brief does not use it.`,
    scene: { ...scene, meshes, selectedMeshId: meshes.at(-1)?.id ?? null, selectedIds: [], lastAction: 'delete' },
  };
}

function guidedGoals(c: BlenderChallenge, scene: BlenderSceneState): Goal[] {
  const start = c.initialScene!;
  const now = pairParts(c, scene);
  const before = pairParts(c, start);
  const stateOf = (side: typeof now, p: BlenderMesh) => {
    const m = side.pairs.get(p.id);
    return m ? partState(side.full, p, m) : undefined;
  };
  const open = now.parts.filter((p) => !stateOf(before, p)?.done);
  const extras = now.extra.length ? [{ label: `Remove ${now.extra.length} extra shape${now.extra.length > 1 ? 's' : ''}`, done: false }] : [];
  // A few open parts get a line per requirement. A whole model gets a line per part.
  if (open.length > 2) return [...open.map((p) => ({ label: p.name, done: !!stateOf(now, p)?.done })), ...extras];
  const required: [CheckRow, (p: BlenderMesh) => string][] = [
    ['finish', (p) => p.finish ?? `Color ${p.color}`],
    ['modifiers', (p) => partDetails({ ...p, finish: undefined, insets: [], extrusions: [] }).join(', ') || 'No modifiers'],
    ['faces', (p) => partDetails({ ...p, finish: undefined, bevel: false, subdivide: false, mirrorX: false, mirrorY: false, mirrorZ: false, arrayCount: 1 }).join(', ') || 'No face edits'],
  ];
  return [
    ...open.flatMap((p) => {
      const was = stateOf(before, p);
      const is = stateOf(now, p);
      const m = now.pairs.get(p.id);
      const t = m && { ...m, scale: p.scale, rotation: p.rotation };
      return [
        ...(was ? [] : [{ label: `Add ${p.name}`, done: !!m }]),
        ...(was?.placed ? [] : [
          { label: `${p.name} in position`, done: !!t && fitsGuide(p, t, now.parts) },
          { label: `${p.name} at the right size`, done: !!m && fitsGuide(p, { ...m, position: p.position }, now.parts) },
        ]),
        ...required.filter(([key]) => !was?.[key]).map(([key, label]) => ({ label: `${p.name}: ${label(p)}`, done: !!is?.[key] })),
      ];
    }),
    ...extras,
  ];
}

/* ---------- Shortcut drills ---------- */

const SHAPES: MeshPrimitiveType[] = ['sphere', 'cylinder', 'torus', 'cone', 'cube', 'plane', 'icosphere', 'capsule'];
/** Axis position in stored coordinates: Blender's Y and Z trade places in Three.js space. */
const AXES: [NonNullable<AxisLock>, number][] = [['x', 0], ['y', 2], ['z', 1]];
const nudge = (v: [number, number, number], i: number, change: (n: number) => number) =>
  v.map((n, k) => (k === i ? change(n) : n)) as [number, number, number];

/** Every single action a drill can ask for, as the state it would leave behind. */
function* drillMoves(scene: BlenderSceneState): Generator<ModelStep> {
  const mesh = scene.meshes.find((m) => m.id === scene.selectedMeshId) ?? scene.meshes[0];
  for (const type of SHAPES) {
    const id = `${type}-${scene.meshes.length + 1}`;
    const added: BlenderMesh = {
      id, name: shapeName(type), type, position: [1.4, 0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#38bdf8', extrusions: [],
    };
    yield {
      message: `Added a ${shapeName(type)} (Shift + A).`,
      scene: { ...scene, mode: 'object', meshes: [...scene.meshes, added], selectedMeshId: id, selectedIds: [id], lastAction: `add-${type}` },
    };
  }
  for (const shading of ['wireframe', 'material', 'solid'] as const)
    yield { message: `Switched shading to ${shading} (Z).`, scene: { ...scene, shading, lastAction: `shading-${shading}` } };
  for (const [cameraPreset, key] of [['front', 1], ['right', 3], ['top', 7]] as const)
    yield { message: `Snapped to the ${cameraPreset} view (${key}).`, scene: { ...scene, cameraPreset, lastAction: `view-${cameraPreset}` } };
  if (!mesh) return;
  if (scene.mode === 'edit')
    yield {
      message: 'Extruded the highlighted face by 0.3 (E).',
      scene: patchMesh(
        scene, mesh.id,
        { extrusions: [...mesh.extrusions, { id: `help-${mesh.extrusions.length}`, normal: scene.selectedFaceNormal, depth: 0.3 }] },
        'extrude'
      ),
    };
  else
    for (const [axis, i] of AXES) {
      const lock = axis.toUpperCase();
      yield { message: `Moved ${mesh.name} 0.5 along ${lock} (G, ${lock}).`, scene: patchMesh(scene, mesh.id, { position: nudge(mesh.position, i, (n) => n + 0.5) }, `transform-grab-${axis}`) };
      yield { message: `Scaled ${mesh.name} by 1.5 along ${lock} (S, ${lock}).`, scene: patchMesh(scene, mesh.id, { scale: nudge(mesh.scale, i, (n) => n * 1.5) }, `transform-scale-${axis}`) };
      yield { message: `Rotated ${mesh.name} 30 degrees around ${lock} (R, ${lock}).`, scene: patchMesh(scene, mesh.id, { rotation: nudge(mesh.rotation, i, (n) => n + Math.PI / 6) }, `transform-rotate-${axis}`) };
    }
  const copy = { ...structuredClone(mesh), id: `${mesh.id}-copy${scene.meshes.length}`, name: `${mesh.name} copy`, position: nudge(mesh.position, 0, (n) => n + 1.4) };
  yield { message: `Duplicated ${mesh.name} (Shift + D).`, scene: { ...scene, meshes: [...scene.meshes, copy], selectedMeshId: copy.id, selectedIds: [copy.id], lastAction: 'duplicate' } };
  const rest = scene.meshes.filter((m) => m !== mesh);
  yield { message: `Deleted ${mesh.name} (X).`, scene: { ...scene, meshes: rest, selectedMeshId: rest[0]?.id ?? null, selectedIds: [], lastAction: 'delete' } };
}

function switchMode(scene: BlenderSceneState): ModelStep {
  const mode = scene.mode === 'edit' ? 'object' : 'edit';
  const selectedMeshId = scene.selectedMeshId ?? scene.meshes[0]?.id ?? null;
  return { message: `Switched to ${mode === 'edit' ? 'Edit' : 'Object'} mode (Tab).`, scene: { ...scene, mode, selectedMeshId, lastAction: `mode-${mode}` } };
}

function nextDrillStep(c: BlenderChallenge, scene: BlenderSceneState): ModelStep | null {
  const solves = (from: BlenderSceneState) => [...drillMoves(from)].find((s) => c.validate(s.scene));
  const direct = solves(scene);
  if (direct) return direct;
  const other = switchMode(scene);
  if (c.validate(other.scene) || solves(other.scene)) return other;
  if (!c.initialScene) return null;
  return { message: 'Put the starting shapes back, because this step needs them.', scene: { ...c.initialScene, lastAction: 'reset' } };
}

/* ---------- Entry points ---------- */

export function nextModelStep(c: BlenderChallenge, scene: BlenderSceneState): ModelStep | null {
  if (c.validate(scene)) return null;
  return c.initialScene?.guide?.length ? nextGuidedStep(c, scene) : nextDrillStep(c, scene);
}

export function modelGoals(c: BlenderChallenge, scene: BlenderSceneState): Goal[] {
  if (c.initialScene?.guide?.length) return guidedGoals(c, scene);
  const first = c.initialScene && nextDrillStep(c, c.initialScene);
  const done = c.validate(scene);
  const needsEdit = first?.scene.lastAction === 'mode-edit' && !c.validate(first.scene);
  return [...(needsEdit ? [{ label: 'Enter Edit mode', done: done || scene.mode === 'edit' }] : []), { label: c.title, done }];
}

/** The control that starts the learner's next move, by its data-guide value. Empty when keys are the only way. */
export function modelTarget(step: ModelStep | null): string {
  const action = step?.scene.lastAction ?? '';
  if (action.startsWith('add-')) return 'add';
  if (action.startsWith('mode-')) return 'mode';
  return action.match(/^transform-(grab|scale|rotate)/)?.[1] ?? (action === 'extrude' ? 'extrude' : '');
}
