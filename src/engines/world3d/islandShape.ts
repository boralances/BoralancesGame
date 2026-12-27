import * as THREE from 'three';
import type { TileKind, World3DLevel } from '@/data/world3dLevels';
import { bridgeSpan } from './circuit';
import { LAVA_WORLDS, MEADOW_WORLDS, TECH_WORLDS, blend, noise, tint, turfOf } from './biome';

type V3 = readonly [number, number, number];
type Mask = (x: number, z: number) => boolean;

/** Collects flat-shaded, vertex-coloured faces. `out` says which way a face looks, so winding never matters. */
class Sculpt {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private inks = new Map<string, THREE.Color>();

  private ink(name: string): THREE.Color {
    let color = this.inks.get(name);
    if (!color) this.inks.set(name, (color = new THREE.Color(name)));
    return color;
  }

  tri(a: V3, b: V3, c: V3, out: V3, ca: string, cb = ca, cc = ca): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
    const sign = (flip ? -1 : 1) / length;
    nx *= sign; ny *= sign; nz *= sign;
    const corners: [V3, string][] = flip ? [[a, ca], [c, cc], [b, cb]] : [[a, ca], [b, cb], [c, cc]];
    for (const [p, name] of corners) {
      this.position.push(p[0], p[1], p[2]);
      this.normal.push(nx, ny, nz);
      this.ink(name).toArray(this.color, this.color.length);
    }
  }

  /** `a`,`b` share the first colour and `c`,`d` the second. Corners run around the face. */
  quad(a: V3, b: V3, c: V3, d: V3, out: V3, from: string, to = from): void {
    this.tri(a, b, c, out, from, from, to);
    this.tri(a, c, d, out, from, to, to);
  }

  box([x, y, z]: V3, [w, h, d]: V3, yaw: number, color: string): void {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (sx: number, sy: number, sz: number): V3 =>
      [x + (sx * w * cos + sz * d * sin) / 2, y + (sy * h) / 2, z + (sz * d * cos - sx * w * sin) / 2];
    this.quad(at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1), [0, 1, 0], color);
    for (const [sx, sz] of SIDES)
      this.quad(
        at(sx - Math.abs(sz), 1, sz - Math.abs(sx)), at(sx + Math.abs(sz), 1, sz + Math.abs(sx)),
        at(sx + Math.abs(sz), -1, sz + Math.abs(sx)), at(sx - Math.abs(sz), -1, sz - Math.abs(sx)),
        [sx * cos + sz * sin, 0, sz * cos - sx * sin], color
      );
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    return geometry;
  }
}

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/**
 * How a region's corner moves when its outline shrinks. `ax,az` and `bx,bz` point out of the cell toward
 * the two sides that meet there. Outer corners move in, inner corners move out, so outlines stay mitred.
 */
function cornerShift(inside: Mask, x: number, z: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const a = inside(x + ax, z + az), b = inside(x + bx, z + bz), ab = inside(x + ax + bx, z + az + bz);
  if (!a && !b) return [-ax - bx, -az - bz];
  if (!a) return ab ? [bx - ax, bz - az] : [-ax, -az];
  if (!b) return ab ? [ax - bx, az - bz] : [-bx, -bz];
  return ab ? [0, 0] : [-ax - bx, -az - bz];
}

interface Rung {
  y: number;
  inset: number;
  color: string;
  /** Uneven edges: how far a vertex may stray in, and down. */
  rough?: number;
  sag?: number;
}

/** The lattice every outline is drawn on: `per` cells to a tile, centred on the origin. */
class Lattice {
  readonly size: number;
  constructor(private art: Sculpt, private grid: number, private per: number) {
    this.size = grid * per;
  }

  mask(tile: (x: number, z: number) => boolean): Mask {
    return (x, z) => tile(Math.floor(x / this.per), Math.floor(z / this.per));
  }

  corner(inside: Mask, x: number, z: number, ax: number, az: number, bx: number, bz: number, { y, inset, rough = 0, sag = 0 }: Rung): V3 {
    const [sx, sz] = cornerShift(inside, x, z, ax, az, bx, bz);
    const px = x + 0.5 + (ax + bx) / 2, pz = z + 0.5 + (az + bz) / 2;
    const move = inset + rough * noise(px, pz, 1);
    return [px / this.per - this.grid / 2 + sx * move, y - sag * noise(px, pz, 2), pz / this.per - this.grid / 2 + sz * move];
  }

