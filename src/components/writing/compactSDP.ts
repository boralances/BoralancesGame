// Short form only for the single, data-only WebRTC transport used here.
// Preserve every UDP host address, the ICE credentials and full DTLS fingerprint.
export function compactSDP(sdp:string){
 const field=(name:string)=>sdp.split('\r\n').find(l=>l.startsWith('a='+name+':'))?.slice(name.length+3);
 const u=field('ice-ufrag'),p=field('ice-pwd'),setup=field('setup');
 const fp=field('fingerprint')?.match(/^sha-256 ([\da-f:]+)$/i)?.[1].replaceAll(':','');
 const candidates=[...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) ([a-z0-9.:-]+) (\d+) typ host\b/gim)];
 if(!candidates.length||!u||!p||!fp||fp.length!==64||!setup||!['active','passive','actpass'].includes(setup)||
   field('mid')!=='0'||field('sctp-port')!=='5000'||!sdp.includes('UDP/DTLS/SCTP webrtc-datachannel'))return;
 const digest=btoa(String.fromCharCode(...fp.match(/../g)!.map(x=>parseInt(x,16)))).slice(0,-1);
 return ['KC2',setup,u,p,digest,field('max-message-size')||'65536',
   ...candidates.map(([,priority,host,port])=>[host,port,Number(priority).toString(36)].join(','))]
   .join('~').replaceAll('+','-').replaceAll('/','_');
}

export function expandSDP(value:string){
 if(value.length>2100||!/^[a-zA-Z0-9~_,.:-]+$/.test(value))throw Error('Invalid reply');
 const [version,setup,user,password,hash,max,...hosts]=value.split('~');
 const decode=(s:string)=>s.replaceAll('-','+').replaceAll('_','/');
 if(version!=='KC2'||!['active','passive','actpass'].includes(setup)||!user||!password||hash.length!==43||
    !/^\d+$/.test(max)||!hosts.length)throw Error('Incomplete connection details');
 const fingerprint=[...atob(decode(hash)+'=')].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(':').toUpperCase();
 const candidates=hosts.map((entry,i)=>{
   const [addr,port,priority]=entry.split(',');
   if(!/^[\da-f:.]+$/i.test(addr)&&!/^[a-z0-9.-]+\.local$/i.test(addr))throw Error('Invalid address');
   if(!/^\d{1,5}$/.test(port)||!priority)throw Error('Invalid route');
   return 'a=candidate:'+(i+1)+' 1 udp '+parseInt(priority,36)+' '+addr+' '+port+' typ host';
 });
 return ['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',...candidates,
  'a=ice-ufrag:'+decode(user),'a=ice-pwd:'+decode(password),'a=fingerprint:sha-256 '+fingerprint,
  'a=setup:'+setup,'a=mid:0','a=sctp-port:5000','a=max-message-size:'+max,''].join('\r\n');
}
