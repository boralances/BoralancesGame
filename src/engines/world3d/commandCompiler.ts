import {
  DIR_DELTAS,
  type Direction,
  type World3DLevel,
  type WorldAction,
} from '@/data/world3dLevels';

export interface BlockInstruction {
  id: string;
  type: WorldAction;
  count?: number;
}

export interface CompileResult {
  actions: WorldAction[];
  error?: string;
}

const MAX_ACTIONS = 200;

export function compileBlocks(blocks: BlockInstruction[]): CompileResult {
  const actions: WorldAction[] = [];
  for (const b of blocks) {
    const times = Math.max(1, Math.min(20, b.count ?? 1));
    for (let i = 0; i < times; i++) {
      if (actions.length >= MAX_ACTIONS) {
        return { actions, error: `Program exceeded ${MAX_ACTIONS} actions limit.` };
      }
      actions.push(b.type);
    }
  }
  return { actions };
}

export function compilePython(code: string): CompileResult {
  const actions: WorldAction[] = [];
  const rawLines = code.replace(/\r\n/g, '\n').split('\n');

  interface ParsedLine {
    lineNum: number;
    indent: number;
    text: string;
  }

  const lines: ParsedLine[] = [];
  rawLines.forEach((raw, idx) => {
    const stripped = raw.replace(/#.*$/, '').trimEnd();
    if (!stripped.trim()) return;
    const indent = stripped.length - stripped.trimStart().length;
    lines.push({ lineNum: idx + 1, indent, text: stripped.trim() });
  });

  const pushAct = (act: WorldAction, n = 1) => {
    const count = Math.max(1, Math.min(30, Math.floor(n)));
    for (let i = 0; i < count; i++) {
      if (actions.length >= MAX_ACTIONS) {
        throw new Error(`Program exceeded ${MAX_ACTIONS} actions limit.`);
      }
      actions.push(act);
    }
  };

  const execBlock = (startIdx: number, minIndent: number): number => {
    let i = startIdx;
    while (i < lines.length && lines[i].indent >= minIndent) {
      const { lineNum, indent, text } = lines[i];

      const forMatch = text.match(/^for\s+[a-zA-Z_]\w*\s+in\s+range\(\s*(\d+)\s*\)\s*:$/);
      if (forMatch) {
        const times = Math.max(0, Math.min(50, parseInt(forMatch[1], 10)));
        const bodyStart = i + 1;
        if (bodyStart >= lines.length || lines[bodyStart].indent <= indent) {
          throw new Error(`Line ${lineNum}: Expected an indented block after for-loop.`);
        }
        const bodyIndent = lines[bodyStart].indent;
        let bodyEnd = bodyStart;
        while (bodyEnd < lines.length && lines[bodyEnd].indent >= bodyIndent) {
          bodyEnd++;
        }
        for (let iter = 0; iter < times; iter++) {
          execBlock(bodyStart, bodyIndent);
        }
        i = bodyEnd;
        continue;
      }

      const extended = text.match(/^(?:hero\.)?(turn_around|safe_move|jump_gap|scan)\(\s*\)$/);
      if (extended) {
        const key = extended[1] as 'turn_around' | 'safe_move' | 'jump_gap' | 'scan';
        pushAct(({turn_around:'turnAround',safe_move:'safeMove',jump_gap:'jumpGap',scan:'scan'} as const)[key]);
        i++;
        continue;
      }
      const moveMatch = text.match(/^(?:hero\.)?move\(\s*(\d*)\s*\)$/);
      if (moveMatch) {
        pushAct('move', moveMatch[1] ? parseInt(moveMatch[1], 10) : 1);
        i++;
        continue;
      }
      if (/^(?:hero\.)?turn_left\(\s*\)$/.test(text) || /^(?:hero\.)?turnLeft\(\s*\)$/.test(text)) {
        pushAct('turnLeft');
        i++;
        continue;
      }
      if (/^(?:hero\.)?turn_right\(\s*\)$/.test(text) || /^(?:hero\.)?turnRight\(\s*\)$/.test(text)) {
        pushAct('turnRight');
        i++;
        continue;
      }
      if (/^(?:hero\.)?jump\(\s*\)$/.test(text)) {
        pushAct('jump');
        i++;
        continue;
      }
      if (/^(?:hero\.)?collect\(\s*\)$/.test(text)) {
        pushAct('collect');
        i++;
        continue;
      }

      throw new Error(`Line ${lineNum}: Unknown Python command "${text}"`);
    }
    return i;
  };

  try {
    execBlock(0, 0);
    return { actions };
  } catch (err) {
    return { actions: [], error: err instanceof Error ? err.message : 'Python syntax error' };
  }
}

export function compileJavaScript(code: string): CompileResult {
  const actions: WorldAction[] = [];
  const push = (act: WorldAction, n = 1) => {
    const count = Math.max(1, Math.min(30, Math.floor(Number(n) || 1)));
    for (let i = 0; i < count; i++) {
      if (actions.length >= MAX_ACTIONS) {
        throw new Error(`Program exceeded ${MAX_ACTIONS} actions limit.`);
      }
      actions.push(act);
    }
  };

  const hero = {
    move: (n = 1) => push('move', n),
    turnLeft: () => push('turnLeft'),
    turnRight: () => push('turnRight'),
    jump: () => push('jump'),
    turnAround: () => push('turnAround'),
    safeMove: () => push('safeMove'),
    jumpGap: () => push('jumpGap'),
    scan: () => push('scan'),
    collect: () => push('collect'),
  };

  try {
    const fn = new Function(
      'hero',
      'move',
      'turnLeft',
      'turnRight',
      'jump',
      'collect',
      `"use strict";\n${code}`
    );
    fn(hero, hero.move, hero.turnLeft, hero.turnRight, hero.jump, hero.collect);
    return { actions };
  } catch (err) {
    return {
      actions: [],
      error: err instanceof Error ? err.message : 'JavaScript execution error',
    };
  }
}

export interface SimFrame {
  x: number;
  z: number;
  dir: Direction;
  jumping: boolean;
  bridgeActive: boolean;
  collectedKeys: string[];
  status: 'start' | 'moving' | 'wall' | 'gap' | 'oob' | 'win' | 'incomplete';
  log: string;
}

export interface SimResult {
  frames: SimFrame[];
  won: boolean;
  crashed: boolean;
  failReason?: string;
  stars: 1 | 2 | 3;
}

export function simulateRun(level: World3DLevel, actions: WorldAction[]): SimResult {
  let x = level.start.x;
  let z = level.start.z;
  let dir: Direction = level.start.dir;
  let bridgeActive = false;
  const collected = new Set<string>();
  const gemSet = new Set(level.gems.map((g) => `${g.x},${g.z}`));

  const frames: SimFrame[] = [
    {
      x,
      z,
      dir,
      jumping: false,
      bridgeActive: false,
      collectedKeys: [],
      status: 'start',
      log: 'Hero ready at start tile.',
    },
  ];

  const inBounds = (cx: number, cz: number) =>
    cx >= 0 && cx < level.gridSize && cz >= 0 && cz < level.gridSize;

  const checkTileEffects = (cx: number, cz: number): string | null => {
    const t = level.tiles[cz][cx];
    if (t === 'switch' && !bridgeActive) {
      bridgeActive = true;
      return '🔘 Switch activated! Energy Bridge raised!';
    }
    if (t === 'portalA' && level.portalB) {
      x = level.portalB.x;
      z = level.portalB.z;
      return `🌀 Warped through Portal to (${x}, ${z})!`;
    }
    return null;
  };


  for (let act of actions) {
    if (act === 'turnAround' || act === 'scan' || act === 'safeMove' || act === 'jumpGap') {
      const [sx,sz] = DIR_DELTAS[dir];
      const tile = inBounds(x+sx,z+sz) ? level.tiles[z+sz][x+sx] : 'edge';
      const hazard = ['water','void','gap'].includes(tile) || (tile === 'bridge' && !bridgeActive);
      const clear = !hazard && tile !== 'edge' && tile !== 'wall';
      if (act === 'safeMove' && clear) act = 'move';
      else if (act === 'jumpGap' && hazard) act = 'jump';
      else {
        if (act === 'turnAround') dir = ((dir+2)%4) as Direction;
        frames.push({x,z,dir,bridgeActive,jumping:false,collectedKeys:[...collected],status:'moving',
          log:act === 'turnAround' ? 'Turned 180 degrees' :
            'Ahead: '+tile+' ('+(x+sx)+', '+(z+sz)+')'+(act === 'scan' ? '' : ' / skipped')});
        continue;
      }
    }
    if (act === 'turnLeft') {
      dir = ((dir + 3) % 4) as Direction;
      frames.push({
        x,
        z,
        dir,
        jumping: false,
        bridgeActive,
        collectedKeys: Array.from(collected),
        status: 'moving',
        log: 'Turned Left ↺',
      });
      continue;
    }

    if (act === 'turnRight') {
      dir = ((dir + 1) % 4) as Direction;
      frames.push({
        x,
        z,
        dir,
        jumping: false,
        bridgeActive,
        collectedKeys: Array.from(collected),
        status: 'moving',
        log: 'Turned Right ↻',
      });
      continue;
    }

    if (act === 'collect') {
      const key = `${x},${z}`;
      if (gemSet.has(key) && !collected.has(key)) {
        collected.add(key);
        frames.push({
          x,
          z,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'moving',
          log: `Collected Gem (${collected.size}/${gemSet.size}) 💎`,
        });
      } else {
        frames.push({
          x,
          z,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'moving',
          log: 'Checked tile (no gem here).',
        });
      }
      continue;
    }

    const [dx, dz] = DIR_DELTAS[dir];

    if (act === 'move') {
      const nx = x + dx;
      const nz = z + dz;
      if (!inBounds(nx, nz)) {
        frames.push({
          x,
          z,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'oob',
          log: 'Fell off the edge of the 3D island!',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: 'Fell off the edge of the island! Turn before the edge.',
          stars: 1,
        };
      }
      const tile = level.tiles[nz][nx];
      if (tile === 'wall') {
        frames.push({
          x,
          z,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'wall',
          log: 'Bumped into a 3D obstacle!',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: 'Hit a 3D obstacle! Turn around it.',
          stars: 1,
        };
      }
      if (tile === 'bridge' && !bridgeActive) {
        frames.push({
          x: nx,
          z: nz,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'gap',
          log: 'Energy Bridge is inactive! Step on the Switch first.',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: 'Energy Bridge is down! Step on the glowing Switch first.',
          stars: 1,
        };
      }
      if (tile === 'gap' || tile === 'water' || tile === 'void') {
        x = nx;
        z = nz;
        frames.push({
          x,
          z,
          dir,
          jumping: false,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'gap',
          log: tile === 'water' ? 'Splashed into the water! Use jump()!' : 'Fell into an open chasm! Use jump()!',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: tile === 'water' ? 'Fell into water! Use jump() to leap across.' : 'Fell into a chasm! Use jump() to leap across.',
          stars: 1,
        };
      }
      x = nx;
      z = nz;
      const fx = checkTileEffects(x, z);
      frames.push({
        x,
        z,
        dir,
        jumping: false,
        bridgeActive,
        collectedKeys: Array.from(collected),
        status: 'moving',
        log: fx ?? `Moved to (${x}, ${z})`,
      });
      continue;
    }

    if (act === 'jump') {
      const jx = x + dx * 2;
      const jz = z + dz * 2;
      if (!inBounds(jx, jz)) {
        frames.push({
          x,
          z,
          dir,
          jumping: true,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: 'oob',
          log: 'Jumped off the edge of the island!',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: 'Jumped off the edge of the island!',
          stars: 1,
        };
      }
      const landTile = level.tiles[jz][jx];
      if (
        landTile === 'wall' ||
        landTile === 'gap' ||
        landTile === 'water' ||
        landTile === 'void' ||
        (landTile === 'bridge' && !bridgeActive)
      ) {
        frames.push({
          x,
          z,
          dir,
          jumping: true,
          bridgeActive,
          collectedKeys: Array.from(collected),
          status: landTile === 'wall' ? 'wall' : 'gap',
          log: landTile === 'wall' ? 'Jumped into an obstacle!' : 'Landed in water/chasm!',
        });
        return {
          frames,
          won: false,
          crashed: true,
          failReason: landTile === 'wall' ? 'Jumped into an obstacle!' : 'Landed in a chasm!',
          stars: 1,
        };
      }
      x = jx;
      z = jz;
      const fx = checkTileEffects(x, z);
      frames.push({
        x,
        z,
        dir,
        jumping: true,
        bridgeActive,
        collectedKeys: Array.from(collected),
        status: 'moving',
        log: fx ?? `Jumped across to (${x}, ${z})!`,
      });
    }
  }

  const atGoal = x === level.goal.x && z === level.goal.z;
  const allGems = collected.size >= gemSet.size;
  if (atGoal && allGems) {
    const stars: 1 | 2 | 3 =
      actions.length <= level.optimalSteps + 1
        ? 3
        : actions.length <= level.optimalSteps + 4
        ? 2
        : 1;
    frames.push({
      x,
      z,
      dir,
      jumping: false,
      bridgeActive,
      collectedKeys: Array.from(collected),
      status: 'win',
      log: `Portal reached with all gems! ${'★'.repeat(stars)}`,
    });
    return { frames, won: true, crashed: false, stars };
  }

  const reason = !atGoal
    ? 'Hero stopped before reaching the glowing portal!'
    : `Reached the portal, but missed ${gemSet.size - collected.size} gem(s)! Use collect().`;
  frames.push({
    x,
    z,
    dir,
    jumping: false,
    bridgeActive,
    collectedKeys: Array.from(collected),
    status: 'incomplete',
    log: reason,
  });
  return { frames, won: false, crashed: false, failReason: reason, stars: 1 };
}
