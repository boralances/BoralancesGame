import * as THREE from 'three';
import type { World3DLevel } from '@/data/world3dLevels';

export const LAVA_WORLDS = [6, 10, 18];
export const MEADOW_WORLDS = [1, 7, 13];
export const TECH_WORLDS = [5, 10, 12, 16, 20];
/** Worlds that look right against a dark sky even in daylight. */
export const DUSK_WORLDS = [5, 8, 10, 11, 12, 16, 17, 19, 20];

const scratch = new THREE.Color();
const other = new THREE.Color();

/** Multiplies a colour's brightness. */
export const tint = (color: string, factor: number): string =>
  '#' + scratch.set(color).multiplyScalar(factor).getHexString();

export const blend = (from: string, to: string, amount: number): string =>
  '#' + scratch.set(from).lerp(other.set(to), amount).getHexString();

/** The colour of the walkable ground. */
export const turfOf = (level: World3DLevel): string => (level.worldNumber === 1 ? '#6cc95a' : level.world.tileColor);

/** Gems that would melt into their own world's ground get a contrasting cut instead of the accent colour. */
const GEM_COLORS: Record<number, string> = {
  1: '#1090ff', 2: '#ff86b0', 3: '#36e0e6', 4: '#ff8ad0', 6: '#7ff0ff', 7: '#7c6cff', 11: '#ffe066',
  12: '#ffd84d', 13: '#ffcf3d', 14: '#26d9ef', 15: '#ffd84d', 16: '#ffd84d', 18: '#5fe8ff', 19: '#7df9ff',
};

export const gemColor = (level: World3DLevel): string => GEM_COLORS[level.worldNumber] ?? level.world.accentColor;

/** A repeatable 0..1 value for a lattice point. */
export function noise(x: number, z: number, salt: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
