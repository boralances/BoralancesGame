import {buildHandcrafted} from './world3dLevels';
export function customQuest(cells:string){
 if(!/^[.PW~_GSBAE*@ ]{49}$/.test(cells))throw Error('Expected a 49-tile map');
 for(const t of '@G')if(cells.split(t).length!==2)throw Error('Place one start and one goal');
 if(cells.split('A').length!==cells.split('E').length||cells.split('A').length>2)throw Error('Place both warp pads');
 const pos=(i:number)=>({x:i%7,z:Math.floor(i/7)});
 return buildHandcrafted(0,'Workshop',cells.match(/.{7}/g)!,{...pos(cells.indexOf('@')),dir:1},[...cells].flatMap((t,i)=>t==='*'?[pos(i)]:[]),[],'Collect all gems.');
}