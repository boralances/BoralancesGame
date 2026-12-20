import {
  createDefaultBlenderScene,
  type BlenderSceneState,
  type MeshPrimitiveType,
} from '@/engines/blender/types';
import type { BlenderChallenge, Lesson } from './types';
import { getLessonTier } from './briefingHelper';

const CHAPTERS = [
  'Chapter 1: Primitive Sculpting & Scene Layout',
  'Chapter 2: Precision Grab & Axis Mastery',
  'Chapter 3: Architectural Scaling Drills',
  'Chapter 4: Angular Rotation & Alignment',
  'Chapter 5: Rapid Duplication & Kitbashing',
  'Chapter 6: Viewport Shading & LookDev',
  'Chapter 7: Orthographic Blueprint Views',
  'Chapter 8: Edit Mode Foundations',
  'Chapter 9: Multi-Stage Extrude Modeling',
  'Chapter 10: Master Blender Speedrun Trials',
  'Chapter 11: Studio Lighting & LookDev',
  'Chapter 12: Camera Framing & Composition',
  'Chapter 13: Kitbashing & Asset Assembly',
  'Chapter 14: Grandmaster 3D Sculpting Trials',
  'Chapter 15: Hard-Surface Blocking Workflows',
  'Chapter 16: Prop & Weapon Kitbashing',
  'Chapter 17: Environment Modular Layout',
  'Chapter 18: Architectural Proportions & Scale',
  'Chapter 19: Silhouette & Camera Staging',
  'Chapter 20: Game-Ready Topology Drills',
  'Chapter 21: Rapid Scene Iteration',
  'Chapter 22: Precision Edit-Mode Extrusion',
  'Chapter 23: Studio LookDev & Material Inspection',
  'Chapter 24: Production Asset Speedruns',
  'Chapter 25: Principal 3D Artist Capstone',
  'Chapter 26: Spaceship Cockpit Blocking',
  'Chapter 27: Modular Dungeon Walls',
  'Chapter 28: Sci-Fi Energy Core Assembly',
  'Chapter 29: Low-Poly Foliage & Pines',
  'Chapter 30: Vehicle Chassis Framing',
  'Chapter 31: Cyberpunk Street Props',
  'Chapter 32: Weapon Attachment Kitbash',
  'Chapter 33: Architectural Pillars & Domes',
  'Chapter 34: Interior Furniture Blocking',
  'Chapter 35: Boss Arena Landmarks',
  'Chapter 36: Stylized Crystal Clusters',
  'Chapter 37: Floating Island Dioramas',
  'Chapter 38: Precision Symmetry & Alignment',
  'Chapter 39: Multi-Mesh Composition',
  'Chapter 40: Studio Turntable LookDev',
  'Chapter 41: Edit Mode Tower Extrusions',
  'Chapter 42: Stepped Pyramid Sculpting',
  'Chapter 43: Hardsurface Bevel Silhouettes',
  'Chapter 44: Game-Ready Collision Proxies',
  'Chapter 45: Lighting Angle Inspection',
  'Chapter 46: Orthographic Blueprint Alignment',
  'Chapter 47: Rapid Asset Kitbash Speedrun',
  'Chapter 48: Lead Environment Artist Drills',
  'Chapter 49: Art Director Review Trials',
  'Chapter 50: 500-Level Blender Grandmaster Capstone',
  'Chapter 51: Volumetric & Atmospheric Staging',
  'Chapter 52: Modular Sci-Fi Corridor Kits',
  'Chapter 53: Stylized Fantasy Prop Packs',
  'Chapter 54: Precision Mechanical Assemblies',
  'Chapter 55: Hero Character Blockout Shapes',
  'Chapter 56: Architectural Facade Details',
  'Chapter 57: Multi-Level Diorama Layouts',
  'Chapter 58: Rapid Concept Art Blockouts',
  'Chapter 59: Studio Portfolio Polish Trials',
  'Chapter 60: 600-Level Master 3D Legend',
];

