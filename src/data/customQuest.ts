import { buildHandcrafted, type Direction, type World3DLevel, type WorldAction } from './world3dLevels';

const CODE_PREFIX = 'KC1-';
export const QUEST_SIZE = 7;
const SIZE = QUEST_SIZE;
/**
 * The Start tile carries the direction the hero faces, indexed by Direction. East keeps the original
 * "@", so maps and codes made before the other three existed read and encode exactly as they did.
 */
export const START_TILES = ['^', '@', 'v', '<'] as const;
const TILE_PATTERN = /^[.PW~_GSBAE*@^v< ]{49}$/;
const START_PATTERN = /[@^v<]/;

export const isStartTile = (tile: string) => START_PATTERN.test(tile);
const countStarts = (cells: string) => [...cells].filter(isStartTile).length;

const count = (cells: string, tile: string) => cells.split(tile).length - 1;

/** The first reason a map cannot be played, or null when it is valid. */
function findProblem(cells: string): string | null {
  if (!TILE_PATTERN.test(cells)) return 'Expected a 49-tile map';
  if (countStarts(cells) !== 1 && count(cells, 'G') !== 1) return 'Place one Start and one Goal';
  if (countStarts(cells) !== 1) return 'Place one Start';
  if (count(cells, 'G') !== 1) return 'Place one Goal';
  const warpIn = count(cells, 'A');
  const warpOut = count(cells, 'E');
  if (warpIn > 1 || warpOut > 1) return 'Use one Warp in and one Warp out';
  if (warpIn > warpOut) return 'Place Warp out (E) to finish the portal';
  if (warpOut > warpIn) return 'Place Warp in (A) to finish the portal';
  return null;
}

/** Where the hero faces at the start, or null when the map has no Start tile. */
export function startDirection(cells: string): Direction | null {
  const tile = cells.match(START_PATTERN)?.[0];
  return tile ? (START_TILES.findIndex((t) => t === tile) as Direction) : null;
}

export function withStartDirection(cells: string, dir: Direction): string {
  return cells.replace(START_PATTERN, START_TILES[dir]);
}

function buildLevel(cells: string): World3DLevel {
  const position = (index: number) => ({ x: index % SIZE, z: Math.floor(index / SIZE) });
  const gems = [...cells].flatMap((tile, index) => (tile === '*' ? [position(index)] : []));
  return buildHandcrafted(
    0,
    'Workshop',
    cells.match(/.{7}/g)!,
    { ...position(cells.search(START_PATTERN)), dir: startDirection(cells) ?? 1 },
    gems,
    [],
    'Collect all gems.'
  );
}

/** Builds a playable level; throws when the map is not valid. */
export function customQuest(cells: string): World3DLevel {
  const problem = findProblem(cells);
  if (problem) throw Error(problem);
  return buildLevel(cells);
}

/**
 * Builds a level that can always be drawn while a map is being edited.
 * `warning` is null only when the map is playable. `level` is null only when
 * the text is not a 49-tile map at all.
 */
export function previewQuest(cells: string): { level: World3DLevel | null; warning: string | null } {
  const warning = findProblem(cells);
  if (!warning) return { level: buildLevel(cells), warning: null };
  if (!TILE_PATTERN.test(cells)) return { level: null, warning };

  let drawable = cells;
  if (count(cells, 'A') !== 1 || count(cells, 'E') !== 1) drawable = drawable.replace(/[AE]/g, '.');
  if (!START_PATTERN.test(drawable)) {
    // The hero needs somewhere to stand until a Start is painted.
    const spot = Math.max(0, drawable.search(/[.P]/));
    drawable = drawable.slice(0, spot) + '@' + drawable.slice(spot + 1);
  }
  return { level: buildLevel(drawable), warning };
}

export function encodeQuest(cells: string): string {
  return CODE_PREFIX + btoa(cells);
}

