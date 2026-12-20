export type MeshPrimitiveType =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'torus'
  | 'cone'
  | 'plane'
  | 'icosphere'
  | 'capsule';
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

export interface BlenderSceneState {
  selectedIds?:string[]; guide?:BlenderMesh[]; meshes: BlenderMesh[];
  selectedMeshId: string | null;
  shading: ShadingMode;
  mode: BlenderMode;
  selectedFaceNormal: FaceNormalTuple;
  cameraPreset: CameraPreset;
  lastAction: string | null;
  xray?: boolean;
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
