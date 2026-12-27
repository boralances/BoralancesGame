'use client';
import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {getFingerForChar} from '@/data/writingCurriculum';
import type {KeyboardLayoutId} from '@/lib/keyboardLayouts';
import {physicalKey,assessPress,hoverReading,fingerName,printedKey,type Frame,type Hover,type Tip} from './fingers';
import type {LinkInfo} from './tipChannel';
import {Badge} from '@/components/ui/Badge';
import {Button} from '@/components/ui/Button';
import {StatusCard} from '@/components/ui/Status';
import {useLabels} from '@/lib/i18n';
import {HandCamera} from './HandCamera';
import {StaticPairPanel} from './StaticPairPanel';
import {connectPhone} from './pair';

export type FingerCheck=(key:string,code:string,target:string,review?:boolean)=>"pass"|"retry"|"wrong"|"penalty";

/** Shown on localhost, where a phone cannot reach the page. */
export function PhoneNeedsSite(){
 return <StatusCard tone="info">
   <strong className="text-ink">A phone cannot open this address</strong>
   <p>This page runs only on this computer. To pair a phone, use one of these:</p>
   <ol className="mt-1 list-decimal space-y-1 pl-5">
     <li>Open the published site (https://) on this computer, then choose Pair phone again.</li>
     <li>Put Duo.html and DuoW.html on any HTTPS host and open Duo.html there.</li>
     <li>Skip the phone and use a webcam that looks down at the keys.</li>
   </ol>
 </StatusCard>;
}

export function LatencyBadge({ms}:{ms:number}){
 const quality=ms<40?'Fast':ms<100?'Fine':'Slow';
 return <Badge data-testid="latency" icon={<i aria-hidden className={`size-2 rounded-full ${ms<40?'bg-ok':ms<100?'bg-warn':'bg-bad'}`}/>}>{Math.round(ms)} ms · {quality}</Badge>;
}

export function FingerCoach({check,zen,page,layout:printed}:{layout:KeyboardLayoutId;page:string;check:React.MutableRefObject<FingerCheck|null>;zen:boolean}){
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
 const [info,setInfo]=useState<LinkInfo>({});
 const [hover,setHover]=useState<Hover>();
 const {t}=useLabels();
 const [needsSite,explainSite]=useState(false);
 const frames=useRef<Frame[]>([]);
 const receive=(tips:Tip[])=>{
   if(tips.length)setReady(true);
   frames.current=[...frames.current.slice(-5),{at:performance.now(),tips}];
   const strongest=tips.slice().sort((a,b)=>(b.motion??0)-(a.motion??0))[0];
   setMoving((strongest?.motion??0)>=.105?strongest.finger==='thumb'?strongest.side+' thumb':strongest.finger.replace('-',' '):'');
   setHover(last=>hoverReading(tips,last));
   lastTracked.current=performance.now();countHands(tips.length);track(tips.length>0);
 };
 useEffect(()=>{
   if(mode==='off'||!ready)return;
   check.current=(key,code,target,review)=>{
     const physical=physicalKey(code);
     const mapping=getFingerForChar(physical??key);
     const label=(value:string)=>value===' '?'Space':value==='\n'?'Enter':value;
     const reading=assessPress(frames.current,physical??key,performance.now());
     const layout=!!physical && (physical===' '||mapping.keyCode!=='Space');
     const retry=layout&&!reading.confirmed&&key===target;
     const finger=layout?reading.finger:undefined;
     const verified=!!finger&&reading.confirmed;
     const mismatch=verified&&finger!==mapping.finger;
     const cost=mismatch&&!zen&&!practice&&!review;
     const message=key!==target?'You pressed '+label(key)+' instead of '+label(target)+'. Reach for '+label(target)+' with your '+getFingerForChar(target,printed).label.toLowerCase()+'.':
       mismatch?'Wrong finger. Retry with your '+mapping.label.toLowerCase()+'.':
       verified?'Right key and finger.': (!layout?'Key only. Outside the tracked area.':'Unverified. '+reading.reason+' Retry the same key.');
     const entry:Entry={pressed:label(key),target:label(target),
       seen:finger?(verified?'':'Possibly ')+finger.replace('-',' '):'Not sure',
       expected:mapping.label,detail:message,kind:key!==target||mismatch?'error':verified?'correct':'unknown',cost};
     store(items=>[entry,...items.slice(0,11)]);
     return cost?'penalty':mismatch?'wrong':retry?'retry':'pass';
   };
   return ()=>{check.current=null};
 },[check,mode,ready,practice,zen,printed]);
 useEffect(()=>{
   frames.current=[];setInfo({});setHover(undefined);show('');store([]);track(false);fold(false);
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
   },{receive,layout:printed,onInfo:setInfo});
   return link.close;
 },[mode,printed]);
 function begin(next:'phone'|'local'){
   if(location.protocol==='file:'||!window.isSecureContext)return status('Open the hosted site over HTTPS to use camera coaching.');
   if(next==='phone'&&(!window.RTCPeerConnection||location.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname)))
     return explainSite(true);
   if(standalone&&(!window.CompressionStream||!window.DecompressionStream))return status('Use a browser with gzip support.');
   status('');explainSite(false);setMode(next);
 }
 const keyboardOnly=()=>{check.current=null;setReady(false);setMode('off');status('');explainSite(false);showOptions(false)};
 if(mode==='off'&&!options)return <section className="finger-panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line-subtle pt-4 text-sm text-ink-2">
   <span><strong className="text-ink">{t('Keyboard only')}</strong> &middot; {t('Start typing. No camera needed.')}</span>
   <Button size="sm" className="max-sm:min-h-10" onClick={e=>{e.currentTarget.blur();showOptions(true)}}>{t('Camera options')}</Button>
 </section>;
 return <section className="finger-panel ui-card space-y-3 p-4 text-sm text-ink-2">
  <div className="flex flex-wrap items-center gap-2">
   <strong className="mr-2 text-base text-ink">Finger coach · Beta</strong>
   {mode==='off'?<>
     <Button size="sm" className="max-sm:min-h-10" onClick={keyboardOnly}>{t('Keyboard only')}</Button>
     <Button size="sm" className="max-sm:min-h-10" onClick={e=>{e.currentTarget.blur();begin('phone')}}>{t('Pair phone')}</Button>
     <Button size="sm" className="max-sm:min-h-10" onClick={e=>{e.currentTarget.blur();begin('local')}}>{t('Use this camera')}</Button>
   </>:<>
     <span>{tracked?count+' '+t('fingertips in view'):t('Waiting for hands')}</span>
     {mode==='phone'&&info.latencyMs!==undefined&&<LatencyBadge ms={info.latencyMs}/>}
     <Button size="sm" className="max-sm:min-h-10" onClick={e=>{e.currentTarget.blur();fold(!compact)}}>{t(compact?'Show setup':'Hide setup')}</Button>
     <Button size="sm" className="max-sm:min-h-10" onClick={e=>{e.currentTarget.blur();keyboardOnly()}}>{t('Disconnect')}</Button>
   </>}
  </div>
  {!ready&&<p>Keep typing normally during setup. Finger checks start when tracking begins.</p>}
  {!compact&&<p className="max-w-[80ch]">Use a physical keyboard. Pair a phone over Wi-Fi or use a camera on this device. A clear wrong-finger estimate costs one heart. Unclear readings require a retry without losing a heart. Video stays on the camera device.</p>}
  {!zen&&!compact&&<label className="inline-flex items-center gap-2 text-ink"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={practice} onChange={e=>{e.target.blur();setPractice(e.target.checked)}}/>Practice without finger penalties</label>}
  <div hidden={compact} className="space-y-3">
    {standalone&&mode==='phone'&&<StaticPairPanel receive={receive} layout={printed} onInfo={setInfo}/>}
    {needsSite&&<PhoneNeedsSite/>}
    {message&&<p role="status" className="text-ink">{message}</p>}
    {url&&<QRCodeSVG value={url} size={184} marginSize={4}/>}
    {mode==='local'&&(standalone?<iframe ref={embedded} src={'./DuoW.html#local='+printed} title="Local keyboard camera" allow="camera" className="w-full h-[480px] rounded-control border-0"/>:<HandCamera send={receive} layout={printed} t={t}/>)}
  </div>
  {mode!=='off'&&<div className="ui-inset flex flex-wrap items-center gap-3 p-3">
    <strong className="text-ink">{t('Live motion')}</strong>
    {['left','right'].map(side=><div key={side} className="flex items-center gap-1">
      {side==='left'?'L':'R'}
      {(side==='left'?['pinky','ring','middle','index','thumb']:['thumb','index','middle','ring','pinky']).map(name=>{
        const on=tracked&&moving===side+' '+name;
        return <span key={name} title={side+' '+name} className={`ui-kbd ${on?'border-warn bg-warn text-canvas':''}`}>{name[0].toUpperCase()}</span>
      })}
    </div>)}
    <span>{tracked?moving||t('Resting'):t('Waiting for hands')}</span>
    {tracked&&hover&&<span className="font-semibold text-warn">{t('Hovering')}: {printedKey(hover.key,printed)} · {fingerName(hover.tip)}</span>}
   </div>}
  {mode!=='off'&&latest&&<div className="space-y-3 border-t border-line-subtle pt-3">
    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[['Target',latest.target],['Pressed',latest.pressed],['Detected finger',latest.seen],['For pressed key',latest.expected]].map(([name,value])=>
        <div key={name}><dt className="text-xs text-ink-3">{name}</dt><dd className="font-semibold text-base text-ink">{value}</dd></div>)}
    </dl>
    <div className="finger-trail" aria-label="Recent key presses">
      {history.slice().reverse().map((item,i)=><kbd key={i} data-result={item.kind} title={item.detail}>{item.pressed}</kbd>)}
    </div>
    <p role="status" className={latest.kind==='error'?'text-warn':latest.kind==='correct'?'text-ok':'text-ink-2'}>{latest.detail} {latest.cost?'One heart used.':latest.kind==='unknown'?'No finger penalty.':''}</p>
    <details>
      <summary className="w-max font-semibold text-ink">Review recent presses ({history.length})</summary>
      <ol className="divide-y divide-line-subtle">{history.map((item,i)=><li className="py-2" key={i}>
        <strong>{item.pressed}</strong> / {item.seen} / {item.detail} {item.cost?'(-1 heart)':''}
      </li>)}</ol>
    </details>
  </div>}
 </section>
}
