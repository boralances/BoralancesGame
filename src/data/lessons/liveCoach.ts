import type {BlenderSceneState} from '@/engines/blender/types';
import type {BlueprintFlowNode,BlueprintNodeData} from '@/engines/blueprints/types';
import {NODE_CATALOG} from '@/engines/blueprints/nodeCatalog';
import type {Edge} from '@xyflow/react';
import {simulateRun,type CompileResult} from '@/engines/world3d/commandCompiler';
import {exerciseError} from '@/engines/world3d/exercises';
import type {World3DLevel} from '@/data/world3dLevels';
import {routePlan,type Cue} from './coachSteps';
import type {LessonChallenge} from './types';
import {matchGraph,requiredValues,clashes,sameWire} from './graphPlan';
import {modelChecks,fitTolerance} from './workshops';

export type Advice={observation?:string;index:number;note:string;target:string;wrong:boolean};
export type Reader=(c:LessonChallenge|undefined,steps:Cue[])=>Advice|undefined;
export const tip=(index:number,note:string,target='',wrong=false):Advice=>({index,note,target,wrong});

export function modelAdvice(s:BlenderSceneState,open:boolean,menu:boolean,active:string|undefined,c?:LessonChallenge){
 const parts=s.guide;
 if(!parts?.length){
  if(c)return;
  const top=s.meshes.find(m=>m.type==='cube');
  if(!top)return tip(0,'Start with a cube for your tabletop.',menu?'shape-cube':'add');
  if(!open)return tip(0,'Open the Inspector.','inspector');
  const legs=s.meshes.filter(m=>m.type==='cylinder');
  if(!legs.length){
   if(active!==top.id)return tip(0,'Select your tabletop.','obj-'+top.id);
   for(const a of [0,2,1])if(a===1?top.scale[a]>=.4:top.scale[a]<=1)return tip(0,'Set scale '+'XZY'[a]+' to '+[3,.2,2][a]+' for a thin tabletop.','scale'+a);
   if(top.position[1]<1)return tip(1,'Raise the tabletop to Z 1.5.','position1');
   return tip(1,'Add a cylinder for the first leg.',menu?'shape-cylinder':'add');
  }
  if(legs.length<4)return tip(2,'You have '+legs.length+' of 4 legs. Narrow the legs, then use Shift + D and place copies at the corners.','obj-'+legs.at(-1)!.id);
  return tip(2,'Orbit around the table to check your corners. Choose a finish for each part.');
 }
 const scratch=c?.track==='blender'&&!c.initialScene?.meshes.length;
 const remaining=new Set(s.meshes);
 for(const [n,p] of parts.entries()){
  const eligible=[...remaining].filter(m=>m.type===p.type&&(scratch||m.id===p.id));
  const checks=(m:typeof p)=>modelChecks({...s,meshes:[{...m,id:p.id}]},[p]);
  const done=eligible.find(m=>checks(m).every(([,ok])=>ok));
  if(done){remaining.delete(done);continue}
  const m=eligible.find(m=>m.id===active)??eligible[0],i=scratch?n+1:1;
  if(!m){
   const bad=[...remaining].find(x=>!parts.slice(n).some(t=>t.type===x.type));
   return tip(!n&&!s.meshes.length&&!menu?0:i,(bad?'The '+bad.type+' is extra. ':'')+'For '+p.name+', '+(menu?'choose '+p.type+'.':'click + Mesh and choose '+p.type+'.'),menu?'shape-'+p.type:'add',!!bad);
  }
  if(!open)return tip(i,'Open Inspector to adjust '+m.name+'.','inspector');
  if(active!==m.id||(s.selectedIds?.length??0)>1)return tip(i,'Select only '+m.name+' in the scene list to work on '+p.name+'.','obj-'+m.id);
  if(m.hidden)return tip(i,'Show '+m.name+' using its eye icon.','eye-'+m.id,true);
  const fit=fitTolerance(p,parts);
  const slack=(k:string,a:number)=>k==='scale'?fit.scale[a]:k==='position'?fit.position:fit.rotation;
  for(const k of ['position','scale','rotation'] as const)for(const a of [0,2,1]){
   const fmt=(x:number)=>+(x*(k==='rotation'?180/Math.PI:1)).toFixed(3);
   if(Math.abs(p[k][a]-m[k][a])>=slack(k,a))return tip(i,p.name+' · '+k+' '+'XZY'[a]+' is '+fmt(m[k][a])+'. Enter '+fmt(p[k][a])+' and press Enter.',k+a,m[k][a]!== (k==='scale'?1:0));
  }
  if(!checks(m)[2][1])return tip(i,'Apply '+(p.finish??p.color)+' to '+p.name+'.','finish-'+(p.finish??p.color),true);
  for(const k of ['mirrorX','mirrorY','mirrorZ','bevel','subdivide'] as const)if(!!m[k]!==!!p[k])return tip(i,'Turn '+k+' '+(p[k]?'on':'off')+' for '+p.name+'.',k,!!m[k]);
  if(!checks(m)[3][1])return tip(i,'Check Array count and offset for '+p.name+'. Set count to '+(p.arrayCount??1)+'.','array',true);
  const inset=(m.insets?.length??0)<(p.insets?.length??0);
  if(!inset&&m.extrusions.length>=p.extrusions.length)return tip(i,'Undo the incorrect face edit. Use the top face, inset 0.2 or extrude 0.3 as requested.','undo',true);
  return tip(i,(s.mode==='edit'?'':'Press Tab. ')+'Select the top face. Press '+(inset?'I and type 0.2':'E and type 0.3')+', then Enter.',s.mode==='edit'?inset?'inset':'extrude':'mode');
 }
 const extra=[...remaining][0];
 return extra?tip(999,'Extra shape · select '+extra.name+' and delete it.',active===extra.id?'delete':'obj-'+extra.id,true):tip(999,'Every part matches the reference. Nice work!');
}

