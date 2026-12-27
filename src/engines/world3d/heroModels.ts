import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeParts, type Part } from './kit';

type Triple = [number, number, number];

/** Parts sorted by finish. Each finish becomes one mesh, so a detailed hero costs only a few draw calls. */
interface Finish {
  matte: Part[];
  metal?: Part[];
  glow?: Part[];
}

/** Something the animation moves: its parts are modelled around `at`. */
interface Joint {
  at: Triple;
  parts: Part[];
}

export interface HeroModel {
  aura: string;
  still: Finish;
  /** One foot. The other is its mirror image at -x. */
  foot?: Joint;
  /** The right wing and its resting roll. The left one is its mirror image. */
  wing?: Joint & { rest: number };
  cape?: Joint;
  tail?: Joint & { flame?: Part[] };
  eyes: Joint & { glow?: boolean };
  orbiters?: Part[][];
  /** A glass helmet: centre and radius. */
  visor?: { at: Triple; radius: number };
  /** Exhaust colour while jumping. */
  thrust?: { at: Triple; color: string };
}

const ball = (r: number, detail = 20) => new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7));
const block = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
const tube = (top: number, bottom: number, h: number, sides = 20) => new THREE.CylinderGeometry(top, bottom, h, sides);
const hoop = (r: number, thick: number, sides = 32) => new THREE.TorusGeometry(r, thick, 8, sides);
const sides = <T,>(make: (side: 1 | -1) => T[]): T[] => ([-1, 1] as const).flatMap(make);

const GOLD = '#ffc94d';
const BEAM = '#8ff2ff';

/** A thin plate in the outline of a five-pointed star. */
function star(): THREE.BufferGeometry {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.032 : 0.074, a = (i * Math.PI) / 5 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.02, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
}

function dragonWing(): THREE.BufferGeometry {
  const outline = [[0, 0], [0.12, 0.16], [0.38, 0.21], [0.31, 0.084], [0.37, -0.04], [0.225, 0.005], [0.18, -0.102], [0.098, -0.048]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.027, bevelSize: 0.009, bevelThickness: 0.01, bevelSegments: 2 });
}

