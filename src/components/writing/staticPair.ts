import {compactSDP,expandSDP} from './compactSDP';
import type {Tip} from './fingers';

// The URL fragment stays in the browser. It contains the offer, never camera frames.
export async function packSDP(sdp:string){
 const short=compactSDP(sdp);
 if(short&&short.length<1800)return short;
 const stream=new Blob([sdp]).stream().pipeThrough(new CompressionStream('gzip'));
 const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 if(bytes.length>1600)throw Error('Too many network interfaces. Disconnect unused VPNs and retry.');
 return 'KC1.'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export async function unpackSDP(code:string){
 if(code.startsWith("KC2~"))return expandSDP(code);
 if(!/^KC1\.[\w-]{10,2200}$/.test(code))throw Error('Invalid pairing code');
 const bytes=Uint8Array.from(atob(code.slice(4).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 const sdp=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 if(sdp.length>20000||!sdp.startsWith('v=0')||!sdp.includes('m=application')||/\nm=(audio|video)/.test(sdp))throw Error('Expected a data channel');
 return sdp;
}

export function staticPair(offer:string|null,share:(code:string)=>void,status:(s:string)=>void,receive?:(tips:Tip[])=>void){
 const peer=new RTCPeerConnection({iceServers:[]});
 let channel:RTCDataChannel|undefined,closed=false;
 const timer=setTimeout(()=>fail('Pairing expired. Start again on the same Wi-Fi.'),180000);
 function close(){
   closed=true;
   clearTimeout(timer);
   channel?.close();
   peer.close();
 }
 function fail(message:string){
   if(closed)return;
   close();share('');status(message);
 }
 function attach(ch:RTCDataChannel){
   channel=ch;
   ch.onopen=()=>{clearTimeout(timer);share('');status('Connected')};
   ch.onclose=()=>fail('Disconnected. Pair again.');
   ch.onmessage=({data})=>{
     if(!receive||typeof data!=='string'||data.length>3000)return;
     try{
       const tips=JSON.parse(data);
       if(Array.isArray(tips)&&tips.length<=10&&tips.every(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&/^(thumb|(left|right)-(index|middle|ring|pinky))$/.test(t.finger)))receive(tips);
     }catch{}
   };
 }
 peer.onconnectionstatechange=()=>{
   if(peer.connectionState==='failed')fail('Connection failed. Use the same Wi-Fi without client isolation.');
 };
 async function start(){
   if(offer){
     peer.ondatachannel=e=>attach(e.channel);
     await peer.setRemoteDescription({type:'offer',sdp:await unpackSDP(offer)});
   }else attach(peer.createDataChannel('tips',{ordered:false,maxRetransmits:0}));
   await peer.setLocalDescription(offer?await peer.createAnswer():await peer.createOffer());
   if(peer.iceGatheringState!=='complete')await new Promise<void>(resolve=>{
     peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')resolve()};
     setTimeout(resolve,5000);
   });
   if(!peer.localDescription?.sdp.includes('a=candidate:'))throw Error('No network route');
   const code=await packSDP(peer.localDescription.sdp);
   if(!closed)share(code);
 }
 start().catch(()=>fail('Could not prepare pairing. Check WebRTC and scan a fresh code.'));
 return {close,
   async accept(code:string){
     if(closed||peer.signalingState!=='have-local-offer')throw Error('Expired');
     await peer.setRemoteDescription({type:'answer',sdp:await unpackSDP(code.trim())});
   },
   send(tips:Tip[]){if(channel?.readyState==='open'&&channel.bufferedAmount<3000)channel.send(JSON.stringify(tips))}
 };
}
