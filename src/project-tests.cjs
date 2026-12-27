const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const resolve=require('module')._resolveFilename;
require('module')._resolveFilename=function(name,...args){
  return resolve.call(this,name.startsWith('@/')?path.join(__dirname,name.slice(2)):name,...args);
};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {functionLabs}=require('./data/lessons/functionLabs');
{
 const saved=new Map();
 const file=require.resolve('./store/useGameStore');
 global.window={localStorage:{
   getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)
 }};
 const reload=()=>{delete require.cache[file];return require(file).useGameStore.getState()};
 const id='code-python-1',lab='lab-python-start-0',score={accuracy:100,xpEarned:90,avgMs:800};
 const times=[800];
 reload().saveCodingStep(id,times,30);
 times.push(750);
 assert.deepEqual(reload().codingProgress[id],{times:[800],step:1,xp:30});
 reload().saveCodingStep(id,times,60);
 assert.equal(reload().codingProgress[id].step,2);
 for(const key of [id,lab,lab])reload().completeLesson(key,score);
 assert.equal(reload().codingProgress[id],undefined);
 assert.deepEqual(reload().completedLessonIds,[id,lab]);
 delete require.cache[file];
 delete global.window;
 console.log('VS Code checkpoints, reload and replay counts passed');
}

for(const lang of ['web','go','python','cpp']){
  for(const {challenges:[c]} of functionLabs(lang)){
    const code=c.initialFile.code;
    assert(!c.validate({code}));
    assert(!c.validate({code:code.replace('TODO','0')}));
    assert(c.validate({code:code.replace('TODO',c.hint.split('solution: ')[1])}));
  }
}
console.log('40 function projects passed');
for(const {challenges:[c]} of require('./data/lessons/designLabs').designLabs){
  const s=structuredClone(c.initialScene);
  assert(!c.validate(s));
  const m=s.meshes.at(-1);
  [m.position,m.scale]=[...c.instruction.matchAll(/XYZ to \(([^)]+)\)/g)].map(match=>{
    const [x,y,z]=match[1].split(', ').map(Number);
    return [x,z,y];
  });
  m.color=c.instruction.match(/#[0-9a-f]{6}/)[0];
  assert(c.validate(s));
}
console.log('10 models passed');
const {compilePython,compileJavaScript,simulateRun,compileBlocks}=require('./engines/world3d/commandCompiler');
const {getWorld3DLevel}=require('./data/world3dLevels');
const actions=['scan','safeMove','jumpGap','turnAround'];
assert.deepEqual(compilePython('hero.scan()\nhero.safe_move()\nhero.jump_gap()\nhero.turn_around()').actions,actions);
assert.deepEqual(compileJavaScript('hero.scan();hero.safeMove();hero.jumpGap();hero.turnAround()').actions,actions);
assert.deepEqual(compileBlocks(actions.map(type=>({type}))).actions,actions);
const level={...getWorld3DLevel(1),gridSize:4,tiles:[['floor','floor','gap','goal']],start:{x:0,z:0,dir:1},goal:{x:3,z:0},gems:[]};
assert(simulateRun(level,actions).won);
assert(!simulateRun(level,['turnAround','safeMove']).crashed);
const {skills}=require('./engines/world3d/skills');
const keys=skills.map(([key])=>key);
assert.deepEqual(compilePython(skills.map(([,py])=>'hero.'+py+'()').join('\n')).actions,keys);
assert.deepEqual(compileJavaScript(keys.map(key=>'hero.'+key+'();').join('')).actions,keys);
assert.deepEqual(compileBlocks(keys.map(type=>({type}))).actions,keys);
assert(simulateRun(level,['faceWest','faceEast','rangeFinder','navigate','traverse']).won);
assert(simulateRun(level,['followLeft','traverse']).won);
assert(simulateRun(level,['survey','faceGoal','traverse','traverse']).won);
assert(simulateRun(level,['turnLeft','strafeRight','turnRight','traverse']).won);
assert(simulateRun(level,['move','reverse','move','traverse']).won);
assert.equal(simulateRun(level,['move','avoid']).frames[2].dir,3);
const {modelAdvice,graphAdvice,codeAdvice,questAdvice}=require('./data/lessons/liveCoach');
const {routePlan,routeCues,lessonCues}=require('./data/lessons/coachSteps');
const {exerciseLevel,exerciseError}=require('./engines/world3d/exercises');
for(let n=1;n<=2000;n++){
 const base=getWorld3DLevel(n);
 for(const i of [0,1,2]){
  const q=exerciseLevel(base,i);
  const plan=i===2?['survey','turnAround',...base.solution.map(a=>a==='move'?'traverse':a)]:
    i===1?base.solution.map(a=>a==='turnLeft'?'turnRight':a==='turnRight'?'turnLeft':a):base.solution;
  assert.deepEqual(routePlan(q,i),plan);
  const cues=routeCues(q,i,'blocks');
  if(n===1&&i===0){
    const wrongTurn=questAdvice(q,i,'blocks',compileBlocks([{type:'move'},{type:'turnLeft'}]),cues);
    assert.equal(wrongTurn.target,'block-1');
    assert.match(wrongTurn.note,/1 left/);
  }
  assert.equal(questAdvice(q,i,'blocks',{actions:plan},cues).target,'quest-run');
  if(i===2)assert(questAdvice(q,i,'blocks',compileBlocks([{type:'move'}]),cues).wrong);
  for(const mode of ['blocks','blueprints','js','python']){
    const steps=routeCues(q,i,mode);
    assert(steps.length>3&&steps.every(s=>s.body&&!s.body.includes('undefined')));
  }
  assert(!exerciseError(i,q.optimalSteps,plan)&&simulateRun(q,plan).won,'exercise '+n+'/'+i);
  if(i)assert(exerciseError(i,q.optimalSteps,[...plan,'scan']));
 }
}
console.log('6,000 Quest exercises passed');
const {createBlueprintNode}=require('./engines/blueprints/nodeCatalog');
const {executeBlueprintGraph,evaluateBlueprintTests}=require('./engines/blueprints/blueprintEvaluator');
(async()=>{
for(const {challenges:[c]} of require('./data/lessons/gameLabs').gameLabs){
  const map=c.testSpecs[0].value;
  const nodes=[...c.initialNodes],edges=[];
  function add(kind){
    const source=nodes.at(-1).id,target='n'+nodes.length;
    nodes.push(createBlueprintNode(kind,{x:0,y:0},target));
    edges.push({source,target,sourceHandle:'out:exec:exec',targetHandle:'in:exec:exec'});
  }
  for(let i=1;i<map.length;i++){
    if(map[i]==='~'){add('runner_jump');i++}else add('runner_step');
    if(map[i]==='*')add('runner_take');
  }
  assert(!evaluateBlueprintTests(nodes,edges,true,[],c.testSpecs).passed);
  const logs=await executeBlueprintGraph(nodes,edges,{onActiveNode(){},onLog(){},shouldStop:()=>false});
  assert(evaluateBlueprintTests(nodes,edges,true,logs,c.testSpecs).passed);
}
console.log('10 platform graphs passed');
})()
const {arrangeGraph}=require('./engines/blueprints/arrange');
const graph=['a','b','c','d','e'].map(id=>createBlueprintNode('branch',{x:0,y:0},id));
const wires=['ab','ac','bd','cd'].map(pair=>({source:pair[0],target:pair[1]}));
const layout=arrangeGraph(graph,wires);
assert(layout[0].position.x<layout[1].position.x);
assert(layout[1].position.x<layout[3].position.x);
assert.notEqual(layout[1].position.y,layout[2].position.y);
assert.deepEqual(graph.map(n=>n.position.x),[0,0,0,0,0]);
const cycle=arrangeGraph(graph,[...wires,{source:'d',target:'a'}]);
assert.equal(new Set(cycle.map(n=>JSON.stringify(n.position))).size,5);
console.log('Blueprint branching, cycle and isolated node layout passed');