function owl(): HeroModel {
  return {
    aura: '#22c55e',
    still: {
      matte: [
        { shape: new THREE.CapsuleGeometry(0.24, 0.2, 12, 32), color: '#1fa650', at: [0, 0.2, 0] },
        { shape: ball(0.165, 24), color: '#fdf3cf', at: [0, 0.13, 0.115], size: [1, 1.12, 0.92] },
        // Chest feathers: three rows of small scallops.
        ...[0, 1, 2].flatMap((row) => Array.from({ length: 3 - (row % 2) }, (_, i): Part => ({ shape: ball(0.026, 10), color: '#e9cf94', at: [(i - (2 - (row % 2)) / 2) * 0.07, 0.045 + row * 0.05, 0.262 - Math.abs(row - 1) * 0.008], size: [1, 0.6, 0.35] }))),
        ...sides((s): Part[] => [
          // Face discs and ear tufts.
          { shape: ball(0.115, 20), color: '#8ddb7a', at: [s * 0.098, 0.325, 0.142], size: [1, 1.05, 0.62] },
          { shape: new THREE.ConeGeometry(0.075, 0.2, 10), color: '#15803d', at: [s * 0.165, 0.485, 0.01], turn: [0, 0, -s * 0.5] },
          { shape: new THREE.ConeGeometry(0.038, 0.12, 8), color: '#c9f29b', at: [s * 0.158, 0.47, 0.045], turn: [0.1, 0, -s * 0.5] },
          { shape: block(0.115, 0.03, 0.035, 0.012), color: '#fdf0a3', at: [s * 0.102, 0.425, 0.222], turn: [0, 0, s * 0.24] },
        ]),
        { shape: new THREE.ConeGeometry(0.05, 0.13, 10), color: '#ff9d1c', at: [0, 0.255, 0.268], turn: [Math.PI / 2 + 0.35, 0, 0], size: [1, 1, 0.8] },
        ...[-1, 0, 1].map((i): Part => ({ shape: new THREE.ConeGeometry(0.07, 0.24, 8), color: i ? '#22c55e' : '#a3e635', at: [i * 0.05, 0.6 - Math.abs(i) * 0.03, -0.1], turn: [-0.62, 0, -i * 0.4], size: [0.5, 1, 0.28] })),
      ],
      metal: [
        ...sides((s): Part[] => [
          { shape: hoop(0.086, 0.013, 28), color: GOLD, at: [s * 0.1, 0.32, 0.215] },
          { shape: new THREE.SphereGeometry(0.132, 18, 10, 0, Math.PI * 2, 0, 1.9), color: GOLD, at: [s * 0.255, 0.29, 0], turn: [0, 0, -s * 0.25], size: [1, 0.62, 1.12] },
          { shape: hoop(0.128, 0.012, 24), color: '#fff0b8', at: [s * 0.262, 0.262, 0], turn: [Math.PI / 2, s * 0.25, 0], size: [1, 1.12, 1] },
        ]),
        { shape: tube(0.135, 0.115, 0.075, 24), color: GOLD, at: [0, 0.515, 0] },
        ...Array.from({ length: 5 }, (_, i): Part => { const a = (i * Math.PI * 2) / 5 + Math.PI / 2; return { shape: new THREE.ConeGeometry(0.034, 0.1, 6), color: GOLD, at: [Math.cos(a) * 0.115, 0.595, Math.sin(a) * 0.115] }; }),
        { shape: block(0.085, 0.085, 0.03, 0.01), color: GOLD, at: [0, 0.075, 0.272], turn: [0, 0, Math.PI / 4] },
      ],
      glow: [
        { shape: new THREE.OctahedronGeometry(0.036), color: BEAM, at: [0, 0.075, 0.292] },
        { shape: new THREE.OctahedronGeometry(0.034), color: BEAM, at: [0, 0.518, 0.132] },
      ],
    },
    foot: { at: [0.105, -0.125, 0.08], parts: [
      { shape: ball(0.09), color: '#ffb02e', size: [1, 0.55, 1.35] },
      ...[-1, 0, 1].map((i): Part => ({ shape: ball(0.034, 10), color: '#ff9a14', at: [i * 0.05, -0.012, 0.1], size: [1, 0.75, 1.3] })),
    ] },
    wing: { at: [0.275, 0.2, 0], rest: 0.1, parts: [0, 1, 2].map((i): Part => ({ shape: ball(0.098, 14), color: ['#0d7a55', '#1aa869', '#66d08a'][i], at: [0.008 + i * 0.022, -0.05 - i * 0.045, 0.035 - i * 0.03], size: [0.46, 1.15, 0.72] })) },
    cape: { at: [0, 0.36, 0], parts: [
      { shape: new THREE.CylinderGeometry(0.25, 0.37, 0.42, 24, 1, true, Math.PI - 0.98, 1.96), color: '#0b6b50', at: [0, -0.21, 0] },
      { shape: new THREE.CylinderGeometry(0.368, 0.378, 0.036, 24, 1, true, Math.PI - 0.98, 1.96), color: GOLD, at: [0, -0.41, 0] },
    ] },
    eyes: { at: [0, 0.325, 0], parts: sides((s): Part[] => [
      { shape: ball(0.076), color: '#ffffff', at: [s * 0.1, 0, 0.205] },
      { shape: ball(0.044, 16), color: '#101828', at: [s * 0.095, 0, 0.252], size: [1, 1.1, 0.8] },
      { shape: ball(0.014, 8), color: '#ffffff', at: [s * 0.095 + 0.016, 0.02, 0.285] },
    ]) },
  };
}

