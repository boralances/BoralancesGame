export type ComputeDir = 'up' | 'down' | 'left' | 'right';
export type TileColor = 'slate' | 'pink' | 'cyan' | 'gold';

export type ComputeStmt =
  | { kind: 'move'; dir: ComputeDir; lineId: number }
  | { kind: 'repeat'; times: number; body: ComputeStmt[]; lineId: number }
  | { kind: 'ifColor'; color: TileColor; thenBody: ComputeStmt[]; elseBody?: ComputeStmt[]; lineId: number }
  | { kind: 'whileColor'; color: TileColor; negate?: boolean; body: ComputeStmt[]; lineId: number };

export interface ComputeCodeLine {
  lineId: number;
  indent: number;
  text: string;
}

export interface ComputeItLevel {
  id: number;
  title: string;
  tier: 'Sequential' | 'Loops' | 'Conditionals' | 'While' | 'Master';
  gridSize: number;
  start: { x: number; y: number };
  colors: TileColor[][];
  program: ComputeStmt[];
  codeLines: ComputeCodeLine[];
}

export interface TraceStep {
  expectedDir: ComputeDir;
  lineId: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

const DIR_DELTA: Record<ComputeDir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function renderProgramLines(stmts: ComputeStmt[], indent = 0, out: ComputeCodeLine[] = []): ComputeCodeLine[] {
  for (const s of stmts) {
    if (s.kind === 'move') {
      out.push({ lineId: s.lineId, indent, text: `${s.dir}()` });
    } else if (s.kind === 'repeat') {
      out.push({ lineId: s.lineId, indent, text: `repeat(${s.times}):` });
      renderProgramLines(s.body, indent + 1, out);
    } else if (s.kind === 'ifColor') {
      out.push({ lineId: s.lineId, indent, text: `if ${s.color}:` });
      renderProgramLines(s.thenBody, indent + 1, out);
      if (s.elseBody && s.elseBody.length > 0) {
        out.push({ lineId: s.lineId * 100 + 99, indent, text: 'else:' });
        renderProgramLines(s.elseBody, indent + 1, out);
      }
    } else if (s.kind === 'whileColor') {
      out.push({
        lineId: s.lineId,
        indent,
        text: s.negate ? `while not ${s.color}:` : `while ${s.color}:`,
      });
      renderProgramLines(s.body, indent + 1, out);
    }
  }
  return out;
}

export function traceComputeProgram(level: ComputeItLevel): TraceStep[] {
  const steps: TraceStep[] = [];
  let x = level.start.x;
  let y = level.start.y;

  const run = (stmts: ComputeStmt[]) => {
    for (const s of stmts) {
      if (steps.length >= 60) return;
      if (s.kind === 'move') {
        const [dx, dy] = DIR_DELTA[s.dir];
        const nx = Math.max(0, Math.min(level.gridSize - 1, x + dx));
        const ny = Math.max(0, Math.min(level.gridSize - 1, y + dy));
        steps.push({ expectedDir: s.dir, lineId: s.lineId, fromX: x, fromY: y, toX: nx, toY: ny });
        x = nx;
        y = ny;
      } else if (s.kind === 'repeat') {
        for (let i = 0; i < s.times; i++) {
          run(s.body);
          if (steps.length >= 60) return;
        }
      } else if (s.kind === 'ifColor') {
        const cur = level.colors[y]?.[x] ?? 'slate';
        if (cur === s.color) run(s.thenBody);
        else if (s.elseBody) run(s.elseBody);
      } else if (s.kind === 'whileColor') {
        let guard = 0;
        while (guard < 12 && steps.length < 60) {
          const cur = level.colors[y]?.[x] ?? 'slate';
          const cond = s.negate ? cur !== s.color : cur === s.color;
          if (!cond) break;
          run(s.body);
          guard++;
        }
      }
    }
  };

  run(level.program);
  return steps;
}

function emptyGrid(size: number, fill: TileColor = 'slate'): TileColor[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => fill));
}

function makeLevel(
  id: number,
  title: string,
  tier: ComputeItLevel['tier'],
  gridSize: number,
  start: { x: number; y: number },
  colors: TileColor[][],
  program: ComputeStmt[]
): ComputeItLevel {
  return {
    id,
    title,
    tier,
    gridSize,
    start,
    colors,
    program,
    codeLines: renderProgramLines(program),
  };
}

