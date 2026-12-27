import type { PieWorld, Vec3 } from './pieWorld';

// The rules of every arena. This file also runs inside exported games. vmSource.ts holds its compiled
// text, so keep it free of runtime imports and run "node src/ue5-tests.cjs --write-vm" after every change.
// Units are Unreal units, X is forward and Z points up.

export type ArenaId = 'free' | 'crystals' | 'targets' | 'platforms';
export type OverlapTag = 'Crystal' | 'Hazard' | 'Goal';
export type ArenaNote = 'crystal' | 'target' | 'hit' | 'fell' | 'won' | 'lost';

/** Something that swings around a point: `range` to each side, once every `period` seconds. */
export interface Mover {
  at: Vec3;
  axis: 0 | 1 | 2;
  range: number;
  period: number;
  /** Where in its swing it starts, from 0 to 1. */
  phase: number;
}

export interface PlatformSpec extends Mover {
  /** Length along X and Y. `at` is the middle of its top side. */
  size: [number, number];
}

export interface ArenaPreset {
  id: ArenaId;
  label: string;
  goalText: string;
  /** Which nodes matter here. */
  hint: string;
  start: Vec3;
  crystals: Vec3[];
  drones: Mover[];
  goal: Vec3 | null;
  platforms: PlatformSpec[];
  /** Touching the floor sends the actor back to the start. */
  pit: boolean;
}

/** Things to aim for in the Free Stage. The last two crystals need a jump. They never affect a test. */
export const CRYSTALS: Vec3[] = [
  [300, 0, 95],
  [600, 0, 95],
  [0, 300, 95],
  [0, -300, 95],
  [0, 0, 260],
  [450, 150, 250],
];
export const TARGETS: Vec3[] = [
  [300, 0, 0],
  [600, 0, 0],
  [0, 300, 0],
  [0, -300, 0],
];

const still = (at: Vec3): Mover => ({ at, axis: 0, range: 0, period: 1, phase: 0 });
const patrol = (x: number, z: number, range: number, period: number, phase: number, y = 0): Mover => ({
  at: [x, y, z],
  axis: 1,
  range,
  period,
  phase,
});

export const ARENAS: ArenaPreset[] = [
  {
    id: 'free',
    label: 'Free Stage',
    goalText: '',
    hint: '',
    start: [0, 0, 0],
    crystals: CRYSTALS,
    drones: [],
    goal: null,
    platforms: [],
    pit: false,
  },
  {
    id: 'crystals',
    label: 'Crystal Runner',
    goalText: 'Collect all 6 crystals, then stand on the goal pad. A drone costs a life.',
    hint: 'Wire Input Right to Step forward and Input Lane to Switch lane. Event ActorBeginOverlap tells you what you touched.',
    start: [0, 0, 0],
    crystals: [
      [200, 0, 95],
      [300, 150, 95],
      [500, 150, 95],
      [600, 0, 95],
      [800, 0, 95],
      [900, 150, 95],
    ],
    drones: [patrol(400, 90, 170, 3.6, 0.25, 75), patrol(700, 90, 170, 3, 0.6, 75)],
    goal: [1100, 0, 0],
    platforms: [],
    pit: false,
  },
  {
    id: 'targets',
    label: 'Target Range',
    goalText: 'Shoot down all 5 drones. One flies high, so jump and fire.',
    hint: 'Wire Input Collect to Spawn Energy Pulse and InputAction Jump to Add Impulse.',
    start: [0, 0, 0],
    crystals: [],
    drones: [
      patrol(450, 110, 180, 3.4, 0.1),
      patrol(650, 110, 260, 4.2, 0.45),
      patrol(850, 235, 160, 5, 0.3),
      patrol(1050, 110, 320, 4.6, 0.8),
      patrol(1250, 110, 220, 3, 0.6),
    ],
    goal: null,
    platforms: [],
    pit: false,
  },
  {
    id: 'platforms',
    label: 'Moving Platforms',
    goalText: 'Jump across the platforms to the goal pad. The floor sends you back.',
    hint: 'Wire InputAction Jump to Add Impulse (215, 0, 480). Timeline Lerp with Lerp (Vector) and Set Actor Location makes smooth moves.',
    start: [0, 0, 100],
    crystals: [],
    drones: [],
    goal: [1200, 0, 150],
    platforms: [
      { ...still([0, 0, 100]), size: [260, 260] },
      { at: [300, 0, 100], axis: 1, range: 170, period: 5, phase: 0, size: [220, 240] },
      { at: [600, 0, 120], axis: 2, range: 45, period: 4, phase: 0.5, size: [220, 240] },
      { at: [900, 0, 120], axis: 1, range: 170, period: 6, phase: 0.5, size: [220, 240] },
      { ...still([1200, 0, 150]), size: [280, 280] },
    ],
    pit: true,
  },
];

