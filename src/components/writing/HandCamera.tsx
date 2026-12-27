'use client';
import React,{useEffect,useRef,useState} from 'react';
import type {KeyboardLayoutId} from '@/lib/keyboardLayouts';
import {fingerName,fingertips,hoverReading,keyOutlines,keyboard,measureMotion,printedKey,type Hover,type Point,type Tip} from './fingers';

/** `secondary` is for the standalone phone page, which has its own small style sheet instead of the app's. */
const tool='ui-btn ui-btn-sm ui-btn-secondary secondary max-sm:min-h-10';
const CORNERS=['q','p','z','/'];
interface HandCameraProps{
 send:(tips:Tip[])=>void;
 /** The layout printed on the keyboard, for the letters over the video. */
 layout?:KeyboardLayoutId;
 t?:(text:string)=>string;
}

export function HandCamera({send,layout='ansi',t=text=>text}:HandCameraProps) {
 const [hover,setHover]=useState<Hover>();
 const hovered=useRef<Hover|undefined>(undefined);
 const [front,flip]=useState(false);
 const [retry,restart]=useState(0);
 const [grid,toggle]=useState(true);
 const video=useRef<HTMLVideoElement>(null);
 const [points,setPoints]=useState<Point[]>([]);
 const [message,status]=useState('Starting camera…');
 const [active,highlight]=useState<{dot?:number;name:string}>({name:''});
 const [dots,draw]=useState<Point[]>([]);
 const emit=useRef(send);
 emit.current=send;
 const calibration=useRef(points);
 calibration.current=points;
 useEffect(()=>{
   let stop=false,frame=0,last=-1,videoTime=-1,stream:MediaStream|undefined;
   let model:import('@mediapipe/tasks-vision').HandLandmarker|undefined;
   const cam=video.current!;
   const cleanup=()=>{
     stop=true;cancelAnimationFrame(frame);
     stream?.getTracks().forEach(t=>t.stop());
     model?.close(); model=undefined;
     cam.srcObject=null;
   };
   async function start(){
     stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:front?'user':'environment'},width:{ideal:1280},frameRate:{ideal:30}},audio:false});
     if(stop)return cleanup();
     cam.srcObject=stream;
     await cam.play();
     status('Loading hand tracking…');
     const {FilesetResolver,HandLandmarker}=await import('@mediapipe/tasks-vision');
     if(stop)return;
     const embedded=(window as Window & {cameraAssets?:{wasmLoaderPath:string;wasmBinaryPath:string;modelAssetPath:string}}).cameraAssets;
     model=await HandLandmarker.createFromOptions(embedded ?? await FilesetResolver.forVisionTasks('/hand'),{
       baseOptions:{modelAssetPath:embedded?.modelAssetPath ?? '/hand/hand_landmarker.task'},runningMode:'VIDEO',numHands:2,
       minHandDetectionConfidence:.7,minHandPresenceConfidence:.7,minTrackingConfidence:.65
     });
     if(stop)return cleanup();
     let previous:Tip[]=[],previousAt=0,until=0;
     function scan(now:number){
       if(stop||!model)return;
       if(cam.readyState>=2 && now-last>28 && cam.currentTime!==videoTime && !document.hidden){
         last=now;videoTime=cam.currentTime;
         try{
           const hands=model.detectForVideo(cam,now).landmarks;
           const tips=measureMotion(fingertips(hands,calibration.current),now-previousAt<180?previous:[]);
           if(now-previousAt>=65||!tips.length){previous=tips;previousAt=now}
           const strongest=tips.slice().sort((a,b)=>(b.motion??0)-(a.motion??0))[0];
           if((strongest?.motion??0)>=.105){
             until=now+240;
             highlight({dot:strongest.dot,name:strongest.finger==='thumb'?strongest.side+' thumb':strongest.finger.replace('-',' ')});
           }else if(now>until||!tips.length)highlight({name:''});
           hovered.current=hoverReading(tips,hovered.current);
           setHover(hovered.current);
           draw(hands.flatMap(h=>[4,8,12,16,20].map(i=>h[i])));
           emit.current(tips.map(({x,y,side,finger,motion})=>({x,y,side,finger,motion:motion??0})));
           status(!keyboard(calibration.current)?'Calibrate the keyboard below':tips.length?'Tracking '+tips.length+' fingertips':'Waiting for hands');
         }catch{status('Tracking interrupted. Restart the camera.');cleanup();return}
       }
       frame=requestAnimationFrame(scan);
     }
     frame=requestAnimationFrame(scan);
   }
   start().catch(err=>{
     if(!stop)status(err.name==='NotAllowedError'?'Allow camera access in your browser settings, then retry.':err.name==='NotFoundError'?'No camera found. Connect a camera and retry.':err.name==='NotReadableError'?'Camera busy. Close other camera apps and retry.':'Could not start tracking. Check the connection and retry.');
     cleanup();
   });
   const invalidate=()=>{setHover(undefined);draw([]);emit.current([]);setPoints([])};
   const visibility=()=>{if(document.hidden)emit.current([])};
   window.addEventListener('orientationchange',invalidate);
   document.addEventListener('visibilitychange',visibility);
   return ()=>{
     window.removeEventListener('orientationchange',invalidate);
     document.removeEventListener('visibilitychange',visibility);
     cleanup();
   };
 },[front,retry]);
 function reset(){
   setPoints([]);draw([]);setHover(undefined);emit.current([]);status('Starting camera…');
 }
 const valid=keyboard(points);
 const corners=CORNERS.map(key=>printedKey(key,layout));
 const outlines=grid?keyOutlines(points):[];
 const inVideo=(p:Point)=>p.x*100+' '+p.y*100;
 return <div className="space-y-3 text-sm">
   <div className="relative mx-auto max-w-lg">
     <video ref={video} className="w-full rounded-control bg-black" autoPlay playsInline muted
       onPointerDown={e=>{
         if(points.length>=4||!video.current?.videoWidth)return;
         const b=e.currentTarget.getBoundingClientRect();
         setPoints([...points,{x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height}]);
       }}/>
     <svg data-testid="key-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',maxWidth:'none',margin:0,borderRadius:0,pointerEvents:'none'}}>
       {outlines.map(({key,corners:c})=><polygon key={key} points={c.map(inVideo).join(' ')} vectorEffect="non-scaling-stroke"
         fill={hover?.key===key?'#fbbf2466':'#0b14222e'} stroke={hover?.key===key?'#fbbf24':'#e2f5ffb0'} strokeWidth={hover?.key===key?2.5:1}/>)}
       {points.length>1&&<polygon points={(points.length===4?[points[0],points[1],points[3],points[2]]:points).map(inVideo).join(' ')}
         vectorEffect="non-scaling-stroke" fill="none" stroke={points.length<4||valid?'#fbbf24':'#fb7185'} strokeWidth="2.5" strokeLinejoin="round"/>}
     </svg>
     {outlines.map(({key,corners:c})=>key!==' '&&!CORNERS.includes(key)&&<span key={key} aria-hidden="true" className="absolute pointer-events-none" style={{
       border:0,fontSize:11,fontWeight:600,lineHeight:1,color:'#fff',textShadow:'0 1px 2px #000',left:(c[0].x+c[2].x)*50+'%',top:(c[0].y+c[2].y)*50+'%',transform:'translate(-50%,-50%)'
     }}>{printedKey(key,layout)}</span>)}
     {[...points,...dots].map((p,i)=><span key={i} className="absolute pointer-events-none rounded-full border border-black" style={{
       display:'grid',placeItems:'center',fontSize:11,fontWeight:700,lineHeight:1,color:'#071728',boxShadow:i-points.length===active.dot?'0 0 0 5px #ffbf24,0 0 18px #ffbf24':'none',width:19,height:19,background:i<points.length?'#fbbf24':'#5eead4',left:p.x*100+'%',top:p.y*100+'%',transform:'translate(-50%,-50%)'
     }}>{i<points.length?corners[i]:['T','I','M','R','P'][(i-points.length)%5]}</span>)}
   </div>
   {valid&&<div style={{background:'var(--surface-2, #102337)',padding:'12px 16px',borderRadius:10,border:'1px solid var(--border-default, #365069)'}}>
     <strong data-testid="hover-readout" style={{color:active.name?'var(--warn, #fcd34d)':'var(--ink, #5eead4)',fontSize:16}}>{hover?`${t('Hovering')}: ${printedKey(hover.key,layout)} · ${fingerName(hover.tip)}`:`${t('Hovering')}: –`}</strong>
     <p style={{fontSize:13,color:'var(--ink-2, #d0dfed)'}}>Rest your hands, then tap one key. Gold marks movement. The lesson confirms the pressed key.</p>
   </div>}
   <p role="status" className="font-semibold text-ink">{message}</p>
   <div className="flex flex-wrap gap-2">
     <span role="group" aria-label="Camera" style={{display:'inline-flex',gap:4}}>
       {[false,true].map(side=><button key={String(side)} type="button" className={tool} aria-pressed={front===side} style={front===side?{outline:'2px solid var(--accent, #5eead4)',outlineOffset:-2}:undefined}
         onClick={()=>{if(front!==side){reset();flip(side)}}}>{t(side?'Front camera':'Rear camera')}</button>)}
     </span>
     <button type="button" className={tool} onClick={()=>{reset();restart(v=>v+1)}}>Retry camera</button>
     {valid&&<button type="button" className={tool} onClick={()=>toggle(v=>!v)}>{grid?'Hide':'Show'} key grid</button>}
     {points.length>0&&<button type="button" className={tool} onClick={()=>{send([]);setPoints(p=>p.slice(0,-1))}}>Undo point</button>}
   </div>
   {valid&&grid&&<p>Each letter should sit on its key. Recalibrate if the camera moves or the outlines drift.</p>}
   {dots.length>0&&<p>T Thumb / I Index / M Middle / R Ring / P Pinky</p>}
   <div className="flex flex-wrap gap-3 items-center"><strong>{points.length<4?'Tap the center of '+[corners[0],corners[1],corners[2],`the tenth key starting at ${corners[2]} (${corners[3]})`][points.length]+' in the video':valid?t('Calibration complete'):'Perspective too steep. Level the phone and retry.'}</strong>
   <button type="button" className={tool} onClick={()=>{setPoints([]);send([])}}>Recalibrate</button></div>
 </div>
}
