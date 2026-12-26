import type { AxisLock, BlenderMesh } from './types';

type Vec3 = [number, number, number];

/** Metres and scale units, about what the lesson checks forgive. */
export const GUIDE_POSITION_RANGE = 0.12;
export const GUIDE_SCALE_RANGE = 0.08;

/** Index in a stored vector for each Blender axis: Y and Z trade places in Three.js space. */
const AXIS_INDEX = { x: 0, y: 2, z: 1 } as const;
const AXIS_NAME = ['X', 'Z', 'Y'];

export interface GuideSnap {
  value: Vec3;
  /** Set when at least one axis was pulled onto the guide. */
  cue: { guideId: string; label: string } | null;
}

export function axesOf(axisLock: AxisLock, free: number[]): number[] {
  return axisLock ? [AXIS_INDEX[axisLock]] : free;
}

const labelFor = (axes: number[]) => [0, 2, 1].filter((i) => axes.includes(i)).map((i) => AXIS_NAME[i]).join(' ');

/** Each moving axis snaps on its own, so a drag in one view can line up two axes. */
export function snapPosition(position: Vec3, target: BlenderMesh, axes: number[], range = GUIDE_POSITION_RANGE): GuideSnap {
  const value: Vec3 = [...position];
  const hit = axes.filter((i) => Math.abs(position[i] - target.position[i]) <= range);
  hit.forEach((i) => { value[i] = target.position[i]; });
  return { value, cue: hit.length ? { guideId: target.id, label: labelFor(hit) } : null };
}

/** Uniform scaling snaps only when every axis fits, otherwise the pull would change proportions. */
export function snapScale(
  scale: Vec3,
  target: BlenderMesh,
  axes: number[],
  uniform: boolean,
  range = GUIDE_SCALE_RANGE
): GuideSnap {
  const near = axes.filter((i) => Math.abs(scale[i] - target.scale[i]) <= range);
  const hit = uniform && near.length < axes.length ? [] : near;
  const value: Vec3 = [...scale];
  hit.forEach((i) => { value[i] = target.scale[i]; });
  return { value, cue: hit.length ? { guideId: target.id, label: labelFor(hit) } : null };
}