function bot(): HeroModel {
  const shell = '#0a86cf', steel = '#33425f';
  return {
    aura: '#0ea5e9',
    still: {
      matte: [
        { shape: block(0.44, 0.38, 0.34, 0.07), color: shell, at: [0, 0.18, 0] },
        { shape: block(0.36, 0.12, 0.3, 0.04), color: '#dcebf8', at: [0, 0.045, 0.012] },
        { shape: block(0.46, 0.33, 0.37, 0.1), color: '#f8fafc', at: [0, 0.53, 0] },
        ...sides((s): Part[] => [
          { shape: block(0.11, 0.24, 0.14, 0.045), color: '#e6f1fb', at: [s * 0.29, 0.14, 0.01] },
          { shape: ball(0.095), color: '#066ba8', at: [s * 0.28, 0.33, 0] },
        ]),
      ],
      metal: [
        { shape: block(0.36, 0.18, 0.06, 0.03), color: '#0b1220', at: [0, 0.53, 0.172] },
        { shape: tube(0.09, 0.12, 0.06), color: steel, at: [0, 0.375, 0] },
        { shape: hoop(0.105, 0.017), color: '#cfe4f7', at: [0, 0.2, 0.176] },
        { shape: tube(0.014, 0.018, 0.13, 8), color: '#94a3b8', at: [0, 0.755, 0] },
        ...sides((s): Part[] => [
          { shape: tube(0.093, 0.1, 0.06), color: steel, at: [s * 0.24, 0.53, 0], turn: [0, 0, Math.PI / 2] },
          { shape: ball(0.055, 14), color: steel, at: [s * 0.29, 0.005, 0.02] },
          { shape: new THREE.CapsuleGeometry(0.072, 0.17, 5, 16), color: '#1a4f9c', at: [s * 0.13, 0.16, -0.215] },
          { shape: tube(0.076, 0.058, 0.07), color: '#233148', at: [s * 0.13, 0.02, -0.215] },
        ]),
      ],
      glow: [
        { shape: tube(0.085, 0.085, 0.02), color: '#7df0ff', at: [0, 0.2, 0.172], turn: [Math.PI / 2, 0, 0] },
        { shape: tube(0.04, 0.04, 0.026), color: '#ffffff', at: [0, 0.2, 0.174], turn: [Math.PI / 2, 0, 0] },
        { shape: ball(0.048, 14), color: '#ffd23f', at: [0, 0.84, 0] },
        { shape: block(0.1, 0.014, 0.01, 0.004), color: '#4fd8f2', at: [0, 0.474, 0.204] },
        ...sides((s): Part[] => [
          { shape: tube(0.058, 0.058, 0.074), color: '#7dd3fc', at: [s * 0.24, 0.53, 0], turn: [0, 0, Math.PI / 2] },
          { shape: tube(0.05, 0.044, 0.02), color: '#58d5ff', at: [s * 0.13, -0.022, -0.215] },
        ]),
        ...[0, 1, 2].map((i): Part => ({ shape: block(0.03, 0.022, 0.012, 0.004), color: i === 2 ? '#ffd23f' : '#58e6ff', at: [(i - 1) * 0.05, 0.05, 0.164] })),
      ],
    },
    foot: { at: [0.12, -0.09, 0.015], parts: [
      { shape: block(0.16, 0.12, 0.23, 0.04), color: '#27354f' },
      { shape: block(0.165, 0.035, 0.24, 0.012), color: '#58c7f2', at: [0, -0.052, 0.003] },
    ] },
    eyes: { at: [0, 0.54, 0], glow: true, parts: sides((s): Part[] => [{ shape: block(0.062, 0.078, 0.02, 0.009), color: '#4ff0ff', at: [s * 0.085, 0, 0.2] }]) },
    thrust: { at: [0, -0.1, -0.215], color: '#5fe0ff' },
  };
}

