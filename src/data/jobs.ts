import {seeded,design,gameplay,projectMeta} from './season';
import {calculate} from './lessons/functionLabs';
import {modeling,scenarios} from './lessons/workshops';
import type {CodingInitialFile} from '@/engines/coding/types';
import type {LessonChallenge} from './lessons/types';

const formulas=[
 ['typescript','Damage scaling','Multiply base damage a by crit multiplier b.','a*b'],
 ['typescript','Inventory capacity','Each of a bags has 16 slots. Subtract b occupied slots.','16*a-b'],
 ['javascript','Combo scoring','Award 50 per hit a plus the square of streak b.','a*50+b*b'],
 ['javascript','HUD layout','Center width b in viewport a. Return twice the left margin.','a-b'],
 ['python','Path cost','Square offsets a and b and sum them.','a*a+b*b'],
 ['python','Wave budget','Start with b monsters. Add twice the square of wave a.','b+2*a*a'],
 ['go','Server tick','For a seconds at 60 Hz, deduct b skipped ticks.','a*60-b'],
 ['go','Packet budget','Count a payloads of b bytes plus 12 header bytes each.','a*(b+12)'],
 ['cpp','Broad phase','Return the squared sum of radii a and b.','(a+b)*(a+b)'],
 ['cpp','Physics step','Return twice the distance at initial speed a, acceleration b, over 3 seconds.','6*a+9*b'],
 ['html','Action button','Set button padding to 12px and border-radius to 8px.','padding:12px;border-radius:8px'],
 ['html','Status panel','Set panel gap to 16px and padding to 24px.','gap:16px;padding:24px']
] as const;
/** A pattern for the fixed text around the answer. Format may respace it, except in Python, where spaces carry meaning. */
function loose(text:string,language:string){
 const plain=(t:string)=>t.replace(/[^\w\s]/g,'\\$&');
 if(language==='python')return plain(text);
 return (text.match(/\w+|\s+|[^\w\s]/g)??[]).map((part,i,all)=>/^\s/.test(part)?(/^\w/.test(all[i-1]??'')&&/^(\w|$)/.test(all[i+1]??'')?'\\s+':''):plain(part)+(/^\w/.test(all[i+1]??'')&&/^\w/.test(part)?'':'\\s*')).join('').replace(/\\s\*\\s\+/g,'\\s+');
}
export function makeTicket([language,title,goal,answer]:[CodingInitialFile['language'],string,string,string],i:number){
 const html=language==='html',tag=i===10?'button':'aside';
 const [prefix,end,ext]={css:[],
 typescript:['function solve(a:number,b:number):number {\n  return ',';\n}','ts'],
 javascript:['function solve(a,b) {\n  return ',';\n}','js'],
 python:['def solve(a,b):\n    return ','','py'],
 go:['func solve(a,b int) int {\n  return ','\n}','go'],
 cpp:['int solve(int a,int b) {\n  return ',';\n}','cpp'],
 html:['<style>\n'+tag+' {display:flex; ','}\n</style>\n<'+tag+'>Play</'+tag+'>','html']
 }[language];
 const wrapper=new RegExp('^'+loose(prefix,language)+'([^]*)'+loose(end,language)+'$');
 const test:NonNullable<CodingInitialFile['test']>=code=>{
 const body=wrapper.exec(code.replace(/\r/g,'').trimEnd())?.[1].trim()??'';
 if(html){
 const rules=body.split(';').map(s=>s.trim()).filter(Boolean);
 const valid=rules.every(r=>/^(gap|padding|border-radius)\s*:\s*\d+px$/.test(r));
 const css=Object.fromEntries(rules.map(r=>r.split(':').map(s=>s.trim())));
 return answer.split(';').map(r=>{const [label,v]=r.split(':');return {label,expected:parseInt(v),value:valid?parseInt(css[label]):NaN}});
 }
 return [[0,0],[1,0],[0,9],[3,5],[14,2],[100,99],[-7,3],[6,-1],[13,13]].map(([a,b])=>({label:'solve('+a+', '+b+')',expected:calculate(answer,{a,b}),value:/[\r\n]/.test(body)?NaN:calculate(body,{a,b})}));
 };
 const initialFile:CodingInitialFile={language,filename:'ticket-'+(i+1)+'.'+ext,code:prefix+'TODO'+end,initialCursorLine:2,test};
 const challenge:LessonChallenge={id:'engineering-'+i,title,track:'coding',initialFile,instruction:goal+' Replace TODO only. '+(html?'Use CSS declarations in px.':'Use integer expressions with a, b, +, −, * and parentheses.'),hint:'Keep the wrapper intact.',shortcutTokens:[],xp:100,validate:s=>test(s.code).every(r=>r.expected===r.value)};
 return {answer,challenge};
}
export const tickets=formulas.map((row,i)=>makeTicket([...row],i));
export const legacyContracts:LessonChallenge[]=[
 ...[0,1,11,18,22,28,33,37,49,45,50,58].map(i=>modeling[i].challenges[0]),
 ...[1,4,8,13,16,23,25,33,36,40,48,55].map(i=>scenarios[i].lesson.challenges[0]),
 ...[0,2,5,6,10,3,1,7,11,4,8,9].map(i=>tickets[i].challenge)
];
const languages=['typescript','javascript','python','go','cpp'] as const;
const work=['Crafting cost','Armor mitigation','Combo bonus','Packet sizing','Terrain cost','Velocity integration','Inventory space','Area damage','Wave budget','Overtime penalty'];
export function engineering(n:number){
 const rand=seeded(n+777),base=n+10,rate=2+rand(20),kind=Math.floor((n-1)/5)%10;
 const [goal,answer]=[
 ['Charge '+base+' per item a and '+rate+' per upgrade b.',base+'*a+'+rate+'*b'],
 ['Reduce incoming a by '+rate+' times armor b then add '+base+'.','a-'+rate+'*b+'+base],
 ['Award '+base+' per hit a plus the square of streak b.',base+'*a+b*b'],
 ['Batch a messages of b bytes with '+rate+' overhead per message and a '+base+' byte header.','a*(b+'+rate+')+'+base],
 ['Charge '+base+' times squared distance for offsets a and b.',base+'*(a*a+b*b)'],
 ['Advance position a at speed b over '+rate+' ticks then apply a displacement of '+base+'.','a+b*'+rate+'+'+base],
 ['Find free slots across a packs of '+base+' after reserving '+rate+' slots per pack and using b.','a*('+base+'-'+rate+')-b'],
 ['Square the sum of radii a and b, multiply by '+rate+' and add '+base+'.','(a+b)*(a+b)*'+rate+'+'+base],
 ['Start at '+base+' and add '+rate+' times the square of wave a plus b reinforcements.',base+'+'+rate+'*a*a+b'],
 ['From '+base+' subtract '+rate+' times the squared difference of a and b.',base+'-'+rate+'*(a-b)*(a-b)']
 ][kind];
 const bonus=n%25===0||n>400;
 const result=makeTicket([languages[(n-1)%5],work[kind]+' #'+n,goal+(bonus?' Multiply the final result by (a + 2).':''),bonus?'('+answer+')*(a+2)':answer],n+100);
 result.challenge.id='client-coding-'+n;
 return result;
}
export const clients=['Northlight RPG','Signal Arcade','Cobalt Works','Juniper Games','Atlas Audio','Polar Shift','Copper Sky','Mosaic Labs'];
export const tiers=['Junior','Mid','Senior','Lead','Principal'];
const promotions=[4,10,20,30,100];
export const career=(count:number)=>['Junior Intern','Indie Creator','Senior Dev','Lead Architect','Studio Director','Principal Creator'][promotions.filter(n=>count>=n).length];
/** Where the player stands between two career titles. `next` is null at the top rank. */
export function careerProgress(count:number){
 const next=promotions.find(n=>count<n)??null,from=promotions.filter(n=>count>=n).at(-1)??0;
 return {title:career(count),next:next===null?null:career(next),remaining:next===null?0:next-count,fraction:next===null?1:(count-from)/(next-from)};
}
export const disciplines=['blender','blueprints','coding'] as const;
export const board=Array.from({length:1536},(_,i)=>{
 const group=Math.floor(i/512),slot=i%512,n=slot-11,track=disciplines[group];
 const legacy=n<=0?legacyContracts[group*12+slot]:undefined;
 const meta=legacy??(track==='coding'?{title:work[Math.floor((n-1)/5)%10]+' #'+n,id:'client-coding-'+n}:projectMeta(track,n,true));
 const tier=legacy?Math.floor(slot/3):Math.floor((n-1)/100);
 const language=legacy?.track==='coding'?legacy.initialFile.language:track==='coding'?languages[(n-1)%5]:'';
 const client=clients[legacy?slot%4:seeded(i)(clients.length)];
 return {i,id:meta.id,title:meta.title,group,track,tier,language,client,number:slot+1,
 open:():LessonChallenge=>legacy??(track==='blender'?design(n,true):track==='blueprints'?gameplay(n,true).challenge:engineering(n).challenge)};
});
export const byContract=new Map(board.map(c=>[c.id,c]));
