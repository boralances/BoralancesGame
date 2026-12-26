import type {Lesson} from './types';
import {createDefaultBlenderScene,type BlenderMesh as Mesh,type BlenderSceneState} from '@/engines/blender/types';
import {createBlueprintNode} from '@/engines/blueprints/nodeCatalog';
import type {BlueprintNodeKind,BlueprintFlowNode} from '@/engines/blueprints/types';
import type {Edge} from '@xyflow/react';

export function part(name:string,type:Mesh['type'],y:number,w:number,h:number,d=w,x=0,z=0,color='#607a94'):Mesh{
 return {id:name,name,type,position:[x,y,z],scale:[w,h,d],rotation:[0,0,0],color,extrusions:[]};
}
export const kits:[string,Mesh[]][]=[
 ['Medieval sword',[part('Grip','cylinder',.4,.23,.8),part('Blade','cube',1.7,.34,1.8,.1),part('Tip','cone',2.8,.32,.5,.1),part('Guard','cube',.82,1.1,.14,.26)]],
 ['Sci-fi crate',[part('Hull','cube',.8,1.7,1.5,1.5),part('Lid','cube',1.6,1.8,.16,1.6),part('Latch','cube',1.2,.4,.6,.15,0,.8)]],
 ['Mech turret',[part('Base','cylinder',.3,1.6,.6),part('Cab','sphere',.8,1.3,1),part('Barrel','cube',.93,.24,.26,1.6,0,.88)]],
 ['Low-poly tree',[part('Trunk','cylinder',.65,.4,1.3),part('Leaves','cone',1.6,1.8,1.8),part('Crown','cone',2.35,1.1,1.4)]],
 ['Archway bridge',[part('West','cube',.7,.44,1.4,.9,-1),part('East','cube',.7,.44,1.4,.9,1),part('Deck','cube',1.5,2.8,.22,1.2)]],
 ['Ion thruster',[part('Intake','cone',.55,1.5,1),part('Core','cylinder',1.3,.94,1.5),part('Collar','cylinder',1.9,1.2,.3)]],
 ['Desk lamp',[part('Foot','cylinder',.1,1.2,.2),part('Stem','cylinder',1,.16,1.8),part('Shade','cone',2,1.3,1)]],
 ['Potion bottle',[part('Flask','sphere',.75,1.3,1.3),part('Neck','cylinder',1.6,.54,.8),part('Cork','cylinder',2.1,.46,.35)]],
 ['Dungeon pillar',[part('Foot','cube',.2,1.5,.4),part('Column','cylinder',1.4,.95,2.2),part('Trim','cube',2.5,1.4,.25)]],
 ['Laser barrier',[part('Anchor','cube',.2,2.8,.4,.75),part('Rail','cube',2,2.8,.22,.45),part('Laser','cylinder',1.2,.14,1.7,.14,-1)]],
];
const units=['Hard surface','Edit-mode architecture','Modifier mastery','Low-poly props','Sci-fi kitbashing','Boss builds'];
const xyz=([x,y,z]:number[])=>[x,z,y].map(n=>+n.toFixed(3)).join(', ');
/** How far a part may sit from its guide and still count, in metres. Easy to reach with a mouse. */
export const FIT_TOLERANCE=.12;
const PRECISE=.035;
/**
 * Position tolerance shrinks when two parts of one type are close together, so neither can pass for the other.
 * Scale tolerance also shrinks for thin parts, so a wrong shape never counts as a match.
 */
