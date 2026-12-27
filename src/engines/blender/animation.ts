import { Euler, MathUtils, Object3D, Quaternion } from 'three';
import { selection } from './groups';
import type { BlenderMesh, BlenderSceneState, MeshKeyframe, Vec3 } from './types';

export const FRAME_COUNT = 60;
export const FPS = 24;

export type Pose = Pick<BlenderMesh, 'position' | 'rotation' | 'scale'>;

const FIELDS = ['position', 'rotation', 'scale'] as const;

export const clampFrame = (frame: number) =>
  Number.isFinite(frame) ? Math.min(FRAME_COUNT, Math.max(1, Math.round(frame))) : 1;

export const frameOf = (scene: BlenderSceneState) => clampFrame(scene.frame ?? 1);

export const isAnimated = (mesh: BlenderMesh) => Boolean(mesh.keyframes?.length);

const samePose = (a: Pose, b: Pose) =>
  FIELDS.every((field) => a[field].every((value, axis) => Math.abs(value - b[field][axis]) < 1e-6));

/** The pose between the two nearest keys. Before the first key and after the last one it holds still. */
export function poseAt(keyframes: readonly MeshKeyframe[], frame: number): Pose {
  const after = keyframes.findIndex((key) => key.frame >= frame);
  const next = after < 0 ? keyframes[keyframes.length - 1] : keyframes[after];
  // Exact keys keep their own angles, so a typed 270 degrees does not come back as -90.
  if (after <= 0 || next.frame === frame) {
    return { position: next.position, rotation: next.rotation, scale: next.scale };
  }
  const from = keyframes[after - 1];
  const t = (frame - from.frame) / (next.frame - from.frame);
  const mix = (a: Vec3, b: Vec3): Vec3 => [
    MathUtils.lerp(a[0], b[0], t),
    MathUtils.lerp(a[1], b[1], t),
    MathUtils.lerp(a[2], b[2], t),
  ];
  let rotation = from.rotation;
  if (from.rotation.some((angle, axis) => angle !== next.rotation[axis])) {
    // Quaternion.slerp takes the shorter way round.
    const turn = new Quaternion()
      .setFromEuler(new Euler(...from.rotation))
      .slerp(new Quaternion().setFromEuler(new Euler(...next.rotation)), t);
    const { x, y, z } = new Euler().setFromQuaternion(turn);
    rotation = [x, y, z];
  }
  return { position: mix(from.position, next.position), rotation, scale: mix(from.scale, next.scale) };
}

/** Moves the playhead. Keyed objects take their animated pose, so a change without a key is dropped. */
export function sceneAtFrame(scene: BlenderSceneState, frame: number): BlenderSceneState {
  const at = clampFrame(frame);
  return {
    ...scene,
    frame: at,
    meshes: scene.meshes.map((mesh) => {
      if (!mesh.keyframes?.length) return mesh;
      const pose = poseAt(mesh.keyframes, at);
      return samePose(mesh, pose) ? mesh : { ...mesh, ...pose };
    }),
  };
}

/** True when a keyed object was moved but the new pose has no key yet. */
export const hasUnkeyedChange = (mesh: BlenderMesh, frame: number) =>
  Boolean(mesh.keyframes?.length) && !samePose(mesh, poseAt(mesh.keyframes!, frame));

const editSelected = (
  scene: BlenderSceneState,
  lastAction: string,
  edit: (mesh: BlenderMesh) => BlenderMesh
): BlenderSceneState => {
  const ids = selection(scene);
  const meshes = scene.meshes.map((mesh) => (ids.includes(mesh.id) ? edit(mesh) : mesh));
  return meshes.some((mesh, i) => mesh !== scene.meshes[i]) ? { ...scene, meshes, lastAction } : scene;
};

/** Stores the current pose of every selected object at the current frame, replacing a key that is there. */
export function insertKeyframe(scene: BlenderSceneState): BlenderSceneState {
  const frame = frameOf(scene);
  return editSelected(scene, 'keyframe-insert', (mesh) => {
    const { position, rotation, scale } = mesh;
    const key: MeshKeyframe = { frame, position: [...position], rotation: [...rotation], scale: [...scale] };
    const others = (mesh.keyframes ?? []).filter((k) => k.frame !== frame);
    return { ...mesh, keyframes: [...others, key].sort((a, b) => a.frame - b.frame) };
  });
}

/** Removes the key of every selected object at the current frame. The objects stay where they are. */
export function deleteKeyframe(scene: BlenderSceneState): BlenderSceneState {
  const frame = frameOf(scene);
  return editSelected(scene, 'keyframe-delete', (mesh) => {
    if (!mesh.keyframes?.some((key) => key.frame === frame)) return mesh;
    const { keyframes, ...rest } = mesh;
    const left = keyframes!.filter((key) => key.frame !== frame);
    return left.length ? { ...rest, keyframes: left } : rest;
  });
}

/** A moved copy keeps its animation, and the whole path moves with it. Otherwise it would jump back onto the original. */
export function carryPath(mesh: BlenderMesh, frame: number): BlenderMesh {
  if (!mesh.keyframes?.length) return mesh;
  const start = poseAt(mesh.keyframes, frame).position;
  const shift = mesh.position.map((value, axis) => value - start[axis]);
  if (shift.every((value) => value === 0)) return mesh;
  return {
    ...mesh,
    keyframes: mesh.keyframes.map((key) => ({
      ...key,
      position: key.position.map((value, axis) => value + shift[axis]) as Vec3,
    })),
  };
}

/** The nearest frame with a key in the given direction, or null. */
export function neighbourKey(meshes: readonly BlenderMesh[], frame: number, direction: 1 | -1): number | null {
  const frames = meshes
    .flatMap((mesh) => mesh.keyframes ?? [])
    .map((key) => key.frame)
    .filter((f) => (f - frame) * direction > 0);
  if (!frames.length) return null;
  return direction > 0 ? Math.min(...frames) : Math.max(...frames);
}

/** Advances a playhead in [1, FRAME_COUNT + 1) and loops, so the last frame lasts as long as the others. */
export const advancePlayhead = (frame: number, seconds: number) =>
  1 + ((frame - 1 + seconds * FPS) % FRAME_COUNT);

/** Which of an object's drawn bodies a group holds: the object, the nth array copy or a mirror image. */
export type Body = 'object' | 'mirrorX' | 'mirrored' | number;

/** Same rules as the JSX in MeshNode, for frames that bypass React. */
export function placeBody(group: Object3D, body: Body, pose: Pose, arrayOffset: Vec3) {
  const [x, y, z] = pose.position;
  const [rx, ry, rz] = pose.rotation;
  const [sx, sy, sz] = pose.scale;
  if (body === 'mirrorX') {
    group.position.set(-x, y, z);
    group.rotation.set(rx, -ry, -rz);
    group.scale.set(-sx, sy, sz);
    return;
  }
  // The parent of a Y or Z mirror image does the flipping.
  const target = body === 'mirrored' ? group.children[0] : group;
  const step = typeof body === 'number' ? body : 0;
  target.position.set(x + arrayOffset[0] * step, y + arrayOffset[1] * step, z + arrayOffset[2] * step);
  target.rotation.set(rx, ry, rz);
  target.scale.set(sx, sy, sz);
}
