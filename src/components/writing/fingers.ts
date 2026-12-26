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

export function keyboard(points:Point[]){
 if(points.length!==4)return;
 const [q,p,z,slash]=points;
 const dx=(p.x-q.x+slash.x-z.x)/18,dy=(p.y-q.y+slash.y-z.y)/18;
 const vx=(z.x-q.x+slash.x-p.x-1.5*dx)/4,vy=(z.y-q.y+slash.y-p.y-1.5*dy)/4;
 const det=dx*vy-dy*vx;
 if(det<0.00035)return;
 const project=({x,y}:Point)=>({x:((x-q.x)*vy-(y-q.y)*vx)/det,y:((y-q.y)*dx-(x-q.x)*dy)/det});
 const bottom=project(slash),top=project(p);
 if(Math.hypot(bottom.x-9.75,bottom.y-2)>.45||Math.hypot(top.x-9,top.y)>.45)return;
 return project;
}

export function fingertips(hands:Point[][],points:Point[]):Tip[]{
 const project=keyboard(points);
 if(!project)return [];
 return hands.flatMap(hand=>{
   const h=hand.map(project);
   // Overhead view, knuckles facing the camera and fingers pointing up the keyboard.
   if(h.length!==21||h[0].y<h[9].y+.5||Math.abs(h[5].x-h[17].x)<1)return [];
   const side=h[5].x>h[17].x?'left':'right';
   return ['thumb','index','middle','ring','pinky'].map((name,i)=>({
     ...h[(i+1)*4],finger:(i===0?'thumb':side+'-'+name) as FingerId
   }));
 });
}

export function detectFinger(frames:Frame[],key:string,now:number):FingerId|undefined{
 const pos=keyPosition(key);
 if(!pos || frames.length<2)return;
 const recent=frames.slice(-2);
 if(now-recent[1].at>175 || now-recent[0].at>300 || recent[1].at-recent[0].at<15)return;
 const matches=recent.map(frame=>{
   const ranked=frame.tips.map(t=>({finger:t.finger,distance:Math.hypot(
     key===' '?Math.max(0,Math.abs(t.x-pos.x)-2.4):t.x-pos.x,t.y-pos.y
   )})).sort((a,b)=>a.distance-b.distance);
   if(!ranked.length||ranked[0].distance>.52)return;
   if(ranked[1]&&ranked[1].distance-ranked[0].distance<.32)return;
   return ranked[0].finger;
 });
 return matches[0]===matches[1]?matches[0]:undefined;
}