for(let i=1;i<=2000;i++){
  const quest=getWorld3DLevel(i);
  const sim=simulateRun(quest,quest.solution);
  assert(sim.won, 'Quest '+i+' failed: '+sim.failReason);
  assert(sim.frames.length>=2);
  assert(sim.frames.length<=quest.solution.length+2);
  if(!sim.crashed) assert.equal(sim.frames.length,quest.solution.length+2);
}
console.log('2000 Quest playback frame sequences checked');

const {modeling,scenarios}=require('./data/lessons/workshops');
for(const {challenges:[c]} of modeling){
 const scene=c.initialScene;
 assert(!c.validate(scene));
 assert(c.validate({...scene,meshes:scene.guide}));
}
const cpu=require('./data/computeItLevels');
assert.equal(cpu.COMPUTE_IT_LEVELS.length,500);
for(const l of cpu.COMPUTE_IT_LEVELS){
 const steps=cpu.traceComputeProgram(l);
 assert(steps.length);
 assert.deepEqual(steps,cpu.traceComputeProgram(l));
 assert(steps.every(s=>l.colors[s.toY]?.[s.toX]&&l.codeLines.some(c=>c.lineId===s.lineId)));
}
console.log('60 modeling briefs and 500 CPU traces passed');
(async()=>{
 for(const {lesson,edges} of scenarios){
 const c=lesson.challenges[0],nodes=c.initialNodes;
 for(const links of [[],edges]){
 const logs=await executeBlueprintGraph(nodes,links,{fast:true,onActiveNode(){},onLog(){},shouldStop:()=>false});
 assert.equal(evaluateBlueprintTests(nodes,links,true,logs,c.testSpecs).passed,links.length>0,lesson.id);
 }
 }
 console.log('56 gameplay graphs passed');
})().catch(e=>{console.error(e);process.exitCode=1});