export function fitTolerance(p:Mesh,guide:Mesh[]){
 const gap=Math.min(...guide.filter(q=>q.id!==p.id&&q.type===p.type).map(q=>
  Math.max(...(['position','scale'] as const).flatMap(k=>p[k].map((v,i)=>Math.abs(v-q[k][i]))))));
 const position=Math.max(PRECISE,Math.min(FIT_TOLERANCE,gap*.45));
 return {position,scale:p.scale.map(v=>Math.max(PRECISE,Math.min(position,v*.4))),rotation:PRECISE};
}
/** True when the mesh sits on its guide part. Finish, modifiers and face edits are separate checks. */
export function fitsGuide(p:Mesh,m:Mesh,guide:Mesh[]){
 const t=fitTolerance(p,guide),near=(a:number,b:number,max:number)=>Math.abs(a-b)<max;
 return p.position.every((v,i)=>near(v,m.position[i],t.position))&&p.scale.every((v,i)=>near(v,m.scale[i],t.scale[i]))&&
  p.rotation.every((v,i)=>near(v,m.rotation[i],t.rotation));
}
export function modelChecks(scene:BlenderSceneState,parts:Mesh[]){
 const pairs=parts.map(p=>[p,scene.meshes.find(m=>m.id===p.id)!]);
 return [
 ['Visible parts & primitive types',scene.meshes.length===parts.length&&pairs.every(([p,m])=>m&&!m.hidden&&p.type===m.type)],
 ['Position, rotation & scale',pairs.every(([p,m])=>m&&fitsGuide(p,m,scene.guide??parts))],
 ['Studio finish',pairs.every(([p,m])=>m&&p.color===m.color&&(!p.finish||p.finish===m.finish&&p.roughness===m.roughness&&p.metalness===m.metalness))],
 ['Modifier stack',pairs.every(([p,m])=>m&&(['mirrorX','mirrorY','mirrorZ','bevel','subdivide'] as const).every(k=>!!p[k]===!!m[k])&&(p.arrayCount??1)===(m.arrayCount??1)&&(!p.arrayOffset||p.arrayOffset.every((n,i)=>n===m.arrayOffset?.[i])))],
 ['Face edits',pairs.every(([p,m])=>m&&p.extrusions.length===m.extrusions.length&&(p.insets?.length??0)===(m.insets?.length??0)&&(!p.insets?.length||m.insets?.[0].amount===.2&&m.insets[0].normal[1]===1)&&(!p.extrusions.length||m.extrusions[0].depth===.3&&m.extrusions[0].normal[1]===1))],
 ['Export geometry ready',scene.meshes.length>0&&scene.meshes.every(m=>m.scale.every(v=>v>0)&&[...m.position,...m.rotation,...m.scale].every(Number.isFinite))]
 ] as [string,boolean][];
}
/** True when the scene is exactly these parts, whatever their names, ids and order. */
export function matchesParts(scene:BlenderSceneState,parts:Mesh[]){
 const left=new Set(scene.meshes);
 return parts.every(p=>{
  const m=[...left].find(x=>modelChecks({...scene,guide:parts,meshes:[{...x,id:p.id}]},[p]).every(([,ok])=>ok));
  return !!m&&left.delete(m);
 })&&!left.size;
}
export const modeling:Lesson[]=Array.from({length:60},(_,i)=>{
 const u=Math.floor(i/10),[kit,base]=kits[i%10],id='modeling-'+i;
 const parts=structuredClone(base);
 if([1,2,4,5].includes(u))parts.push(part(['','Panel','Bracket','','Emitter','Armor'][u],'cube',.32+i%10*.1,.22,.25,.14,u===2||u===5?-.6:0,.85));
 const m=parts.at(-1)!;
 const instructions=['Enable Bevel on cubes, or Subdivide on other shapes.','Edit the top face. Inset 0.2 and extrude 0.3.','Enable Mirror X.','Use Matte Clay.','Set Array to 3 and offset XYZ to (0.4, 0, 0). Use Emissive Neon.','Mirror X, bevel, then inset the top face 0.2 and extrude 0.3. Use Anodized Gold.'];
 if(u===0||u===5)m[m.type==='cube'?'bevel':'subdivide']=true;
 if(u===1||u===5){m.insets=[{id:'i',normal:[0,1,0],amount:.2}];m.extrusions=[{id:'e',normal:[0,1,0],depth:.3}]}
 if(u===2||u===5)m.mirrorX=true;
 if(u===4){m.arrayCount=3;m.arrayOffset=[.4,0,0]}
 if(u>=3)Object.assign(m,[{finish:'Matte Clay',color:'#d48a70',roughness:.92,metalness:0},{finish:'Emissive Neon',color:'#34d399',roughness:.24,metalness:.1},{finish:'Anodized Gold',color:'#facc15',roughness:.23,metalness:.86}][u-3]);
 const meshes=parts.slice(0,-1).concat(part(m.name,m.type,.5,1,1,1,1.8));
 const title=kit+' · '+units[u];
 return {id,title,track:'blender',unitNumber:77+u,unitTitle:units[u],estimatedMinutes:6,subtitle:'Fit the '+m.name,challenges:[{
 id,title,track:'blender',xp:90+10*u,shortcutTokens:[],instruction:'Select '+m.name+'. Move XYZ ('+xyz(m.position)+'). Scale XYZ ('+xyz(m.scale)+'). '+instructions[u],hint:'Use Scene Collection and the modifier stack. Tab opens Edit mode. Select the top, then use I or E and enter the exact number.',
 initialScene:{...createDefaultBlenderScene(),guide:parts,meshes,selectedMeshId:m.id,shading:'material'},validate:s=>modelChecks(s,parts).every(([,ok])=>ok)}]};
});