export const arenaPreset = (id: string): ArenaPreset => ARENAS.find((arena) => arena.id === id) ?? ARENAS[0];

export function moverAt({ at, axis, range, period, phase }: Mover, time: number): Vec3 {
  const spot: Vec3 = [...at];
  spot[axis] += range * Math.sin(Math.PI * 2 * (time / period + phase));
  return spot;
}

/* ---------- Touching ---------- */

/** An upright cylinder around the actor's feet. low and high are heights of the other thing's centre. */
interface Shape {
  radius: number;
  low: number;
  high: number;
}

const HEIGHT = 180;
const REACH = 55;
const SHAPES: Record<OverlapTag, Shape> = {
  Crystal: { radius: REACH, low: -20, high: HEIGHT + 20 },
  Hazard: { radius: 60, low: -30, high: HEIGHT + 30 },
  Goal: { radius: 70, low: -30, high: 12 },
};

const gap = (from: Vec3, to: Vec3): Vec3 => [to[0] - from[0], to[1] - from[1], to[2] - from[2]];

/** Whether something that moves from a to b, seen from the actor's feet, enters the shape on its way. */
function crosses(a: Vec3, b: Vec3, { radius, low, high }: Shape): boolean {
  const [dx, dy, dz] = gap(a, b);
  let first = 0;
  let last = 1;
  if (Math.abs(dz) < 1e-9) {
    if (a[2] <= low || a[2] >= high) return false;
  } else {
    const [enter, leave] = [(low - a[2]) / dz, (high - a[2]) / dz].sort((p, q) => p - q);
    first = Math.max(first, enter);
    last = Math.min(last, leave);
    if (first >= last) return false;
  }
  const flat = dx * dx + dy * dy;
  const nearest = flat ? -(a[0] * dx + a[1] * dy) / flat : 0;
  const t = Math.min(last, Math.max(first, nearest));
  return Math.hypot(a[0] + dx * t, a[1] + dy * t) < radius;
}

/** Marks every Free Stage crystal touched by the actor's body, and returns whether there was a new one. */
export function reachCrystals(actor: Vec3, taken: Set<number>): boolean {
  const before = taken.size;
  CRYSTALS.forEach((crystal, i) => {
    const seen = gap(actor, crystal);
    if (crosses(seen, seen, SHAPES.Crystal)) taken.add(i);
  });
  return taken.size > before;
}

export const onTarget = ([x, y, z]: Vec3, [tx, ty]: Vec3): boolean => z < 5 && Math.hypot(tx - x, ty - y) < REACH;

/* ---------- The game ---------- */

export interface Zone {
  tag: OverlapTag;
  mover: Mover;
  position: Vec3;
  previous: Vec3;
  touching: boolean;
  /** Collected or shot down. */
  gone: boolean;
}

export interface Pulse {
  position: Vec3;
  left: number;
}

export interface Burst {
  at: Vec3;
  age: number;
  kind: 'crystal' | 'target' | 'hit';
}

export interface ArenaEvents {
  /** The actor began to touch something. Fires once until it leaves. */
  overlap(tag: OverlapTag): void;
  /** For sounds and messages. */
  note(note: ArenaNote): void;
}

const ARENA_STEP = 1 / 120;
const LONGEST_FRAME = 0.1;
export const DRONE_RADIUS = 45;
const PULSE_RADIUS = 14;
const PULSE_SPEED = 1700;
const PULSE_SECONDS = 1.4;
const PULSE_HEIGHT = 110;
/** A graph that fires on every Tick keeps only the newest pulses. */
export const PULSE_LIMIT = 24;
export const BURST_SECONDS = 0.55;
const LIVES = 3;
/** After a hit, no other drone costs a life for this long. */
const SAFE_SECONDS = 1;
const CRYSTAL_POINTS = 50;
const TARGET_POINTS = 100;

