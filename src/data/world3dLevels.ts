export type Direction = 0 | 1 | 2 | 3; // 0: North (-Z), 1: East (+X), 2: South (+Z), 3: West (-X)
export type TileKind =
  | 'floor'
  | 'path'
  | 'gap'
  | 'water'
  | 'wall'
  | 'goal'
  | 'switch'
  | 'bridge'
  | 'portalA'
  | 'portalB'
  | 'void';
export type WorldAction = import('@/engines/world3d/skills').Skill | 'move' | 'turnLeft' | 'turnRight' | 'jump' | 'collect' | 'turnAround' | 'safeMove' | 'jumpGap' | 'scan';

export const DIR_DELTAS: Record<Direction, [number, number]> = {
  0: [0, -1],
  1: [1, 0],
  2: [0, 1],
  3: [-1, 0],
};

export interface World3DTheme {
  worldNumber: number; // 1..20
  name: string;
  subtitle: string;
  tileColor: string;
  sideColor: string;
  accentColor: string;
  wallColor: string;
  skyBg: string;
  badge: string;
}

export const WORLD3D_TOTAL_LEVELS = 2000;
export const LEVELS_PER_WORLD = 100;

export const WORLD3D_WORLDS: World3DTheme[] = [
  { worldNumber: 1, name: 'Emerald Meadow', subtitle: 'Foundations: Move, Turn, Jump & Warp', tileColor: '#58cc02', sideColor: '#2f6f00', accentColor: '#89e219', wallColor: '#64748b', skyBg: '#0b1929', badge: 'Lv 1–100' },
  { worldNumber: 2, name: 'Coral Cove', subtitle: 'Coastal Turns & Island Corners', tileColor: '#14b8a6', sideColor: '#0f766e', accentColor: '#2dd4bf', wallColor: '#f472b6', skyBg: '#071b24', badge: 'Lv 101–200' },
  { worldNumber: 3, name: 'Sandstone Ruins', subtitle: 'Jump Gaps & Ancient Bridges', tileColor: '#f59e0b', sideColor: '#b45309', accentColor: '#fcd34d', wallColor: '#78350f', skyBg: '#1c1208', badge: 'Lv 201–300' },
  { worldNumber: 4, name: 'Frostbite Peaks', subtitle: 'Loops, Rhythm & Ice Paths', tileColor: '#38bdf8', sideColor: '#0369a1', accentColor: '#bae6fd', wallColor: '#1e3a8a', skyBg: '#071324', badge: 'Lv 301–400' },
  { worldNumber: 5, name: 'Neon Cyber City', subtitle: 'Zig-Zag Corridors & Synth Grids', tileColor: '#6366f1', sideColor: '#312e81', accentColor: '#22d3ee', wallColor: '#ec4899', skyBg: '#09071a', badge: 'Lv 401–500' },
  { worldNumber: 6, name: 'Magma Caldera', subtitle: 'Lava Chasms & Precision Jumps', tileColor: '#ef4444', sideColor: '#7f1d1d', accentColor: '#fb923c', wallColor: '#451a03', skyBg: '#1a0909', badge: 'Lv 501–600' },
  { worldNumber: 7, name: 'Sakura Gardens', subtitle: 'Multi-Gem Blossom Trails', tileColor: '#f472b6', sideColor: '#9d174d', accentColor: '#fbcfe8', wallColor: '#831843', skyBg: '#1b0b18', badge: 'Lv 601–700' },
  { worldNumber: 8, name: 'Crystal Caverns', subtitle: 'Spiral Paths & Glowing Gems', tileColor: '#a855f7', sideColor: '#581c87', accentColor: '#e879f9', wallColor: '#3b0764', skyBg: '#11071f', badge: 'Lv 701–800' },
  { worldNumber: 9, name: 'Skyward Citadel', subtitle: 'Floating Cloud Platforms', tileColor: '#60a5fa', sideColor: '#1d4ed8', accentColor: '#fde047', wallColor: '#475569', skyBg: '#0b162c', badge: 'Lv 801–900' },
  { worldNumber: 10, name: 'Obsidian Forge', subtitle: 'Midway Boss Gauntlets', tileColor: '#475569', sideColor: '#1e293b', accentColor: '#f97316', wallColor: '#0f172a', skyBg: '#0c0d14', badge: 'Lv 901–1000' },
  { worldNumber: 11, name: 'Starlight Nebula', subtitle: 'Zero-G Cosmic Platforms', tileColor: '#818cf8', sideColor: '#3730a3', accentColor: '#c084fc', wallColor: '#1e1b4b', skyBg: '#060718', badge: 'Lv 1001–1100' },
  { worldNumber: 12, name: 'Quantum Lab', subtitle: 'Precision Code Sequences', tileColor: '#06b6d4', sideColor: '#155e75', accentColor: '#67e8f9', wallColor: '#0e7490', skyBg: '#04171f', badge: 'Lv 1101–1200' },
  { worldNumber: 13, name: 'Emerald Jungle', subtitle: 'Ancient Vine Labyrinths', tileColor: '#22c55e', sideColor: '#14532d', accentColor: '#86efac', wallColor: '#713f12', skyBg: '#061a10', badge: 'Lv 1201–1300' },
  { worldNumber: 14, name: 'Golden Pyramid', subtitle: 'Pharaoh Turn Chambers', tileColor: '#eab308', sideColor: '#854d0e', accentColor: '#fef08a', wallColor: '#92400e', skyBg: '#191306', badge: 'Lv 1301–1400' },
  { worldNumber: 15, name: 'Deep Atlantis', subtitle: 'Sunken Ocean Bridges', tileColor: '#0284c7', sideColor: '#0c4a6e', accentColor: '#38bdf8', wallColor: '#0369a1', skyBg: '#041222', badge: 'Lv 1401–1500' },
  { worldNumber: 16, name: 'Circuit Valley', subtitle: 'Blueprint Execution Chains', tileColor: '#10b981', sideColor: '#065f46', accentColor: '#34d399', wallColor: '#1f2937', skyBg: '#051713', badge: 'Lv 1501–1600' },
  { worldNumber: 17, name: 'Shadow Rift', subtitle: 'Void Gaps & Dark Crystals', tileColor: '#7c3aed', sideColor: '#4c1d95', accentColor: '#f43f5e', wallColor: '#1e1b4b', skyBg: '#0e0619', badge: 'Lv 1601–1700' },
  { worldNumber: 18, name: 'Solar Spire', subtitle: 'High-Speed Loop Sprints', tileColor: '#f97316', sideColor: '#9a3412', accentColor: '#fde047', wallColor: '#7c2d12', skyBg: '#1c0e06', badge: 'Lv 1701–1800' },
  { worldNumber: 19, name: 'Astral Sanctum', subtitle: 'Master Algorithm Puzzles', tileColor: '#d946ef', sideColor: '#86198f', accentColor: '#f0abfc', wallColor: '#4a044e', skyBg: '#16061b', badge: 'Lv 1801–1900' },
  { worldNumber: 20, name: 'KeyCraft Omega', subtitle: 'Grandmaster 2,000th Finale', tileColor: '#facc15', sideColor: '#a16207', accentColor: '#22d3ee', wallColor: '#312e81', skyBg: '#090918', badge: 'Lv 1901–2000' },
];

