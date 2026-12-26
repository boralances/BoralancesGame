import { DIR_DELTAS, type Direction, type World3DLevel } from '@/data/world3dLevels';
import type { SimResult } from './commandCompiler';

export const FACING_NAMES = ['North', 'East', 'South', 'West'] as const;

export interface TileState {
  bridgeActive: boolean;
  collected: ReadonlySet<string>;
  visited: ReadonlySet<string>;
}

export interface TileNote {
  title: string;
  hint: string;
}

export const switchCount = (level: World3DLevel) => level.tiles.flat().filter((t) => t === 'switch').length;

/** The exit stays shut while a gem or a switch is outstanding. */
export function isGateLocked(level: World3DLevel, collectedCount: number, bridgeActive: boolean): boolean {
  return collectedCount < level.gems.length || (!bridgeActive && switchCount(level) > 0);
}

/** What the inspector says about one tile, in the state on screen. */
export function describeTile(level: World3DLevel, x: number, z: number, state: TileState): TileNote | null {
  const kind = level.tiles[z]?.[x];
  if (!kind) return null;
  const key = `${x},${z}`;
  if (level.gems.some((g) => g.x === x && g.z === z) && !state.collected.has(key))
    return { title: 'Gem', hint: 'Stop here and use Collect.' };
  switch (kind) {
    case 'wall':
      return { title: 'Wall', hint: 'Blocks the way. Go around it.' };
    case 'water':
      return { title: [6, 10, 18].includes(level.worldNumber) ? 'Lava' : 'Water', hint: 'Jump over it.' };
    case 'gap':
      return { title: 'Gap', hint: 'Jump over it.' };
    case 'void':
      return { title: 'Open sky', hint: 'No ground here.' };
    case 'bridge':
      return state.bridgeActive
        ? { title: 'Bridge, raised', hint: 'Safe to walk on.' }
        : { title: 'Bridge, lowered', hint: switchCount(level) > 1 ? 'Step on every switch to raise it.' : 'Step on the switch to raise it.' };
    case 'switch':
      return state.bridgeActive || state.visited.has(key)
        ? { title: 'Switch, pressed', hint: 'This one is done.' }
        : { title: 'Switch', hint: 'Step on it to help raise the bridge.' };
    case 'portalA':
      return { title: 'Warp in', hint: level.portalB ? `Sends you to ${level.portalB.x}, ${level.portalB.z}.` : 'Leads nowhere yet.' };
    case 'portalB':
      return { title: 'Warp out', hint: 'You arrive here from the other warp.' };
    case 'goal':
      return isGateLocked(level, state.collected.size, state.bridgeActive)
        ? { title: 'Exit, locked', hint: level.gems.length > state.collected.size ? 'Collect every gem first.' : 'Press every switch first.' }
        : { title: 'Exit, open', hint: 'Finish your program here.' };
    default:
      return { title: 'Floor', hint: 'Safe to walk on.' };
  }
}

export interface CrashReport extends TileNote {
  x: number;
  z: number;
}

/** The tile that ended a run and a short reason. Null unless the run crashed. */
export function crashReport(level: World3DLevel, sim: SimResult): CrashReport | null {
  if (!sim.crashed || sim.frames.length < 2) return null;
  const before = sim.frames[sim.frames.length - 2];
  const last = sim.frames[sim.frames.length - 1];
  const [dx, dz] = DIR_DELTAS[last.dir as Direction];
  const reach = last.jumping ? 2 : 1;
  const x = before.x + dx * reach;
  const z = before.z + dz * reach;
  const at = (title: string, hint: string): CrashReport => ({ x, z, title, hint });
  const jumped = last.jumping;
  // Only suggest a jump that would land somewhere safe.
  const beyond = level.tiles[z + dz]?.[x + dx];
  const landable = !!beyond && !['wall', 'gap', 'void', 'water'].includes(beyond) && (beyond !== 'bridge' || before.bridgeActive);
  const wayAround = landable ? 'Use Jump from the tile before it.' : 'It is too wide to jump here. Turn before you reach it.';
  switch (level.tiles[z]?.[x]) {
    case undefined:
      return jumped
        ? at('That jump went past the edge', 'A jump lands two tiles ahead. Walk or turn here instead.')
        : at('The island ends here', 'Turn before the last tile, or take one step less.');
    case 'wall':
      return jumped
        ? at('A wall is where you landed', 'A jump needs open ground two tiles ahead.')
        : at('A wall is in the way', 'Turn left or right to go around it.');
    case 'bridge':
      return at('The bridge is still down', switchCount(level) > 1 ? 'Step on every switch first to raise it.' : 'Step on the switch first to raise it.');
    case 'water': {
      const name = [6, 10, 18].includes(level.worldNumber) ? 'lava' : 'water';
      return jumped
        ? at(`That jump landed in ${name}`, 'A jump clears one tile only. Try another path across.')
        : at(`There is ${name} here`, wayAround);
    }
    default:
      return jumped
        ? at('No ground where you landed', 'A jump clears one tile only. Try another path across.')
        : at('There is a gap here', wayAround);
  }
}
