import { BufferAttribute, BufferGeometry, Color, SRGBColorSpace } from 'three';
import type { ImportedGeometry } from './types';

export const IMPORT_LIMITS = {
  /** Every vertex fits a 16-bit index. */
  vertices: 65_535,
  triangles: 100_000,
  /** Encoded characters of all different models in one scene. */
  sceneChars: 6_000_000,
};

const POSITION_STEPS = 32_767;
const NORMAL_STEPS = 127;

export interface RawGeometry {
  /** Centred, every coordinate from -1 to 1. */
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  /** sRGB, 0 to 255. */
  colors: ArrayLike<number> | null;
  indices: ArrayLike<number>;
}

const byteLength = (vertices: number, triangles: number, colored: boolean) =>
  vertices * (colored ? 12 : 9) + triangles * 6;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Layout: positions int16, indices uint16, normals int8, colours uint8. 16-bit data first keeps it aligned. */
function views(buffer: ArrayBuffer, vertices: number, triangles: number, colored: boolean) {
  const normalsAt = vertices * 6 + triangles * 6;
  return {
    positions: new Int16Array(buffer, 0, vertices * 3),
    indices: new Uint16Array(buffer, vertices * 6, triangles * 3),
    normals: new Int8Array(buffer, normalsAt, vertices * 3),
    colors: colored ? new Uint8Array(buffer, normalsAt + vertices * 3, vertices * 3) : null,
  };
}

/** Packs geometry into one immutable string, so undo steps and copies share it. */
export function encodeGeometry(raw: RawGeometry): ImportedGeometry {
  const vertices = raw.positions.length / 3;
  const triangles = raw.indices.length / 3;
  const colored = raw.colors !== null;
  const buffer = new ArrayBuffer(byteLength(vertices, triangles, colored));
  const out = views(buffer, vertices, triangles, colored);
  for (let i = 0; i < vertices * 3; i++) {
    out.positions[i] = Math.round(raw.positions[i] * POSITION_STEPS);
    out.normals[i] = Math.round(raw.normals[i] * NORMAL_STEPS);
    if (out.colors) out.colors[i] = raw.colors![i];
  }
  out.indices.set(raw.indices);
  return { vertices, triangles, colored, data: toBase64(new Uint8Array(buffer)) };
}

/** Returns null when the data does not match its own description. */
function unpack({ vertices, triangles, colored, data }: ImportedGeometry) {
  const size = byteLength(vertices, triangles, colored);
  if (data.length !== Math.ceil(size / 3) * 4) return null;
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    return null;
  }
  if (binary.length !== size) return null;
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const parts = views(bytes.buffer, vertices, triangles, colored);
  return parts.indices.every((index) => index < vertices) ? parts : null;
}

/** For untrusted files: the counts are in range, the length fits and no index points outside. */
export function isValidGeometry(geometry: ImportedGeometry): boolean {
  const inRange = (count: number, max: number) => Number.isInteger(count) && count >= 1 && count <= max;
  return (
    inRange(geometry.vertices, IMPORT_LIMITS.vertices) &&
    inRange(geometry.triangles, IMPORT_LIMITS.triangles) &&
    unpack(geometry) !== null
  );
}

export function decodeGeometry(encoded: ImportedGeometry): BufferGeometry {
  const parts = unpack(encoded);
  const geometry = new BufferGeometry();
  if (!parts) return geometry;
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(parts.positions, (v) => v / POSITION_STEPS), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(parts.normals, (v) => v / NORMAL_STEPS), 3));
  geometry.normalizeNormals();
  if (parts.colors) {
    const linear = new Float32Array(parts.colors.length);
    const color = new Color();
    for (let i = 0; i < linear.length; i += 3) {
      color.setRGB(parts.colors[i] / 255, parts.colors[i + 1] / 255, parts.colors[i + 2] / 255, SRGBColorSpace);
      color.toArray(linear, i);
    }
    geometry.setAttribute('color', new BufferAttribute(linear, 3));
  }
  geometry.setIndex(new BufferAttribute(parts.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Encoded characters of the different models in use. Copies share theirs. */
export const geometryChars = (used: Iterable<ImportedGeometry | undefined>) =>
  [...new Set([...used].map((g) => g?.data ?? ''))].reduce((sum, data) => sum + data.length, 0);