function dragon(): HeroModel {
  return {
    aura: '#f97316',
    still: {
      matte: [
        { shape: ball(0.25, 24), color: '#dc2f2f', at: [0, 0.165, 0], size: [1, 1.02, 0.96] },
        { shape: ball(0.18, 20), color: '#ffdf6b', at: [0, 0.145, 0.098], size: [0.88, 1.05, 0.9] },
        ...[0, 1, 2].map((i): Part => ({ shape: hoop(0.115 - Math.abs(i - 1) * 0.02, 0.008, 24), color: '#e8a93c', at: [0, 0.075 + i * 0.07, 0.17 - Math.abs(i - 1) * 0.012], turn: [Math.PI / 2, 0, 0], size: [1, 0.75, 1] })),
        { shape: block(0.35, 0.3, 0.35, 0.115), color: '#ef4444', at: [0, 0.465, 0.07] },
        { shape: ball(0.105), color: '#ff8b7d', at: [0, 0.405, 0.258], size: [1.35, 0.72, 0.95] },
        ...sides((s): Part[] => [
          { shape: new THREE.ConeGeometry(0.05, 0.22, 10), color: '#ffe19a', at: [s * 0.115, 0.665, -0.01], turn: [-0.42, 0, -s * 0.24] },
          { shape: ball(0.014, 8), color: '#5b1c28', at: [s * 0.052, 0.43, 0.347] },
          { shape: new THREE.ConeGeometry(0.045, 0.12, 8), color: '#c02626', at: [s * 0.185, 0.51, -0.01], turn: [0, 0, -s * 1.15], size: [1, 1, 0.5] },
          { shape: ball(0.06, 12), color: '#c02626', at: [s * 0.2, 0.2, 0.12], size: [0.75, 1.15, 0.8] },
          { shape: block(0.062, 0.02, 0.03, 0.009), color: '#a81d25', at: [s * 0.1, 0.573, 0.238], turn: [0, 0, -s * 0.28] },
        ]),
        ...[0.62, 0.5, 0.34, 0.22, 0.1].map((y, i): Part => ({ shape: new THREE.ConeGeometry(0.045, 0.12, 4), color: '#ffc53d', at: [0, y, [-0.08, -0.13, -0.235, -0.255, -0.235][i]], turn: [-0.5 - i * 0.28, 0, 0], size: [0.5, 1, 1], faceted: true })),
      ],
    },
    foot: { at: [0.12, -0.1, 0.08], parts: [
      { shape: ball(0.085), color: '#b91c1c', size: [1, 0.6, 1.3] },
      ...[-1, 0, 1].map((i): Part => ({ shape: new THREE.ConeGeometry(0.018, 0.05, 6), color: '#fff0c9', at: [i * 0.042, -0.018, 0.112], turn: [Math.PI / 2, 0, 0] })),
    ] },
    wing: { at: [0.16, 0.28, -0.08], rest: 0, parts: [
      { shape: dragonWing(), color: '#ff9a4d' },
      { shape: new THREE.CapsuleGeometry(0.022, 0.234, 4, 8), color: '#a52739', at: [0.248, 0.18, 0.02], turn: [0, 0, -1.37] },
      { shape: new THREE.CapsuleGeometry(0.017, 0.16, 4, 8), color: '#a52739', at: [0.06, 0.08, 0.02], turn: [0, 0, -0.64] },
    ] },
    tail: { at: [0, 0.12, -0.14], parts: [
      ...[0, 1, 2, 3].map((i): Part => ({ shape: ball(0.115 - i * 0.022, 14), color: i % 2 ? '#c02626' : '#d32f2f', at: [0, -0.02 + i * i * 0.013, -0.09 - i * 0.082] })),
    ], flame: [
      { shape: new THREE.ConeGeometry(0.058, 0.2, 10), color: '#ff9a2e', at: [0, 0.2, -0.385] },
      { shape: new THREE.ConeGeometry(0.032, 0.12, 8), color: '#fff3b0', at: [0, 0.175, -0.35] },
    ] },
    eyes: { at: [0, 0.5, 0], parts: sides((s): Part[] => [
      { shape: ball(0.055), color: '#fff6c2', at: [s * 0.095, 0, 0.222], size: [1, 1.15, 0.7] },
      { shape: ball(0.03, 12), color: '#241322', at: [s * 0.092, 0, 0.253], size: [0.75, 1.25, 0.6] },
      { shape: ball(0.01, 8), color: '#ffffff', at: [s * 0.092 + 0.011, 0.016, 0.271] },
    ]) },
    thrust: { at: [0, -0.06, -0.14], color: '#ff9d3c' },
  };
}