  each(inside: Mask, visit: (x: number, z: number) => void): void {
    for (let z = 0; z < this.size; z++) for (let x = 0; x < this.size; x++) if (inside(x, z)) visit(x, z);
  }

  /** Walls between consecutive rungs, all the way around the region. `face` is 1 to look out of it, -1 to look in. */
  wall(inside: Mask, rungs: Rung[], face: 1 | -1, only?: (x: number, z: number, nx: number, nz: number) => boolean): void {
    this.each(inside, (x, z) => {
      for (const [nx, nz] of SIDES) {
        if (inside(x + nx, z + nz) || (only && !only(x, z, nx, nz))) continue;
        for (let i = 1; i < rungs.length; i++) {
          const [from, to] = [rungs[i - 1], rungs[i]];
          const flat = Math.abs(from.y - to.y) < 0.002 && !to.sag;
          this.art.quad(
            this.corner(inside, x, z, nx, nz, -nz, nx, from), this.corner(inside, x, z, nx, nz, nz, -nx, from),
            this.corner(inside, x, z, nx, nz, nz, -nx, to), this.corner(inside, x, z, nx, nz, -nz, nx, to),
            flat ? [0, 1, 0] : [nx * face, 0.01, nz * face], from.color, to.color
          );
        }
      }
    });
  }

  /** A floor over the region, shrunk like the walls. */
  floor(inside: Mask, rung: Rung): void {
    this.each(inside, (x, z) => {
      const at = (sx: number, sz: number) => this.corner(inside, x, z, sx, 0, 0, sz, rung);
      this.art.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), [0, 1, 0], rung.color);
    });
  }
}

const CAP = 0.4775;
const BEVEL = 0.045;
export const GROUND = 0.195;
/** Where the turf ends and the trim collar begins. */
const SEAM = -0.02;
const COLLAR = -0.16;

/** One chamfered tile top. Its underside is never seen, so it is left open. */
function cap(art: Sculpt, x: number, z: number, color: string, side: string): void {
  const at = (sx: number, sz: number, half: number, y: number): V3 => [x + sx * half, y, z + sz * half];
  const top = CAP - BEVEL, shoulder = GROUND - BEVEL;
  art.quad(at(-1, -1, top, GROUND), at(1, -1, top, GROUND), at(1, 1, top, GROUND), at(-1, 1, top, GROUND), [0, 1, 0], color);
  const edge = tint(color, 1.14);
  for (const [nx, nz] of SIDES) {
    const left = [nx - nz, nz + nx], right = [nx + nz, nz - nx];
    art.quad(at(left[0], left[1], top, GROUND), at(right[0], right[1], top, GROUND), at(right[0], right[1], CAP, shoulder), at(left[0], left[1], CAP, shoulder), [nx, 1, nz], edge);
    art.quad(at(left[0], left[1], CAP, shoulder), at(right[0], right[1], CAP, shoulder), at(right[0], right[1], CAP, SEAM), at(left[0], left[1], CAP, SEAM), [nx, 0, nz], side, tint(side, 0.72));
  }
}

interface Hull {
  collar: string;
  strata: string[];
}

function hullColors(level: World3DLevel): Hull {
  const { sideColor, tileColor, wallColor } = level.world;
  switch (level.worldNumber) {
    case 1:
    case 13:
      return { collar: '#5b3a28', strata: ['#9a6545', '#7d5440', '#665058', '#504a5c'] };
    case 7:
      return { collar: '#6b2f49', strata: ['#a5647a', '#86506b', '#66455f', '#4d3a53'] };
    case 4:
      return { collar: '#2f6f9c', strata: ['#a9d8ee', '#6fb0d3', '#4a83ae', '#355f8a'] };
    case 9:
      return { collar: '#5d6f95', strata: ['#cbd8ec', '#a3b4d4', '#7c90b8', '#5c6f9a'] };
    case 10:
      return { collar: '#141a26', strata: ['#4b566b', '#3b4458', '#2d3446', '#232939'] };
    default: {
      const rock = blend(sideColor, wallColor, 0.18);
      return { collar: tint(rock, 0.5), strata: [blend(rock, tileColor, 0.38), blend(rock, tileColor, 0.14), rock, tint(rock, 0.68)] };
    }
  }
}