export function codeAdvice(raw:string,result:string,passed:boolean,busy:boolean,c:LessonChallenge|undefined,steps:Cue[]){
 const f=c?.track==='coding'?c.initialFile:undefined,code=raw.trim(),last=steps.length-1;
 if(busy||passed)return tip(last,busy?'Checking your program…':'Checks passed. Nice work!');
 if(!c)return result?tip(last,'Console · '+result.slice(0,160)+' · '+steps[last].body,'editor'):tip(1,steps[1].body,'run');
 if(result)return tip(Math.max(0,last-1),result.trim().slice(0,320),'editor',true);
 if(!code)return tip(0,steps[0].body,'editor');
 if(f?.site!==undefined){
  if(!/<h1\b/i.test(code))return tip(1,'Add an h1 heading for the page title.','editor');
  if(!/<style\b[^>]*>[^<]*\{/i.test(code))return tip(2,steps[2].body,'editor');
  if(f.site!==0&&!/<script\b/i.test(code))return tip(3,steps[3].body,'editor');
 }else if(f?.runCases?.length){
  const name=f.runCases[0].label.split('(')[0];
  const fn=code.match(/\b(?:def|function|func|int|double|float|long|bool|string)\s+(\w+)\s*\(/);
  if(fn&&fn[1]!==name)return tip(0,'Your function is named '+fn[1]+'. The tests call '+name+' instead.','editor',true);
  if(!code.includes(name))return tip(0,steps[0].body,'editor');
  if(!code.includes(')'))return tip(1,'Finish the parameter list with ) and check the inputs. '+steps[1].body,'editor');
  if(!/\breturn\s+\S/.test(code)&&!code.includes('=>'))return tip(2,'Return the calculated value to the caller. '+steps[2].body,'editor');
  if(code.includes('{')&&!code.includes('}'))return tip(3,'Close the function body with }. '+steps[3].body,'editor');
  return tip(last,steps[3].body+' Then click Run & Test.','run');
 }else if(f?.output!==undefined){
  if(!/print\s*\(|console\.log\s*\(|cout\s*<<|printf?\s*\(|fmt\.Print\w*\s*\(|puts\s*\(/.test(code))return tip(1,'Add an output statement. '+steps[1].body,'editor');
  if(!/[);]\s*$/.test(code)&&!code.endsWith('}'))return tip(2,steps[2].body,'editor');
 }
 return tip(last,steps[last].body,f&&f.output===undefined&&f.site===undefined?'editor':'run');
}

export function graphAdvice(nodes:BlueprintFlowNode[],edges:Edge[],menu:boolean,search:string,failure:string|undefined,c:LessonChallenge|undefined,steps:Cue[]){
 const last=steps.length-1;
 const missing=(i:number,kind:string)=>{
  const name=NODE_CATALOG.find(x=>x.kind===kind)?.title??kind;
  if(kind.endsWith('_var'))return tip(i,'Open Variables & graph. Add Zone as String, then choose '+(kind==='get_var'?'Get':'Set')+'.','variables|'+kind);
  const filtered=menu&&search&&!name.toLowerCase().includes(search.toLowerCase());
  return tip(i,(filtered?'Clear the search, then choose ':menu?'Select ':'Right-click an empty spot on the grid and add ')+name+'.',menu?filtered?'search':'node-'+kind:'pane');
 };
 const wire=(i:number,a:BlueprintFlowNode,b:BlueprintFlowNode,out:string,input:string)=>{
  if(edges.some(e=>sameWire(e,a.id,b.id,out,input)))return;
  const conflict=edges.find(e=>clashes(e,a.id,b.id,out,input));
  const wrong=!!conflict;
  const pin=(id:string)=>id.split(':').pop();
  const describe=(id:string)=>nodes.find(n=>n.id===id)?.data.title??'Unknown node';
  const mismatch=conflict?'You connected '+describe(conflict.source)+' ('+pin(conflict.sourceHandle??'')+') to '+describe(conflict.target)+' ('+pin(conflict.targetHandle??'')+'). Remove that wire. ':'';
  return tip(i,mismatch+'Drag '+a.data.title+' ('+pin(out)+') to '+b.data.title+' ('+pin(input)+').','pin-'+a.id+out+'|pin-'+b.id+input,wrong);
 };
 const bp=c?.track==='blueprints'?c:undefined;
 const map=bp?.testSpecs?.find(x=>x.kind==='interactive')?.value;
 if(map){
  const pairs=[['right','step'],['jump','jump'],['collect','take']];
  if(String(map).includes('#'))pairs.push(['lane','lane']);
  if(String(map).includes('~~'))pairs.push(['dash','dash']);
  for(const [i,[k,v]] of pairs.entries()){
   const a=nodes.filter(n=>n.data.kind==='input_'+k),b=nodes.find(n=>n.data.kind==='runner_'+v);
   if(!a.length)return missing(i,'input_'+k);
   if(a.length>1)return tip(i,'Remove the duplicate '+a[0].data.title+'.','pane',true);
   if(!b)return missing(i,'runner_'+v);
   const issue=wire(i,a[0],b,'out:exec:'+(k==='jump'?'pressed':'exec'),'in:exec:exec');
   if(issue)return issue;
  }
  return tip(last-1,'Your controls are wired. Click Play to build the course.','play');
 }
 const ref=bp?.coachGraph;
 if(!c){
  const start=nodes.find(n=>n.data.kind==='event_begin_play'),print=nodes.find(n=>n.data.kind==='print_string');
  if(!start)return missing(0,'event_begin_play');
  if(!print)return missing(1,'print_string');
  if(!edges.some(e=>e.target===print.id))return wire(1,start,print,start.data.outputs instanceof Array?start.data.outputs[0].id:'out:exec:exec','in:exec:exec');
 }
 if(ref){
  const match=matchGraph(ref,nodes,edges);
  for(const [i,n] of ref.nodes.entries()){
   const d=n.data as BlueprintNodeData;
   const m=match.get(n.id);
   if(!m)return missing(i,d.kind);
   for(const {key,label,value} of requiredValues(ref,n)){
    const val=(m.data as BlueprintNodeData).values[key];
    if(String(val)!==String(value))return tip(i,d.title+' · '+label+' is “'+val+'”. Change it to “'+value+'”.','field-'+m.id+key,true);
   }
   for(const e of ref.edges){
    if(e.source!==n.id&&e.target!==n.id)continue;
    const a=match.get(e.source),b=match.get(e.target);
    if(a&&b){
     const issue=wire(i,a,b,e.sourceHandle!,e.targetHandle!);
     if(issue)return issue;
    }
   }
  }
 }else if(!nodes.length)return missing(0,'event_begin_play');
 else if(!edges.length)return tip(1,steps[1]?.body??'Connect the execution pins.','pane');
 if(!failure&&bp&&!bp.testSpecs)return tip(last,'Click Compile, then Play.','play');
 return tip(last,failure||'Click Test & Check to verify your graph.',failure?'pane':'test',!!failure);
}

export function questAdvice(level:World3DLevel,exercise:number,mode:string,compiled:CompileResult,steps:Cue[]){
 const {actions,error,sources}=compiled,plan=routePlan(level,exercise);
 const editor=mode==='blocks'||mode==='blueprints'?'':'program';
 let idx=0,group=2;
 while(idx<actions.length&&idx<plan.length&&actions[idx]===plan[idx]){
  idx++;
  if(plan[idx]!==plan[idx-1])group++;
 }
 const page=Math.min(group,steps.length-2);
 if(error)return tip(actions.length?page:1,error,editor,true);
 const next=plan[idx],target=editor||'cmd-'+next;
 if(!actions.length)return tip(0,steps[0].body+' First, '+steps[2].body,target);
 const sim=simulateRun(level,actions),rule=exerciseError(exercise,level.optimalSteps,actions);
 if(sim.won&&!rule)return tip(steps.length-1,'This route reaches the goal with every crystal. Click Run code to play it.','quest-run');
 let end=idx+1;
 while(end<plan.length&&plan[end]===next)end++;
 const instruction=steps[page].body.replace(/× \d+ \(repeat\)/,'× '+(end-idx)+' left');
 if(rule||sim.crashed||idx<actions.length){
  const at=rule?.startsWith('Start')?0:rule?.startsWith('Mastery')?actions.findIndex(a=>a==='move'||a==='safeMove'):rule?level.optimalSteps:idx;
  const src=sources?.[at];
  const where=src===undefined?'Action '+(at+1):editor?'Line '+src:'Block '+(src+1);
  return tip(page,where+' · '+(rule||sim.crashed&&sim.failReason||'Your path differs from the guide.')+(next?' Suggested route from action '+(idx+1)+' · '+instruction:''),editor||(src===undefined?target:'block-'+src),!!rule||sim.crashed);
 }
 return tip(page,instruction,target);
}
