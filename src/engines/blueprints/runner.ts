import type { BlueprintLogEntry } from './types';

export const runnerNodes = [
  ['runner_dash','Dash three tiles'],
  ['runner_back','Step backward'],
  ['runner_step','Step forward'],
  ['runner_jump','Leap two tiles'],
  ['runner_lane','Switch lane'],
  ['runner_take','Pick up crystal'],
] as const;

export function playCourse(map:string,logs:BlueprintLogEntry[],lanes:number[]=[]) {
  let lane=0,position=0;
  const gems=new Set([...map].flatMap((t,i)=>t==='*'?[i]:[]));
  let error='';
  for(const log of logs) {
    if(log.type!=='exec') continue;
    if(log.message==='runner_lane')lane=1-lane;
    else if(log.message==='runner_take') {
      if((lanes[position]??0)!==lane||!gems.delete(position)) error='No crystal on this tile';
    } else if(log.message==='runner_step'||log.message==='runner_jump'||log.message==='runner_dash'||log.message==='runner_back') {
      position+=log.message==='runner_back'?-1:log.message==='runner_dash'?3:log.message==='runner_step'?1:2;
      if(map[position]==='>')position++;
      if(position<0){position=0;error='Already at the start'}
      else if(!map[position]) error='Overshot the finish';
      else if(map[position]==='~') error='Fell into a gap';
    }
    if(map[position]==='#'&&(lanes[position]??0)===lane)error='Hit a barrier';
    if(error) break;
  }
  const won=!error && position===map.length-1 && !gems.size;
  return {lane,position,gems,won,detail:error || (won?'Course complete':position===map.length-1?'Collect all crystals':'Reach the flag')};
}

export function controls(nodes:import('./types').BlueprintFlowNode[],edges:import('@xyflow/react').Edge[],advanced=false){
 const bindings:Record<string,string>={};
 for(const [key,event,handle] of [['ArrowRight','input_right','exec'],['Space','input_jump','pressed'],['KeyE','input_collect','exec'],['KeyD','input_dash','exec'],['ArrowLeft','input_back','exec'],...(advanced?[['KeyQ','input_lane','exec']]:[])]){
  const sources=nodes.filter(n=>n.data.kind===event);
  if(!sources.length&&(key==='KeyD'||key==='ArrowLeft'))continue;
  if(sources.length!==1)return null;
  const wires=edges.filter(e=>e.source===sources[0].id&&e.sourceHandle==='out:exec:'+handle&&e.targetHandle==='in:exec:exec');
  const action=nodes.find(n=>n.id===wires[0]?.target)?.data.kind;
  if(wires.length!==1||!runnerNodes.some(([kind])=>kind===action))return null;
  if((key==='KeyD'&&action!=='runner_dash')||(key==='ArrowLeft'&&action!=='runner_back'))return null;
  bindings[key]=String(action);
 }
 return bindings;
}
