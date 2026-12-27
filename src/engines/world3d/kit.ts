import { useEffect, useMemo, type DependencyList } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TileKind, World3DLevel } from '@/data/world3dLevels';

type Triple = [number, number, number];

export interface Part {
  shape: THREE.BufferGeometry;
  color: string;
  at?: Triple;
  turn?: Triple;
  size?: Triple;
  /** Hard-edged facets instead of the shape's own smooth normals. */
  faceted?: boolean;
}

/** Bakes coloured parts into one geometry, so a whole prop costs one draw call. */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const color = new THREE.Color();
  const baked = parts.map(({ shape, color: name, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], faceted }) => {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    geometry.deleteAttribute('uv');
    rotation.setFromEuler(new THREE.Euler(...turn));
    geometry.applyMatrix4(matrix.compose(new THREE.Vector3(...at), rotation, new THREE.Vector3(...size)));
    if (faceted) geometry.computeVertexNormals();
    color.set(name);
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    shape.dispose();
    return geometry;
  });
  const merged = mergeGeometries(baked);
  baked.forEach((geometry) => geometry.dispose());
  return merged;
}

/** A geometry, material or texture that is freed when it is replaced or unmounted. */
export function useDisposable<T extends { dispose(): void }>(create: () => T, deps: DependencyList): T {
  // The caller owns the dependency list, exactly as with useMemo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resource = useMemo(create, deps);
  useEffect(() => () => resource.dispose(), [resource]);
  return resource;
}

/** One matrix per item, written once per change rather than per frame. */
export function placeInstances(
  mesh: THREE.InstancedMesh | null,
  items: ReadonlyArray<{ x: number; y: number; z: number; yaw?: number; scale?: number | Triple }>
): void {
  if (!mesh) return;
  const dummy = new THREE.Object3D();
  items.forEach(({ x, y, z, yaw = 0, scale = 1 }, i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    if (typeof scale === 'number') dummy.scale.setScalar(scale);
    else dummy.scale.set(...scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export interface Cell {
  x: number;
  z: number;
}

export function cellsOf(level: World3DLevel, kind: TileKind): Cell[] {
  return level.tiles.flatMap((row, z) => row.flatMap((tile, x) => (tile === kind ? [{ x, z }] : [])));
}

/** Shader clock speed when the player asked for less movement. */
export const CALM_RATE = 0.12;

/** Eases `ref` toward `target`; jumps there when movement is reduced. */
export function ease(value: { current: number }, target: number, delta: number, speed: number, calm: boolean): number {
  value.current = calm || Math.abs(target - value.current) < 0.001
    ? target
    : THREE.MathUtils.damp(value.current, target, speed, delta);
  return value.current;
}

/** Four corner brackets lying on the ground, joined by nothing, so the tile inside stays readable. */
export function bracketShape(half: number, reach: number, width: number): THREE.BufferGeometry {
  return mergeParts([0, 1, 2, 3].flatMap((i): Part[] => {
    const sx = i % 2 ? 1 : -1, sz = i > 1 ? 1 : -1;
    const bar = (x: number, z: number, w: number, d: number): Part => ({ shape: new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), color: '#ffffff', at: [x, 0, z] });
    return [
      bar(sx * (half - reach / 2), sz * (half - width / 2), reach, width),
      bar(sx * (half - width / 2), sz * (half - width - (reach - width) / 2), width, reach - width),
    ];
  }));
}
