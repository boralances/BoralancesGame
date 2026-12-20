import type { BlueprintLogEntry } from './types';

export const runnerNodes = [
  ['runner_step','Step forward'],
  ['runner_jump','Leap two tiles'],
  ['runner_take','Pick up crystal'],
] as const;

export function playCourse(map:string,logs:BlueprintLogEntry[]) {
  let position=0;
  const gems=new Set([...map].flatMap((t,i)=>t==='*'?[i]:[]));
  let error='';
  for(const log of logs) {
    if(log.type!=='exec') continue;
    if(log.message==='runner_take') {
      if(!gems.delete(position)) error='No crystal on this tile';
    } else if(log.message==='runner_step'||log.message==='runner_jump') {
      position+=log.message==='runner_step'?1:2;
      if(!map[position]) error='Overshot the finish';
      else if(map[position]==='~') error='Fell into a gap';
    }
    if(error) break;
  }
  const won=!error && position===map.length-1 && !gems.size;
  return {position,gems,won,detail:error || (won?'Course complete':position===map.length-1?'Collect all crystals':'Reach the flag')};
}
