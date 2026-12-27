/**
 * The world behind Play in 3D, in Unreal units: 1 unit is 1 cm and Z points up.
 * Add Impulse is read as Unreal's "Vel Change": the vector is added to the velocity in cm/s,
 * so (0, 0, 500) peaks near 128 cm whatever the actor weighs.
 */
export type Vec3 = [number, number, number];

export const GRAVITY = 980;
/** Scene units per Unreal unit: one scene unit is one metre. */
export const SCENE_SCALE = 0.01;
const GLIDE_SECONDS = 0.35;
const BOUNCE = 0.38;
/** Slower landings settle instead of bouncing. */
const MIN_BOUNCE_SPEED = 160;
const FLOOR_FRICTION = 7;
const STEP = 1 / 120;
const LIMIT = 1e6;

/** Course nodes work outside a course too: one tile is 100 units and the second lane is 150 away. */
const COURSE_MOVES: Record<string, Vec3> = {
  runner_step: [100, 0, 0],
  runner_back: [-100, 0, 0],
  runner_dash: [300, 0, 0],
  runner_jump: [200, 0, 90],
};

const clean = (value: number) => (Number.isFinite(value) ? Math.max(-LIMIT, Math.min(LIMIT, value)) : 0);
const near = (a: Vec3, b: Vec3) => a.every((value, i) => Math.abs(value - b[i]) < 0.01);

export class PieWorld {
  position: Vec3 = [0, 0, 0];
  velocity: Vec3 = [0, 0, 0];
  grounded = true;
  /** Height of the surface under the actor. The arena raises it over a platform. */
  floor = 0;
  /** Speed of the latest floor hit. The view reads it to squash the actor, then clears it. */
  impact = 0;
  private glide: { from: Vec3; to: Vec3; time: number } | null = null;

  constructor(private readonly instantMoves = false) {}

  get gliding(): boolean {
    return this.glide !== null;
  }

  /** Where the graph believes the actor is: a move counts as done the moment it is ordered. */
  get location(): Vec3 {
    return this.glide ? [...this.glide.to] : [...this.position];
  }

  /** Puts the actor somewhere at rest, without a visible move. */
  place(at: Vec3): void {
    this.position = [...at];
    this.velocity = [0, 0, 0];
    this.floor = at[2];
    this.grounded = true;
    this.impact = 0;
    this.glide = null;
  }

  addImpulse(x: number, y: number, z: number): void {
    if (this.glide) {
      this.position = [...this.glide.to];
      this.glide = null;
    }
    this.velocity = [
      clean(this.velocity[0] + clean(x)),
      clean(this.velocity[1] + clean(y)),
      clean(this.velocity[2] + clean(z)),
    ];
    if (this.velocity[2] > 0) this.grounded = false;
  }

  setLocation(x: number, y: number, z: number): void {
    const to: Vec3 = [clean(x), clean(y), clean(z)];
    this.velocity = [0, 0, 0];
    this.grounded = false;
    // A graph that sets the same spot every Tick must arrive there, not restart its move each frame.
    if (this.glide && near(this.glide.to, to)) return;
    if (this.instantMoves || near(this.position, to)) {
      this.position = to;
      this.glide = null;
      return;
    }
    this.glide = { from: [...this.position], to, time: 0 };
  }

  /** Returns false for the one course node that does not move the actor. */
  runCourseAction(kind: string): boolean {
    const [x, y, z] = this.location;
    if (kind === 'runner_lane') {
      this.setLocation(x, y > 75 ? 0 : 150, z);
      return true;
    }
    const move = COURSE_MOVES[kind];
    if (!move) return false;
    this.setLocation(x + move[0], y + move[1], z + move[2]);
    return true;
  }

  step(seconds: number): void {
    let left = Math.min(Math.max(seconds, 0), 0.1);
    while (left > 1e-6) {
      const dt = Math.min(STEP, left);
      left -= dt;
      this.advance(dt);
    }
  }

  private advance(dt: number): void {
    if (this.glide) {
      const { from, to } = this.glide;
      this.glide.time += dt;
      const t = Math.min(1, this.glide.time / GLIDE_SECONDS);
      const ease = 1 - (1 - t) ** 3;
      this.position = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * ease) as Vec3;
      if (t === 1) this.glide = null;
      return;
    }
    const { position, velocity } = this;
    // The average of the old and new speed keeps the arc exact at any frame rate.
    const fall = velocity[2] - GRAVITY * dt;
    position[0] += velocity[0] * dt;
    position[1] += velocity[1] * dt;
    position[2] += ((velocity[2] + fall) / 2) * dt;
    velocity[2] = fall;
    if (position[2] > this.floor) {
      this.grounded = false;
      return;
    }
    position[2] = this.floor;
    if (!this.grounded) this.impact = Math.max(this.impact, -fall);
    if (-fall > MIN_BOUNCE_SPEED) {
      velocity[2] = -fall * BOUNCE;
      velocity[0] *= 0.75;
      velocity[1] *= 0.75;
      return;
    }
    velocity[2] = 0;
    this.grounded = true;
    const drag = Math.exp(-FLOOR_FRICTION * dt);
    velocity[0] = Math.abs(velocity[0]) < 1 ? 0 : velocity[0] * drag;
    velocity[1] = Math.abs(velocity[1]) < 1 ? 0 : velocity[1] * drag;
  }
}

/** Unreal is left-handed with Z up; swapping Y and Z gives Three.js its right-handed, Y-up view. */
export function toScene([x, y, z]: Vec3): Vec3 {
  return [x * SCENE_SCALE, z * SCENE_SCALE, y * SCENE_SCALE];
}
