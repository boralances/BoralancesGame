import type { FingerId } from '@/data/writingCurriculum';
import { keyLegend, type KeyboardLayoutId } from '@/lib/keyboardLayouts';

export type Point = {x:number;y:number};
export type Tip = Point & {finger:FingerId;motion?:number;side?:string;depth?:number;curl?:number;dot?:number};
export type Frame = {at:number;tips:Tip[]};

// Coordinates in key widths, anchored on Q and P. Z starts 0.75 keys to the right of Q.
const rows=['1234567890-=','qwertyuiop[]','asdfghjkl;\'','zxcvbnm,./'];
export function keyPosition(key:string):Point | undefined {
 if(key===' ')return {x:4.5,y:3};
 const shifted='!@#$%^&*()_+{}:"<>?';
 const plain="1234567890-=[];',./";
 const ch=plain[shifted.indexOf(key)] ?? key.toLowerCase();
 for(let row=0;row<rows.length;row++){
   const col=rows[row].indexOf(ch);
   if(col>=0)return {x:col+[-.5,0,.25,.75][row],y:row-1};
 }
}

/** Use physical positions even on layouts whose printed symbols differ. */
export function physicalKey(code:string):string|undefined{
 if(/^Key[A-Z]$/.test(code))return code.slice(3).toLowerCase();
 if(/^Digit[0-9]$/.test(code))return code.slice(5);
 const symbols:Record<string,string>={Space:' ',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']'};
 return symbols[code];
}

/** Where a place on the keyboard, in key widths, appears in the video. The inverse of `keyboard`. */
export function surface([q,p,z,end]:Point[]):(at:Point)=>Point{
 return ({x,y})=>{
   const v=y/2,u=(x-.75*v)/9;
   const at=(axis:'x'|'y')=>(1-v)*((1-u)*q[axis]+u*p[axis])+v*((1-u)*z[axis]+u*end[axis]);
   return {x:at('x'),y:at('y')};
 };
}

/** The outline of every key in the video, with the space bar. */
export function keyOutlines(points:Point[]):{key:string;corners:Point[]}[]{
 if(!keyboard(points))return [];
 const toVideo=surface(points);
 const box=(key:string,{x,y}:Point,w=.46)=>({key,corners:[[-w,-.44],[w,-.44],[w,.44],[-w,.44]].map(([dx,dy])=>toVideo({x:x+dx,y:y+dy}))});
 return [...rows.flatMap(row=>Array.from(row).map(key=>box(key,keyPosition(key)!))),box(' ',keyPosition(' ')!,2.6)];
}

const ROW_CODES:Record<string,string>={' ':'Space','-':'Minus','=':'Equal','[':'BracketLeft',']':'BracketRight',';':'Semicolon',"'":'Quote',',':'Comma','.':'Period','/':'Slash'};
/** What a chosen layout prints on a tracked key. Tracking itself always uses the US name of the position. */
export function printedKey(key:string,layout:KeyboardLayoutId):string{
 const code=ROW_CODES[key]??(/\d/.test(key)?'Digit'+key:'Key'+key.toUpperCase());
 return code==='Space'?'Space':keyLegend(code,layout)?.main??key;
}

export type Hover={key:string;tip:Tip};
const MOVING=.105;
/** The key under the finger that is moving. While hands rest, stays with the last finger so the readout does not jump. */
export function hoverReading(tips:Tip[],previous?:Hover):Hover|undefined{
 const over=tips.flatMap(tip=>{
   const near=[...rows.join(''),' '].map(key=>{const at=keyPosition(key)!;return {key,d:Math.hypot(key===' '?Math.max(0,Math.abs(tip.x-at.x)-2.4):tip.x-at.x,tip.y-at.y)}}).sort((a,b)=>a.d-b.d)[0];
   return near.d<=.6?[{key:near.key,tip}]:[];
 });
 const same=(h:Hover)=>h.tip.finger===previous?.tip.finger&&h.tip.side===previous.tip.side;
 const moving=over.filter(h=>(h.tip.motion??0)>=MOVING).sort((a,b)=>b.tip.motion!-a.tip.motion!)[0];
 return moving??over.find(same)??over.find(h=>h.tip.finger.endsWith('index'))??over[0];
}
export const fingerName=(tip:Tip)=>(tip.finger==='thumb'?(tip.side??'')+' thumb':tip.finger.replace('-',' ')).trim().replace(/\b[a-z]/g,c=>c.toUpperCase());

export function keyGrid(points:Point[]){
 if(!keyboard(points))return [];
 const toVideo=surface(points);
 return rows.flatMap(row=>Array.from(row).map(key=>({key,...toVideo(keyPosition(key)!)})).filter(pt=>pt.x>0&&pt.x<1&&pt.y>0&&pt.y<1));
}

