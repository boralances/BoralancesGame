import type { Vec3 } from './pieWorld';

/** Things to aim for in Play in 3D, in Unreal units. The last two need a jump. They never affect a test. */
export const CRYSTALS: Vec3[] = [
  [300, 0, 95],
  [600, 0, 95],
  [0, 300, 95],
  [0, -300, 95],
  [0, 0, 260],
  [450, 150, 250],
];
export const TARGETS: Vec3[] = [
  [300, 0, 0],
  [600, 0, 0],
  [0, 300, 0],
  [0, -300, 0],
];

const HEIGHT = 180;
const REACH = 55;

/** Marks every crystal touched by the actor's body, and returns whether there was a new one. */
export function reachCrystals([x, y, z]: Vec3, taken: Set<number>): boolean {
  const before = taken.size;
  CRYSTALS.forEach(([cx, cy, cz], i) => {
    if (Math.hypot(cx - x, cy - y) < REACH && cz > z - 20 && cz < z + HEIGHT + 20) taken.add(i);
  });
  return taken.size > before;
}

export const onTarget = ([x, y, z]: Vec3, [tx, ty]: Vec3): boolean => z < 5 && Math.hypot(tx - x, ty - y) < REACH;
