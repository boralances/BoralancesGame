'use client';
import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {getFingerForChar} from '@/data/writingCurriculum';
import {detectFinger,type Frame,type Tip} from './fingers';
import {HandCamera} from './HandCamera';
import {StaticPairPanel} from './StaticPairPanel';
import {connectPhone} from './pair';

export type FingerCheck=(key:string,code:string)=>boolean;

export function FingerCoach({check,zen}:{check:React.MutableRefObject<FingerCheck|null>;zen:boolean}){
 const standalone=typeof document!=='undefined' && document.documentElement.hasAttribute('data-studio');
 const [mode,setMode]=useState<'off'|'local'|'phone'>('off');
 const [message,status]=useState('');
 const [url,show]=useState('');
 const [feedback,report]=useState('');
 const [tracked,track]=useState(false);
 const [practice,setPractice]=useState(false);
 const [compact,fold]=useState(false);
 const frames=useRef<Frame[]>([]);
 const receive=(tips:Tip[])=>{
   frames.current=[...frames.current.slice(-1),{at:performance.now(),tips}];
   track(tips.length>0);
 };
 useEffect(()=>{
   if(mode==='off')return;
   check.current=(key,code)=>{
     const expected=getFingerForChar(key);
     const finger=detectFinger(frames.current,key,performance.now());
     if(expected.keyCode!==code||!finger){
       report('Unclear view. No heart lost.');
       return false;
     }
     const wrong=finger!==expected.finger;
     const cost=wrong&&!zen&&!practice;
     const label=key===' '?'Space':key.toUpperCase();
     report(label+' · '+finger.replace('-',' ')+(wrong?' — use '+expected.label+(cost?' (−1 heart)':''):' ✓ Correct finger'));
     return cost;
   };
   return ()=>{check.current=null};
 },[check,mode,practice,zen]);
 useEffect(()=>{
   frames.current=[];show('');report('');track(false);fold(false);
   if(mode!=='phone'||standalone)return;
   const token=crypto.randomUUID().replaceAll('-','');
   status('Preparing a two-minute pairing code…');
   const link=connectPhone(token,false,()=>{show(location.origin+'/finger#'+token);status('Scan with your phone on the same Wi-Fi.')},msg=>{
     status(msg);show('');frames.current=[];track(false);
   },receive);
   return link.close;
 },[mode]);
 function begin(next:'phone'|'local'){
   if(location.protocol==='file:'||!window.isSecureContext)return status('Open the hosted site over HTTPS to use camera coaching.');
   if(next==='phone'&&(!window.RTCPeerConnection||location.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname)))
     return status('Pairing requires a shared HTTPS site, accessible from your phone. You can use a local camera on localhost.');
   if(standalone&&(!window.CompressionStream||!window.DecompressionStream))return status('Use a browser with gzip support.');
   status('');setMode(next);
 }
 const btn='studio-tool';
 return <section className="rounded-xl bg-slate-900 border border-slate-700 p-3 space-y-2 text-sm">
  <div className="flex flex-wrap items-center gap-3">
   <strong>Finger coach · Beta</strong>
   {mode==='off'?<>
     <button className={btn} onClick={e=>{e.currentTarget.blur();begin('phone')}}>Pair phone</button>
     {!standalone&&<button className={btn} onClick={e=>{e.currentTarget.blur();begin('local')}}>Use this camera</button>}
   </>:<>
     <span>{tracked?'Tracking':'Waiting for hands'}</span>
     <button className={btn} onClick={e=>{e.currentTarget.blur();fold(!compact)}}>{compact?'Show setup':'Hide setup'}</button>
     <button className={btn} onClick={e=>{e.currentTarget.blur();setMode('off');status('')}}>Disconnect</button>
   </>}
  </div>
  {!compact&&<p className="text-slate-300">Physical QWERTY keyboard only. A clear wrong-finger estimate costs one heart. Uncertain readings are skipped. Video stays on the camera device.</p>}
  {!zen&&!compact&&<label className="inline-flex gap-2 items-center"><input type="checkbox" checked={practice} onChange={e=>{e.target.blur();setPractice(e.target.checked)}}/>Practice without finger penalties</label>}
  <div hidden={compact} className="space-y-2">
    {standalone&&mode==='phone'&&<StaticPairPanel receive={receive}/>}
    {message&&<p>{message}</p>}
    {url&&<QRCodeSVG value={url} size={184} marginSize={4}/>}
    {mode==='local'&&<HandCamera send={receive}/>}
  </div>
  {feedback&&<p role="status" className="font-semibold text-teal-200">{feedback}</p>}
 </section>
}
