import type {World3DLevel,WorldAction,Direction} from '@/data/world3dLevels';
export const exercises=['Core Route','Optimal Par','Mastery Variant'];
export function exerciseLevel(base:World3DLevel,index:number):World3DLevel{
 const max=base.gridSize-1;
 const flip=({x,z}:{x:number;z:number})=>({x:index?max-x:x,z:index===2?max-z:z});
 const mirror=index===1;
 const dir=base.start.dir;
 const tiles=base.tiles.map(row=>index?[...row].reverse():row);
 if(index===2)tiles.reverse();
 const budget=base.solution.length+(index===2?2:0);
 return {...base,tiles,start:{...flip(base.start),dir:mirror?(4-dir)%4 as Direction:dir},
  goal:flip(base.goal),gems:base.gems.map(flip),portalA:base.portalA&&flip(base.portalA),portalB:base.portalB&&flip(base.portalB),
  optimalSteps:budget,starterPython:'',starterJs:'',
  conceptTip:['Collect every crystal and reach the exit. Build your program from scratch.',
   'Mirrored map. Collect all crystals and exit in at most '+budget+' actions.',
   'Rotated map. Start with Survey. Use Traverse instead of Move or Safe Move. Collect all crystals and exit within '+budget+' actions.'][index]};
}
export function exerciseError(index:number,limit:number,actions:WorldAction[]){
 if(index===2){
  if(actions[0]!=='survey')return 'Start your program with Survey.';
  if(actions.some(a=>a==='move'||a==='safeMove'))return 'Mastery Variant does not allow Move and Safe Move. Try Traverse.';
 }
 if(index&&actions.length>limit)return 'Over budget by '+(actions.length-limit)+' actions. Repeats count each step.';
}