const topics=['Jump physics','Health and damage','Inventory pickups','Door triggers','Wave timers','AI states','Boss mechanics'];
export const scenarios=Array.from({length:56},(_,i)=>{
 const u=Math.floor(i/8),k=i%8,id='gameplay-'+i,title=topics[u]+' · '+['Rooftop','Foundry','Canal','Vault','Outpost','Spire','Harbor','Arena'][k];
 const nodes:BlueprintFlowNode[]=[],edges:Edge[]=[],trace:string[]=[];
 function add(kind:BlueprintNodeKind,values:Record<string,string|number|boolean>={},parent=nodes.length-1,key='exec'){
 const index=nodes.length;
 nodes.push(createBlueprintNode(kind,{x:300*(index%4),y:240*Math.floor(index/4)},id+'-'+index,{values}));
 if(index)edges.push({id:'e'+index,source:nodes[parent].id,target:nodes[index].id,sourceHandle:'out:exec:'+key,targetHandle:'in:exec:exec'});
 trace.push('Visit '+kind);return index;
 }
 const print=(message:string,parent=nodes.length-1,key='exec')=>{add('print_string',{message},parent,key);trace.push('LogBlueprintUserMessages: '+message)};
 const delay=()=>{const duration=(k+1)/10;add('delay',{duration});trace.push('Delay ('+duration+'s)...')};
 const jump=()=>{const impulse='(0, 0, '+(400+k*50)+')';add('add_impulse',{impulse});trace.push('Applied Physics Impulse '+impulse)};
 const move=()=>{const location='('+(100+k*40)+', 0, 120)';add('set_actor_location',{location});trace.push('Actor moved to '+location)};
 add('event_begin_play');
 let instruction='';
 if(u===0){jump();if(k%2){delay();jump()}print('Airborne');instruction=(k%2?'Impulse, Delay, second Impulse':'Impulse')+' then print Airborne.'}
 if(u===1||u===5){
 const hp=10+k*6,condition=hp<30,branch=add('branch',{condition:!condition});
 trace.push('Branch evaluated Condition = '+String(condition).toUpperCase());
 const msg=u===1?(condition?'Shield warning':'Stable'):(condition?'Retreat':'Chase');
 print(msg,branch,String(condition));if(u===5)move();
 const compare=createBlueprintNode('float_gt',{x:260,y:360},id+'-compare',{values:{a:30,b:hp}});
 nodes.push(compare);
 edges.push({id:'compare',source:compare.id,sourceHandle:'out:bool:result',target:nodes[branch].id,targetHandle:'in:bool:condition'});
 instruction='HP is '+hp+'. Connect 30 > HP to Branch Condition. Wire '+condition+' to '+msg+(u===5?' then move the actor.':'.');
 }
 if(u===2||u===6){
 const seq=add('sequence');trace.push('Sequence -> Then 0');print(u===2?'Take '+(k+1):'Phase '+(k+1),seq,'then0');
 trace.push('Sequence -> Then 1');add('delay',{duration:.5},seq,'then1');trace.push('Delay (0.5s)...');if(u===6){jump();move()}print(u===2?'Inventory saved':'Enraged');
 instruction='Sequence. Then 0 prints '+(u===2?'Take':'Phase')+' '+(k+1)+'. Then 1 delays 0.5 s, '+(u===6?'applies impulse, moves, ':'')+'then prints '+(u===2?'Inventory saved':'Enraged')+'.';
 }
 if(u===3){const flip=add('flip_flop');trace.push('FlipFlop -> A');print('Unlock '+(k+1),flip,'a');if(k%2)delay();move();instruction='FlipFlop A prints Unlock '+(k+1)+(k%2?', delays,':',')+' then moves the door.'}
 if(u===4){
 const count=2+k%5,loop=add('for_loop',{lastIndex:count-1});
 trace.push('ForLoop Iteration 0');const offset=trace.length;
 add('delay',{duration:(k+1)/10},loop,'body');trace.push('Delay ('+(k+1)/10+'s)...');print('Spawn',nodes.length-1,'completed');
 const body=trace.slice(offset);
 for(let j=1;j<count;j++)trace.push('ForLoop Iteration '+j,...body);
 print('Clear',loop,'completed');instruction='Loop '+count+' times. Body delays then prints Spawn. Completed prints Clear.';
 }
 edges.forEach(e=>{if(nodes.find(n=>n.id===e.source)?.data.kind==='delay')e.sourceHandle='out:exec:completed'});
 const lesson:Lesson={id,title,track:'blueprints',unitNumber:77+u,unitTitle:topics[u],subtitle:instruction,estimatedMinutes:5,challenges:[{id,title,track:'blueprints',instruction:'Start at BeginPlay. '+instruction+' Compile & Play.',hint:'Use white execution pins. Preserve the supplied values. Delay continues via Completed.',shortcutTokens:[],xp:100,initialNodes:nodes,initialEdges:[],coachGraph:{nodes,edges},testSpecs:[{kind:'scenario',id,label:title,value:JSON.stringify(trace)}],validate:s=>!!s.allTestsPassed}]};
 return {lesson,edges};
});
