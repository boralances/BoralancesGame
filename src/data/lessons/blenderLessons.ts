import { createDefaultBlenderScene, type BlenderSceneState } from '@/engines/blender/types';
import type { Lesson } from './types';

function twoMeshScene(): BlenderSceneState {
  const base = createDefaultBlenderScene();
  return {
    ...base,
    meshes: [
      base.meshes[0],
      {
        id: 'sphere-extra',
        name: 'UV Sphere.002',
        type: 'sphere',
        position: [1.8, 0.6, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#38bdf8',
        extrusions: [],
      },
    ],
    selectedMeshId: 'sphere-extra',
  };
}

export const BLENDER_LESSONS: Lesson[] = [
  {
    id: 'blender-1',
    track: 'blender',
    unitNumber: 1,
    unitTitle: 'Unit 1: Viewport, Meshes & Transforms',
    title: 'Core Object Transforms',
    subtitle: 'Spawn meshes, lock axes with G/R/S, duplicate, delete, and snap views.',
    estimatedMinutes: 4,
    challenges: [
      {
        id: 'b1-c1',
        track: 'blender',
        title: 'Spawn a UV Sphere',
        instruction: 'Press Shift + A to open the Add Mesh menu and spawn a UV Sphere into the 3D scene.',
        shortcutTokens: ['Shift', 'A'],
        mouseAction: 'Click UV Sphere',
        hint: 'Hold Shift and press A, then click "UV Sphere" from the floating menu.',
        xp: 20,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.meshes.some((m) => m.type === 'sphere'),
      },
      {
        id: 'b1-c2',
        track: 'blender',
        title: 'Grab & Lift Along the Z-Axis',
        instruction: 'Press G to Grab the Cube, press Z to lock the vertical Blue axis, move it upward, and Left Click / Enter to confirm.',
        shortcutTokens: ['G', 'Z'],
        mouseAction: 'Move Mouse → Left Click',
        hint: 'Press G, tap Z until the vertical Blue line glows, drag upward, and click or press Enter.',
        xp: 25,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => {
          const sel = state.meshes.find((m) => m.id === state.selectedMeshId);
          return Boolean(
            sel &&
              Math.abs(sel.position[1] - 0.5) > 0.2 &&
              state.lastAction === 'transform-grab-z'
          );
        },
      },
      {
        id: 'b1-c3',
        track: 'blender',
        title: 'Duplicate & Slide in Place',
        instruction: 'Press Shift + D to duplicate the selected Cube, move the copy aside, and Left Click / Enter to place it.',
        shortcutTokens: ['Shift', 'D'],
        mouseAction: 'Slide Copy → Left Click',
        hint: 'Shift + D clones the selected mesh and enters Grab mode automatically.',
        xp: 25,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.meshes.length >= 2 && state.lastAction === 'duplicate',
      },
      {
        id: 'b1-c4',
        track: 'blender',
        title: 'Scale Along the X-Axis',
        instruction: 'Press S to Scale, tap X to lock the Red X-axis, stretch the Cube horizontally, and confirm.',
        shortcutTokens: ['S', 'X'],
        mouseAction: 'Drag Mouse → Left Click',
        hint: 'Press S, then tap X for the Red axis guideline, move your mouse outward, and click.',
        xp: 25,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => {
          const sel = state.meshes.find((m) => m.id === state.selectedMeshId);
          return Boolean(
            sel &&
              Math.abs(sel.scale[0] - 1) > 0.15 &&
              state.lastAction === 'transform-scale-x'
          );
        },
      },
      {
        id: 'b1-c5',
        track: 'blender',
        title: 'Rotate Around Z-Axis',
        instruction: 'Press R to Rotate, tap Z to lock the vertical Blue axis, spin the Cube, and confirm.',
        shortcutTokens: ['R', 'Z'],
        mouseAction: 'Spin Mouse → Left Click',
        hint: 'Press R, then Z, sweep your mouse sideways, and Left Click or press Enter.',
        xp: 25,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => {
          const sel = state.meshes.find((m) => m.id === state.selectedMeshId);
          return Boolean(
            sel &&
              Math.abs(sel.rotation[1]) > 0.15 &&
              state.lastAction === 'transform-rotate-z'
          );
        },
      },
      {
        id: 'b1-c6',
        track: 'blender',
        title: 'Delete the Extra Mesh',
        instruction: 'Press X (or Delete) to open the Delete confirmation and remove the selected UV Sphere.',
        shortcutTokens: ['X'],
        mouseAction: 'Click Delete or Enter',
        hint: 'Tap X, then press Enter or click the red Delete button.',
        xp: 20,
        initialScene: twoMeshScene(),
        validate: (state) => state.meshes.length === 1 && state.lastAction === 'delete',
      },
      {
        id: 'b1-c7',
        track: 'blender',
        title: 'Snap to Front Orthographic View',
        instruction: 'Press 1 (or Numpad 1) to snap the viewport camera to Front View.',
        shortcutTokens: ['Numpad1'],
        hint: 'Press top-row 1 or Numpad 1 to align directly with the front of the scene.',
        xp: 20,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.cameraPreset === 'front',
      },
    ],
  },
  {
    id: 'blender-2',
    track: 'blender',
    unitNumber: 2,
    unitTitle: 'Unit 2: Shading, Views & Edit Mode Extrusion',
    title: 'Shading Pie & Face Extrude',
    subtitle: 'Master the Z Shading Pie, Top View, Tab Edit Mode, and real 3D Face Extrusion.',
    estimatedMinutes: 4,
    challenges: [
      {
        id: 'b2-c1',
        track: 'blender',
        title: 'Switch to Wireframe Shading',
        instruction: 'Press Z to open the Shading Pie Menu and switch the viewport to Wireframe.',
        shortcutTokens: ['Z'],
        mouseAction: 'Click Wireframe',
        hint: 'Tap Z to summon the radial Shading Pie Menu, then click Wireframe on the left.',
        xp: 20,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.shading === 'wireframe',
      },
      {
        id: 'b2-c2',
        track: 'blender',
        title: 'Switch to Material Preview',
        instruction: 'Press Z again and switch the viewport to glossy Material Preview.',
        shortcutTokens: ['Z'],
        mouseAction: 'Click Material Preview',
        hint: 'Press Z and click "Material Preview" at the bottom of the radial pie.',
        xp: 20,
        initialScene: { ...createDefaultBlenderScene(), shading: 'wireframe' },
        validate: (state) => state.shading === 'material',
      },
      {
        id: 'b2-c3',
        track: 'blender',
        title: 'Inspect from Top View',
        instruction: 'Press 7 (or Numpad 7) to snap the camera directly above the scene.',
        shortcutTokens: ['Numpad7'],
        hint: 'Press top-row 7 or Numpad 7 for Top Orthographic View.',
        xp: 20,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.cameraPreset === 'top',
      },
      {
        id: 'b2-c4',
        track: 'blender',
        title: 'Enter Edit Mode',
        instruction: 'Press Tab to switch the selected Cube from Object Mode into Edit Mode.',
        shortcutTokens: ['Tab'],
        hint: 'Press Tab — notice the orange wireframe edges and highlighted top face appear.',
        xp: 25,
        initialScene: createDefaultBlenderScene(),
        validate: (state) => state.mode === 'edit',
      },
      {
        id: 'b2-c5',
        track: 'blender',
        title: 'Extrude the Highlighted Face',
        instruction: 'In Edit Mode, press E to extrude the orange face outward, drag upward, and Left Click / Enter to confirm.',
        shortcutTokens: ['E'],
        mouseAction: 'Drag Outward → Left Click',
        hint: 'Press E, move your mouse to pull out a new 3D segment, and click or press Enter.',
        xp: 35,
        initialScene: { ...createDefaultBlenderScene(), mode: 'edit' },
        validate: (state) => {
          const sel = state.meshes.find((m) => m.id === state.selectedMeshId);
          return Boolean(sel && sel.extrusions.length >= 1 && state.lastAction === 'extrude');
        },
      },
      {
        id: 'b2-c6',
        track: 'blender',
        title: 'Return to Object Mode & Scale Z',
        instruction: 'Press Tab to return to Object Mode, then press S + Z to scale your sculpted mesh vertically.',
        shortcutTokens: ['Tab', 'S', 'Z'],
        mouseAction: 'Drag → Left Click',
        hint: 'First press Tab to exit Edit Mode, then press S, tap Z, drag, and confirm.',
        xp: 30,
        initialScene: {
          ...createDefaultBlenderScene(),
          mode: 'edit',
          meshes: [
            {
              ...createDefaultBlenderScene().meshes[0],
              extrusions: [{ id: 'pre-ext', normal: [0, 1, 0], depth: 0.65 }],
            },
          ],
        },
        validate: (state) => {
          const sel = state.meshes.find((m) => m.id === state.selectedMeshId);
          return Boolean(
            state.mode === 'object' && sel && Math.abs(sel.scale[1] - 1) > 0.12
          );
        },
      },
    ],
  },
];