function buildAllLevels(): ComputeItLevel[] {
  const levels: ComputeItLevel[] = [];

  // Tier 1: Sequential (Lv 1–10)
  const seqSpecs: Array<[string, { x: number; y: number }, ComputeDir[]]> = [
    ['First Step Right', { x: 1, y: 2 }, ['right', 'right']],
    ['Corner Turn', { x: 1, y: 1 }, ['right', 'right', 'down']],
    ['Staircase', { x: 0, y: 1 }, ['right', 'down', 'right', 'down']],
    ['Square Walk', { x: 1, y: 1 }, ['right', 'down', 'left', 'up']],
    ['Zig-Zag Sprint', { x: 0, y: 2 }, ['right', 'up', 'right', 'down', 'right']],
    ['Reverse Climb', { x: 3, y: 3 }, ['left', 'up', 'left', 'up']],
    ['Box Perimeter', { x: 1, y: 1 }, ['right', 'right', 'down', 'down', 'left']],
    ['Snake Path', { x: 0, y: 0 }, ['down', 'right', 'right', 'down', 'left']],
    ['Crosshair', { x: 2, y: 2 }, ['up', 'down', 'right', 'left', 'down']],
    ['Sequential Boss', { x: 0, y: 3 }, ['right', 'up', 'right', 'up', 'right', 'down']],
  ];
  seqSpecs.forEach(([title, start, dirs], i) => {
    const program: ComputeStmt[] = dirs.map((dir, idx) => ({ kind: 'move', dir, lineId: idx + 1 }));
    levels.push(makeLevel(i + 1, title, 'Sequential', 5, start, emptyGrid(5), program));
  });

  // Tier 2: Repeat Loops (Lv 11–20)
  for (let i = 0; i < 10; i++) {
    const id = 11 + i;
    const g = emptyGrid(5);
    const times = 2 + (i % 3);
    const program: ComputeStmt[] =
      i % 2 === 0
        ? [
            {
              kind: 'repeat',
              times,
              lineId: 1,
              body: [
                { kind: 'move', dir: 'right', lineId: 2 },
                ...(i >= 4 ? [{ kind: 'move' as const, dir: 'down' as const, lineId: 3 }] : []),
              ],
            },
          ]
        : [
            {
              kind: 'repeat',
              times: 2,
              lineId: 1,
              body: [
                { kind: 'move', dir: 'right', lineId: 2 },
                { kind: 'move', dir: 'up', lineId: 3 },
              ],
            },
            { kind: 'move', dir: 'left', lineId: 4 },
          ];
    levels.push(
      makeLevel(
        id,
        `Repeat Loop #${i + 1}`,
        'Loops',
        5,
        i % 2 === 0 ? { x: 0, y: 0 } : { x: 0, y: 3 },
        g,
        program
      )
    );
  }

  // Tier 3: Color Conditionals (Lv 21–30)
  for (let i = 0; i < 10; i++) {
    const id = 21 + i;
    const g = emptyGrid(5);
    const color: TileColor = i % 3 === 0 ? 'pink' : i % 3 === 1 ? 'cyan' : 'gold';
    g[2][0] = color;
    g[2][2] = color;
    g[1][2] = color;
    const program: ComputeStmt[] = [
      {
        kind: 'repeat',
        times: 4,
        lineId: 1,
        body: [
          {
            kind: 'ifColor',
            color,
            lineId: 2,
            thenBody: [{ kind: 'move', dir: 'right', lineId: 3 }],
            elseBody: [{ kind: 'move', dir: i % 2 === 0 ? 'up' : 'down', lineId: 4 }],
          },
        ],
      },
    ];
    levels.push(
      makeLevel(id, `Color Branch #${i + 1}`, 'Conditionals', 5, { x: 0, y: 2 }, g, program)
    );
  }

  // Tier 4: While Loops (Lv 31–40)
  for (let i = 0; i < 10; i++) {
    const id = 31 + i;
    const g = emptyGrid(6);
    const runLen = 2 + (i % 3);
    const negate = i % 2 === 1;
    if (negate) {
      g[2][runLen] = 'gold';
    } else {
      for (let c = 0; c < runLen; c++) g[2][c] = 'cyan';
    }
    const program: ComputeStmt[] = [
      {
        kind: 'whileColor',
        color: negate ? 'gold' : 'cyan',
        negate,
        lineId: 1,
        body: [{ kind: 'move', dir: 'right', lineId: 2 }],
      },
      { kind: 'move', dir: 'down', lineId: 3 },
    ];
    levels.push(makeLevel(id, `While Loop #${i + 1}`, 'While', 6, { x: 0, y: 2 }, g, program));
  }

  // Tier 5: Master Combos (Lv 41–50)
  for (let i = 0; i < 10; i++) {
    const id = 41 + i;
    const g = emptyGrid(6);
    g[3][0] = 'pink';
    g[3][1] = 'pink';
    g[3][2] = 'cyan';
    g[2][2] = 'gold';
    g[2][3] = 'pink';
    const program: ComputeStmt[] = [
      {
        kind: 'whileColor',
        color: 'pink',
        lineId: 1,
        body: [{ kind: 'move', dir: 'right', lineId: 2 }],
      },
      {
        kind: 'ifColor',
        color: 'cyan',
        lineId: 3,
        thenBody: [{ kind: 'move', dir: 'up', lineId: 4 }],
        elseBody: [{ kind: 'move', dir: 'down', lineId: 5 }],
      },
      {
        kind: 'repeat',
        times: 2,
        lineId: 6,
        body: [{ kind: 'move', dir: 'right', lineId: 7 }],
      },
    ];
    levels.push(makeLevel(id, `CPU Master #${i + 1}`, 'Master', 6, { x: 0, y: 3 }, g, program));
  }

  return levels;
}

export const COMPUTE_IT_LEVELS: ComputeItLevel[] = buildAllLevels();
