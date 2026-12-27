import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import jsQR from 'jsqr';
import {staticPair} from './staticPair';
import type {Tip} from './fingers';
import type {LinkInfo} from './tipChannel';
import type {KeyboardLayoutId} from '@/lib/keyboardLayouts';

export function StaticPairPanel({receive,layout,onInfo}:{receive:(tips:Tip[])=>void;layout:KeyboardLayoutId;onInfo:(info:LinkInfo)=>void}){
 const [offer,setOffer]=useState('');
 const [attempt,retry]=useState(0);
 const [copied,copy]=useState(false);
 const [address,change]=useState(()=>new URL('DuoW.html',location.href).href);
 let url='';
 try{
   const page=new URL(address.trim());
   if(offer&&page.protocol==='https:'&&!page.username&&!page.password&&page.href.length<500){
     page.hash=offer;
     url=page.href;
   }
 }catch{}

 const [message,status]=useState('Preparing a three-minute connection…');
 const [scanning,scan]=useState(false);
 const link=useRef<ReturnType<typeof staticPair>|null>(null);
 const video=useRef<HTMLVideoElement>(null);
 const emit=useRef(receive);
 emit.current=receive;
 const tell=useRef(onInfo);
 tell.current=onInfo;
 useEffect(()=>{
   scan(false);copy(false);setOffer('');status('Preparing a new code...');
   const pair=staticPair(null,code=>{
     setOffer(code);
     if(code)status('1. Scan this code with your phone on the same Wi-Fi. Keep both pages open.');
     else scan(false);
   },msg=>{status(msg);if(msg!=='Connected')emit.current([])},{receive:tips=>emit.current(tips),layout,onInfo:info=>tell.current(info)});
   link.current=pair;
   return pair.close;
 },[attempt,layout]);
 async function answer(value:string){
   scan(false);
   try{
     status('Connecting…');
     await link.current?.accept(value);
     setOffer('');
   }catch{status('Invalid reply. Scan the code shown on your phone or paste its complete reply.')}
 }
 useEffect(()=>{
   if(!scanning)return;
   const cam=video.current!;
   const canvas=document.createElement('canvas');
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
   let stopped=false,stream:MediaStream|undefined,timer=0;
   async function open(){
     stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1920},height:{ideal:1080}},audio:false});
     if(stopped){stream.getTracks().forEach(t=>t.stop());return}
     cam.srcObject=stream;
     await cam.play();
     if(stopped)return;
     timer=window.setInterval(()=>{
       if(!cam.videoWidth)return;
       const scale=Math.min(1,1280/cam.videoWidth);
       canvas.width=cam.videoWidth*scale;canvas.height=cam.videoHeight*scale;
       ctx.drawImage(cam,0,0,canvas.width,canvas.height);
       const image=ctx.getImageData(0,0,canvas.width,canvas.height);
       const code=jsQR(image.data,image.width,image.height,{inversionAttempts:'dontInvert'});
       if(code&&/^KC[12][.~]/.test(code.data))void answer(code.data);
     },220);
   }
   open().catch(()=>{if(!stopped){scan(false);status('Webcam unavailable. Copy the reply on your phone and paste it here.')}});
   return ()=>{stopped=true;window.clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())};
 },[scanning]);
 return <div className="space-y-3">
   <p role="status" className="text-teal-200">{message}</p>
   {message!=='Connected'&&<button className="studio-tool" onClick={e=>{e.currentTarget.blur();retry(n=>n+1)}}>New pairing code</button>}
   {offer&&<label className="block text-slate-200">Phone page URL
     <input type="url" className="block w-full rounded-lg bg-slate-800 p-2 mt-1 text-base" value={address} onChange={e=>{change(e.target.value);copy(false)}}/>
     <span className="text-sm">{url?'If your host renamed DuoW.html, enter its published HTTPS link here.':'Enter a valid HTTPS address.'}</span>
   </label>}
   {url&&<>
     {scanning?<video className="rounded-xl max-w-full" width={400} ref={video} autoPlay muted playsInline/>:
       <QRCodeSVG value={url} level="M" size={480} style={{maxWidth:'100%',height:'auto'}} marginSize={4}/>}
     <button className="studio-tool" onClick={async e=>{e.currentTarget.blur();try{await navigator.clipboard.writeText(url);copy(true)}catch{window.prompt('Copy this private pairing link',url)}}}>{copied?'Link copied':'Copy phone link'}</button>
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