/** Tapered crags: a faceted underside that hangs lower the further it is from the rim. */
function rockHull(art: Sculpt, grid: number, solid: (x: number, z: number) => boolean, { strata }: Hull): void {
  const per = 2;
  const lattice = new Lattice(art, grid, per);
  const inside = lattice.mask(solid);
  const rim: [number, number][] = [];
  const isRim = (px: number, pz: number) =>
    ![[-1, -1], [0, -1], [-1, 0], [0, 0]].every(([dx, dz]) => inside(px + dx, pz + dz));
  for (let pz = 0; pz <= lattice.size; pz++) for (let px = 0; px <= lattice.size; px++) if (isRim(px, pz)) rim.push([px, pz]);
  const drop = (px: number, pz: number) => {
    let near = Infinity;
    for (const [rx, rz] of rim) near = Math.min(near, Math.hypot(px - rx, pz - rz) / per);
    return near === 0 ? 0.52 + noise(px, pz, 3) * 0.3 : 0.5 + 0.98 * near ** 0.78 + (noise(px, pz, 3) - 0.4) * 0.42;
  };
  const drops = new Map<number, number>();
  const depth = (px: number, pz: number) => {
    const key = pz * (lattice.size + 1) + px;
    let value = drops.get(key);
    if (value === undefined) drops.set(key, (value = drop(px, pz)));
    return value;
  };
  const shade = (y: number, x: number, z: number) => {
    const layer = Math.min(strata.length - 1, Math.max(0, (-y - 0.3) * 1.35 + noise(x, z, 4) * 0.7));
    return tint(strata[Math.floor(layer)], 0.9 + noise(x, z, 5) * 0.2);
  };
  lattice.each(inside, (x, z) => {
    const under = (sx: number, sz: number): V3 => {
      const px = x + (sx + 1) / 2, pz = z + (sz + 1) / 2;
      const [ox, , oz] = lattice.corner(inside, x, z, sx, 0, 0, sz, { y: 0, inset: 0.05, rough: 0.13, color: '' });
      const loose = isRim(px, pz) ? 0 : 0.2;
      return [ox + (noise(px, pz, 6) - 0.5) * loose, COLLAR - depth(px, pz), oz + (noise(px, pz, 7) - 0.5) * loose];
    };
    const [a, b, c, d] = [under(-1, -1), under(1, -1), under(1, 1), under(-1, 1)];
    const face = (p: V3, q: V3, r: V3, salt: number) => art.tri(p, q, r, [0, -1, 0], shade((p[1] + q[1] + r[1]) / 3, x + salt, z));
    if ((x + z) % 2) { face(a, b, c, 0); face(a, c, d, 0.5); } else { face(a, b, d, 0); face(b, c, d, 0.5); }
    for (const [nx, nz] of SIDES) {
      if (inside(x + nx, z + nz)) continue;
      const top = (side: 1 | -1) => lattice.corner(inside, x, z, nx, nz, -nz * side, nx * side, { y: COLLAR, inset: 0.015, color: '' });
      const low = (side: 1 | -1) => under(nx - nz * side, nz + nx * side);
      const [t0, t1, l0, l1] = [top(1), top(-1), low(1), low(-1)];
      const out: V3 = [nx, 0, nz];
      // A knuckle halfway down breaks each side into crags instead of flat boards.
      const bulge = 0.02 + noise(x + nx * 0.3, z + nz * 0.3, 8) * 0.09, at = 0.35 + noise(x, z, 9) * 0.3;
      const mid: V3 = [
        (t0[0] + t1[0] + l0[0] + l1[0]) / 4 + nx * (bulge - 0.05), COLLAR + (Math.min(l0[1], l1[1]) - COLLAR) * at, (t0[2] + t1[2] + l0[2] + l1[2]) / 4 + nz * (bulge - 0.05),
      ];
      art.tri(t0, t1, mid, out, shade(-0.3, x, z + 0.2));
      art.tri(l0, l1, mid, out, shade(-0.75, x + 0.4, z));
      art.tri(t0, l0, mid, out, shade(-0.5, x + 0.2, z));
      art.tri(t1, l1, mid, out, shade(-0.5, x + 0.7, z + 0.3));
    }
  });
}

