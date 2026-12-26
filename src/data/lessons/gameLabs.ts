import { createBlueprintNode } from '@/engines/blueprints/nodeCatalog';
import type { Lesson } from './types';
import type { GraphRef } from './graphPlan';

/** One working program per course: collect here first, then leap a gap or step on. */
function courseGraph(map: string, id: string): GraphRef {
  const kinds: ('runner_step' | 'runner_jump' | 'runner_take')[] = [];
  for (let i = 0; i < map.length - 1; ) {
    if (map[i] === '*') kinds.push('runner_take');
    const leap = map[i + 1] === '~';
    kinds.push(leap ? 'runner_jump' : 'runner_step');
    i += leap ? 2 : 1;
  }
  const nodes = [
    createBlueprintNode('event_begin_play', { x: 0, y: 100 }, id + '-start'),
    ...kinds.map((kind, i) => createBlueprintNode(kind, { x: ((i + 1) % 4) * 300, y: 100 + Math.floor((i + 1) / 4) * 200 }, id + '-' + i)),
  ];
  const edges = nodes.slice(1).map((n, i) => ({
    id: id + '-wire-' + i, source: nodes[i].id, sourceHandle: 'out:exec:exec', target: n.id, targetHandle: 'in:exec:exec',
  }));
  return { nodes, edges };
}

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
      initialEdges:[],coachGraph:courseGraph(map,id),testSpecs:[{kind:'course',id,label:title,value:map}],
      validate:s=>!!s.allTestsPassed
    }]};
});
