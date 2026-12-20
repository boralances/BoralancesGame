import {seeded} from './seed';
export type ComputeDir = 'up' | 'down' | 'left' | 'right';
export type TileColor = 'slate' | 'pink' | 'cyan' | 'gold';

export type ComputeStmt =
  | { kind: 'move'; dir: ComputeDir; lineId: number }
  | { kind: 'repeat'; times: number|'n'; body: ComputeStmt[]; lineId: number }
  | {kind:'def'|'call'|'set'|'inc';name:string;body?:ComputeStmt[];lineId:number}
  | { kind: 'ifColor'; negate?:boolean; color: TileColor; thenBody: ComputeStmt[]; elseBody?: ComputeStmt[]; lineId: number }
  | { kind: 'whileColor'; color: TileColor; negate?: boolean; body: ComputeStmt[]; lineId: number };

export interface ComputeCodeLine {
  lineId: number;
  indent: number;
  text: string;
}

export interface ComputeItLevel {
  id: number;
  title: string;
  tier:string;
  gridSize: number;
  start: { x: number; y: number };
  colors: TileColor[][];
  program: ComputeStmt[];
  codeLines: ComputeCodeLine[];
}

export interface TraceStep {
  memory:string; expectedDir: ComputeDir;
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
      out.push({ lineId: s.lineId, indent, text: `if ${s.negate?'not ':''}${s.color}:` });
      renderProgramLines(s.thenBody, indent + 1, out);
      if (s.elseBody && s.elseBody.length > 0) {
        if(s.elseBody.length===1&&s.elseBody[0].kind==='ifColor'){
          const idx=out.length;renderProgramLines(s.elseBody,indent,out);out[idx].text='else '+out[idx].text;
        }else{
          out.push({ lineId: s.lineId * 100 + 99, indent, text: 'else:' });
          renderProgramLines(s.elseBody, indent + 1, out);
        }
      }
    } else if (s.kind === 'whileColor') {
      out.push({
        lineId: s.lineId,
        indent,
        text: s.negate ? `while not ${s.color}:` : `while ${s.color}:`,
      });
      renderProgramLines(s.body, indent + 1, out);
    } else {
      out.push({lineId:s.lineId,indent,text:s.kind==='def'?'def '+s.name+'():':s.kind==='call'?s.name+'()':s.kind==='set'?'n = '+s.name:'n += '+s.name});
      if(s.body) renderProgramLines(s.body,indent+1,out);
    }
  }
  return out;
}