export class PieArena {
  readonly preset: ArenaPreset;
  readonly crystals: Zone[];
  readonly drones: Zone[];
  readonly goal: Zone | null;
  readonly platforms: { spec: PlatformSpec; position: Vec3; previous: Vec3 }[];
  pulses: Pulse[] = [];
  bursts: Burst[] = [];
  outcome: 'playing' | 'won' | 'lost' = 'playing';
  time = 0;
  score = 0;
  lives = LIVES;
  /** Pulses fired so far. */
  shots = 0;
  falls = 0;
  private safeUntil = 0;
  private last: Vec3;
  private rider = -1;

  constructor(
    id: ArenaId,
    private readonly world: PieWorld,
    private readonly events: ArenaEvents
  ) {
    this.preset = arenaPreset(id);
    const zone = (tag: OverlapTag, mover: Mover): Zone => {
      const position = moverAt(mover, 0);
      return { tag, mover, position, previous: position, touching: false, gone: false };
    };
    this.crystals = this.preset.crystals.map((at) => zone('Crystal', still(at)));
    this.drones = this.preset.drones.map((mover) => zone('Hazard', mover));
    this.goal = this.preset.goal && zone('Goal', still(this.preset.goal));
    this.platforms = this.preset.platforms.map((spec) => {
      const position = moverAt(spec, 0);
      return { spec, position, previous: position };
    });
    world.place(this.preset.start);
    this.last = [...world.position];
    this.rider = this.support();
  }

  get collected(): number {
    return this.crystals.filter((crystal) => crystal.gone).length;
  }

  get destroyed(): number {
    return this.drones.filter((drone) => drone.gone).length;
  }

  /** The score line. The Free Stage only counts its crystals. */
  get hud(): string {
    const crystals = this.crystals.length ? [`Crystals ${this.collected}/${this.crystals.length}`] : [];
    if (this.preset.id === 'free') return crystals.join('');
    if (this.preset.pit) return `Falls ${this.falls}`;
    return [
      `Score ${this.score}`,
      ...(this.drones.length ? [`Lives ${this.lives}`] : []),
      ...crystals,
      ...(this.preset.id === 'targets' ? [`Drones ${this.destroyed}/${this.drones.length}`] : []),
    ].join('  ');
  }

  /** Fires a pulse forward, which is +X: the actor itself never turns. */
  spawnPulse(): void {
    const [x, y, z] = this.world.position;
    this.shots++;
    this.pulses.push({ position: [x, y, z + PULSE_HEIGHT], left: PULSE_SECONDS });
    if (this.pulses.length > PULSE_LIMIT) this.pulses.shift();
  }

  /** One frame of the game: first the graph, then the world. A lost game stands still. */
  frame(vm: { tick(dt: number): void }, seconds: number): void {
    if (this.outcome === 'lost') return;
    vm.tick(seconds);
    this.step(seconds);
  }

  /** Small fixed steps, so a slow frame plays the same game as many fast ones. */
  step(seconds: number): void {
    let left = Math.min(Math.max(seconds, 0), LONGEST_FRAME);
    while (left > 1e-6 && this.outcome !== 'lost') {
      const dt = Math.min(ARENA_STEP, left);
      left -= dt;
      this.advance(dt);
    }
  }

  private advance(dt: number): void {
    this.time += dt;
    this.movePlatforms();
    this.world.step(dt);
    if (this.preset.pit && !this.world.gliding && this.world.position[2] <= 0) this.respawn();
    for (const drone of this.drones) {
      drone.previous = drone.position;
      drone.position = moverAt(drone.mover, this.time);
    }
    for (const burst of this.bursts) burst.age += dt;
    this.bursts = this.bursts.filter((burst) => burst.age < BURST_SECONDS);
    this.movePulses(dt);
    this.findOverlaps();
    this.checkWin();
  }

