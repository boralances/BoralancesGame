import type {Direction,World3DLevel} from '@/data/world3dLevels';
import {DIR_DELTAS} from '@/data/world3dLevels';

export const skills=[
 ['navigate','navigate','Next objective','Collect here or take one safe step toward the nearest crystal, then the exit. Stops at walls and hazards.'],
 ['followLeft','follow_left','Follow left wall','Try left, ahead, right, then reverse. Turn and step onto open ground.'],
 ['followRight','follow_right','Follow right wall','Try right, ahead, left, then reverse. Turn and step onto open ground.'],
 ['rangeFinder','range_finder','Range finder','Measure clear ground ahead and identify the first obstacle.'],
 ['faceNorth','face_north','North','Set an absolute heading toward decreasing Z.'],
 ['faceEast','face_east','East','Set an absolute heading toward increasing X.'],
 ['faceSouth','face_south','South','Set an absolute heading toward increasing Z.'],
 ['faceWest','face_west','West','Set an absolute heading toward decreasing X.'],
 ['strafeLeft','strafe_left','Strafe left','Move one tile left without turning. Stop before hazards.'],
 ['strafeRight','strafe_right','Strafe right','Move one tile right without turning. Stop before hazards.'],
 ['reverse','reverse','Reverse','Back up safely while keeping your heading.'],
 ['traverse','traverse','Traverse','Walk forward or leap a single hazard if the landing is clear.'],
 ['avoid','avoid','Avoid obstacle','Turn toward the first open side when blocked. Prefer right, then left, then back.'],
 ['faceGoal','face_goal','Face exit','Face the exit along the longest remaining axis. Horizontal wins ties.'],
 ['faceGem','face_gem','Face crystal','Face the nearest uncollected crystal by grid distance.'],
 ['survey','survey','Survey','Read all four neighboring surfaces and the distance to the exit.']
] as const;
export type Skill=typeof skills[number][0];
export const skillInfo=new Map<string,typeof skills[number]>(skills.map(row=>[row[0],row]));
export function sense(level:World3DLevel,x:number,z:number,dir:Direction,bridge:boolean,distance=1){
 const [dx,dz]=DIR_DELTAS[dir],tile:string=level.tiles[z+dz*distance]?.[x+dx*distance]??'edge';
 const hazard=['water','void','gap'].includes(tile)||(tile==='bridge'&&!bridge);
 return {tile,hazard,open:!hazard&&tile!=='edge'&&tile!=='wall'};
}
export const heading=(dir:Direction,offset:number)=>((dir+offset+4)%4) as Direction;
export function aim(x:number,z:number,target:{x:number;z:number},fallback:Direction):Direction{
 const dx=target.x-x,dz=target.z-z;
 return !dx&&!dz?fallback:Math.abs(dx)>=Math.abs(dz)?dx>0?1:3:dz>0?2:0;
}