export interface World3DLevel {
  levelNumber: number;
  worldNumber: number;
  world: World3DTheme;
  title: string;
  isBoss: boolean;
  bossName?: string;
  gridSize: number;
  tiles: TileKind[][]; // [z][x]
  start: { x: number; z: number; dir: Direction };
  goal: { x: number; z: number };
  gems: Array<{ x: number; z: number }>;
  portalA?: { x: number; z: number };
  portalB?: { x: number; z: number };
  hasSwitch?: boolean;
  solution: WorldAction[];
  optimalSteps: number;
  starterPython: string;
  starterJs: string;
  solutionPython: string;
  solutionJs: string;
  conceptTip: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatCode(actions: WorldAction[], lang: 'python' | 'js'): string {
  const lines: string[] = [];
  let i = 0;
  while (i < actions.length) {
    const act = actions[i];
    if (act === 'move') {
      let count = 1;
      while (i + count < actions.length && actions[i + count] === 'move') count++;
      if (lang === 'python') lines.push(count > 1 ? `hero.move(${count})` : 'hero.move()');
      else lines.push(count > 1 ? `hero.move(${count});` : 'hero.move();');
      i += count;
      continue;
    }
    if (lang === 'python') {
      if (act === 'turnLeft') lines.push('hero.turn_left()');
      else if (act === 'turnRight') lines.push('hero.turn_right()');
      else if (act === 'jump') lines.push('hero.jump()');
      else if (act === 'collect') lines.push('hero.collect()');
    } else {
      if (act === 'turnLeft') lines.push('hero.turnLeft();');
      else if (act === 'turnRight') lines.push('hero.turnRight();');
      else if (act === 'jump') lines.push('hero.jump();');
      else if (act === 'collect') lines.push('hero.collect();');
    }
    i++;
  }
  return lines.join('\n');
}

const CHAR_TO_TILE: Record<string, TileKind> = {
  '.': 'floor',
  'P': 'path',
  'W': 'wall',
  '~': 'water',
  '_': 'gap',
  'G': 'goal',
  'S': 'switch',
  'B': 'bridge',
  'A': 'portalA',
  'E': 'portalB',
  ' ': 'void',
};

export function buildHandcrafted(
  levelNumber: number,
  title: string,
  rows: string[],
  start: { x: number; z: number; dir: Direction },
  gems: Array<{ x: number; z: number }>,
  solution: WorldAction[],
  conceptTip: string,
  isBoss = false
): World3DLevel {
  const world = WORLD3D_WORLDS[0];
  const gridSize = rows.length;
  let goal = { x: gridSize - 1, z: 0 };
  let portalA: { x: number; z: number } | undefined;
  let portalB: { x: number; z: number } | undefined;
  let hasSwitch = false;

  const tiles: TileKind[][] = rows.map((row, z) =>
    Array.from({ length: gridSize }, (_, x) => {
      const ch = row[x] ?? ' ';
      const kind = CHAR_TO_TILE[ch] ?? 'floor';
      if (kind === 'goal') goal = { x, z };
      if (kind === 'portalA') portalA = { x, z };
      if (kind === 'portalB') portalB = { x, z };
      if (kind === 'switch') hasSwitch = true;
      return kind;
    })
  );

  return {
    levelNumber,
    worldNumber: 1,
    world,
    title,
    isBoss,
    bossName: isBoss ? 'Emerald Guardian' : undefined,
    gridSize,
    tiles,
    start,
    goal,
    gems,
    portalA,
    portalB,
    hasSwitch,
    solution,
    optimalSteps: solution.length,
    starterPython: `# Level ${levelNumber}: ${title}\nhero.move(1)\n`,
    starterJs: `// Level ${levelNumber}: ${title}\nhero.move(1);\n`,
    solutionPython: formatCode(solution, 'python'),
    solutionJs: formatCode(solution, 'js'),
    conceptTip,
  };
}

function getHandcraftedLevel(n: number): World3DLevel | null {
  switch (n) {
    case 1:
      return buildHandcrafted(
        1,
        'Sunlit Meadow Walk',
        [' W.W ', '.....', 'PPPPG', '..~~.', ' .W. '],
        { x: 0, z: 2, dir: 1 },
        [{ x: 2, z: 2 }],
        ['move', 'move', 'collect', 'move', 'move'],
        'Walk along the stepping stones, collect the gem, and enter the Golden Portal!'
      );
    case 2:
      return buildHandcrafted(
        2,
        'Corner Trail',
        [' ..PG', ' W.P.', ' .WP.', 'PPPP.', ' ..W '],
        { x: 0, z: 3, dir: 1 },
        [{ x: 3, z: 3 }, { x: 3, z: 0 }],
        ['move', 'move', 'move', 'collect', 'turnLeft', 'move', 'move', 'move', 'collect', 'turnRight', 'move'],
        'Follow the L-shaped stone trail, turn left, and collect both gems!'
      );
    case 3:
      return buildHandcrafted(
        3,
        'River Leap',
        [' .~W ', ' .~..', 'PP~PG', ' .~.W', ' W~. '],
        { x: 0, z: 2, dir: 1 },
        [{ x: 3, z: 2 }],
        ['move', 'jump', 'collect', 'move'],
        'Use jump() to leap cleanly across the shimmering meadow river!'
      );
    case 4:
      return buildHandcrafted(
        4,
        'Twin Turns',
        [' ..PPG', ' W.P..', ' .WPW.', 'PPPPP.', ' .~~. ', '      '],
        { x: 0, z: 3, dir: 1 },
        [{ x: 3, z: 3 }, { x: 3, z: 0 }],
        ['move', 'move', 'move', 'collect', 'turnLeft', 'move', 'move', 'move', 'collect', 'turnRight', 'move', 'move'],
        'Navigate around the trees and collect both gems along the winding trail!'
      );
    case 5:
      return buildHandcrafted(
        5,
        'Switch & Energy Bridge',
        [' .W_..', ' .._.W', 'PSPBG', ' .._..', ' W._W '],
        { x: 0, z: 2, dir: 1 },
        [{ x: 2, z: 2 }],
        ['move', 'move', 'collect', 'move', 'move'],
        'Step on the glowing Switch to raise the Energy Bridge across the chasm!'
      );
    case 6:
      return buildHandcrafted(
        6,
        'Quantum Warp',
        ['.W  ..', '..  ..', 'PPA EG', '..  W.', 'W   ..', '      '],
        { x: 0, z: 2, dir: 1 },
        [{ x: 1, z: 2 }],
        ['move', 'collect', 'move', 'move'],
        'Step onto the glowing Cyan Warp Pad to teleport across the sky gap!'
      );
    case 7:
      return buildHandcrafted(
        7,
        'Loop of Gems',
        [' .W..W', ' PPPPG', ' P.W..', ' P.~..', ' PPPP.', '      '],
        { x: 4, z: 4, dir: 3 },
        [{ x: 1, z: 4 }, { x: 1, z: 1 }, { x: 4, z: 1 }],
        ['move', 'move', 'move', 'collect', 'turnRight', 'move', 'move', 'move', 'collect', 'turnRight', 'move', 'move', 'move', 'collect', 'move'],
        'Great for loops! Travel around the square trail and collect all 3 gems!'
      );
    case 8:
      return buildHandcrafted(
        8,
        'Bridge & Leap',
        [' .W~_.', ' ..~_.', 'PS~BG.', ' ..~_W', ' W.~_.', '      '],
        { x: 0, z: 2, dir: 1 },
        [{ x: 3, z: 2 }],
        ['move', 'jump', 'collect', 'move'],
        'Trigger the Switch, leap the river, and cross directly to the portal!'
      );
    case 9:
      return buildHandcrafted(
        9,
        'Twin Islands',
        ['..W  ..', 'PP~A EP', '..W  PG', '  .  ..', '     W.', '       ', '       '],
        { x: 0, z: 1, dir: 1 },
        [{ x: 1, z: 1 }, { x: 6, z: 1 }],
        ['move', 'collect', 'jump', 'move', 'collect', 'turnRight', 'move'],
        'Leap the stream to reach the Warp Pad, then turn right into the portal!'
      );
    case 10:
      return buildHandcrafted(
        10,
        'BOSS #10: Emerald Guardian',
        [' .W.._.', ' .PP.B.', ' .P~PBG', ' PSP~..', ' ..W...', '       ', '       '],
        { x: 1, z: 3, dir: 1 },
        [{ x: 2, z: 3 }, { x: 4, z: 2 }],
        ['move', 'collect', 'turnLeft', 'move', 'turnRight', 'jump', 'collect', 'move', 'move'],
        'BOSS LEVEL: Activate the Switch, leap the river, collect both gems, and conquer the Guardian!',
        true
      );
    default:
      return null;
  }
}

export function getWorld3DLevel(rawLevel: number): World3DLevel {
  const levelNumber = Math.max(1, Math.min(WORLD3D_TOTAL_LEVELS, Math.floor(rawLevel || 1)));
  if (levelNumber <= 10) {
    const hc = getHandcraftedLevel(levelNumber);
    if (hc) return hc;
  }

  const worldIdx = Math.floor((levelNumber - 1) / LEVELS_PER_WORLD);
  const world = WORLD3D_WORLDS[worldIdx] ?? WORLD3D_WORLDS[0];
  const localIdx = ((levelNumber - 1) % LEVELS_PER_WORLD) + 1;
  const isBoss = localIdx % 10 === 0||levelNumber%25===0;
  if(levelNumber%25===0){
    const n=levelNumber/25,west=n%2===0;
    const rows=['WWWWWWW','PSSBPAW','WWWWWWW','E_PPPPG','WWWWWWW','~~~~~~~','       '];
    const gems=[{x:west?2:4,z:1},{x:west?4:2,z:3}];
    const solution:WorldAction[]=['move','move','move','move','collect','move','jump','collect','move','move','move','move'];
    if(n%3===0){rows[3]='E~PP_PG';solution.splice(8,4,'move','jump','move')}
    if(n%4===0){rows[3]='E~P_PPG';solution.splice(8,4,'jump','move','move')}
    if(n>=5){
      // Branch down from the portal lane into a return corridor.
      const dx=1+(n*7)%5;
      rows[3]=rows[3].slice(0,6)+'P';
      rows[4]='WWWWWWP';
      rows[5]='W'.repeat(dx-1)+'G'+'P'.repeat(7-dx);
      const bend:WorldAction=west?'turnLeft':'turnRight';
      solution.push(bend,'move','move',bend);
      const length=7-dx;
      for(let i=1;i<=length;i++){
        solution.push('move');
        if(i===1+n%(length-1)){gems.push({x:west?i:6-i,z:5});solution.push('collect')}
      }
      if(n>=20){
        rows[6]='W'.repeat(dx-1)+'P'+'W'.repeat(7-dx);
        rows[5]=rows[5].replace('G','P');
        rows[6]=rows[6].replace('P','G');
        solution.push(west?'turnRight':'turnLeft','move');
      }
    }
    const boss=buildHandcrafted(levelNumber,world.name+' · Relay vault',west?rows.map(s=>s.split('').reverse().join('')):rows,{x:west?6:0,z:1,dir:west?3:1},gems,solution,'Activate both switches, collect all crystals and jump the broken corridor. Compress repeated moves.',true);
    return {...boss,world,worldNumber:world.worldNumber,bossName:world.name+' Warden'};
  }

  const rng = mulberry32(levelNumber * 2654435761 + 1013904223);
  const gridSize = levelNumber <= 60 ? 6 : levelNumber <= 400 ? 7 : 8;

  const tiles: TileKind[][] = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => 'floor' as TileKind)
  );

  const startX = 1;
  const startZ = gridSize - 2;
  const startDir: Direction = 1;

  let x = startX;
  let z = startZ;
  let dir: Direction = startDir;

  const visited = new Set<string>([`${x},${z}`]);
  const pathCells: Array<{ x: number; z: number }> = [{ x, z }];
  const gapCells = new Set<string>();
  const gems: Array<{ x: number; z: number }> = [];
  const solution: WorldAction[] = [];

  tiles[z][x] = 'path';

  const targetSegments = Math.min(
    14,
    5 + Math.floor(levelNumber / 220) + (isBoss ? 3 : 0) + Math.floor(rng() * 3)
  );

  for (let seg = 0; seg < targetSegments; seg++) {
    const candidates: Array<{ turn: 'none' | 'left' | 'right'; nextDir: Direction }> = [
      { turn: 'none', nextDir: dir },
      { turn: 'left', nextDir: ((dir + 3) % 4) as Direction },
      { turn: 'right', nextDir: ((dir + 1) % 4) as Direction },
    ];

    if (rng() > 0.55) [candidates[1], candidates[2]] = [candidates[2], candidates[1]];
    if (seg > 0 && rng() > 0.45) [candidates[0], candidates[1]] = [candidates[1], candidates[0]];

    let moved = false;
    for (const cand of candidates) {
      const [dx, dz] = DIR_DELTAS[cand.nextDir];
      const nx = x + dx;
      const nz = z + dz;
      const jx = x + dx * 2;
      const jz = z + dz * 2;
      const inBounds = (cx: number, cz: number) =>
        cx >= 0 && cx < gridSize && cz >= 0 && cz < gridSize;

      if (
        rng() < 0.25 &&
        inBounds(jx, jz) &&
        !visited.has(`${nx},${nz}`) &&
        !visited.has(`${jx},${jz}`) &&
        !gapCells.has(`${jx},${jz}`)
      ) {
        if (cand.turn === 'left') solution.push('turnLeft');
        if (cand.turn === 'right') solution.push('turnRight');
        dir = cand.nextDir;
        tiles[nz][nx] = rng() < 0.5 ? 'water' : 'gap';
        gapCells.add(`${nx},${nz}`);
        x = jx;
        z = jz;
        visited.add(`${x},${z}`);
        tiles[z][x] = 'path';
        pathCells.push({ x, z });
        solution.push('jump');
        if (seg < targetSegments - 1 && rng() < 0.45 && gems.length < 4) {
          gems.push({ x, z });
          solution.push('collect');
        }
        moved = true;
        break;
      }

      if (inBounds(nx, nz) && !visited.has(`${nx},${nz}`) && !gapCells.has(`${nx},${nz}`)) {
        if (cand.turn === 'left') solution.push('turnLeft');
        if (cand.turn === 'right') solution.push('turnRight');
        dir = cand.nextDir;
        x = nx;
        z = nz;
        visited.add(`${x},${z}`);
        tiles[z][x] = 'path';
        pathCells.push({ x, z });
        solution.push('move');
        if (seg < targetSegments - 1 && rng() < 0.3 && gems.length < 4) {
          gems.push({ x, z });
          solution.push('collect');
        }
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }

  // Ensure gem is never on goal tile
  const goalX = x;
  const goalZ = z;
  const filteredGems = gems.filter((g) => !(g.x === goalX && g.z === goalZ));
  tiles[goalZ][goalX] = 'goal';

  // Add Switch + Energy Bridge mechanic on ~30% of levels >= 15
  let hasSwitch = false;
  if (levelNumber >= 15 && pathCells.length >= 5 && rng() < 0.32) {
    const swCell = pathCells[1];
    const brCell = pathCells[pathCells.length - 2];
    if (
      swCell &&
      brCell &&
      !(swCell.x === goalX && swCell.z === goalZ) &&
      !(brCell.x === goalX && brCell.z === goalZ)
    ) {
      tiles[swCell.z][swCell.x] = 'switch';
      tiles[brCell.z][brCell.x] = 'bridge';
      if(levelNumber>120&&pathCells.length>=7&&levelNumber%2===0){const second=pathCells[3];tiles[second.z][second.x]='switch'}
      hasSwitch = true;
    }
  }

  // Sculpt organic floating island edges + scenic water + biome walls
  for (let wz = 0; wz < gridSize; wz++) {
    for (let wx = 0; wx < gridSize; wx++) {
      const key = `${wx},${wz}`;
      if (!visited.has(key) && !gapCells.has(key) && tiles[wz][wx] === 'floor') {
        const isEdge = wx === 0 || wz === 0 || wx === gridSize - 1 || wz === gridSize - 1;
        const r = rng();
        if (isEdge && r < 0.36) {
          tiles[wz][wx] = 'void';
        } else if (r < 0.56) {
          tiles[wz][wx] = 'wall';
        } else if (r < 0.68) {
          tiles[wz][wx] = 'water';
        }
      }
    }
  }

  const solutionPython = formatCode(solution, 'python');
  const solutionJs = formatCode(solution, 'js');
  const starterPython = `# Level ${levelNumber}: ${world.name}\nhero.move(1)\n`;
  const starterJs = `// Level ${levelNumber}: ${world.name}\nhero.move(1);\n`;

  const conceptTip = isBoss
    ? `BOSS #${levelNumber}: Collect ${filteredGems.length} gem(s) and reach the portal!`
    : hasSwitch
    ? `Step on every switch to raise the bridge, then reach the portal!`
    : filteredGems.length > 0
    ? `Collect ${filteredGems.length} glowing gem(s) and reach the Golden Portal!`
    : `Guide your 3D hero along the path to the Golden Portal!`;

  return {
    levelNumber,
    worldNumber: world.worldNumber,
    world,
    title: isBoss ? `BOSS #${levelNumber}: ${world.name} Guardian` : `${world.name} — Level ${levelNumber}`,
    isBoss,
    bossName: isBoss ? `${world.name} Guardian` : undefined,
    gridSize,
    tiles,
    start: { x: startX, z: startZ, dir: startDir },
    goal: { x: goalX, z: goalZ },
    gems: filteredGems,
    hasSwitch,
    solution,
    optimalSteps: solution.length,
    starterPython,
    starterJs,
    solutionPython,
    solutionJs,
    conceptTip,
  };
}
