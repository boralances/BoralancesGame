import React,{useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {QRCodeSVG} from 'qrcode.react';
import {staticPair} from '../components/writing/staticPair';
import {HandCamera} from '../components/writing/HandCamera';
import {KEYBOARD_LAYOUT_IDS} from '../lib/keyboardLayouts';
import {MountingGuide} from '../components/writing/MountingGuide';

function Phone(){
 const [reply,share]=useState('');
 const [message,status]=useState('Preparing your reply…');
 const [camera,start]=useState(false);
 const [copied,copy]=useState(false);
 const [info,setInfo]=useState({});
 const link=useRef(null);
 useEffect(()=>{
   const offer=location.hash.slice(1);
   if(!location.protocol.startsWith('https')||!window.isSecureContext||!window.RTCPeerConnection){
     status('Open this page over HTTPS in Safari or Chrome.');return;
   }
   if(!offer.startsWith('KC1.')&&!offer.startsWith('KC2~')){status('Open a typing lesson on your computer. Choose Pair phone and scan its QR code to open this page.');return}
   const peer=staticPair(offer,share,msg=>{status(msg);if(msg!=='Connected')start(false)},{onInfo:setInfo});
   link.current=peer;
   const close=()=>{peer.close();start(false);status('Disconnected. Scan a fresh code to reconnect.')};
   window.addEventListener('pagehide',close);
   return ()=>{window.removeEventListener('pagehide',close);peer.close()};
 },[]);
 return <main>
  <header><small>KEYCRAFT / TYPING</small><h1>Keyboard camera</h1></header>
  <p role="status">{reply?'Show this code to your computer’s webcam after clicking Scan phone reply.':message}</p>
  {reply&&<>
    <QRCodeSVG level="M" value={reply} size={450} marginSize={4}/>
    <details><summary>No computer camera? Copy the reply</summary>
      <p>Transfer this one-time reply to your own computer using a shared clipboard or private message. Paste it in the exercise and click Connect.</p>
      <textarea readOnly aria-label="Pairing reply" value={reply} onFocus={e=>e.target.select()}/>
      <button onClick={async()=>{try{await navigator.clipboard.writeText(reply);copy(true)}catch{document.querySelector('textarea').select()}}}>{copied?'Copied':'Copy reply'}</button>
    </details>
  </>}
  {message==='Connected'&&<>
    <p>Keep this page open. Video stays on your phone. Only finger positions go to the paired device.</p>
    {info.latencyMs!==undefined&&<p>Connection delay: {Math.round(info.latencyMs)} ms</p>}
    {!camera&&<MountingGuide/>}
    <button onClick={()=>start(!camera)}>{camera?'Stop camera':'Open camera'}</button>
    {camera&&<HandCamera layout={info.layout} send={tips=>link.current?.send(tips)}/>}
    <button className="secondary" onClick={()=>{start(false);link.current?.close();status('Disconnected. Scan a new QR to reconnect.')}}>Disconnect</button>
  </>}
 </main>;
}
window.addEventListener('hashchange',()=>location.reload());
function LocalCamera(){
 return <main><h1>Keyboard camera</h1>
   <p>After calibration, click back in the typing exercise. Hide setup to keep tracking while you type.</p>
   <HandCamera layout={KEYBOARD_LAYOUT_IDS.find(id=>location.hash==='#local='+id)} send={tips=>window.parent.postMessage({type:'camera-tips',tips},location.origin)}/>
 </main>;
}
createRoot(document.getElementById('app')).render(location.hash.startsWith('#local')&&window.parent!==window?<LocalCamera/>:<Phone/>);