export function traceComputeProgram(level: ComputeItLevel): TraceStep[] {
  const steps: TraceStep[] = [];
  let x = level.start.x;
  let y = level.start.y;

  let n=0,fuel=1000;
  const stack:string[]=[],defs=new Map<string,ComputeStmt[]>();
  const run = (stmts: ComputeStmt[]) => {
    for (const s of stmts) {
      if(--fuel<0)throw Error('Execution limit');
      if (s.kind === 'move') {
        const [dx, dy] = DIR_DELTA[s.dir];
        const nx=x+dx,ny=y+dy;
        if(level.colors[ny]?.[nx]===undefined)throw Error('Boundary '+level.id);
        steps.push({ memory:[...stack,defs.size||n?'n = '+n:''].join(' '),expectedDir: s.dir, lineId: s.lineId, fromX: x, fromY: y, toX: nx, toY: ny });
        x = nx;
        y = ny;
      } else if (s.kind === 'repeat') {
        const times=s.times==='n'?n:s.times;
        for(let i=1;i<=times;i++){
          stack.push(i+'/'+times); run(s.body);stack.pop();
        }
      } else if (s.kind === 'ifColor') {
        const cur = level.colors[y]?.[x] ?? 'slate';
        if ((cur === s.color)!==!!s.negate) run(s.thenBody);
        else if (s.elseBody) run(s.elseBody);
      } else if (s.kind === 'whileColor') {
        let guard = 0;
        while (true) {
          const cur = level.colors[y]?.[x] ?? 'slate';
          const cond = s.negate ? cur !== s.color : cur === s.color;
          if (!cond) break;
          run(s.body);
          if(++guard>100)throw Error('Loop limit');
        }
      }else if(s.kind==='set') n=+s.name;
      else if(s.kind==='inc') n+=+s.name;
      else if(s.kind==='def') defs.set(s.name,s.body!);
      else {stack.push(s.name);run(defs.get(s.name)!);stack.pop();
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


  const names=['Loops','Color gates','Compound logic','While','Functions','Memory','Grandmaster'];
  for(let id=11;id<=100;id++){
    const t=Math.floor((id-11)/13), k=(id-11)%13;
    const grid=emptyGrid(7), forward=id%2?'right':'left', x=id%2?0:6;
    const length=3+k%4, color:TileColor=k%2?'pink':'cyan';
    for(let i=0;i<=6;i++){
      grid[3][Math.abs(x-i)]=i>=length?'gold':(t===1||t===2||t===5||t===6&&k%2===1)?((k+3*i+i*i)%5<2?'pink':'cyan'):color;
      grid[2][i]=(i*k+id)%3?'cyan':'pink';
      grid[4][i]=(i+id)%3?'gold':'pink';
    }
    let line=0;
    const move=(dir:ComputeDir):ComputeStmt=>({kind:'move',dir,lineId:++line});
    const step=()=>move(forward);
    const repeat=(times:number|'n',...body:ComputeStmt[]):ComputeStmt=>({kind:'repeat',times,body,lineId:++line});
    const cmd=(kind:'def'|'call'|'set'|'inc',name:string,...body:ComputeStmt[]):ComputeStmt=>({kind,name,body,lineId:++line});
    const test=(c:TileColor,a:ComputeStmt[],b:ComputeStmt[],negate=false):ComputeStmt=>({kind:'ifColor',color:c,thenBody:a,elseBody:b,negate,lineId:++line});
    const until=(...body:ComputeStmt[]):ComputeStmt=>({kind:'whileColor',color:k%2?'gold':color,negate:!!(k%2),body,lineId:++line});
    const swing=(up:boolean)=>[move(up?'up':'down'),move(up?'down':'up')];
    const gate=()=>test('pink',swing(true),t<2?swing(false):[test('gold',swing(false),[...swing(false),...swing(true)],true)],t>=2&&k%3===0);
    const scan=()=>cmd('call','scan');
    let program:ComputeStmt[];
    if(t===0)program=[repeat(2+k%2,repeat(1+k%2,step()),...swing(k%3===0))];
    else if(t<=2)program=[repeat(length,gate(),step()),gate()];
    else if(t===3)program=[until(gate(),step()),gate()];
    else if(t===4)program=[cmd('def','scan',move('up'),test('cyan',[step(),move('down')],[move('down'),step()])),repeat(length,scan()),gate()];
    else if(t===5)program=[cmd('set',String(1+k%2)),repeat(2,repeat('n',step()),gate(),cmd('inc','1')),repeat('n',...swing(k%2===0))];
    else program=[cmd('set','0'),cmd('def','scan',gate(),step()),cmd('def','route',until(scan(),cmd('inc','1'))),cmd('call','route'),repeat('n',gate(),move(id%2?'left':'right'))];

    program.push(...swing(k%2===1),...Array.from({length:Math.floor(k/4)},()=>move(k%2?'up':'down')));
    levels.push(makeLevel(id,names[t]+' · '+(k+1),names[t],7,{x,y:3},grid,program));
  }
  return levels;
}
const classics=buildAllLevels();
export const cpuTiers=['Core instructions','Logic lab','Nested loops','Color routing','Else if','Edge traps','Functions','Counters','Nested calls','Grandmaster CPU Gauntlet'];
export const CPU_COUNT=500;
export function cpuMeta(id:number){
 const tier=cpuTiers[Math.floor((id-1)/50)];
 const title=(id%25===0?'Boss · ':'')+(id<=100?classics[id-1].title:tier+' '+((id-1)%50+1));
 return {id,tier,title};
}
export function getCPU(id:number):ComputeItLevel{
 if(!Number.isInteger(id)||id<1||id>CPU_COUNT)throw RangeError('Invalid CPU level');
 if(id<=100)return {...classics[id-1],...cpuMeta(id)};
 const {tier,title}=cpuMeta(id),t=Math.floor((id-1)/50),rand=seeded(id);
 const size=7,grid=emptyGrid(size),turn=rand(4),dirs:ComputeDir[]=['right','down','left','up'];
 const point=(x:number,y:number)=>{
 for(let j=0;j<turn;j++)[x,y]=[6-y,x];return {x,y};
 };
 const colors:TileColor[]=['pink','cyan','slate'];
 for(let x=0;x<7;x++)for(let y=0;y<7;y++){
 const p=point(x,y);grid[p.y][p.x]=x===6?'gold':colors[rand(3)];
 }
 let line=0;
 const move=(d:number):ComputeStmt=>({kind:'move',dir:dirs[(turn+d)%4],lineId:++line});
 const rep=(times:number|'n',...body:ComputeStmt[]):ComputeStmt=>({kind:'repeat',times,body,lineId:++line});
 const test=(color:TileColor,thenBody:ComputeStmt[],elseBody:ComputeStmt[],negate=false):ComputeStmt=>({kind:'ifColor',color,thenBody,elseBody,negate,lineId:++line});
 const cmd=(kind:'def'|'call'|'inc'|'set',name:string,...body:ComputeStmt[]):ComputeStmt=>({kind,name,body,lineId:++line});
 const until=(...body:ComputeStmt[]):ComputeStmt=>({kind:'whileColor',color:'gold',negate:true,body,lineId:++line});
 const side=rand(2)?1:3;
 const arc=(d:number,k=1)=>[rep(k,move(d)),rep(k,move((d+2)%4))];
 const gate=()=>test('pink',arc(side,1+rand(3)),t===3?arc(4-side):[test('cyan',arc(4-side,1+rand(3)),[...arc(1),...arc(3)],!!rand(2))],!!rand(2));
 const step=()=>move(0),back=()=>move(2);
 let program:ComputeStmt[];
 if(t===2)program=[rep(3,rep(2,step(),...arc(side,1+rand(3))),...arc(4-side,1+rand(2)))];
 else if(t<=4)program=[rep(2,rep(3,gate(),step()),...arc(side))];
 else if(t===5)program=[until(gate(),step()),rep(2,back(),gate())];
 else if(t===6)program=[cmd('def','route',gate(),step()),rep(2,rep(3,cmd('call','route')),...arc(side))];
 else if(t===7)program=[cmd('set','1'),rep(3,rep('n',gate(),step()),cmd('inc','1')),rep('n',back())];
 else program=[cmd('def','probe',gate()),cmd('def','route',cmd('call','probe'),step(),cmd('inc','1')),cmd('set','0'),until(cmd('call','route')),rep('n',back(),t===9?gate():cmd('call','probe'))];
 if(id%25===0)program.push(cmd('def','relay',...arc(side,2),...arc(4-side)),rep(2,cmd('call','relay'),gate()));
 if(id===500)program.push(cmd('set','2'),rep(2,rep('n',cmd('call','probe'),step()),cmd('inc','1')),step());
 program.push(...Array.from({length:rand(3)+1},()=>move(side)));
 return makeLevel(id,title,tier,size,point(0,3),grid,program);
}
// Preserve indexed access for existing consumers without building every program.
export const COMPUTE_IT_LEVELS:ComputeItLevel[]=new Array(CPU_COUNT);
for(let i=0;i<CPU_COUNT;i++)Object.defineProperty(COMPUTE_IT_LEVELS,i,{enumerable:true,get:()=>getCPU(i+1)});
