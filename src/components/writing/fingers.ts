import type { FingerId } from '@/data/writingCurriculum';

export type Point = {x:number;y:number};
export type Tip = Point & {finger:FingerId};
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

export function keyGrid(points:Point[]){
 if(!keyboard(points))return [];
 const [q,p,z,end]=points;
 return rows.flatMap((row,i)=>Array.from(row).map(key=>{
   const pos=keyPosition(key)!;
   const v=(i-1)/2,u=(pos.x-.75*v)/9;
   const at=(axis:'x'|'y')=>(1-v)*((1-u)*q[axis]+u*p[axis])+v*((1-u)*z[axis]+u*end[axis]);
   return {key,x:at('x'),y:at('y')};
 }).filter(pt=>pt.x>0&&pt.x<1&&pt.y>0&&pt.y<1));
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

export function fingertips(hands:Point[][],points:Point[]):Tip[]{
 const project=keyboard(points);
 if(!project)return [];
 return hands.flatMap(hand=>{
   const h=hand.map(project);
   // Overhead view, knuckles facing the camera and fingers pointing up the keyboard.
   if(h.some(t=>!Number.isFinite(t.x+t.y))||h.length!==21||h[0].y<h[9].y+.5||Math.abs(h[5].x-h[17].x)<1)return [];
   const side=h[5].x>h[17].x?'left':'right';
   return ['thumb','index','middle','ring','pinky'].map((name,i)=>({
     ...h[(i+1)*4],finger:(i===0?'thumb':side+'-'+name) as FingerId
   }));
 });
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
 const ranked=samples.map(frame=>{
   const tips=frame.tips.map(t=>({finger:t.finger,d:Math.hypot(
     key===' '?Math.max(0,Math.abs(t.x-pos.x)-2.4):t.x-pos.x,t.y-pos.y
   )})).sort((a,b)=>a.d-b.d);
   const first=tips[0];
   return first&&{...first,at:frame.at,gap:(tips[1]?.d??Infinity)-first.d};
 });
 const hit=ranked.at(-1)!;
 if(hit.d>.78)return skip('No fingertip near this key. Check the four calibration points.');
 if(hit.gap<.20)return skip('Two fingertips overlap this key. Try a slower press.');
 const prior=ranked.slice(0,-1).reverse().find(t=>t&&hit.at-t.at>=15&&hit.at-t.at<=165);
 if(!prior)return skip('Waiting for a second clear frame.');
 if(prior.finger!==hit.finger)return skip('Finger changed during the press. Try again slowly.');
 if(prior.d>.88||prior.gap<.16)return skip('The finger was moving into place. Try a slower press.');
 // A recent contradictory frame makes a penalty unsafe during a hand crossing.
 const conflict=ranked.some(t=>t&&hit.at-t.at<=135&&t.d<.48&&t.finger!==hit.finger);
 const confirmed=!conflict&&hit.d<=.52&&prior.d<=.52&&Math.min(hit.gap,prior.gap)>=.32&&now-hit.at<=125;
 return {finger:hit.finger,reason:confirmed?'Stable match':'Tentative match',confirmed};
}
export function detectFinger(frames:Frame[],key:string,now:number):FingerId|undefined{
 const result=assessPress(frames,key,now);
 return result.confirmed?result.finger:undefined;
}
