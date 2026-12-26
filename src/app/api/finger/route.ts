// Same-origin, single-process WebRTC rendezvous. No video, landmarks or keystrokes.
type Room={expires:number;offer:string;answer?:string};
const rooms=new Map<string,Room>();
export async function POST(req:Request){
 const json=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(req.headers.get('content-type')!=='application/json'||Number(req.headers.get('content-length'))>20000)return json({},400);
 const text=await req.text();
 if(text.length>20000)return json({},413);
 let data;
 try{data=JSON.parse(text)}catch{return json({},400)}
 const {token,op,sdp}=data??{};
 if(typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))return json({},400);
 const now=Date.now();
 for(const [k,v] of rooms)if(v.expires<now)rooms.delete(k);
 const room=rooms.get(token);
 if(op==='offer'||op==='answer'){
  if(typeof sdp!=='string'||!sdp.startsWith('v=0')||!sdp.includes('m=application'))return json({},400);
  if(op==='offer'){
   if(room||rooms.size>=100)return json({},409);
   rooms.set(token,{expires:now+120000,offer:sdp});
  }else{
   if(!room||room.answer)return json({},410);
   room.answer=sdp;
  }
  return json({ok:true});
 }
 if(!room)return json({},410);
 if(op==='read')return json({sdp:room.offer});
 if(op==='poll'){
  if(room.answer)rooms.delete(token);
  return json({sdp:room.answer});
 }
 return json({},400);
}
