import * as THREE from 'three';
import { encodeGeometry, IMPORT_LIMITS } from './importedGeometry';
import { SceneFileError } from './sceneFile';
import type { BlenderMesh, ImportedGeometry, Vec3 } from './types';

/** Half of the longest side in metres: an imported model is 2 m, next to the 1 m default cube. */
const HALF_SIZE = 1;
const NEUTRAL = '#cbd5e1';

export interface ImportedModel {
  geometry: ImportedGeometry;
  size: Vec3;
  color: string;
  roughness: number;
  metalness: number;
  /** False when the file had no normals: glTF then asks for flat faces. */
  smooth: boolean;
  /** Textures cannot be kept, so the player is told. */
  textured: boolean;
}

interface Surface {
  color: THREE.Color;
  roughness: number;
  metalness: number;
  textured: boolean;
}

function surfaceOf(material: THREE.Material | undefined): Surface {
  const m = (material ?? {}) as Partial<THREE.MeshStandardMaterial>;
  const textured = Boolean(m.map);
  const color = m.color?.clone() ?? new THREE.Color(1, 1, 1);
  // A texture usually sits on plain white, which says nothing about the real colour.
  if (textured && color.getHex() === 0xffffff) color.set(NEUTRAL);
  // With a map, the plain value is only a multiplier and often 1, which would look like dark chrome.
  return {
    color,
    textured,
    roughness: m.roughnessMap ? 0.6 : (m.roughness ?? 0.6),
    metalness: m.metalnessMap ? 0.2 : (m.metalness ?? 0),
  };
}

/** Collects welded vertices. Exporters split them at texture seams, which no longer matter here. */
class Welder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  private seen = new Map<string, number>();
  constructor(private step: number) {}

  add(p: THREE.Vector3, n: THREE.Vector3, rgb: readonly number[]): number {
    const key = [
      Math.round(p.x / this.step), Math.round(p.y / this.step), Math.round(p.z / this.step),
      Math.round(n.x * 100), Math.round(n.y * 100), Math.round(n.z * 100), ...rgb,
    ].join();
    const known = this.seen.get(key);
    if (known !== undefined) return known;
    const index = this.seen.size;
    this.seen.set(key, index);
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(...rgb);
    return index;
  }
}

// The is... flags also work when the loader brings its own copy of three.js, as it does in Node.
const isMesh = (node: THREE.Object3D): node is THREE.Mesh => 'isMesh' in node;
const isInstanced = (node: THREE.Object3D): node is THREE.InstancedMesh => 'isInstancedMesh' in node;
const isSkinned = (node: THREE.Object3D): node is THREE.SkinnedMesh => 'isSkinnedMesh' in node;

/** Every drawn mesh with the matrices of its instances. */
function drawnMeshes(root: THREE.Object3D) {
  const found: Array<{ mesh: THREE.Mesh; matrices: THREE.Matrix4[] }> = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((node) => {
    if (!isMesh(node) || !node.geometry.getAttribute('position')) return;
    const matrices: THREE.Matrix4[] = [];
    if (isInstanced(node)) {
      for (let i = 0; i < node.count; i++) {
        const matrix = new THREE.Matrix4();
        node.getMatrixAt(i, matrix);
        matrices.push(matrix.premultiply(node.matrixWorld));
      }
    } else {
      matrices.push(node.matrixWorld);
    }
    found.push({ mesh: node, matrices });
  });
  return found;
}

const triangleCount = ({ geometry }: THREE.Mesh) =>
  Math.floor((geometry.index?.count ?? geometry.getAttribute('position').count) / 3);

/**
 * Turns a loaded model into one editable part: node transforms, rest pose, instances and mirrored
 * nodes are baked in, and the result is centred with its longest side at 2 m.
 * Returns null when it is too detailed to edit.
 */
