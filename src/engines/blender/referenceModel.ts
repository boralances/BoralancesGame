import * as THREE from 'three';
import { FILE_LIMITS, SceneFileError } from './sceneFile';

/** Longest side of an opened model in metres, so a millimetre CAD part and a city both fit the grid. */
const FIT_SIZE = 3;

/** A loaded file before it becomes an editable part or a reference. */
export interface LoadedModel {
  root: THREE.Object3D;
  triangles: number;
  dispose: () => void;
}

export interface ReferenceModel {
  object: THREE.Group;
  triangles: number;
  width: number;
  dispose: () => void;
}

const materialsOf = (mesh: THREE.Mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    if (!('geometry' in node)) return;
    const mesh = node as THREE.Mesh;
    mesh.geometry.dispose();
    for (const material of materialsOf(mesh)) {
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        // GLTFLoader decodes images to ImageBitmaps, which hold memory until closed.
        const image = value.image as { close?: () => void } | null;
        image?.close?.();
        value.dispose();
      }
      material.dispose();
    }
  });
}

function trianglesIn(mesh: THREE.Mesh): number {
  const { index, attributes } = mesh.geometry;
  const instances = 'isInstancedMesh' in mesh ? (mesh as THREE.InstancedMesh).count : 1;
  return ((index?.count ?? attributes.position?.count ?? 0) / 3) * instances;
}

/** Loads a checked glTF as still geometry: no lights, cameras, animation or network requests. */
export async function loadModel(bytes: ArrayBuffer): Promise<LoadedModel> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(data|blob):/i.test(url)) return url;
    throw new SceneFileError('This model asks for other files. Export it as a single .glb and open that.');
  });
  let root: THREE.Object3D;
  try {
    const gltf = await new GLTFLoader(manager).parseAsync(bytes, '');
    root = gltf.scene ?? gltf.scenes[0];
  } catch (error) {
    if (error instanceof SceneFileError) throw error;
    throw new SceneFileError('This model could not be read. Export it again as an uncompressed .glb.');
  }
  if (!root) throw new SceneFileError('This file has no scene to show.');

  const extras: THREE.Object3D[] = [];
  let triangles = 0;
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    // Flags instead of instanceof: in Node the loader has its own copy of three.js.
    if ('isLight' in node || 'isCamera' in node) extras.push(node);
    if ('isMesh' in node) {
      triangles += trianglesIn(node as THREE.Mesh);
      node.castShadow = true;
      node.receiveShadow = true;
    }
    // Clicks pass through to the editable parts behind it.
    node.raycast = () => {};
  });
  extras.forEach((node) => node.removeFromParent());
  if (!triangles || triangles > FILE_LIMITS.triangles) {
    disposeTree(root);
    throw new SceneFileError(
      triangles > FILE_LIMITS.triangles
        ? 'This model is too detailed. Reduce it to under 1 million triangles.'
        : 'This file has no visible geometry.'
    );
  }
  return { root, triangles: Math.round(triangles), dispose: () => disposeTree(root) };
}

/** Shows a model that is too detailed to edit, fitted to the grid. */
export function toReference({ root, triangles, dispose }: LoadedModel): ReferenceModel {
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(longest) || longest <= 0) throw new SceneFileError('This file has no visible geometry.');
  const scale = FIT_SIZE / longest;
  const center = bounds.getCenter(new THREE.Vector3());
  const object = new THREE.Group();
  object.scale.setScalar(scale);
  object.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  object.add(root);
  return { object, triangles, width: size.x * scale, dispose };
}

/** Shows the model in the viewport's shading mode. Returns a function that puts its materials back. */
export function shadeReference(object: THREE.Object3D, shading: 'solid' | 'wireframe' | 'material'): () => void {
  if (shading === 'material') return () => {};
  const plain = new THREE.MeshStandardMaterial({
    color: shading === 'wireframe' ? '#64748b' : '#8a94a6',
    roughness: 0.7,
    wireframe: shading === 'wireframe',
    side: THREE.DoubleSide,
  });
  const originals = new Map<THREE.Mesh, THREE.Mesh['material']>();
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    originals.set(node, node.material);
    node.material = plain;
  });
  return () => {
    originals.forEach((material, mesh) => { mesh.material = material; });
    plain.dispose();
  };
}
