export type MeshPrimitiveType =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'torus'
  | 'cone'
  | 'plane'
  | 'icosphere'
  | 'capsule'
  /** Opened from a .glb or .gltf file. Its shape is in `geometry`. */
  | 'imported';
export type ShadingMode = 'solid' | 'wireframe' | 'material';
export type BlenderMode = 'object' | 'edit';
export type CameraPreset = 'perspective' | 'front' | 'right' | 'top';
export type AxisLock = 'x' | 'y' | 'z' | null;
export type FaceNormalTuple = [number, number, number];

export interface ExtrusionPart {
  id: string;
  normal: FaceNormalTuple;
  depth: number;
}

export interface InsetPart {
  id: string;
  normal: FaceNormalTuple;
  amount: number;
}

export type Vec3 = [number, number, number];

/** Location, rotation and scale of one object at one frame. */
export interface MeshKeyframe {
  /** Whole frame from 1 to 60. */
  frame: number;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

/** Packed triangles, see importedGeometry.ts. Never changed after import, so copies share the string. */
export interface ImportedGeometry {
  vertices: number;
  triangles: number;
  /** Has a colour per vertex, because the model used several materials. */
  colored: boolean;
  data: string;
}

export interface BlenderMesh {
  id: string;
  name: string;
  type: MeshPrimitiveType;
  /** Stored in Three.js world space: [Blender X, Blender Z (up), Blender Y] */
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  extrusions: ExtrusionPart[];
  insets?: InsetPart[];
  roughness?: number;
  metalness?: number;
  shadeSmooth?: boolean;
  wireOverlay?: boolean;
  hidden?: boolean;
  finish?:string; mirrorY?:boolean; mirrorZ?:boolean; bevel?:boolean; subdivide?:boolean;
  mirrorX?: boolean;
  arrayCount?: number;
  arrayOffset?: [number, number, number];
  /** Sorted by frame, at most one per frame. Left out when the object is not animated. */
  keyframes?: MeshKeyframe[];
  geometry?: ImportedGeometry;
}

export interface ModalTransformState {
  kind: 'grab' | 'rotate' | 'scale' | 'extrude' | 'inset';
  axisLock: AxisLock;
  startPointer: { x: number; y: number };
  snapshot: BlenderMesh;
  deltaLabel: string;
  extrudeDepth?: number;
  insetAmount?: number;
  numericInput?: string;
}

/** An opened model from another program. It can be looked at, not edited, and lesson checks never see it. */
export interface SceneReference {
  id: string;
  name: string;
  triangles: number;
  hidden?: boolean;
}

export interface BlenderSceneState {
  selectedIds?:string[]; guide?:BlenderMesh[]; meshes: BlenderMesh[];
  selectedMeshId: string | null;
  shading: ShadingMode;
  mode: BlenderMode;
  selectedFaceNormal: FaceNormalTuple;
  cameraPreset: CameraPreset;
  lastAction: string | null;
  xray?: boolean;
  reference?: SceneReference;
  /** Playhead position. The transforms of keyed objects always belong to this frame. Default 1. */
  frame?: number;
}

export function createDefaultBlenderScene(): BlenderSceneState {
  return {
    meshes: [
      {
        id: 'cube-default',
        name: 'Cube',
        type: 'cube',
        position: [0, 0.5, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#94a3b8',
        extrusions: [],
      },
    ],
    selectedMeshId: 'cube-default',
    shading: 'solid',
    mode: 'object',
    selectedFaceNormal: [0, 1, 0],
    cameraPreset: 'perspective',
    lastAction: null,
  };
}