/** Stepped machine housing: each tier is the outline above it, shrunk, under a line of light. */
function techHull(art: Sculpt, glow: Sculpt, grid: number, solid: (x: number, z: number) => boolean, { strata }: Hull, accent: string): void {
  const per = 4;
  const lattice = new Lattice(art, grid, per), lights = new Lattice(glow, grid, per);
  const tile = lattice.mask(solid);
  const size = lattice.size;
  // Rings from the rim, counting diagonal steps too, so shrunken outlines keep square corners.
  let ring = Array.from({ length: size * size }, (_, i) => (tile(i % size, Math.floor(i / size)) ? 1 : 0));
  let y = COLLAR;
  for (let tier = 0; tier < 6; tier++) {
    const now = ring;
    const inside: Mask = (x, z) => x >= 0 && z >= 0 && x < size && z < size && now[z * size + x] === 1;
    if (!now.includes(1)) break;
    const height = 0.44 - tier * 0.02, panel = strata[Math.min(tier, strata.length - 1)];
    const dark = tint(panel, 0.6);
    lattice.wall(inside, [
      { y, inset: 0.015, color: dark },
      { y: y - 0.05, inset: 0.05, color: dark },
      { y: y - 0.05, inset: 0.02, color: panel },
      { y: y - height + 0.1, inset: 0.04, color: panel },
      { y: y - height, inset: 0.13, color: dark },
    ], 1);
    if (tier % 2 === 0)
      lights.wall(inside, [{ y: y - 0.2, inset: 0.021, color: accent }, { y: y - 0.235, inset: 0.024, color: accent }], 1, (x, z) => (x + z + tier) % 4 < 2);
    y -= height;
    ring = now.map((on, i) => {
      const x = i % size, z = Math.floor(i / size);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, z + dz)) return 0;
      return on;
    });
  }
}

/** Pointed tufts hanging over the collar: grass, petals or snow. */
function fringe(art: Sculpt, level: World3DLevel, land: (x: number, z: number) => boolean, color: string): void {
  const o = (level.gridSize - 1) / 2;
  level.tiles.forEach((row, j) => row.forEach((_, i) => {
    if (!land(i, j)) return;
    for (const [nx, nz] of SIDES) {
      if ((level.tiles[j + nz]?.[i + nx] ?? 'void') !== 'void') continue;
      const count = 5, step = (CAP * 2) / count;
      for (let k = 0; k < count; k++) {
        const from = -CAP + k * step, salt = i * 7 + j * 13 + k;
        const at = (along: number, y: number, out: number): V3 => [i - o + nx * out - nz * along, y, j - o + nz * out + nx * along];
        const tip = 0.09 + noise(salt, nx + nz * 2, 11) * 0.12;
        art.tri(at(from, SEAM + 0.01, CAP), at(from + step, SEAM + 0.01, CAP), at(from + step / 2, SEAM - tip, CAP + 0.012), [nx, 0, nz], tint(color, 0.85 + (k % 2) * 0.16));
      }
    }
  }));
}

