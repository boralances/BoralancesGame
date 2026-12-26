import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import jsQR from 'jsqr';
import {staticPair} from './staticPair';
import type {Tip} from './fingers';

export function StaticPairPanel({receive}:{receive:(tips:Tip[])=>void}){
 const [url,setURL]=useState('');
 const [message,status]=useState('Preparing a three-minute connection…');
 const [scanning,scan]=useState(false);
 const link=useRef<ReturnType<typeof staticPair>|null>(null);
 const video=useRef<HTMLVideoElement>(null);
 const emit=useRef(receive);
 emit.current=receive;
 useEffect(()=>{
   const pair=staticPair(null,code=>{
     setURL(code?new URL('phone.html#'+code,location.href).href:'');
     if(code)status('1. Scan this code with your phone on the same Wi-Fi. Keep both pages open.');
     else scan(false);
   },msg=>{status(msg);if(msg!=='Connected')emit.current([])},tips=>emit.current(tips));
   link.current=pair;
   return pair.close;
 },[]);
 async function answer(value:string){
   scan(false);
   try{
     status('Connecting…');
     await link.current?.accept(value);
     setURL('');
   }catch{status('Invalid reply. Scan the code shown on your phone or paste its complete reply.')}
 }
 useEffect(()=>{
   if(!scanning)return;
   const cam=video.current!;
   const canvas=document.createElement('canvas');
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
   let stopped=false,stream:MediaStream|undefined,timer=0;
   async function open(){
     stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720}},audio:false});
     if(stopped){stream.getTracks().forEach(t=>t.stop());return}
     cam.srcObject=stream;
     await cam.play();
     if(stopped)return;
     timer=window.setInterval(()=>{
       if(!cam.videoWidth)return;
       canvas.width=cam.videoWidth;canvas.height=cam.videoHeight;
       ctx.drawImage(cam,0,0);
       const image=ctx.getImageData(0,0,canvas.width,canvas.height);
       const code=jsQR(image.data,image.width,image.height,{inversionAttempts:'dontInvert'});
       if(code?.data.startsWith('KC1.'))void answer(code.data);
     },220);
   }
   open().catch(()=>{if(!stopped){scan(false);status('Webcam unavailable. Copy the reply on your phone and paste it here.')}});
   return ()=>{stopped=true;window.clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())};
 },[scanning]);
 return <div className="space-y-3">
   <p role="status" className="text-teal-200">{message}</p>
   {url&&<>
     {scanning?<video className="rounded-xl max-w-full" width={400} ref={video} autoPlay muted playsInline/>:
       <QRCodeSVG value={url} level="L" size={360} style={{maxWidth:'100%',height:'auto'}} marginSize={4}/>}
     <p>2. Show the reply QR on your phone to your computer’s camera.</p>
     <button type="button" className="studio-tool" onClick={e=>{e.currentTarget.blur();scan(!scanning)}}>{scanning?'Stop scanning':'Scan phone reply'}</button>
     <form className="flex flex-wrap gap-2" onSubmit={e=>{
       e.preventDefault();void answer(String(new FormData(e.currentTarget).get('reply')));
     }}>
       <input className="min-w-0 flex-1 rounded-lg bg-slate-800 p-2 text-base" aria-label="Phone reply" placeholder="Or paste phone reply" name="reply" autoComplete="off" required/>
       <button className="studio-tool">Connect</button>
     </form>
   </>}
 </div>;
}
