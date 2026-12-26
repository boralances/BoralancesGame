import type {Tip} from './fingers';

export function connectPhone(token:string,phone:boolean,ready:()=>void,status:(msg:string)=>void,receive?:(tips:Tip[])=>void){
 const peer=new RTCPeerConnection({iceServers:[]});
 const controller=new AbortController();
 const signal=controller.signal;
 let channel:RTCDataChannel|undefined;
 const exchange=async(op:string,sdp?:string)=>{
  const reply=await fetch('/api/finger',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,op,sdp}),signal});
  if(!reply.ok)throw Error('Pairing expired');
  return (await reply.json()).sdp as string|undefined;
 };
 const close=()=>{controller.abort();peer.close();clearTimeout(timer)};
 const timer=setTimeout(()=>{status('Pairing timed out. Try again on the same Wi-Fi.');close()},125000);
 function attach(ch:RTCDataChannel){
   channel=ch;
   ch.onopen=()=>{clearTimeout(timer);status('Phone connected')};
   ch.onclose=()=>{if(!signal.aborted)status('Disconnected. Pair again.')};
   ch.onmessage=({data})=>{
     if(!receive||typeof data!=='string'||data.length>3000)return;
     try{
       const tips=JSON.parse(data);
       if(Array.isArray(tips)&&tips.length<=10&&tips.every(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&/^(thumb|(left|right)-(index|middle|ring|pinky))$/.test(t.finger)))receive(tips);
     }catch{}
   };
 }
 async function handshake(){
   if(phone){
     peer.ondatachannel=e=>attach(e.channel);
     await peer.setRemoteDescription({type:'offer',sdp:await exchange('read')});
   }else attach(peer.createDataChannel('tips',{ordered:false,maxRetransmits:0}));
   await peer.setLocalDescription(phone?await peer.createAnswer():await peer.createOffer());
   if(peer.iceGatheringState!=='complete')await new Promise<void>(resolve=>{
     peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')resolve()};
     setTimeout(resolve,4000);
   });
   await exchange(phone?'answer':'offer',peer.localDescription!.sdp);
   if(phone)return;
   ready();
   while(!signal.aborted){
     await new Promise(r=>setTimeout(r,1200));
     const sdp=await exchange('poll');
     if(sdp){await peer.setRemoteDescription({type:'answer',sdp});return}
   }
 }
 handshake().catch(()=>{if(!signal.aborted){status('Could not pair. Scan a fresh code on the same Wi-Fi.');close()}});
 return {close,send:(tips:Tip[])=>{if(channel?.readyState==='open'&&channel.bufferedAmount<3000)channel.send(JSON.stringify(tips))}};
}