/** A stone channel around the liquid, only where it meets something dry. It stops flush at open edges. */
function basin(art: Sculpt, glow: Sculpt, level: World3DLevel, lava: boolean, stone: string): void {
  const o = (level.gridSize - 1) / 2;
  const kind = (x: number, z: number): TileKind => level.tiles[z]?.[x] ?? 'void';
  const dry = (x: number, z: number) => !['water', 'void'].includes(kind(x, z));
  const [top, inner] = [blend(stone, '#ffffff', lava ? 0.1 : 0.3), tint(stone, 0.62)];
  level.tiles.forEach((row, j) => row.forEach((here, i) => {
    if (here !== 'water') return;
    for (const [nx, nz] of SIDES) {
      if (!dry(i + nx, j + nz)) continue;
      // End of the kerb on one side: mitred into the next kerb, wrapped around a corner of land, or cut square.
      const end = (s: 1 | -1) => {
        const tx = -nz * s, tz = nx * s;
        const beside = kind(i + tx, j + tz), corner = kind(i + nx + tx, j + nz + tz);
        const bend = beside === 'water' ? (corner === 'water' ? 1 : 0) : beside === 'void' ? 0 : -1;
        const open = beside === 'void' || (beside === 'water' && corner === 'void');
        return { tx, tz, bend, open };
      };
      const ends = [end(1), end(-1)];
      const at = ({ tx, tz, bend }: (typeof ends)[number], inset: number, y: number): V3 =>
        [i - o + nx * (0.5 - inset) + tx * (0.5 + bend * inset), y, j - o + nz * (0.5 - inset) + tz * (0.5 + bend * inset)];
      const profile: [number, number, string][] = [[0, SEAM, stone], [0, 0.075, stone], [0.085, 0.075, top], [0.115, 0.045, top], [0.115, -0.2, inner]];
      for (let k = 1; k < profile.length; k++) {
        const [[i0, y0], [i1, y1, color]] = [profile[k - 1], profile[k]];
        const out: V3 = k === 1 ? [nx, 0, nz] : k === 2 ? [0, 1, 0] : [-nx, 0.5, -nz];
        art.quad(at(ends[0], i0, y0), at(ends[1], i0, y0), at(ends[1], i1, y1), at(ends[0], i1, y1), out, k === 1 ? tint(stone, 0.35) : color);
      }
      for (const e of ends)
        if (e.open) art.quad(at(e, 0, SEAM), at(e, 0, 0.075), at(e, 0.115, 0.045), at(e, 0.115, -0.2), [e.tx, 0, e.tz], stone);
      if (lava) glow.quad(at(ends[0], 0.118, 0.02), at(ends[1], 0.118, 0.02), at(ends[1], 0.118, -0.06), at(ends[0], 0.118, -0.06), [-nx, 0, -nz], '#ff9a2e', '#ffd166');
    }
  }));
}

/** A shaft that fades to black, with broken ledges where it bites into the neighbouring ground. */
function pits(art: Sculpt, glow: Sculpt, level: World3DLevel, rock: string, turf: string): void {
  const kind = (x: number, z: number): TileKind => level.tiles[z]?.[x] ?? 'void';
  const hole = (x: number, z: number) => kind(x, z) === 'gap' || kind(x, z) === 'bridge';
  const lattice = new Lattice(art, level.gridSize, 3);
  const inside = lattice.mask(hole);
  const lip = tint(rock, 0.95), deep = '#05060b';
  lattice.wall(inside, [
    { y: -0.03, inset: 0, color: lip },
    { y: -0.05, inset: 0.05, rough: 0.09, sag: 0.05, color: tint(rock, 0.7) },
    { y: -0.24, inset: 0.09, rough: 0.09, sag: 0.05, color: tint(rock, 0.34) },
    { y: -0.5, inset: 0.15, rough: 0.05, color: tint(rock, 0.1) },
    { y: -0.86, inset: 0.24, color: deep },
  ], -1);
  lattice.floor(inside, { y: -0.86, inset: 0.24, color: deep });
  const o = (level.gridSize - 1) / 2;
  level.tiles.forEach((row, j) => row.forEach((here, i) => {
    if (!hole(i, j)) return;
    for (const [nx, nz] of SIDES) {
      const next = kind(i + nx, j + nz);
      if (hole(i + nx, j + nz) || next === 'void') continue;
      const at = (along: number, y: number, inset: number): V3 =>
        [i - o + nx * (0.5 - inset) - nz * along, y, j - o + nz * (0.5 - inset) + nx * along];
      if (next !== 'water')
        for (let k = 0; k < 4; k++) {
          const salt = i * 5 + j * 11 + nx * 3 + nz + k * 0.37;
          const reach = 0.07 + noise(salt, k, 12) * 0.13, wide = 0.13 + noise(salt, k, 13) * 0.12;
          const [x, y, z] = at(-0.36 + k * 0.24, 0.015 + noise(salt, k, 14) * 0.07, reach / 2 - 0.02);
          art.box([x, y, z], nx ? [reach, 0.13, wide] : [wide, 0.13, reach], (noise(salt, k, 15) - 0.5) * 0.7, k % 2 ? turf : lip);
        }
      // Short amber dashes along the lip.
      if (here === 'gap')
        for (let k = -1; k <= 1; k++)
          glow.quad(at(k * 0.27 - 0.07, -0.005, 0.03), at(k * 0.27 + 0.07, -0.005, 0.03), at(k * 0.27 + 0.055, -0.115, 0.13), at(k * 0.27 - 0.055, -0.115, 0.13), [-nx, 0.6, -nz], '#ffa62b', '#c2410c');
    }
    if (here === 'bridge') {
      // Projector posts at both ends of the crossing.
      const { dx, dz } = bridgeSpan(level, { x: i, z: j });
      for (const end of [-1, 1])
        for (const side of [-1, 1]) {
          const px = i - o + dx * end * 0.455 - dz * side * 0.455, pz = j - o + dz * end * 0.455 + dx * side * 0.455;
          art.box([px, 0.07, pz], [0.075, 0.34, 0.075], 0, '#5b6c8c');
          glow.box([px, 0.253, pz], [0.05, 0.024, 0.05], 0, '#7df3ff');
        }
    }
  }));
}

