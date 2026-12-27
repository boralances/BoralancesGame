'use client';
import React,{useEffect,useRef,useState} from 'react';
import {measureMotion,keyGrid,fingertips,keyboard,type Point,type Tip} from './fingers';

export function HandCamera({send}:{send:(tips:Tip[])=>void}) {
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
   const invalidate=()=>{draw([]);emit.current([]);setPoints([])};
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
   setPoints([]);draw([]);emit.current([]);status('Starting camera...');
 }
 const valid=keyboard(points);
 return <div className="space-y-2 text-sm">
   <p>Mount the phone above a QWERTY keyboard with the number row at the top. Keep the keys and both hands in view.</p>
   <div className="relative mx-auto max-w-lg">
     <video ref={video} className="w-full rounded-xl bg-black" autoPlay playsInline muted
       onPointerDown={e=>{
         if(points.length>=4||!video.current?.videoWidth)return;
         const b=e.currentTarget.getBoundingClientRect();
         setPoints([...points,{x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height}]);
       }}/>
     {grid&&keyGrid(points).map(p=><span key={p.key} aria-hidden="true" className="absolute pointer-events-none" style={{
       width:7,height:7,background:'#ffffffa8',border:'1px solid #123',borderRadius:20,left:p.x*100+'%',top:p.y*100+'%',transform:'translate(-50%,-50%)'
     }}/>)}
     {[...points,...dots].map((p,i)=><span key={i} className="absolute pointer-events-none rounded-full border border-black" style={{
       display:'grid',placeItems:'center',font:'bold 11px system-ui',color:'#071728',boxShadow:i-points.length===active.dot?'0 0 0 5px #ffbf24,0 0 18px #ffbf24':'none',width:19,height:19,background:i<points.length?'#fbbf24':'#5eead4',left:p.x*100+'%',top:p.y*100+'%',transform:'translate(-50%,-50%)'
     }}>{i<points.length?['Q','P','Z','/'][i]:['T','I','M','R','P'][(i-points.length)%5]}</span>)}
   </div>
   {valid&&<div style={{background:'#102337',padding:'12px 16px',borderRadius:14,border:'1px solid #365069'}}>
     <strong style={{color:active.name?'#fcd34d':'#5eead4'}}>{active.name?'Moving: '+active.name:'Live motion'}</strong>
     <p style={{fontSize:13,color:'#d0dfed'}}>Rest your hands, then tap one key. Gold marks movement. The lesson confirms the pressed key.</p>
   </div>}
   <p role="status" className="text-teal-200">{message}</p>
   <div className="flex flex-wrap gap-2">
     <button className="studio-tool" onClick={()=>{reset();flip(v=>!v)}}>Switch camera</button>
     <button className="studio-tool" onClick={()=>{reset();restart(v=>v+1)}}>Retry camera</button>
     {valid&&<button className="studio-tool" onClick={()=>toggle(v=>!v)}>{grid?'Hide':'Show'} key grid</button>}
     {points.length>0&&<button className="studio-tool" onClick={()=>{send([]);setPoints(p=>p.slice(0,-1))}}>Undo point</button>}
   </div>
   {valid&&grid&&<p>White dots should sit near key centers. Recalibrate if the camera moves or the dots drift.</p>}
   {dots.length>0&&<p>T Thumb / I Index / M Middle / R Ring / P Pinky</p>}
   <div className="flex flex-wrap gap-3 items-center"><strong>{points.length<4?'Tap the center of '+['Q','P','Z','the tenth key starting at Z (US / or Turkish .)'][points.length]+' in the video':valid?'Calibration complete':'Perspective too steep. Level the phone and retry.'}</strong>
   <button className="studio-tool" onClick={()=>{setPoints([]);send([])}}>Recalibrate</button></div>
 </div>
}
