import type {Edge} from '@xyflow/react';
import {kits,part,modelChecks} from './lessons/workshops';
import type {Lesson,BlenderChallenge,BlueprintChallenge} from './lessons/types';
import {createDefaultBlenderScene} from '@/engines/blender/types';
import {finishes} from '@/engines/blender/groups';
import {createBlueprintNode,variableNode} from '@/engines/blueprints/nodeCatalog';
import type {BlueprintFlowNode,BlueprintNodeKind,BlueprintNodeData} from '@/engines/blueprints/types';

export const units={
 blender:['Precision fitting','Surface finishes','Hard edges','Mirror pairs','Linear arrays','Inset panels','Extrusion','Light strips','Modular armor','Master fabrication'],
 blueprints:['Movement','Combat','State variables','Pickup triggers','Wave loops','AI states','Timed switches','Checkpoint logic','Encounter phases','Boss systems']
};
export type Discipline=keyof typeof units;
import {seeded} from './seed';
export {seeded} from './seed';
const locations=['North gate','Observatory','Signal room','Sky dock','Canyon','Undercity','Freight lift','Reactor','Ice field','Hangar'];
export function projectMeta(track:Discipline,n:number,client=false){
 const u=Math.floor((n-1)/50),rand=seeded(n+(client?8000:0)),kit=(n+u+rand(10))%10;
 const name=track==='blender'?kits[kit][0]:locations[kit];
 const boss=n%25===0;
 return {u,kit,boss,id:(client?'client-':'studio-')+track+'-'+n,unit:units[track][u],title:(boss?'Boss · ':'')+name+' / '+units[track][u]+' #'+n};
}
export function design(n:number,client=false):BlenderChallenge{
 const {id,title,kit,u,boss}=projectMeta('blender',n,client);
 const rand=seeded(n+(client?18000:5000));
 const parts=structuredClone(kits[kit][1]);
 const details:string[]=[];
 const mirror=u===3||u===8||u===9||boss;
 const array=u===4||u===7||u===9;
 const count=array?2+rand(4):1;
 const gap=(30+rand(25))/100;
 const width=(12+rand(15))/100;
 const anchor=parts[1];
 const p=part(['Pin','Badge','Housing','Fin','Rib','Plate','Stud','Emitter','Armor','Coupler'][u],'cube',
 +(anchor.position[1]+(rand(21)-10)/100).toFixed(2),width,(12+rand(37))/100,(10+rand(25))/100,
 mirror?-(25+rand(25))/100:array?-gap:0,+(anchor.position[2]+anchor.scale[2]/2).toFixed(2));
 const xyz=([x,y,z]:number[])=>[x,z,y].map(v=>+v.toFixed(2)).join(', ');
 details.push('Fit '+p.name+'. Move XYZ ('+xyz(p.position)+'). Scale XYZ ('+xyz(p.scale)+').');
 if(u>0||boss){
 const [finish,color,roughness,metalness]=finishes[u===7?4:rand(6)];
 Object.assign(p,{finish,color,roughness,metalness});details.push('Apply '+finish+'.');
 }
 if([2,8,9].includes(u)||boss){p.bevel=true;details.push('Enable Bevel.')}
 if(mirror){p.mirrorX=true;details.push('Mirror X.')}
 if(array){p.arrayCount=count;p.arrayOffset=u===9?[0,gap,0]:[gap,0,0];details.push('Array ×'+count+' with offset XYZ ('+xyz(p.arrayOffset)+').')}
 if(u===5||u===8||boss){p.insets=[{id:'i',normal:[0,1,0],amount:.2}];details.push('Inset the top face by 0.2.')}
 if(u===6||u===9||boss){p.extrusions=[{id:'e',normal:[0,1,0],depth:.3}];details.push('Extrude the top by 0.3.')}
 parts.push(p);
 const meshes=structuredClone(parts.slice(0,-1));
 if(boss){
   const cap=meshes.at(-1)!;
   details.push('Restore '+cap.name+' to XYZ ('+xyz(cap.position)+').');
   cap.position=[-1.55,.5,0];
 }
 meshes.push(part(p.name,'cube',.5,1,1,1,1.6));
 return {id,title,track:'blender',instruction:details.join(' '),hint:'Use the inspector XYZ fields. Tab enters Edit mode. Click the top face and use I for inset or E for extrusion.',xp:100+u*10,shortcutTokens:[],
 initialScene:{...createDefaultBlenderScene(),guide:parts,meshes,selectedMeshId:p.id,shading:'material'},validate:s=>modelChecks(s,parts).every(r=>r[1])};
}
export function gameplay(n:number,client=false){
 const {id,title,u,boss}=projectMeta('blueprints',n,client),rand=seeded(n+(client?25000:4000));
 const nodes:BlueprintFlowNode[]=[],edges:Edge[]=[],trace:string[]=[],steps:string[]=[];
 let prev='',pin='exec';
 function wire(source:string,target:string,sourceHandle:string,targetHandle:string){
 edges.push({id:id+'-wire-'+edges.length,source,target,sourceHandle,targetHandle});
 }
 function add(kind:BlueprintNodeKind,values:BlueprintNodeData['values']={},custom?:BlueprintFlowNode){
 const index=nodes.length,uid=id+'-'+index;
 const node=custom??createBlueprintNode(kind,{x:0,y:0},uid,{values});
 node.id=uid;node.position={x:index%4*340,y:Math.floor(index/4)*245};nodes.push(node);
 if(prev)wire(prev,uid,'out:exec:'+pin,'in:exec:exec');
 trace.push('Visit '+kind);prev=uid;pin=kind==='delay'?'completed':'exec';return uid;
 }
 function print(message:string){
 const dest=add('print_string',{message});trace.push('LogBlueprintUserMessages: '+message);return dest;
 }
 function delay(){
 const duration=(1+rand(9))/10;add('delay',{duration});trace.push('Delay ('+duration+'s)...');steps.push('Delay '+duration+' s.');
 }
 function move(jump:boolean){
 const v='('+(rand(60)*5)+', 0, '+(120+n*2+(client?1:0))+')';
 if(jump){add('add_impulse',{impulse:v});trace.push('Applied Physics Impulse '+v)}
 else{add('set_actor_location',{location:v});trace.push('Actor moved to '+v)}
 steps.push((jump?'Impulse ':'Move to ')+v+'.');
 }
 add('event_begin_play');
 if(u===1||u===5){
 const hp=1+rand(99),limit=20+rand(60),condition=limit>hp;
 const branch=add('branch',{condition:!condition});
 trace.push('Branch evaluated Condition = '+String(condition).toUpperCase());pin=String(condition);
 const cmp=createBlueprintNode('float_gt',{x:300,y:-240},id+'-compare',{values:{a:limit,b:hp}});
 nodes.push(cmp);wire(cmp.id,branch,'out:bool:result','in:bool:condition');
 steps.push('Connect '+limit+' > '+hp+' to Branch. Follow the correct output.');
 }
 if(u===2||u===7||u===9){
 const value='Zone '+(client?'C':'L')+n;
 const setter=variableNode('Zone','string',true);
 (setter.data as BlueprintNodeData).values.value=value;
 add('set_var',{},setter);
 const dest=print(value);(nodes.at(-1)!.data as BlueprintNodeData).values.message='';
 const getter=variableNode('Zone','string',false,{x:630,y:-230});getter.id=id+'-get';nodes.push(getter);
 wire(getter.id,dest,'out:string:value','in:string:message');
 steps.push('Set Zone, then print it using Get Zone.');
 }
 if(u===3||u===6){
 add('flip_flop');pin='a';trace.push('FlipFlop -> A');steps.push('Trigger FlipFlop A.');
 }
 if(u===4||u===8||u===9||boss){
 const count=2+rand(5),loop=add('for_loop',{lastIndex:count-1});pin='body';
 steps.push('Loop '+count+' times. Body follows.');
 trace.push('ForLoop Iteration 0');const start=trace.length;
 delay();move(u>=8);
 const body=trace.slice(start);
 for(let j=1;j<count;j++)trace.push('ForLoop Iteration '+j,...body);
 prev=loop;pin='completed';steps.push('From Completed continue below.');
 }else{
 if(rand(2)||u===6)delay();
 move(u===0||u===1);
 if(n%3===0)move(false);
 }
 const msg=(u===5?'Patrol':u===1?'Damage':'Ready')+' '+(client?'C':'L')+n;
 print(msg);steps.push('Print '+msg+'.');
 const challenge:BlueprintChallenge={id,title,track:'blueprints',instruction:'BeginPlay. '+steps.join(' '),hint:'Wire execution in order. Match typed pins by color. Keep supplied values and use Compile & Play.',xp:100+u*10,shortcutTokens:[],initialNodes:nodes,initialEdges:[],coachGraph:{nodes,edges},testSpecs:[{kind:'scenario',id,label:title,value:JSON.stringify(trace)}],validate:s=>!!s.allTestsPassed};
 return {challenge,edges};
}
export function season(track:Discipline):Lesson[]{
 return Array.from({length:500},(_,i)=>{
 const n=i+1,{id,title,unit,boss,u}=projectMeta(track,n);
 let cache:Lesson['challenges']|undefined;
 return {id,title,unitTitle:unit,unitNumber:100+u,track,subtitle:boss?'Milestone assessment':unit,estimatedMinutes:boss?10:5,isBoss:boss,
 bossMeta:boss?{name:unit,title,timeLimitSec:600,bonusXp:150,taunt:'Complete every QA check.'}:undefined,
 get challenges(){return cache??=[track==='blender'?design(n):gameplay(n).challenge]}};
 });
}