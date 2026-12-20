import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import type { Lesson } from './types';

export const gameLabs:Lesson[] = [
  ['First steps','S.F'],['Broken path','S~F'],['Treasure run','S*F'],
  ['Landing pad','S~*F'],['Cliff exit','S*~F'],['Twin ravines','S~.~F'],
  ['Crystal sweep','S**F'],['Sky islands','S~*~F'],['Split ridge','S.*~*F'],
  ['Summit relay','S~*.*~F']
].map(([title,map],i)=>{
  const id='project-runner-'+(i+1);
  return {id,title,track:'blueprints',unitNumber:76,unitTitle:'Platform game workshop',estimatedMinutes:5,
    subtitle:'Program a platform runner using execution wires.',challenges:[{
      id:id+'-game',title,track:'blueprints',xp:85,shortcutTokens:[],
      instruction:'Connect BeginPlay to Step forward, Leap two tiles or Pick up crystal nodes. Collect every crystal and land on the flag. Run Test & Check.',
      hint:'Right-click empty space to add each action. Wire white outputs to inputs. Leap skips one tile. Use Pick up on the crystal tile.',
      initialNodes:[createBlueprintNode('event_begin_play',{x:0,y:100},id+'-start')],
      initialEdges:[],testSpecs:[{kind:'course',id,label:title,value:map}],
      validate:s=>!!s.allTestsPassed
    }]};
});