export function bakeModel(root: THREE.Object3D): ImportedModel | null {
  const drawn = drawnMeshes(root);
  const total = drawn.reduce((sum, { mesh, matrices }) => sum + triangleCount(mesh) * matrices.length, 0);
  if (!total) throw new SceneFileError('This file has no visible geometry.');
  if (total > IMPORT_LIMITS.triangles) return null;

  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const { mesh, matrices } of drawn) {
    for (let i = mesh.geometry.getAttribute('position').count - 1; i >= 0; i--) {
      mesh.getVertexPosition(i, point);
      for (const matrix of matrices) bounds.expandByPoint(point.clone().applyMatrix4(matrix));
    }
  }
  const extent = bounds.getSize(new THREE.Vector3());
  const longest = Math.max(extent.x, extent.y, extent.z);
  if (!Number.isFinite(longest)) throw new SceneFileError('The model has damaged vertex positions.');
  if (longest <= 0) throw new SceneFileError('This file has no visible geometry.');

  const center = bounds.getCenter(new THREE.Vector3());
  const scale = (2 * HALF_SIZE) / longest;
  const welder = new Welder(1 / 32_767);
  const weights = new Map<Surface, number>();
  let smooth = true;

  for (const { mesh, matrices } of drawn) {
    const { geometry } = mesh;
    const surface = surfaceOf(Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
    weights.set(surface, (weights.get(surface) ?? 0) + triangleCount(mesh) * matrices.length);
    const tint = geometry.getAttribute('color');
    if (!geometry.getAttribute('normal')) {
      geometry.computeVertexNormals();
      smooth = false;
    }
    const normals = geometry.getAttribute('normal');
    const color = new THREE.Color();
    for (const matrix of matrices) {
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
      // A mirrored node turns its triangles inside out.
      const order = matrix.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
      const welded = new Map<number, number>();
      const vertex = (i: number) => {
        const known = welded.get(i);
        if (known !== undefined) return known;
        const p = mesh.getVertexPosition(i, new THREE.Vector3());
        const n = new THREE.Vector3().fromBufferAttribute(normals, i);
        if (isSkinned(mesh)) {
          // Skinning is linear, so the posed normal is the difference of two posed points.
          const base = new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('position'), i);
          const from = mesh.applyBoneTransform(i, base.clone());
          n.copy(mesh.applyBoneTransform(i, base.add(n))).sub(from);
        }
        n.applyNormalMatrix(normalMatrix);
        if (!Number.isFinite(n.lengthSq()) || !n.lengthSq()) n.set(0, 1, 0);
        p.applyMatrix4(matrix).sub(center).multiplyScalar(scale);
        color.copy(surface.color);
        if (tint) color.multiply(new THREE.Color().fromBufferAttribute(tint, i));
        const hex = color.getHex();
        const index = welder.add(p, n, [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]);
        welded.set(i, index);
        return index;
      };
      for (let t = 0; t < triangleCount(mesh); t++) {
        const [a, b, c] = order.map((corner) => {
          const at = t * 3 + corner;
          return vertex(geometry.index ? geometry.index.getX(at) : at);
        });
        if (a !== b && b !== c && a !== c) welder.indices.push(a, b, c);
      }
    }
  }
  if (!welder.indices.length) throw new SceneFileError('This file has no visible geometry.');
  if (welder.positions.length / 3 > IMPORT_LIMITS.vertices) return null;

  const { positions, normals, colors, indices } = welder;
  const colored = colors.some((value, i) => value !== colors[i % 3]);
  const [main] = [...weights].sort((a, b) => b[1] - a[1])[0];
  const round = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
  const hex = colors.slice(0, 3).map((value) => value.toString(16).padStart(2, '0')).join('');
  return {
    geometry: encodeGeometry({ positions, normals, indices, colors: colored ? colors : null }),
    size: [extent.x * scale, extent.y * scale, extent.z * scale],
    // The own colours are multiplied by this one, so white shows them unchanged.
    color: colored ? '#ffffff' : `#${hex}`,
    roughness: round(main.roughness),
    metalness: round(main.metalness),
    smooth,
    textured: [...weights.keys()].some((surface) => surface.textured),
  };
}

/** Makes the part: resting on the grid, next to what is already there. */
export function importedPart(model: ImportedModel, name: string, id: string, edge: number | null): BlenderMesh {
  const [width, height] = model.size;
  const tidy = (value: number) => Math.round(value * 1000) / 1000;
  return {
    id,
    name,
    type: 'imported',
    geometry: model.geometry,
    position: [edge === null ? 0 : tidy(edge + 0.5 + width / 2), tidy(height / 2), 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    color: model.color,
    roughness: model.roughness,
    metalness: model.metalness,
    shadeSmooth: model.smooth,
    extrusions: [],
  };
}