function cat(): HeroModel {
  const suit = '#f1f5fb';
  return {
    aura: '#f472b6',
    still: {
      matte: [
        { shape: new THREE.CapsuleGeometry(0.205, 0.13, 10, 28), color: suit, at: [0, 0.15, 0] },
        { shape: block(0.24, 0.1, 0.08, 0.03), color: '#dbe4f1', at: [0, 0.055, 0.165] },
        { shape: ball(0.175, 26), color: '#ffffff', at: [0, 0.51, 0] },
        { shape: ball(0.075, 16), color: '#fdf2f7', at: [0, 0.475, 0.12], size: [1.25, 0.75, 0.9] },
        { shape: new THREE.ConeGeometry(0.02, 0.022, 5), color: '#db2777', at: [0, 0.497, 0.192], turn: [Math.PI, 0, 0] },
        ...sides((s): Part[] => [
          { shape: new THREE.ConeGeometry(0.062, 0.13, 4), color: '#ffffff', at: [s * 0.1, 0.665, 0], turn: [0, Math.PI / 4, -s * 0.25], size: [1, 1, 0.7] },
          { shape: new THREE.ConeGeometry(0.036, 0.085, 4), color: '#f79ac3', at: [s * 0.098, 0.66, 0.018], turn: [0, Math.PI / 4, -s * 0.25], size: [1, 1, 0.7] },
          { shape: ball(0.027, 10), color: '#fb9db5', at: [s * 0.107, 0.478, 0.13], size: [1, 0.55, 0.5] },
          { shape: new THREE.CapsuleGeometry(0.058, 0.12, 6, 14), color: suit, at: [s * 0.238, 0.16, 0.02], turn: [0, 0, s * 0.22] },
          { shape: ball(0.062, 14), color: '#f472b6', at: [s * 0.257, 0.055, 0.025] },
        ]),
      ],
      metal: [
        { shape: hoop(0.2, 0.034, 40), color: '#f48bbd', at: [0, 0.325, 0], turn: [Math.PI / 2, 0, 0] },
        { shape: star(), color: '#ffd23f', at: [0, 0.18, 0.205] },
        ...sides((s): Part[] => [
          { shape: new THREE.CapsuleGeometry(0.07, 0.17, 5, 16), color: '#c4cede', at: [s * 0.115, 0.17, -0.215] },
          { shape: tube(0.074, 0.056, 0.07), color: '#38465f', at: [s * 0.115, 0.03, -0.215] },
          { shape: hoop(0.071, 0.011, 20), color: '#f48bbd', at: [s * 0.115, 0.22, -0.215], turn: [Math.PI / 2, 0, 0] },
        ]),
      ],
      glow: [
        ...sides((s): Part[] => [{ shape: tube(0.048, 0.042, 0.02), color: '#ffb1d6', at: [s * 0.115, -0.012, -0.215] }]),
        ...[0, 1, 2].map((i): Part => ({ shape: block(0.03, 0.024, 0.012, 0.004), color: ['#58e6ff', '#ffd23f', '#6ee7a8'][i], at: [(i - 1) * 0.055, 0.057, 0.208] })),
      ],
    },
    foot: { at: [0.103, -0.085, 0.035], parts: [
      { shape: new THREE.CapsuleGeometry(0.07, 0.05, 6, 14), color: '#d4deeb' },
      { shape: ball(0.078, 14), color: '#f472b6', at: [0, -0.035, 0.02], size: [1, 0.5, 1.25] },
    ] },
    tail: { at: [0, 0.02, -0.2], parts: [0, 1, 2, 3, 4].map((i): Part => ({ shape: ball(0.042 - (i === 4 ? 0 : 0.003), 12), color: i === 4 ? '#ffffff' : '#f472b6', at: [0, 0.01 + i * i * 0.014, -0.04 - i * 0.05 + i * i * 0.004] })) },
    eyes: { at: [0, 0.53, 0], parts: sides((s): Part[] => [
      { shape: ball(0.032, 14), color: '#10162a', at: [s * 0.068, 0, 0.152], size: [0.85, 1.2, 0.6] },
      { shape: ball(0.01, 8), color: '#ffffff', at: [s * 0.068 + 0.01, 0.014, 0.172] },
    ]) },
    visor: { at: [0, 0.53, 0], radius: 0.28 },
    thrust: { at: [0, -0.09, -0.215], color: '#f9a8d4' },
  };
}

