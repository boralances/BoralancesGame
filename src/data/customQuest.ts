import { buildHandcrafted, type World3DLevel } from './world3dLevels';

const CODE_PREFIX = 'KC1-';
const SIZE = 7;
const TILE_PATTERN = /^[.PW~_GSBAE*@ ]{49}$/;

const count = (cells: string, tile: string) => cells.split(tile).length - 1;

/** The first reason a map cannot be played, or null when it is valid. */
function findProblem(cells: string): string | null {
  if (!TILE_PATTERN.test(cells)) return 'Expected a 49-tile map';
  if (count(cells, '@') !== 1 && count(cells, 'G') !== 1) return 'Place one Start and one Goal';
  if (count(cells, '@') !== 1) return 'Place one Start (@)';
  if (count(cells, 'G') !== 1) return 'Place one Goal (G)';
  const warpIn = count(cells, 'A');
  const warpOut = count(cells, 'E');
  if (warpIn > 1 || warpOut > 1) return 'Use one Warp in (A) and one Warp out (E)';
  if (warpIn > warpOut) return 'Place Warp out (E) to finish the portal';
  if (warpOut > warpIn) return 'Place Warp in (A) to finish the portal';
  return null;
}

function buildLevel(cells: string): World3DLevel {
  const position = (index: number) => ({ x: index % SIZE, z: Math.floor(index / SIZE) });
  const gems = [...cells].flatMap((tile, index) => (tile === '*' ? [position(index)] : []));
  return buildHandcrafted(
    0,
    'Workshop',
    cells.match(/.{7}/g)!,
    { ...position(cells.indexOf('@')), dir: 1 },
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
  if (!drawable.includes('@')) {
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
