const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const resolve=require('module')._resolveFilename;
require('module')._resolveFilename=function(name,...args){
  return resolve.call(this,name.startsWith('@/')?path.join(__dirname,name.slice(2)):name,...args);
};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {functionLabs}=require('./data/lessons/functionLabs');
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
console.log('Quest commands passed');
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