const PRIMITIVES: Array<{ type: MeshPrimitiveType; label: string; color: string }> = [
  { type: 'sphere', label: 'UV Sphere', color: '#38bdf8' },
  { type: 'cylinder', label: 'Cylinder', color: '#fb923c' },
  { type: 'torus', label: 'Torus', color: '#a78bfa' },
  { type: 'cone', label: 'Cone', color: '#34d399' },
  { type: 'cube', label: 'Cube', color: '#94a3b8' },
];

const AXES = [
  { key: 'x', upper: 'X', color: 'Red', posIdx: 0, rotIdx: 0, scaleIdx: 0 },
  { key: 'y', upper: 'Y', color: 'Green', posIdx: 2, rotIdx: 2, scaleIdx: 2 },
  { key: 'z', upper: 'Z', color: 'Blue', posIdx: 1, rotIdx: 1, scaleIdx: 1 },
] as const;

const VIEWS = [
  { preset: 'front' as const, token: 'Numpad1', label: 'Front View (1 / Numpad 1)' },
  { preset: 'right' as const, token: 'Numpad3', label: 'Right View (3 / Numpad 3)' },
  { preset: 'top' as const, token: 'Numpad7', label: 'Top View (7 / Numpad 7)' },
];

function makeBaseScene(type: MeshPrimitiveType, color: string, idSuffix: string): BlenderSceneState {
  const base = createDefaultBlenderScene();
  return {
    ...base,
    meshes: [
      {
        id: `mesh-${idSuffix}`,
        name: `${type.toUpperCase()}.${idSuffix}`,
        type,
        position: [0, 0.5, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color,
        extrusions: [],
      },
    ],
    selectedMeshId: `mesh-${idSuffix}`,
  };
}

const ASSET_THEMES = [
  'Obsidian Obelisk',
  'Sci-Fi Turret Base',
  'Hover Drone Hull',
  'Dungeon Torch Pillar',
  'Cyberpunk Crate',
  'Crystal Pedestal',
  'Modular Archway',
  'Mech Shoulder Armor',
  'Relic Shrine',
  'Starship Stabilizer',
  'Plasma Reactor Core',
  'Floating Sanctuary Isle',
  'Gothic Window Frame',
  'Stealth Fighter Wing',
  'Ancient Runestone',
  'Orbital Relay Dish',
  'Industrial Power Cell',
  'Alchemist Lantern',
  'Cyber Bike Frame',
  'Vault Blast Door',
];

const BLENDER_BOSSES = [
  { name: 'The Mesh Titan', title: 'Guardian of the Default Cube', taunt: 'Prove your G/R/S mastery before the clock runs out!' },
  { name: 'Axis Overlord', title: 'Lord of X, Y & Z', taunt: 'One stray axis lock and your silhouette crumbles!' },
  { name: 'Extrude Behemoth', title: 'Edit Mode Colossus', taunt: 'Enter Edit Mode and sculpt under pressure!' },
  { name: 'Wireframe Wraith', title: 'Shading Pie Phantom', taunt: 'Can you inspect, extrude, and scale at studio speed?' },
  { name: 'Polygon Sovereign', title: 'Master of 3D Topology', taunt: 'Only Grandmaster 3D artists survive this trial!' },
];

export function generateExtraBlenderLessons(): Lesson[] {
  const lessons: Lesson[] = [];

  for (let i = 0; i < 748; i++) {
    const levelNum = i + 3; // blender-3 .. blender-750
    const chapterIdx = Math.min(CHAPTERS.length - 1, Math.floor(i / 10));
    const stageInChapter = (i % 10) + 1;
    const isBoss = levelNum % 10 === 0;
    const bossPick = BLENDER_BOSSES[Math.floor(levelNum / 10) % BLENDER_BOSSES.length];
    const prim = PRIMITIVES[i % PRIMITIVES.length];
    const nextPrim = PRIMITIVES[(i + 1) % PRIMITIVES.length];
    const axis = AXES[i % AXES.length];
    const axis2 = AXES[(i + 1) % AXES.length];
    const view = VIEWS[i % VIEWS.length];
    const idPrefix = `b${levelNum}`;

    const challenges: BlenderChallenge[] = [];

    // Challenge 1: Chapter-themed primary drill
    if (chapterIdx === 0 || chapterIdx === 9) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Spawn a ${nextPrim.label}`,
        instruction: `Press Shift + A and add a ${nextPrim.label} to the 3D scene.`,
        shortcutTokens: ['Shift', 'A'],
        mouseAction: `Click ${nextPrim.label}`,
        hint: `Hold Shift + A, then click "${nextPrim.label}" in the floating menu.`,
        xp: 20 + chapterIdx * 2,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.meshes.some((m) => m.type === nextPrim.type),
      });
    } else if (chapterIdx === 1) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Grab Along ${axis.upper}-Axis`,
        instruction: `Press G, lock to ${axis.upper} (${axis.color} axis), move the ${prim.label}, and confirm.`,
        shortcutTokens: ['G', axis.upper],
        mouseAction: 'Move Mouse → Left Click',
        hint: `Press G, tap ${axis.upper} to lock the ${axis.color} laser guideline, drag, and click.`,
        xp: 22,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.lastAction === `transform-grab-${axis.key}`,
      });
    } else if (chapterIdx === 2) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Scale Along ${axis.upper}-Axis`,
        instruction: `Press S, tap ${axis.upper}, resize the ${prim.label} along the ${axis.color} axis, and confirm.`,
        shortcutTokens: ['S', axis.upper],
        mouseAction: 'Drag → Left Click',
        hint: `Press S, then ${axis.upper}, drag outward or inward, and Left Click / Enter.`,
        xp: 24,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.lastAction === `transform-scale-${axis.key}`,
      });
    } else if (chapterIdx === 3) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Rotate Around ${axis.upper}-Axis`,
        instruction: `Press R, tap ${axis.upper}, spin the ${prim.label} around the ${axis.color} axis, and confirm.`,
        shortcutTokens: ['R', axis.upper],
        mouseAction: 'Spin → Left Click',
        hint: `Press R, tap ${axis.upper}, move the mouse to rotate, and confirm.`,
        xp: 24,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.lastAction === `transform-rotate-${axis.key}`,
      });
    } else if (chapterIdx === 4) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Duplicate ${prim.label} in Place`,
        instruction: `Press Shift + D to clone the ${prim.label}, slide the copy aside, and confirm.`,
        shortcutTokens: ['Shift', 'D'],
        mouseAction: 'Slide → Left Click',
        hint: 'Press Shift + D, move the mouse, and Left Click or press Enter.',
        xp: 25,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.meshes.length >= 2 && s.lastAction === 'duplicate',
      });
    } else if (chapterIdx === 5) {
      const targetShading = i % 2 === 0 ? 'wireframe' : 'material';
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Shading Pie → ${targetShading === 'wireframe' ? 'Wireframe' : 'Material Preview'}`,
        instruction: `Press Z to open the Shading Pie Menu and switch to ${targetShading === 'wireframe' ? 'Wireframe' : 'Material Preview'}.`,
        shortcutTokens: ['Z'],
        mouseAction: `Click ${targetShading === 'wireframe' ? 'Wireframe' : 'Material Preview'}`,
        hint: 'Tap Z and select the target shading mode from the radial pie.',
        xp: 22,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.shading === targetShading,
      });
    } else if (chapterIdx === 6) {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: `Snap to ${view.label}`,
        instruction: `Switch the viewport camera to ${view.label}.`,
        shortcutTokens: [view.token],
        hint: `Press ${view.label} to snap orthogonally.`,
        xp: 22,
        initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-1`),
        validate: (s) => s.cameraPreset === view.preset,
      });
    } else {
      challenges.push({
        id: `${idPrefix}-c1`,
        track: 'blender',
        title: 'Enter Edit Mode & Extrude Face',
        instruction: 'Press Tab to enter Edit Mode, then press E to extrude the highlighted orange face outward and confirm.',
        shortcutTokens: ['Tab', 'E'],
        mouseAction: 'Drag → Left Click',
        hint: 'Press Tab first, then press E, pull the face out, and Left Click / Enter.',
        xp: 30,
        initialScene: makeBaseScene('cube', prim.color, `${idPrefix}-1`),
        validate: (s) => {
          const sel = s.meshes.find((m) => m.id === s.selectedMeshId);
          return Boolean(sel && sel.extrusions.length >= 1 && s.lastAction === 'extrude');
        },
      });
    }

    // Challenge 2: Secondary transform drill
    challenges.push({
      id: `${idPrefix}-c2`,
      track: 'blender',
      title: `Axis Transform (${axis2.upper})`,
      instruction: `Press ${i % 2 === 0 ? 'G' : 'S'}, lock to ${axis2.upper} (${axis2.color}), adjust the mesh, and confirm.`,
      shortcutTokens: [i % 2 === 0 ? 'G' : 'S', axis2.upper],
      mouseAction: 'Drag → Left Click',
      hint: `Tap ${i % 2 === 0 ? 'G' : 'S'}, then ${axis2.upper}, move the mouse, and click or press Enter.`,
      xp: 25,
      initialScene: makeBaseScene(prim.type, prim.color, `${idPrefix}-2`),
      validate: (s) =>
        s.lastAction === `transform-${i % 2 === 0 ? 'grab' : 'scale'}-${axis2.key}`,
    });

    // Challenge 3: View or Shading inspection
    challenges.push({
      id: `${idPrefix}-c3`,
      track: 'blender',
      title: i % 2 === 0 ? `Inspect from ${view.label}` : 'Toggle Shading Pie (Z)',
      instruction:
        i % 2 === 0
          ? `Press ${view.label} to check alignment.`
          : 'Press Z and switch viewport shading to Material Preview.',
      shortcutTokens: i % 2 === 0 ? [view.token] : ['Z'],
      mouseAction: i % 2 === 0 ? undefined : 'Click Material Preview',
      hint:
        i % 2 === 0
          ? `Tap ${view.label} on the number row or numpad.`
          : 'Press Z and click Material Preview at the bottom of the pie.',
      xp: 22,
      initialScene: makeBaseScene(nextPrim.type, nextPrim.color, `${idPrefix}-3`),
      validate: (s) =>
        i % 2 === 0 ? s.cameraPreset === view.preset : s.shading === 'material',
    });

    // Challenge 4: Edit mode extrusion or cleanup
    challenges.push({
      id: `${idPrefix}-c4`,
      track: 'blender',
      title: chapterIdx >= 7 ? 'Second-Stage Extrude (E)' : 'Duplicate & Arrange (Shift+D)',
      instruction:
        chapterIdx >= 7
          ? 'In Edit Mode, press E to extrude a second segment outward and confirm.'
          : 'Press Shift + D to duplicate the selected mesh, slide it aside, and confirm.',
      shortcutTokens: chapterIdx >= 7 ? ['E'] : ['Shift', 'D'],
      mouseAction: 'Drag → Left Click',
      hint:
        chapterIdx >= 7
          ? 'Press E, drag outward, and Left Click / Enter.'
          : 'Press Shift + D, move your mouse, and Left Click / Enter.',
      xp: 28,
      initialScene:
        chapterIdx >= 7
          ? {
              ...makeBaseScene('cube', prim.color, `${idPrefix}-4`),
              mode: 'edit',
            }
          : makeBaseScene(prim.type, prim.color, `${idPrefix}-4`),
      validate: (s) => {
        if (chapterIdx >= 7) {
          const sel = s.meshes.find((m) => m.id === s.selectedMeshId);
          return Boolean(sel && sel.extrusions.length >= 1 && s.lastAction === 'extrude');
        }
        return s.meshes.length >= 2 && s.lastAction === 'duplicate';
      },
    });

    lessons.push({
      id: `blender-${levelNum}`,
      track: 'blender',
      unitNumber: chapterIdx + 3,
      unitTitle: CHAPTERS[chapterIdx],
      tier: getLessonTier(Math.min(249, levelNum - 1)),
      isBoss,
      bossMeta: isBoss
        ? {
            name: bossPick.name,
            title: bossPick.title,
            timeLimitSec: 90,
            bonusXp: 120,
            taunt: bossPick.taunt,
          }
        : undefined,
      title: isBoss
        ? `BOSS LV ${levelNum}: ${bossPick.name}`
        : `Level ${levelNum}: ${ASSET_THEMES[i % ASSET_THEMES.length]} (${prim.label})`,
      subtitle: `${CHAPTERS[chapterIdx]} — Drill ${stageInChapter} of 10.`,
      estimatedMinutes: 3,
      challenges,
    });
  }

  return lessons;
}