export interface IslandShape {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
}

/** The whole diorama in two meshes: turf caps, a recessed trim collar and a tapered hull, plus basins and pits. */
export function sculptIsland(level: World3DLevel): IslandShape {
  const art = new Sculpt(), glow = new Sculpt();
  const { worldNumber, world, gridSize } = level;
  const o = (gridSize - 1) / 2;
  const kind = (x: number, z: number): TileKind => level.tiles[z]?.[x] ?? 'void';
  const ground = (x: number, z: number) => kind(x, z) !== 'void';
  const land = (x: number, z: number) => !['void', 'water', 'gap', 'bridge'].includes(kind(x, z));
  const tech = TECH_WORLDS.includes(worldNumber), lava = LAVA_WORLDS.includes(worldNumber);
  const turf = turfOf(level), hull = hullColors(level);

  level.tiles.forEach((row, j) => row.forEach((tile, i) => {
    if (!land(i, j)) return;
    const color = tile === 'goal' ? '#ffb735' : tint(turf, ((i + j) % 2 ? 0.84 : 1) + noise(i, j, 16) * 0.05);
    cap(art, i - o, j - o, color, tint(tile === 'goal' ? '#d98a1c' : turf, 0.56));
  }));

  const plain = new Lattice(art, gridSize, 1);
  plain.floor(land, { y: SEAM, inset: 0, color: tint(hull.collar, 0.7) });
  plain.wall(ground, [
    { y: SEAM, inset: 0, color: hull.collar },
    { y: SEAM, inset: 0.065, color: hull.collar },
    { y: COLLAR, inset: 0.065, color: tint(hull.collar, 0.8) },
    { y: COLLAR, inset: 0.015, color: tint(hull.strata[0], 0.8) },
  ], 1);
  if (tech) {
    new Lattice(glow, gridSize, 1).wall(ground, [{ y: -0.07, inset: 0.06, color: world.accentColor }, { y: -0.105, inset: 0.06, color: world.accentColor }], 1);
    techHull(art, glow, gridSize, ground, hull, tint(world.accentColor, 0.8));
  } else rockHull(art, gridSize, ground, hull);
  if (MEADOW_WORLDS.includes(worldNumber)) fringe(art, level, land, tint(turf, 0.62));
  if (worldNumber === 4) fringe(art, level, land, '#f4fbff');

  basin(art, glow, level, lava, lava ? '#3a2c33' : tech ? blend(world.sideColor, '#8fa3b8', 0.4) : blend(hull.strata[0], '#c9c2b4', 0.45));
  pits(art, glow, level, hull.strata[0], tint(turf, 0.7));
  return { solid: art.geometry(), glow: glow.geometry() };
}
