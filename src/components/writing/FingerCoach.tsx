'use client';
import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {getFingerForChar} from '@/data/writingCurriculum';
import {physicalKey,assessPress,type Frame,type Tip} from './fingers';
import {HandCamera} from './HandCamera';
import {StaticPairPanel} from './StaticPairPanel';
import {connectPhone} from './pair';

export type FingerCheck=(key:string,code:string,target:string,review?:boolean)=>"pass"|"retry"|"wrong"|"penalty";

export function FingerCoach({check,zen,page}:{page:string;check:React.MutableRefObject<FingerCheck|null>;zen:boolean}){
 const standalone=typeof document!=='undefined' && document.documentElement.hasAttribute('data-studio');
 const embedded=useRef<HTMLIFrameElement>(null);
 const [mode,setMode]=useState<'off'|'local'|'phone'>('off');
 const [message,status]=useState('');
 const [url,show]=useState('');
 type Entry={pressed:string;target:string;seen:string;expected:string;detail:string;kind:'unknown'|'correct'|'error';cost:boolean};
 const [history,store]=useState<Entry[]>([]);
 const latest=history[0];
 useEffect(()=>store([]),[page]);
 const [moving,setMoving]=useState('');
 const [count,countHands]=useState(0);
 const lastTracked=useRef(0);
 useEffect(()=>{
   if(mode==='off')return;
   const timer=setInterval(()=>{if(performance.now()-lastTracked.current>650){track(false);countHands(0)}},300);
   return ()=>clearInterval(timer);
 },[mode]);
 const [tracked,track]=useState(false);
 const [practice,setPractice]=useState(false);
 const [options,showOptions]=useState(false);
 const [ready,setReady]=useState(false);
 const [compact,fold]=useState(false);
 const frames=useRef<Frame[]>([]);
 const receive=(tips:Tip[])=>{
   if(tips.length)setReady(true);
   frames.current=[...frames.current.slice(-5),{at:performance.now(),tips}];
   const strongest=tips.slice().sort((a,b)=>(b.motion??0)-(a.motion??0))[0];
   setMoving((strongest?.motion??0)>=.105?strongest.finger==='thumb'?strongest.side+' thumb':strongest.finger.replace('-',' '):'');
   lastTracked.current=performance.now();countHands(tips.length);track(tips.length>0);
 };
 useEffect(()=>{
   if(mode==='off'||!ready)return;
   check.current=(key,code,target,review)=>{
     const physical=physicalKey(code);
     const mapping=getFingerForChar(physical??key);
     const label=(value:string)=>value===' '?'Space':value;
     const reading=assessPress(frames.current,physical??key,performance.now());
     const layout=!!physical && (physical===' '||mapping.keyCode!=='Space');
     const retry=layout&&!reading.confirmed&&key===target;
     const finger=layout?reading.finger:undefined;
     const verified=!!finger&&reading.confirmed;
     const mismatch=verified&&finger!==mapping.finger;
     const cost=mismatch&&!zen&&!practice&&!review;
     const message=key!==target?'You pressed '+label(key)+' instead of '+label(target)+'. Reach for '+label(target)+' with your '+getFingerForChar(target).label.toLowerCase()+'.':
       mismatch?'Wrong finger. Retry with your '+mapping.label.toLowerCase()+'.':
       verified?'Right key and finger.': (!layout?'Key only. Outside the tracked area.':'Unverified. '+reading.reason+' Retry the same key.');
     const entry:Entry={pressed:label(key),target:label(target),
       seen:finger?(verified?'':'Possibly ')+finger.replace('-',' '):'Not sure',
       expected:mapping.label,detail:message,kind:key!==target||mismatch?'error':verified?'correct':'unknown',cost};
     store(items=>[entry,...items.slice(0,11)]);
     return cost?'penalty':mismatch?'wrong':retry?'retry':'pass';
   };
   return ()=>{check.current=null};
 },[check,mode,ready,practice,zen]);
 useEffect(()=>{
   frames.current=[];show('');store([]);track(false);fold(false);
   if(standalone&&mode==='local'){
     const listen=(e:MessageEvent)=>{
       if(e.origin!==location.origin||e.source!==embedded.current?.contentWindow)return;
       if(e.data?.type==='camera-tips'&&Array.isArray(e.data.tips))receive(e.data.tips);
     };
     window.addEventListener('message',listen);
     return ()=>window.removeEventListener('message',listen);
   }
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
 const keyboardOnly=()=>{check.current=null;setReady(false);setMode('off');status('');showOptions(false)};
 const btn='studio-tool';
 if(mode==='off'&&!options)return <section className="finger-panel flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm">
   <span><strong>Keyboard only</strong> &middot; Start typing. No camera needed.</span>
   <button className={btn} onClick={e=>{e.currentTarget.blur();showOptions(true)}}>Camera options</button>
 </section>;
 return <section className="finger-panel rounded-xl bg-slate-900 border border-slate-700 p-3 space-y-2 text-sm">
  <div className="flex flex-wrap items-center gap-3">
   <strong>Finger coach · Beta</strong>
   {mode==='off'?<>
     <button className={btn} onClick={keyboardOnly}>Keyboard only</button>
     <button className={btn} onClick={e=>{e.currentTarget.blur();begin('phone')}}>Pair phone</button>
     <button className={btn} onClick={e=>{e.currentTarget.blur();begin('local')}}>Use this camera</button>
   </>:<>
     <span>{tracked?count+' fingertips in view':'Waiting for hands'}</span>
     <button className={btn} onClick={e=>{e.currentTarget.blur();fold(!compact)}}>{compact?'Show setup':'Hide setup'}</button>
     <button className={btn} onClick={e=>{e.currentTarget.blur();keyboardOnly()}}>Disconnect</button>
   </>}
  </div>
  {!ready&&<p>Keep typing normally during setup. Finger checks start when tracking begins.</p>}
  {!compact&&<p className="text-slate-300">Use a physical keyboard. Pair a phone over Wi-Fi or use a camera on this device. A clear wrong-finger estimate costs one heart. Unclear readings require a retry without losing a heart. Video stays on the camera device.</p>}
  {!zen&&!compact&&<label className="inline-flex gap-2 items-center"><input type="checkbox" checked={practice} onChange={e=>{e.target.blur();setPractice(e.target.checked)}}/>Practice without finger penalties</label>}
  <div hidden={compact} className="space-y-2">
    {standalone&&mode==='phone'&&<StaticPairPanel receive={receive}/>}
    {message&&<p>{message}</p>}
    {url&&<QRCodeSVG value={url} size={184} marginSize={4}/>}
    {mode==='local'&&(standalone?<iframe ref={embedded} src="./DuoW.html#local" title="Local keyboard camera" allow="camera" className="w-full h-[480px] rounded-xl border-0"/>:<HandCamera send={receive}/>)}
  </div>
  {mode!=='off'&&<div style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'center',background:'#102337',padding:12,borderRadius:14}}>
    <strong style={{color:'#5eead4'}}>Live motion</strong>
    {['left','right'].map(side=><div key={side} style={{display:'flex',gap:4,alignItems:'center'}}>
      {side==='left'?'L':'R'}
      {(side==='left'?['pinky','ring','middle','index','thumb']:['thumb','index','middle','ring','pinky']).map(name=>{
        const on=tracked&&moving===side+' '+name;
        return <span key={name} title={side+' '+name} style={{background:on?'#fbbf24':'#293e54',color:on?'#071728':'#dbeafe',padding:'4px 8px',borderRadius:7}}>{name[0].toUpperCase()}</span>
      })}
    </div>)}
    <span>{tracked?moving||'Resting':'Waiting for hands'}</span>
   </div>}
  {mode!=='off'&&latest&&<div className="rounded-xl bg-slate-950/70 p-3 space-y-2">
    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[['Target',latest.target],['Pressed',latest.pressed],['Detected finger',latest.seen],['For pressed key',latest.expected]].map(([name,value])=>
        <div key={name}><dt className="text-xs text-slate-300">{name}</dt><dd className="font-semibold text-base text-white">{value}</dd></div>)}
    </dl>
    <div className="finger-trail" aria-label="Recent key presses">
      {history.slice().reverse().map((item,i)=><kbd key={i} data-result={item.kind} title={item.detail}>{item.pressed}</kbd>)}
    </div>
    <p role="status" className={latest.kind==='error'?'text-amber-200':latest.kind==='correct'?'text-teal-200':'text-slate-200'}>{latest.detail} {latest.cost?'One heart used.':latest.kind==='unknown'?'No finger penalty.':''}</p>
    <details>
      <summary className="cursor-pointer text-sky-200">Review recent presses ({history.length})</summary>
      <ol className="divide-y divide-slate-700">{history.map((item,i)=><li className="py-2" key={i}>
        <strong>{item.pressed}</strong> / {item.seen} / {item.detail} {item.cost?'(-1 heart)':''}
      </li>)}</ol>
    </details>
  </div>}
 </section>
}
