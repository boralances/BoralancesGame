import type { BlenderMesh } from './types';

type KitPart = Pick<BlenderMesh, 'name' | 'type' | 'position' | 'scale' | 'color'> & Partial<BlenderMesh>;

export interface StarterKit {
  id: string;
  label: string;
  parts: KitPart[];
}

const steel = { metalness: 0.7, roughness: 0.28 };
const stone = { metalness: 0, roughness: 0.85 };
const gold = { color: '#f5b83d', metalness: 0.9, roughness: 0.22 };

/** Ready-made scenes to take apart and change. Positions are Three.js axes: Y is up. */
export const STARTER_KITS: StarterKit[] = [
  {
    id: 'mech',
    label: 'Symmetry Mech Base',
    parts: [
      { name: 'MechTorso', type: 'cube', position: [0, 1.7, 0], scale: [1.1, 1.1, 0.8], color: '#38bdf8', bevel: true, ...steel },
      { name: 'MechCore', type: 'cylinder', position: [0, 1.75, 0.42], rotation: [Math.PI / 2, 0, 0], scale: [0.4, 0.14, 0.4], color: '#6fe7ff', metalness: 0.2, roughness: 0.15 },
      { name: 'MechHead', type: 'cube', position: [0, 2.55, 0], scale: [0.55, 0.42, 0.5], color: '#e2e8f0', bevel: true, ...steel },
      { name: 'MechShoulder.L', type: 'sphere', position: [0.82, 2.05, 0], scale: [0.55, 0.55, 0.55], color: '#f97316', mirrorX: true, ...steel },
      { name: 'MechArm.L', type: 'capsule', position: [0.92, 1.35, 0], scale: [0.32, 0.6, 0.32], color: '#334155', mirrorX: true, ...steel },
      { name: 'MechLeg.L', type: 'cube', position: [0.32, 0.6, 0], scale: [0.36, 1.1, 0.42], color: '#334155', mirrorX: true, bevel: true, ...steel },
    ],
  },
  {
    id: 'temple',
    label: 'Temple Archway',
    parts: [
      { name: 'TemplePlinth', type: 'cube', position: [0, 0.15, 0], scale: [4, 0.3, 1.6], color: '#94a3b8', bevel: true, ...stone },
      { name: 'TemplePillar.L', type: 'cylinder', position: [1.3, 1.45, 0], scale: [0.5, 2.3, 0.5], color: '#e7dcc4', mirrorX: true, ...stone },
      { name: 'TempleCapital.L', type: 'cube', position: [1.3, 2.7, 0], scale: [0.75, 0.2, 0.75], mirrorX: true, ...gold },
      { name: 'TempleLintel', type: 'cube', position: [0, 3, 0], scale: [3.7, 0.4, 0.9], color: '#e7dcc4', bevel: true, ...stone },
      { name: 'TempleKeystone', type: 'cube', position: [0, 3.02, 0.1], scale: [0.5, 0.56, 0.9], ...gold },
    ],
  },
  {
    id: 'rocket',
    label: 'Low-Poly Rocket',
    parts: [
      { name: 'RocketBody', type: 'cylinder', position: [0, 1.7, 0], scale: [0.9, 2, 0.9], color: '#f1f5f9', ...steel },
      { name: 'RocketNose', type: 'cone', position: [0, 3.15, 0], scale: [0.9, 0.9, 0.9], color: '#ef4444', metalness: 0.2, roughness: 0.35 },
      { name: 'RocketWindow', type: 'torus', position: [0, 2.1, 0.44], scale: [0.35, 0.35, 0.35], ...gold },
      { name: 'RocketFin.X', type: 'cube', position: [0.6, 0.85, 0], scale: [0.5, 0.7, 0.1], color: '#ef4444', mirrorX: true, metalness: 0.2, roughness: 0.35 },
      { name: 'RocketFin.Z', type: 'cube', position: [0, 0.85, 0.6], scale: [0.1, 0.7, 0.5], color: '#ef4444', mirrorY: true, metalness: 0.2, roughness: 0.35 },
      { name: 'RocketNozzle', type: 'cone', position: [0, 0.45, 0], scale: [0.7, 0.55, 0.7], color: '#334155', ...steel },
    ],
  },
  {
    id: 'sword',
    label: 'Stylized Sword',
    parts: [
      { name: 'SwordBlade', type: 'cube', position: [0, 2.3, 0], scale: [0.36, 2.4, 0.1], color: '#cfe3f5', bevel: true, metalness: 0.95, roughness: 0.14 },
      { name: 'SwordTip', type: 'cone', position: [0, 3.72, 0], scale: [0.36, 0.45, 0.1], color: '#cfe3f5', metalness: 0.95, roughness: 0.14 },
      { name: 'SwordGuard', type: 'cube', position: [0, 1.05, 0], scale: [1.15, 0.18, 0.28], bevel: true, ...gold },
      { name: 'SwordGrip', type: 'cylinder', position: [0, 0.65, 0], scale: [0.18, 0.65, 0.18], color: '#7c2d12', ...stone },
      { name: 'SwordPommel', type: 'sphere', position: [0, 0.24, 0], scale: [0.3, 0.3, 0.3], color: '#22d3ee', metalness: 0.3, roughness: 0.1 },
    ],
  },
];

/** Fresh meshes with their own ids, so a kit can be added again after edits. */
export function kitMeshes(kit: StarterKit): BlenderMesh[] {
  const stamp = Date.now();
  return kit.parts.map((part, i) => ({ rotation: [0, 0, 0], extrusions: [], ...structuredClone(part), id: `${kit.id}-${i}-${stamp}` }));
}