/** Reads a KC1- code; throws on anything that is not a playable map. */
export function decodeQuest(code: string): string {
  const text = code.trim();
  if (!text.startsWith(CODE_PREFIX) || text.length > 100) throw Error('Not a KC1- level code');
  let cells: string;
  try {
    // An unescaped "+" in a link arrives as a space.
    cells = atob(text.slice(CODE_PREFIX.length).replace(/ /g, '+'));
  } catch {
    throw Error('Damaged level code');
  }
  customQuest(cells);
  return cells;
}

/** Pulls the code out of a share link; any other text is returned trimmed. */
export function questCodeFrom(text: string): string {
  const match = text.trim().match(/[?&]code=([^&#]*)/);
  if (!match) return text.trim();
  try {
    return decodeURIComponent(match[1]);
  } catch {
    throw Error('Damaged level link');
  }
}

/** Link that opens the builder with this code, for the site or the offline file's hash router. */
export function questShareLink(
  code: string,
  page: { origin: string; protocol: string; href: string; hash: string }
): string {
  const query = '?code=' + encodeURIComponent(code);
  const offline = page.protocol === 'file:' || page.hash.startsWith('#/');
  return offline
    ? page.href.split('#')[0] + '#/world3d/create' + query
    : page.origin + '/world3d/create' + query;
}

/** Paints one tile. Start, Goal and the two warps exist once, so painting one again moves it. */
export function paintTile(cells: string, index: number, tile: string): string {
  const next = [...cells];
  if (isStartTile(tile)) next.forEach((old, i) => { if (isStartTile(old)) next[i] = '.'; });
  else if ('GAE'.includes(tile)) next.forEach((old, i) => { if (old === tile) next[i] = '.'; });
  next[index] = tile;
  return next.join('');
}

/** Every tile on the straight line between two tiles, so a fast drag leaves no holes. */
export function tilesBetween(from: number, to: number): number[] {
  const [x0, z0] = [from % SIZE, Math.floor(from / SIZE)];
  const [x1, z1] = [to % SIZE, Math.floor(to / SIZE)];
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = steps ? i / steps : 0;
    return Math.round(z0 + (z1 - z0) * t) * SIZE + Math.round(x0 + (x1 - x0) * t);
  });
}

export interface QuestTemplate {
  id: string;
  name: string;
  detail: string;
  cells: string;
  /** One route that wins. The tests run it. */
  solution: WorldAction[];
}

export const QUEST_TEMPLATES: QuestTemplate[] = [
  {
    id: 'gem-trail',
    name: 'Gem trail',
    detail: 'Turns and two gems',
    cells: ['.......', '.W...W.', '.@.*...', '.W..W..', '...*..G', '..W...W', '.......'].join(''),
    solution: ['move', 'move', 'collect', 'turnRight', 'move', 'move', 'collect', 'turnLeft', 'move', 'move', 'move'],
  },
  {
    id: 'river-jump',
    name: 'River jump',
    detail: 'Two jumps, starts facing north',
    cells: ['..W...G', '.....W.', '...*._.', '~~~~~~~', '.......', '.W.^.W.', '.......'].join(''),
    solution: ['move', 'jump', 'collect', 'turnRight', 'move', 'jump', 'turnLeft', 'move', 'move'],
  },
  {
    id: 'raise-bridge',
    name: 'Raise the bridge',
    detail: 'A switch opens the way',
    cells: ['....~..', '.S..~..', '....~W.', '....B*G', '..W.~W.', '.^..~..', '....~..'].join(''),
    solution: ['move', 'move', 'move', 'move', 'turnRight', 'move', 'move', 'turnRight', 'move', 'move', 'turnLeft', 'move', 'move', 'collect', 'move'],
  },
  {
    id: 'warp-islands',
    name: 'Warp islands',
    detail: 'Two islands and a warp',
    cells: ['.W.  W.', '@*A  G.', '...  *.', '.W.  . ', '...  ..', '...  E.', '...  ..'].join(''),
    solution: ['move', 'collect', 'move', 'turnLeft', 'move', 'move', 'move', 'collect', 'move'],
  },
];
