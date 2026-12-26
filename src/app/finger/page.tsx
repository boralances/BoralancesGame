'use client';
import React,{useState,useRef,useEffect} from 'react';
import {HandCamera} from '@/components/writing/HandCamera';
import {connectPhone} from '@/components/writing/pair';
export default function Phone(){
 const link=useRef<ReturnType<typeof connectPhone>|null>(null);
 const [active,start]=useState(false);
 const [message,status]=useState('Ready to connect');
 useEffect(()=>()=>{
   link.current?.close();
 },[]);
 function end(){link.current?.close();link.current=null;start(false);status('Disconnected')}
 return <main className="max-w-xl mx-auto p-5 space-y-4 text-slate-100">
   <h1 className="text-2xl font-bold">Keyboard camera</h1>
   <p>Video stays here. Only fingertip positions go to the paired exercise. Keep this tab open on the same Wi-Fi.</p>
   <p role="status" className="text-teal-200">{message}</p>
   <button className="studio-tool" onClick={()=>{
     if(active)return end();
     const token=location.hash.slice(1);
     if(!/^[a-f0-9]{32}$/.test(token))return status('Scan a fresh code from the typing exercise.');
     if(!window.isSecureContext||!window.RTCPeerConnection)return status('Use HTTPS and a browser with WebRTC.');
     status('Pairing…');
     link.current=connectPhone(token,true,()=>{},msg=>{status(msg);if(msg!=='Phone connected')start(false)});
     start(true);
   }}>{active?'Stop camera':'Connect and open camera'}</button>
   {active&&<HandCamera send={tips=>link.current?.send(tips)}/>}
 </main>
}
