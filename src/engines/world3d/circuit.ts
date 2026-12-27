import type { World3DLevel } from '@/data/world3dLevels';
import { cellsOf, type Cell } from './kit';

export interface Span {
  /** Unit direction the bridge unfolds in. */
  dx: number;
  dz: number;
}

/** The way a bridge tile is crossed: along its better connected axis, unfolding away from the start. */
export function bridgeSpan(level: World3DLevel, { x, z }: Cell): Span {
  const worth = (cx: number, cz: number) => {
    const kind = level.tiles[cz]?.[cx] ?? 'void';
    if (['void', 'gap', 'water', 'wall'].includes(kind)) return 0;
    return kind === 'floor' ? 1 : 3;
  };
  const alongX = worth(x - 1, z) + worth(x + 1, z), alongZ = worth(x, z - 1) + worth(x, z + 1);
  const [ax, az] = alongX >= alongZ ? [1, 0] : [0, 1];
  const far = (s: number) => Math.hypot(x + ax * s - level.goal.x, z + az * s - level.goal.z);
  const sign = far(1) <= far(-1) ? 1 : -1;
  return { dx: ax * sign, dz: az * sign };
}

export interface Trace {
  /** Which switch, counted in reading order, this wire belongs to. */
  lane: number;
  /** Lattice corners from the switch to the bridge. Corner n lies between tiles n-1 and n. */
  route: Cell[];
}

/** Wires laid along the seams between tiles, from every switch to its nearest bridge and to any bridge left over. */
export function traceCircuits(level: World3DLevel): Trace[] {
  const switches = cellsOf(level, 'switch'), bridges = cellsOf(level, 'bridge');
  if (!switches.length || !bridges.length) return [];
  const side = level.gridSize + 1;
  const dry = (x: number, z: number) => !['void', 'gap', 'water', 'bridge'].includes(level.tiles[z]?.[x] ?? 'void');
  const corners = ({ x, z }: Cell) => [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]].map(([cx, cz]) => cz * side + cx);

  const search = (from: Cell) => {
    const cost = new Array<number>(side * side).fill(Infinity), back = new Array<number>(side * side).fill(-1);
    const open = new Set(corners(from));
    for (const node of open) cost[node] = 0;
    while (open.size) {
      let node = -1;
      for (const item of open) if (node < 0 || cost[item] < cost[node]) node = item;
      open.delete(node);
      const x = node % side, z = Math.floor(node / side);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= side || nz >= side) continue;
        // The two tiles that share this seam.
        const seam = dx ? [[Math.min(x, nx), z - 1], [Math.min(x, nx), z]] : [[x - 1, Math.min(z, nz)], [x, Math.min(z, nz)]];
        const ground = seam.filter(([cx, cz]) => dry(cx, cz)).length;
        const bend = back[node] >= 0 && node - back[node] !== nx - x + (nz - z) * side ? 0.15 : 0;
        const next = cost[node] + [5, 1.25, 1][ground] + bend, id = nz * side + nx;
        if (next < cost[id] - 1e-6) {
          cost[id] = next;
          back[id] = node;
          open.add(id);
        }
      }
    }
    return { cost, back };
  };

  const traces: Trace[] = [];
  const reached = new Set<Cell>();
  const maps = switches.map(search);
  const connect = (lane: number, bridge: Cell) => {
    const { cost, back } = maps[lane];
    let node = corners(bridge).reduce((best, id) => (cost[id] < cost[best] ? id : best));
    const route: Cell[] = [];
    for (; node >= 0; node = back[node]) route.unshift({ x: node % side, z: Math.floor(node / side) });
    traces.push({ lane, route });
    reached.add(bridge);
  };
  const reach = (lane: number, bridge: Cell) => Math.min(...corners(bridge).map((id) => maps[lane].cost[id]));
  switches.forEach((_, lane) => connect(lane, bridges.reduce((best, b) => (reach(lane, b) < reach(lane, best) ? b : best))));
  for (const bridge of bridges)
    if (!reached.has(bridge)) connect(switches.reduce((best, _, lane) => (reach(lane, bridge) < reach(best, bridge) ? lane : best), 0), bridge);
  return traces;
}