function mage(): HeroModel {
  const robe = '#4338ca', deep = '#312e81';
  return {
    aura: '#818cf8',
    still: {
      matte: [
        { shape: new THREE.ConeGeometry(0.29, 0.56, 28), color: deep, at: [0, 0.16, 0] },
        { shape: new THREE.CylinderGeometry(0.24, 0.31, 0.22, 28), color: robe, at: [0, 0.02, 0] },
        { shape: new THREE.CylinderGeometry(0.13, 0.225, 0.18, 28), color: '#6366f1', at: [0, 0.27, 0] },
        { shape: ball(0.152, 22), color: '#101a33', at: [0, 0.44, 0] },
        { shape: tube(0.32, 0.325, 0.032, 36), color: '#5b54ea', at: [0, 0.54, 0], turn: [0.06, 0, 0] },
        { shape: new THREE.CylinderGeometry(0.115, 0.19, 0.24, 24), color: robe, at: [0, 0.665, -0.01], turn: [-0.1, 0, 0] },
        { shape: new THREE.CylinderGeometry(0.05, 0.113, 0.19, 20), color: robe, at: [0, 0.865, -0.05], turn: [-0.32, 0, 0] },
        { shape: new THREE.ConeGeometry(0.05, 0.17, 16), color: robe, at: [0, 0.995, -0.145], turn: [-1.15, 0, 0] },
        ...sides((s): Part[] => [
          { shape: new THREE.ConeGeometry(0.09, 0.25, 16), color: '#4f46e5', at: [s * 0.2, 0.24, 0.07], turn: [-0.35, 0, s * 0.62] },
          { shape: ball(0.045, 12), color: '#f0c9a4', at: [s * 0.268, 0.148, 0.108] },
        ]),
        { shape: tube(0.02, 0.027, 0.72, 10), color: '#7c4218', at: [0.3, 0.22, 0.12], turn: [0, 0, -0.1] },
      ],
      metal: [
        { shape: hoop(0.312, 0.014, 40), color: GOLD, at: [0, -0.088, 0], turn: [Math.PI / 2, 0, 0] },
        { shape: hoop(0.225, 0.013, 36), color: GOLD, at: [0, 0.182, 0], turn: [Math.PI / 2, 0, 0] },
        { shape: hoop(0.188, 0.02, 36), color: GOLD, at: [0, 0.572, -0.003], turn: [Math.PI / 2 - 0.08, 0, 0] },
        { shape: hoop(0.082, 0.013, 28), color: GOLD, at: [0.337, 0.612, 0.12] },
        { shape: block(0.075, 0.062, 0.022, 0.01), color: GOLD, at: [0, 0.58, 0.19] },
      ],
      glow: [
        { shape: new THREE.OctahedronGeometry(0.05), color: '#6fdcff', at: [0.337, 0.612, 0.12] },
        ...[0, 1, 2, 3, 4, 5].map((i): Part => ({ shape: new THREE.OctahedronGeometry(0.017), color: '#a5f3fc', at: [Math.sin(i * 1.047 + 0.52) * 0.207, 0.576, Math.cos(i * 1.047 + 0.52) * 0.207] })),
        ...[0, 1, 2, 3, 4].map((i): Part => { const a = (i - 2) * 0.42; return { shape: new THREE.OctahedronGeometry(0.02), color: '#c4b5fd', at: [Math.sin(a) * 0.283, 0.015, Math.cos(a) * 0.283], size: [0.7, 1.2, 0.5] }; }),
      ],
    },
    eyes: { at: [0, 0.45, 0], glow: true, parts: sides((s): Part[] => [{ shape: ball(0.034, 14), color: '#4ff0ff', at: [s * 0.058, 0, 0.13], size: [0.85, 1.15, 0.6] }]) },
    orbiters: [
      [{ shape: new THREE.OctahedronGeometry(0.075), color: '#6fd0ff', size: [0.75, 1.2, 0.75] }],
      [{ shape: new THREE.OctahedronGeometry(0.058), color: '#d8a5ff', size: [0.75, 1.2, 0.75] }],
    ],
  };
}

