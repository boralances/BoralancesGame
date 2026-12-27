import type {BlueprintNodeData} from '@/engines/blueprints/types';
import type {Lesson,BlenderChallenge,BlueprintChallenge} from './types';
import {design,gameplay} from '../season';
import {matchesParts,kits} from './workshops';
import {partLine} from './partSpec';
import {program,theme} from './programs';
import {finishes} from '@/engines/blender/groups';

const places=['North gate','Sky dock','Harbor','Canyon','Reactor','Observatory','Freight lift','Ice field','Undercity','Hangar','Signal room','Watchtower'];
const reports=[
 ['launch complete','is open','reports all clear','is online','lift is moving','crew has arrived','lights are on'],
 ['alarm raised','is secure','shield is holding','scan finished','guard is on duty','door unlocked','sensor tripped'],
 ['is safe again','waves cleared','defense complete','run finished','reward delivered','siege is over','patrol returned']
];
const missions=['Opening sequence','Night patrol','Supply drop','Gate defense','Rescue run','Power restart','Shuttle launch','Alarm drill','Storm watch'];
const ranks=['Build','Precision','Master'];
function model(n:number,i:number,reference?:BlenderChallenge):BlenderChallenge{
 const sample=design([1,101,401][i]+n%24);
 const scene=sample.initialScene!;
 const parts=scene.guide!;
 const target=reference?.initialScene?.guide;
 const aligned=kits.find(([,k])=>k.every((part,j)=>part.name===target?.[j]?.name))??kits[n%kits.length];
 if(aligned){
   const extra=parts.at(-1)!;
   parts.splice(0,parts.length,...structuredClone(aligned[1]),extra);
   const anchor=parts[1];
   extra.position=[0,anchor.position[1],+(anchor.position[2]+anchor.scale[2]/2).toFixed(2)];
 }
 const [name,kit]=kits.find(([,k])=>k[0].name===parts[0].name&&k[1].name===parts[1].name)!;
 parts.forEach((m,j)=>{
   const [finish,color,roughness,metalness]=finishes[(n+j)%finishes.length];
   Object.assign(m,{finish,color,roughness,metalness});
   if(i>0&&j===0)m.bevel=true;
 });
 const last=parts[kit.length];
 if(i===0)parts.pop();
 last.position[0]=-(20+n%33)/100;
 return {...sample,title:ranks[i]+' · '+name,instruction:'Build the '+name.toLowerCase()+' from '+parts.length+' parts.\n'+parts.map(partLine).join('\n'),
 hint:'Shift+A adds a primitive. Enter XYZ in the inspector, keep rotation at zero and choose a finish. The wireframe is a reference. Names and creation order are up to you.',
 initialScene:{...scene,meshes:[],selectedMeshId:null,selectedIds:[]},
 validate:s=>matchesParts(s,parts)};
}
export function graph(n:number,i:number){
 const unit=[n%4===0?3:0,n%2?1:5,n%2?9:8][i];
 const sample=gameplay(unit*50+1+n%49);
 const c=sample.challenge;
 const nodes=c.initialNodes!;
 const spec=c.testSpecs![0];
 const place=places[n%places.length],report=reports[i][Math.floor(n/places.length)%reports[i].length];
 const out=nodes.at(-1)!.data as BlueprintNodeData;
 const draft=String(out.values.message),message=place+' '+report,zone=places[(n+5)%places.length];
 // The season lab numbers its messages. A scratch project names a place instead, so the log reads naturally.
 const natural=(text:string)=>text.replace(draft,message).replace(/Zone L\d+/,zone);
 const trace=(JSON.parse(String(spec.value)) as string[]).map(natural);
 for(const node of nodes){
  const values=(node.data as BlueprintNodeData).values;
  for(const key in values)if(typeof values[key]==='string')values[key]=natural(String(values[key]));
 }
 const comparison=(nodes.find(node=>node.data.kind==='float_gt')?.data as BlueprintNodeData|undefined)?.values;
 const challenge:BlueprintChallenge={...c,title:ranks[i]+' · '+['Launch sequence','Decision gate','Wave controller'][i],
 instruction:natural(c.instruction).replace('Set Zone,','Create string Zone and set it to "'+zone+'",'),
 initialNodes:[],initialEdges:[],hint:'Right-click the grid to add Event BeginPlay. Connect the white execution pins. For a loop, Last Index is one less than the count. Copy vector punctuation exactly, then Compile & Play.',
 testSpecs:[{...spec,label:'Match the execution brief',value:JSON.stringify(trace),scratch:true,comparison:comparison?[Number(comparison.a),Number(comparison.b)]:undefined}]};
 return {challenge,nodes,edges:sample.edges};
}