const {legacyContracts:contracts,tickets}=require('./data/jobs');
assert.equal(new Set(contracts.map(c=>c.id)).size,36);
for(const {answer,challenge:c} of tickets){
 assert(!c.validate({code:c.initialFile.code}));
 assert(c.validate({code:c.initialFile.code.replace('TODO',answer)}));
}
for(const job of contracts){
 if(job.track==='blender')assert(job.validate({...job.initialScene,meshes:job.initialScene.guide}));
 if(job.track==='blueprints')assert(scenarios.some(s=>s.lesson.challenges[0]===job));
}
const {customQuest}=require('./data/customQuest');
assert.throws(()=>customQuest('bad'));
assert(simulateRun(customQuest('@SSB..G'+'.'.repeat(42)),Array(6).fill('move')).won);
assert(!simulateRun(customQuest('@SSB..G'+'.'.repeat(42)),['jump','move','move','move','move']).won);
assert.deepEqual(compilePython('for i in range(2):\n    hero.move(2)\nhero.jump()').sources,[2,2,2,2,3]);
assert.deepEqual(compileJavaScript('hero.move(2);\nhero.jump();').sources,[1,1,2]);
console.log('36 contracts, multi-switch builder and source mapping passed');

const {grouped,selection,selectMesh}=require('./engines/blender/groups');
const pair=structuredClone(modeling[0].challenges[0].initialScene);
const selected=selectMesh(pair,pair.meshes[0].id,true);
assert.equal(selection(selected).length,2);
const transformed=grouped(selected,{...selected,meshes:selected.meshes.map((m,i)=>i?m:{...m,position:[2,.4,0],scale:m.scale.map(v=>2*v),rotation:[0,Math.PI,0]})});
assert(Math.abs(transformed.meshes.at(-1).position[0]+1.6)<.001);
assert.equal(transformed.meshes.at(-1).scale[0],2);
assert.equal(selection(selectMesh(selected,pair.meshes[0].id,true)).length,1);
assert.deepEqual(compileBlocks([{type:'move',count:3},{type:'jump'}]).sources,[0,0,0,1]);
for(let i=25;i<=2000;i+=25)assert(getWorld3DLevel(i).isBoss);
console.log('Group transforms, block sources and boss milestones passed');
(async()=>{
 const {variableNode}=require('./engines/blueprints/nodeCatalog');
 const a=createBlueprintNode('event_begin_play',{x:0,y:0}),b=variableNode('status','string',true),c=variableNode('status','string',false),d=createBlueprintNode('print_string',{x:600,y:0});
 b.data.values.value='checkpoint';
 const edges=[[a,b],[b,d],[c,d]].map(([u,v],idx)=>({id:String(idx),source:u.id,target:v.id,sourceHandle:idx===2?'out:string:value':'out:exec:exec',targetHandle:idx===2?'in:string:message':'in:exec:exec'}));
 const history=[];
 const logs=await executeBlueprintGraph([a,b,c,d],edges,{fast:true,shouldStop:()=>false,onActiveNode(){},onLog(){},beforeStep:async(id,path,vars)=>history.push({id,path,vars})});
 assert.equal(history.at(-1).vars.status,'checkpoint');
 assert.equal(history.at(-1).path.length,3);
 assert(logs.some(l=>l.type==='print'&&l.message.endsWith('checkpoint')));
 for(const {lesson,edges} of scenarios){
 const c=lesson.challenges[0];
 const logs=await executeBlueprintGraph(c.initialNodes,edges.slice(0,-1),{fast:true,onActiveNode(){},onLog(){},shouldStop:()=>false});
 assert(!evaluateBlueprintTests(c.initialNodes,edges.slice(0,-1),true,logs,c.testSpecs).passed,lesson.id);
 }
 console.log('Variable watches, call stack and 56 broken graph checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});

const {board,engineering}=require('./data/jobs');
const {season,gameplay}=require('./data/season');
const {compileBlueprintGraph}=require('./engines/blueprints/blueprintEvaluator');
assert.equal(board.length,1536);
assert.equal(new Set(board.map(r=>r.id)).size,board.length);
for(const group of [0,1,2])assert.equal(board.filter(c=>c.group===group).length,512);
function checkScene(c){
 const s=c.initialScene;
 assert(!c.validate(s),c.id);
 const done={...s,meshes:s.guide};
 assert(c.validate(done),c.id);
 const wrong=structuredClone(done);wrong.meshes.at(-1).position[0]+=.4;
 assert(!c.validate(wrong),c.id);
}
async function checkGraph(c,edges){
 const nodes=c.initialNodes;
 assert(compileBlueprintGraph(nodes,edges).ok);
 for(const edge of edges){
 assert(nodes.find(n=>n.id===edge.source).data.outputs.some(p=>p.id===edge.sourceHandle),edge.id);
 assert(nodes.find(n=>n.id===edge.target).data.inputs.some(p=>p.id===edge.targetHandle),edge.id);
 }
 for(const links of [edges,edges.slice(1)]){
 const logs=await executeBlueprintGraph(nodes,links,{fast:true,onActiveNode(){},onLog(){},shouldStop:()=>false});
 assert.equal(evaluateBlueprintTests(nodes,links,true,logs,c.testSpecs).passed,links===edges,c.id);
 }
}
(async()=>{
 const models=season('blender'),games=season('blueprints');
 assert.equal(models.length,500);assert.equal(games.length,500);
 for(let n=1;n<=500;n++){
 checkScene(models[n-1].challenges[0]);
 await checkGraph(games[n-1].challenges[0],gameplay(n).edges);
 }
 for(const row of board){
 const c=row.open(),n=row.number-12;
 assert.equal(row.id,c.id);
 if(c.track==='blender')checkScene(c);
 if(c.track==='blueprints')await checkGraph(c,n>0?gameplay(n,true).edges:scenarios.find(s=>s.lesson.id===c.id).edges);
 if(c.track==='coding'){
 const {answer}=n>0?engineering(n):tickets.find(t=>t.challenge.id===c.id);
 const code=c.initialFile.code;
 assert(!c.validate({code}));assert(!c.validate({code:code.replace('TODO','0')}));
 assert(c.validate({code:code.replace('TODO',answer)}),c.id);
 }
 }
 console.log('500 additional Blender labs, 500 additional Blueprint labs, 1536 client contracts passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const {ALL_LESSONS}=require('./data/lessons/index');
 const {practiceLesson,graph}=require('./data/lessons/practice');
 const counts={blender:0,blueprints:0,coding:0};
 for(const base of ALL_LESSONS){
  if(base.track==='writing')continue;
  const lesson=practiceLesson(base);
  assert.equal(lesson.challenges.length,3);
  const seed=Array.from(base.id).reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
  for(const [i,c] of lesson.challenges.entries()){
   assert(lessonCues(c).every(s=>s.title&&s.body),base.id);
   const n=seed+i*107;
   counts[c.track]++;
   if(c.track==='blender'){
    const s=c.initialScene;
    assert(!s.meshes.length&&!c.validate(s));
    const meshes=s.guide.map((m,k)=>({...m,id:'user-'+k})).reverse();
    assert(c.validate({...s,meshes}),base.id);
    assert.equal(modelAdvice(s,true,false,null,c).target,'add');
    assert.equal(modelAdvice({...s,meshes},true,false,null,c).target,'');
    const changed=structuredClone(meshes);
    changed.at(-1).position[2]+=2;
    assert.equal(modelAdvice({...s,meshes:changed},true,false,changed.at(-1).id,c).target,'position2');
    assert(!c.validate({...s,meshes:meshes.slice(1)}));
   }else if(c.track==='blueprints'){
    assert(!c.initialNodes.length&&!c.initialEdges.length);
    const {nodes,edges}=graph(n,i);
    const advise=links=>graphAdvice(nodes,links,false,'',null,c,lessonCues(c));
    assert.equal(advise(edges).target,'test');
    assert(advise(edges.slice(1)).target.startsWith('pin-'));
    const ids=new Map(nodes.map((node,k)=>[node.id,'custom-'+k]));
    await checkGraph({...c,initialNodes:nodes.map(v=>({...v,id:ids.get(v.id)}))},
      edges.map(e=>({...e,source:ids.get(e.source),target:ids.get(e.target)})));
   }else{
    const f=c.initialFile;
    assert(f.runCases?.length);
    const cues=lessonCues(c);
    assert(codeAdvice('def incorrect_name(x):','',false,false,c,cues).wrong);
    assert(codeAdvice('x','Syntax error',false,false,c,cues).wrong);
    assert.equal(codeAdvice('','',false,false,c,cues).index,0);
    assert(!c.validate({code:'',lastShortcut:null}));
    const verifies=code=>f.test(code).every(r=>r.expected===r.value);
    assert.equal(f.code,'');
    assert(!c.validate({code:''}));
    const head=c.instruction.split('\n')[0],lang=f.language;
    const [,,a,b]=require('./data/lessons/programs').theme(seed);
    const py=lang==='python',go=lang==='go',cpp=lang==='cpp',end=py||go?'':';';
    const bonus=2+seed%9,limit=3+Math.floor(seed/9)%7;
    const decl=py?'total = ':go?'total := ':cpp?'int total = ':'let total = ';
    const loop=py?'for i in range('+a+'):':go?'for i := 0; i < '+a+'; i++ {':'for ('+(cpp?'int':'let')+' i = 0; i < '+a+'; i++) {';
    const cond=a+' >= '+limit;
    const branch=py?'if '+cond+':':go?'if '+cond+' {':'if ('+cond+') {';
    const variant=Math.floor(seed/72)%3;
    const add=[bonus,'total',a+' * '+bonus][variant];
    const increment=[b+' + i * '+bonus,b+' + i * i',b+' * (i + 1)'][variant];
    const lines=[head,'    '+decl+(i===2?'0':a+' * '+b)+end];
    if(i){
      lines.push('    '+(i===1?branch:loop),'        total += '+(i===1?add:increment)+end);
      if(!py)lines.push('    }');
    }
    lines.push('    return total'+(i?'':' + '+add)+end);
    if(!py)lines.push('}');
    const code=lines.join('\n');
    if(i===1)assert(!verifies(code.replace('>=','>')));
    if(i===2)assert(!verifies(code.replace(/\bi (?=[*+])/,'1 ')));
    assert(verifies(code),base.id+' '+code);
    assert(!verifies(code.replace('return ','return 1+')));
   }
  }
 }
 console.log('From-scratch exercises passed',counts);
})().catch(err=>{console.error(err);process.exitCode=1});

{
 const {labs,sculptures,games,tracks}=require('./data/lessons/studioProjects');
 const {getLessonById}=require('./data/lessons');
 const {controls,playCourse}=require('./engines/blueprints/runner');
 const {createBlueprintNode}=require('./engines/blueprints/nodeCatalog');
 assert.equal(labs.length,222);
 for(const entry of labs)for(const c of entry.challenges){
   const steps=lessonCues(c);
   assert(steps.length>=3&&steps.every(s=>s.title&&s.body),entry.id);
 }
 console.log('Coach guides verified for 222 projects and all Quest modes');
 for(const lab of labs)assert.equal(getLessonById(lab.id),lab);
 const cube={type:'cube',id:'new',name:'Cube.001',position:[0,.55,0],rotation:[0,0,0],scale:[1,1,1],color:'#94a3b8',extrusions:[]};
 for(const [i,change] of [{},{scale:[2,1,1]},{position:[0,2,0]},{bevel:true}].entries()){
   const c=sculptures[i].challenges[0];
   assert.equal(c.validate({...c.initialScene,meshes:[cube]}),i===0);
   assert(c.validate({...c.initialScene,meshes:[{...cube,...change}]}));
 }
 for(const lab of sculptures){
  const c=lab.challenges[0],s=c.initialScene;
  assert(!c.validate(s));
  const meshes=s.guide.map((m,i)=>({...m,id:'user-'+i}));
  assert(c.validate({...s,meshes}));
  assert(!c.validate({...s,meshes:meshes.slice(1)}));
 }
 const nodes=['input_right','input_jump','input_collect','runner_step','runner_jump','runner_take'].map((kind,i)=>createBlueprintNode(kind,{x:0,y:0},String(i)));
 const wires=[0,1,2].map(i=>({source:String(i),sourceHandle:'out:exec:'+(i===1?'pressed':'exec'),target:String(i+3),targetHandle:'in:exec:exec'}));
 assert(!controls(nodes,wires.slice(1)));
 assert(!controls(nodes,wires,true));
 nodes.push(createBlueprintNode('input_lane',{x:0,y:0},'6'),createBlueprintNode('runner_lane',{x:0,y:0},'7'));
 wires.push({source:'6',sourceHandle:'out:exec:exec',target:'7',targetHandle:'in:exec:exec'});
 const binding=controls(nodes,wires,true);
 assert.equal(binding.KeyQ,'runner_lane');
 const play=(...moves)=>playCourse('S..*F',moves.map(message=>({type:'exec',message})));
 assert(play('runner_dash','runner_back','runner_step','runner_take','runner_step').won);
 assert(!play('runner_back').won);
 for(const game of games){
   const map=game.challenges[0].testSpecs[0].value,logs=[];
   for(let i=1;i<map.length;i++){
    if(map.slice(i,i+2)==='~~'){i+=2;logs.push({type:'exec',message:'runner_dash'})}
    else if(map[i]==='~'){i++;logs.push({type:'exec',message:binding.Space})}
    else logs.push({type:'exec',message:binding.ArrowRight});
    if(map[i]==='>')i++;
    if(map[i]==='*')logs.push({type:'exec',message:binding.KeyE});
   }
   const lanes=Array.from(map,t=>t==='#'?1:0);
   assert(playCourse(map,logs,lanes).won);
   if(map.includes('#'))assert(!playCourse(map,logs).won);
   assert(!playCourse(map,logs.slice(1)).won);
 }
 for(const lang of ['web','cpp','go','python'])for(const l of tracks[lang]){
  const c=l.challenges[0];
  assert(!c.validate({code:''}));
  assert(c.initialFile.output!==undefined&&c.initialFile.example||c.initialFile.site!==undefined||c.initialFile.runCases.length>=9);
 }
 console.log('222 project entries, model assembly and interactive input graphs passed');
}

const SUITES=['studio','blender','blueprint-ui','ue5','diagnostics','quest','lesson-ux','foley','v3','ide-tools'];
(async()=>{for(const name of SUITES)await require('./'+name+'-tests.cjs')()})().catch(e=>{console.error(e);process.exitCode=1});