  private movePlatforms(): void {
    const { world, platforms } = this;
    for (const platform of platforms) {
      platform.previous = platform.position;
      platform.position = moverAt(platform.spec, this.time);
    }
    const ride = world.grounded && !world.gliding ? platforms[this.rider] : undefined;
    if (ride) world.position = gap(ride.previous, [0, 1, 2].map((i) => world.position[i] + ride.position[i]) as Vec3);
    this.rider = this.support();
  }

  /** Finds the highest platform under the actor and makes it the floor. Platforms can be jumped through from below. */
  private support(): number {
    const { world, platforms } = this;
    const [x, y, z] = world.position;
    let found = -1;
    world.floor = 0;
    platforms.forEach(({ spec, position, previous }, i) => {
      if (Math.abs(x - position[0]) > spec.size[0] / 2 || Math.abs(y - position[1]) > spec.size[1] / 2) return;
      if (z < Math.min(position[2], previous[2]) - 1 || position[2] < world.floor) return;
      world.floor = position[2];
      found = i;
    });
    return found;
  }

  private respawn(): void {
    this.falls++;
    this.world.place(this.preset.start);
    this.last = [...this.world.position];
    this.rider = this.support();
    this.events.note('fell');
  }

  private movePulses(dt: number): void {
    this.pulses = this.pulses.filter((pulse) => {
      const from = pulse.position;
      const to: Vec3 = [from[0] + PULSE_SPEED * dt, from[1], from[2]];
      pulse.position = to;
      pulse.left -= dt;
      // The whole stretch counts, seen from each drone, because both of them move.
      let hit: { drone: Zone; t: number } | null = null;
      for (const drone of this.drones) {
        if (drone.gone) continue;
        const a = gap(drone.previous, from);
        const d = gap(a, gap(drone.position, to));
        const length = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
        const t = length ? Math.min(1, Math.max(0, -(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / length)) : 0;
        const distance = Math.hypot(a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t);
        if (distance < DRONE_RADIUS + PULSE_RADIUS && (!hit || t < hit.t)) hit = { drone, t };
      }
      if (!hit) return pulse.left > 0;
      hit.drone.gone = true;
      hit.drone.touching = false;
      this.score += TARGET_POINTS;
      this.burst(hit.drone.position, 'target');
      this.events.note('target');
      return false;
    });
  }

  private findOverlaps(): void {
    const from = this.last;
    const to: Vec3 = [...this.world.position];
    this.last = to;
    const begun: Zone[] = [];
    for (const zone of [...this.crystals, ...this.drones, ...(this.goal ? [this.goal] : [])]) {
      if (zone.gone) continue;
      const shape = SHAPES[zone.tag];
      const end = gap(to, zone.position);
      const inside = crosses(end, end, shape);
      if (!zone.touching && (inside || crosses(gap(from, zone.previous), end, shape))) begun.push(zone);
      zone.touching = inside;
    }
    // The graph may move the actor when it hears about these, so all positions are settled first.
    for (const zone of begun) {
      if (zone.tag === 'Crystal') this.collect(zone);
      else if (zone.tag === 'Hazard') this.hurt(zone);
      this.events.overlap(zone.tag);
    }
  }

  private collect(crystal: Zone): void {
    crystal.gone = true;
    crystal.touching = false;
    this.score += CRYSTAL_POINTS;
    this.burst(crystal.position, 'crystal');
    this.events.note('crystal');
  }

  private hurt(drone: Zone): void {
    if (this.time < this.safeUntil || this.outcome !== 'playing') return;
    this.safeUntil = this.time + SAFE_SECONDS;
    this.lives--;
    this.burst(drone.position, 'hit');
    this.events.note('hit');
    if (this.lives > 0) return;
    this.outcome = 'lost';
    this.events.note('lost');
  }

  private checkWin(): void {
    if (this.outcome !== 'playing' || this.preset.id === 'free') return;
    const done = this.goal ? this.goal.touching && this.crystals.every((crystal) => crystal.gone) : this.drones.every((drone) => drone.gone);
    if (!done) return;
    this.outcome = 'won';
    this.events.note('won');
  }

  private burst(at: Vec3, kind: Burst['kind']): void {
    this.bursts.push({ at: [...at], age: 0, kind });
  }
}
