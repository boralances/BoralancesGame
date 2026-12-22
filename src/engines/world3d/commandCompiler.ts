import {skills,skillInfo,heading,sense,aim} from '@/engines/world3d/skills';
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
  sources?:number[];
  actions: WorldAction[];
  error?: string;
}

const MAX_ACTIONS = 200;

export function compileBlocks(blocks: BlockInstruction[]): CompileResult {
  const actions: WorldAction[] = [],sources:number[]=[];let source=0;
  for (const b of blocks) {
    const times = Math.max(1, Math.min(20, b.count ?? 1));
    for (let i = 0; i < times; i++) {
      if (actions.length >= MAX_ACTIONS) {
        return { actions, error: `Program exceeded ${MAX_ACTIONS} actions limit.` };
      }
      sources.push(blocks.indexOf(b));actions.push(b.type);
    }
  }
  return { actions,sources };
}

export function compilePython(code: string): CompileResult {
  const actions: WorldAction[] = [],sources:number[]=[];let source=0;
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
      sources.push(source);actions.push(act);
    }
  };

  const execBlock = (startIdx: number, minIndent: number): number => {
    let i = startIdx;
    while (i < lines.length && lines[i].indent >= minIndent) {
      const { lineNum, indent, text } = lines[i];source=lineNum;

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

      const skill=skills.find(([,name])=>text.replace(/^hero\./,'').replace(/\s/g,'')===name+'()');
      if(skill){pushAct(skill[0]);i++;continue}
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
    return { actions,sources };
  } catch (err) {
    return { actions: [], error: err instanceof Error ? err.message : 'Python syntax error' };
  }
}

export function compileJavaScript(code: string): CompileResult {
  const actions: WorldAction[] = [],sources:number[]=[];let source=0;
  const push = (act: WorldAction, n = 1) => {
    const frame=new Error().stack?.match(/<anonymous>:(\d+):\d+/);
    source=frame?Number(frame[1])-3:0;
    const count = Math.max(1, Math.min(30, Math.floor(Number(n) || 1)));
    for (let i = 0; i < count; i++) {
      if (actions.length >= MAX_ACTIONS) {
        throw new Error(`Program exceeded ${MAX_ACTIONS} actions limit.`);
      }
      sources.push(source);actions.push(act);
    }
  };

  const hero = {
    ...Object.fromEntries(skills.map(([name])=>[name,()=>push(name)])),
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
    return { actions,sources };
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
  let bridgeActive = false;const switches=new Set<string>(),needed=level.tiles.flat().filter(t=>t==='switch').length;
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
      switches.add(cx+','+cz);if(switches.size<needed)return 'Switch '+switches.size+'/'+needed;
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
    let movement:Direction=dir;
    const read=(offset:number,distance=1)=>sense(level,x,z,heading(dir,offset),bridgeActive,distance);
    const report=(log:string)=>frames.push({x,z,dir,bridgeActive,jumping:false,collectedKeys:[...collected],status:'moving',log});
    const compass=['North','East','South','West'];
    const cardinal=['faceNorth','faceEast','faceSouth','faceWest'].indexOf(act);
    if(cardinal>=0){dir=cardinal as Direction;report('Heading · '+compass[dir]);continue}
    if(act==='rangeFinder'){
      let d=1;while(read(0,d).open)d++;
      report(compass[dir]+' · '+(d-1)+' clear · '+read(0,d).tile);continue;
    }
    if(act==='followLeft'||act==='followRight'){
      const hand=act==='followLeft'?-1:1;
      const side=[hand,0,-hand,2].find(i=>read(i).open);
      if(side===undefined){report('No open neighbor');continue}
      movement=dir=heading(dir,side);act='move';
    }
    if(act==='navigate'){
      const dist=(p:{x:number;z:number})=>Math.abs(p.x-x)+Math.abs(p.z-z);
      const target=level.gems.filter(g=>!collected.has(g.x+','+g.z)).sort((a,b)=>dist(a)-dist(b))[0]??level.goal;
      if(!dist(target)){
        if(collected.size===gemSet.size){report('At exit');continue}
        act='collect';
      }else{
        movement=dir=aim(x,z,target,dir);
        if(!read(0).open){report('Route blocked · '+read(0).tile);continue}
        act='move';
      }
    }
    if(act==='survey'){
      const sides=compass.map((name,i)=>name[0]+' '+read(i-dir).tile);
      report(sides.join(' · ')+' | Exit '+(Math.abs(level.goal.x-x)+Math.abs(level.goal.z-z)));continue;
    }
    if(act==='faceGoal'||act==='faceGem'){
      const distance=(p:{x:number;z:number})=>Math.abs(p.x-x)+Math.abs(p.z-z);
      const target=act==='faceGoal'?level.goal:level.gems.filter(g=>!collected.has(g.x+','+g.z)).sort((a,b)=>distance(a)-distance(b))[0];
      if(target)dir=aim(x,z,target,dir);
      report(!target?'All crystals collected':!distance(target)?'On target':compass[dir]+' · Target ('+target.x+', '+target.z+')');continue;
    }
    if(act==='avoid'){
      const side=[0,1,-1,2].find(i=>read(i).open);
      dir=heading(dir,side??0);report(side==null?'No open neighbor':'Clear heading · '+compass[dir]);continue;
    }
    if(act==='traverse'){
      if(read(0).open)act='move';
      else if(read(0).hazard&&read(0,2).open)act='jump';
      else{report('Traverse stopped · No safe landing');continue}
    }
    if(act==='strafeLeft'||act==='strafeRight'||act==='reverse'){
      const side=act==='reverse'?2:act==='strafeLeft'?-1:1;
      if(!read(side).open){report(skillInfo.get(act)![2]+' stopped · '+read(side).tile);continue}
      movement=heading(dir,side);act='move';
    }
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

    const [dx, dz] = DIR_DELTAS[movement];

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
