/** Rules for the aim trainer. The canvas only draws what this returns. */
export type AimKind = 'gizmo' | 'vertex' | 'pin';

export interface AimTarget {
  kind: AimKind;
  /** 0 to 1 across the pad. */
  x: number;
  y: number;
  /** Clickable radius in CSS pixels. */
  radius: number;
  /** Axis of a gizmo handle or colour of a pin. */
  variant: number;
  bornAt: number;
}

export interface AimRun {
  hits: number;
  misses: number;
  reactionMs: number;
}

export const AIM_SECONDS = 30;
export const AIM_KINDS: { id: AimKind; label: string }[] = [
  { id: 'gizmo', label: 'Gizmo handles' },
  { id: 'vertex', label: 'Vertices' },
  { id: 'pin', label: 'Blueprint pins' },
];
const RADIUS: Record<AimKind, number> = { gizmo: 20, vertex: 13, pin: 15 };
const MARGIN = 0.1;
const MIN_JUMP = 0.22;

/** A new target well away from the last one. Vertices and pins take turns with gizmo handles. */
export function nextTarget(now: number, last?: AimTarget, random: () => number = Math.random): AimTarget {
  const kind = AIM_KINDS[Math.floor(random() * AIM_KINDS.length)].id;
  const place = () => MARGIN + random() * (1 - 2 * MARGIN);
  let x = place();
  let y = place();
  for (let i = 0; last && i < 20 && Math.hypot(x - last.x, y - last.y) < MIN_JUMP; i++) {
    x = place();
    y = place();
  }
  return { kind, x, y, radius: RADIUS[kind], variant: Math.floor(random() * 3), bornAt: now };
}

export const isAimHit = (target: AimTarget, px: number, py: number, width: number, height: number): boolean =>
  Math.hypot(px - target.x * width, py - target.y * height) <= target.radius;

export function aimStats({ hits, misses, reactionMs }: AimRun, seconds: number) {
  return {
    hitsPerSecond: seconds > 0 ? hits / seconds : 0,
    accuracy: hits + misses ? (hits / (hits + misses)) * 100 : 100,
    reactionMs: hits ? reactionMs / hits : 0,
  };
}

/** Small rewards for practice, so drills never outpace lessons. */
export const aimReward = (run: AimRun) => {
  const clean = Math.max(0, run.hits - run.misses);
  return { xp: Math.min(40, clean), gems: Math.min(5, Math.floor(clean / 8)) };
};
export const clickReward = (clicks: number, seconds: number) =>
  seconds < 5 ? { xp: 0, gems: 0 } : { xp: Math.min(25, Math.floor(clicks / 5)), gems: Math.min(3, Math.floor(clicks / 40)) };

export interface Rhythm {
  /** 0 to 100. 100 means evenly spaced clicks. */
  steadiness: number;
  averageMs: number;
}

/** How even the gaps between clicks are, from their spread around the average. */
export function clickRhythm(times: number[]): Rhythm | null {
  if (times.length < 4) return null;
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const averageMs = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const spread = Math.sqrt(gaps.reduce((sum, g) => sum + (g - averageMs) ** 2, 0) / gaps.length);
  return { steadiness: Math.round(Math.max(0, 1 - spread / averageMs) * 100), averageMs };
}