export function keyboard(points:Point[]){
 if(points.length!==4)return;
 const [q,p,z,slash]=points;
 // Invert the measured keyboard quadrilateral, including skew and taper.
 const project=({x,y}:Point)=>{
   let u=.5,v=.5;
   for(let i=0;i<5;i++){
     const ax=p.x-q.x,ay=p.y-q.y,bx=z.x-q.x,by=z.y-q.y;
     const cx=slash.x-z.x-ax,cy=slash.y-z.y-ay;
     const dx=ax+cx*v,dy=ay+cy*v,ex=bx+cx*u,ey=by+cy*u;
     const det=dx*ey-dy*ex;
     if(det<.006)return {x:NaN,y:NaN};
     const rx=x-q.x-ax*u-bx*v-cx*u*v,ry=y-q.y-ay*u-by*v-cy*u*v;
     u+=(rx*ey-ry*ex)/det;
     v+=(ry*dx-rx*dy)/det;
   }
   return {x:u*9+.75*v,y:v*2};
 };
 if(points.some(pt=>!Number.isFinite(project(pt).x)))return;
 const width=Math.hypot(p.x-q.x,p.y-q.y),bottom=Math.hypot(slash.x-z.x,slash.y-z.y);
 if(width<.22||bottom/width<.65||bottom/width>1.55)return;
 return project;
}

export function fingertips(hands:(Point & {z?:number})[][],points:Point[]):Tip[]{
 const project=keyboard(points);
 if(!project)return [];
 return hands.flatMap((hand,index)=>{
   const h=hand.map(project);
   // Overhead view, knuckles facing the camera and fingers pointing up the keyboard.
   if(h.some(t=>!Number.isFinite(t.x+t.y))||h.length!==21||h[0].y<h[9].y+.5||Math.abs(h[5].x-h[17].x)<1)return [];
   const side=h[5].x>h[17].x?'left':'right';
   return ['thumb','index','middle','ring','pinky'].map((name,i)=>({
     ...h[(i+1)*4],side,dot:index*5+i,
     depth:((hand[4*i+4].z??0)-(hand[4*i+1].z??0))/Math.max(.01,Math.abs(hand[5].x-hand[17].x))*3,
     curl:h[4*i+4].y-h[4*i+2].y,
     finger:(i===0?'thumb':side+'-'+name) as FingerId
   }));
 });
}


// Remove shared hand translation. Depth increases away from an overhead camera.
export function measureMotion(tips:Tip[],previous:Tip[]){
 const median=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 for(const side of ['left','right']){
   const hand=tips.filter(t=>t.side===side);
   const base=previous.filter(t=>t.side===side);
   if(hand.length!==5||base.length!==5)continue;
   const changes=hand.map((t,i)=>({
     x:t.x-base[i].x,y:t.y-base[i].y,
     z:(t.depth??0)-(base[i].depth??0),
     curl:(t.curl??0)-(base[i].curl??0)
   }));
   const center=(k:keyof typeof changes[number])=>median(changes.map(c=>c[k]));
   const x=center('x'),y=center('y'),z=center('z'),curl=center('curl');
   changes.forEach((c,i)=>{
     const down=Math.max(0,c.z-z), bend=Math.max(0,c.curl-curl);
     const travel=Math.hypot(c.x-x,c.y-y);
     hand[i].motion=Math.min(1,down+0.7*bend+Math.min(.055,travel*.28));
   });
 }
 return tips;
}

export type Reading={finger?:FingerId;reason:string;confirmed:boolean};

export function assessPress(frames:Frame[],key:string,now:number):Reading{
 const skip=(reason:string)=>({reason,confirmed:false});
 const pos=keyPosition(key);
 if(!pos)return skip('This key is outside the calibrated layout.');
 const samples=frames.filter(f=>now-f.at<=260&&now>=f.at);
 const latest=samples.at(-1);
 if(!latest||now-latest.at>165)return skip('No recent frame. Keep the camera page open.');
 if(!latest.tips.length)return skip('Keep both hands and wrists visible after calibration.');
 const candidates=new Map<string,{finger:FingerId,score:number}>();
 for(const frame of samples){
   if(now-frame.at>165)continue;
   for(const tip of frame.tips){
     const distance=(t:Tip)=>Math.hypot(key===' '?Math.max(0,Math.abs(t.x-pos.x)-2.4):t.x-pos.x,t.y-pos.y);
     const d=distance(tip);
     if(d>.66||!Number.isFinite(tip.motion)||(tip.motion??0)<.105)continue;
     const same=(t:Tip)=>t.side===tip.side&&t.finger===tip.finger&&distance(t)<.8;
     if(!latest.tips.some(same)||!samples.some(f=>Math.abs(f.at-frame.at)>=15&&Math.abs(f.at-frame.at)<=145&&f.tips.some(same)))continue;
     const score=tip.motion!*(1-.45*d);
     const id=tip.side+':'+tip.finger;
     if(score>(candidates.get(id)?.score??0))candidates.set(id,{finger:tip.finger,score});
   }
 }
 const [best,other]=[...candidates.values()].sort((a,b)=>b.score-a.score);
 if(!best)return skip('No clear press. Lift slightly and tap again.');
 if(other&&other.score>best.score*.58)return skip('Two fingers moved together. Tap separately.');
 return {finger:best.finger,reason:'Press motion detected',confirmed:true};

}
export function detectFinger(frames:Frame[],key:string,now:number):FingerId|undefined{
 const result=assessPress(frames,key,now);
 return result.confirmed?result.finger:undefined;
}