export const lessonSeed=(id:string)=>Array.from(id).reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
export function projectTitle(base:Lesson){
 const seed=lessonSeed(base.id);
 if(base.track==='coding'){
   const [name,,units]=theme(seed);
   return name+': '+['flat bonus','double','unit bonus'][Math.floor(seed/72)%3]+' from '+(3+Math.floor(seed/9)%7)+' '+units;
 }
 if(base.track==='blueprints')return places[seed%places.length]+': '+missions[Math.floor(seed/places.length)%missions.length].toLowerCase();
 if(base.track==='blender'){
   const c=base.challenges[0];
   const ref=c.track==='blender'?c.initialScene?.guide:undefined;
   return (kits.find(([,k])=>k.every((p,j)=>p.name===ref?.[j]?.name))??kits[seed%kits.length])[0]+' in '+finishes[seed%finishes.length][0].toLowerCase();
 }
 return base.title;
}
export function practiceLesson(base:Lesson):Lesson{
 if(base.track==='writing'||base.id.startsWith('lab-'))return base;
 const seed=lessonSeed(base.id);
 const first=base.challenges[0];
 const challenges=[0,1,2].map(i=>{
  const challenge=first.track==='coding'?program(seed,i,first.initialFile.language):
    first.track==='blender'?model(seed,i,first):graph(seed+i*107,i).challenge;
  if(challenge.track==='coding'){
    const f=challenge.initialFile;
    f.guide=challenge.hint;
    f.runCases=f.test?.('').map(({label,expected})=>({label,expected}));
    challenge.validate=s=>s.lastShortcut==='runtime-pass';
    challenge.instruction+=' Submit the function only and select Run & Test. The runner supplies main for Go and C++.';
  }
  return {...challenge,id:base.id+'-practice-'+i};
 });
 const coding=base.track==='coding',modeling=base.track==='blender';
 const title=projectTitle(base);
 const notes=coding?[
  'Parameters are inputs. Store their product in a local variable so you can reuse the result. Return the number instead of printing it.',
  'Test the boundary. With a threshold of 5, four should miss the bonus and five should earn it. Use >= for an inclusive comparison.',
  'An accumulator starts at zero. Each pass adds to the previous value. With three passes the index visits 0, 1 and 2.']:
 modeling?[
  'Block out the silhouette with primitives. Position describes the center. A box with height 2 rests on the floor when its center is at Z = 1.',
  'Bevel breaks up sharp edges so they catch light. Apply it only to the specified objects and inspect the silhouette from the side.',
  'Mirror a detail across X to form a symmetric pair. Inset its upper face to make a smaller panel inside the original boundary.']:
 ['BeginPlay starts execution. Wire actions with white pins. A location specifies a destination while an impulse changes motion.',
  'The comparison supplies a Boolean to Branch. Predict the result before connecting the True or False execution pin.',
  'For Loop includes both endpoints. Put repeated gameplay on Body and the final notification on Completed.'];
 const quiz=coding?{question:'What does a running total of 0 become after adding 2, 3 and 4?',options:['4','9','3'],correctIndex:1,explanation:'Each update keeps the previous result. The total goes from 0 to 2 to 5 to 9.'}:
 modeling?{question:'Which operation creates a matching detail across the center plane?',options:['Bevel','Inset','Mirror X'],correctIndex:2,explanation:'Mirror X reflects the detail across the plane at X = 0.'}:
 {question:'Where should a reward that fires once after all waves connect?',options:['Completed','Loop Body','Condition'],correctIndex:0,explanation:'Completed fires after the final iteration.'};
 return {...base,title,challenges,estimatedMinutes:24,
 briefing:{headline:title,whyItMatters:coding?'Build a reusable calculation in three versions. Run the same function against zero, edge cases and larger inputs.':modeling?'Build the same prop from an empty scene in three passes. Match the reference, then refine the surface and add detail.':'Build three systems for one playable encounter. Start with movement, add decision logic and finish with a wave controller.',
 stepsSummary:challenges.map(c=>c.title),concepts:challenges.map((c,i)=>({label:c.title,explanation:notes[i]})),
 proTip:coding?'Write one statement per line. Check the test report after each change.':modeling?'Check off one part at a time. Hide the reference to inspect the finished piece.':'Follow the execution trace to the first difference. Check the values on the incoming data pins.',quiz},
 bossMeta:base.bossMeta?{...base.bossMeta,timeLimitSec:1800,taunt:'Complete all three builds.'}:undefined};
}