const MODELS: Record<string, () => HeroModel> = { '🦉': owl, '🤖': bot, '🐉': dragon, '🐱‍🚀': cat, '🧙‍♂️': mage };

export interface HeroRig extends Pick<HeroModel, 'aura' | 'visor' | 'thrust'> {
  matte: THREE.BufferGeometry;
  metal: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
  foot: { at: Triple; shape: THREE.BufferGeometry } | null;
  wing: { at: Triple; rest: number; shape: THREE.BufferGeometry } | null;
  cape: { at: Triple; shape: THREE.BufferGeometry } | null;
  tail: { at: Triple; shape: THREE.BufferGeometry; flame: THREE.BufferGeometry | null } | null;
  eyes: { at: Triple; glow: boolean; shape: THREE.BufferGeometry };
  orbiters: THREE.BufferGeometry[];
  dispose(): void;
}

/** Bakes a skin into its few meshes. Unknown skins fall back to the owl. */
export function buildHero(skin: string): HeroRig {
  const { still, foot, wing, cape, tail, eyes, orbiters = [], ...rest } = (MODELS[skin] ?? owl)();
  const made: THREE.BufferGeometry[] = [];
  const bake = (parts: Part[]) => {
    const geometry = mergeParts(parts);
    made.push(geometry);
    return geometry;
  };
  return {
    ...rest,
    matte: bake(still.matte),
    metal: still.metal ? bake(still.metal) : null,
    glow: still.glow ? bake(still.glow) : null,
    foot: foot ? { at: foot.at, shape: bake(foot.parts) } : null,
    wing: wing ? { at: wing.at, rest: wing.rest, shape: bake(wing.parts) } : null,
    cape: cape ? { at: cape.at, shape: bake(cape.parts) } : null,
    tail: tail ? { at: tail.at, shape: bake(tail.parts), flame: tail.flame ? bake(tail.flame) : null } : null,
    eyes: { at: eyes.at, glow: !!eyes.glow, shape: bake(eyes.parts) },
    orbiters: orbiters.map(bake),
    dispose: () => made.forEach((geometry) => geometry.dispose()),
  };
}

export function scoutShapes(): { shell: THREE.BufferGeometry; lights: THREE.BufferGeometry; dispose(): void } {
  const shell = mergeParts([
    { shape: ball(0.145), color: '#ebf4ff', size: [1, 0.8, 1] },
    { shape: ball(0.092), color: '#0b1930', at: [0, 0, 0.09] },
    ...sides((s): Part[] => [{ shape: tube(0.014, 0.014, 0.1, 8), color: '#94a3b8', at: [s * 0.17, 0.01, 0], turn: [0, 0, Math.PI / 2] }]),
  ]);
  const lights = mergeParts([
    { shape: ball(0.044, 14), color: '#5ffaff', at: [0, 0, 0.17] },
    ...sides((s): Part[] => [{ shape: hoop(0.072, 0.014, 24), color: '#35cfff', at: [s * 0.225, 0.02, 0], turn: [Math.PI / 2, 0, 0] }]),
  ]);
  return { shell, lights, dispose: () => { shell.dispose(); lights.dispose(); } };
}
