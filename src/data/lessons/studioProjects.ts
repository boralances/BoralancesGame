import { gameLabs } from './gameLabs';
import {pathway} from './languagePath';
import {functionSolution,SITE_SOLUTIONS} from './solutions';
import {partLine} from './partSpec';
import type {Lesson,LessonChallenge,BlenderChallenge,CodingChallenge} from './types';
import type {CodingLanguage} from '@/store/useGameStore';
import {createDefaultBlenderScene,type BlenderMesh} from '@/engines/blender/types';
import {finishes} from '@/engines/blender/groups';
import {matchesParts} from './workshops';

function project(id:string,title:string,subtitle:string,challenges:LessonChallenge[]):Lesson{
 const first=challenges[0];
 return {id:'lab-'+id,title,subtitle,track:first.track,unitNumber:1,unitTitle:'Project studio',estimatedMinutes:20,challenges,
 briefing:{headline:title,whyItMatters:subtitle,stepsSummary:id.startsWith('asset-')?['Add primitives in list order. Start at the base.','Enter XYZ position and scale in the inspector.','Apply the listed materials, bevels and mirrors. Check each part.']:id.startsWith('play-')?['Right-click to place each input and action.','Drag white execution wires from events to actions.','Press Play. Lay tiles, collect every gem and reach the portal.']:id.startsWith('site-')?['Write the HTML landmarks and content.','Add responsive CSS inside a style tag.','Wire the interaction in a script tag and run the preview.']:['Declare the requested function with matching parameters.','Implement the rule. Check zero and boundary inputs.','Run the tests and compare each actual result with its target.'],concepts:challenges.map(c=>({label:c.title,explanation:c.instruction})),
 proTip:first.hint,quiz:{question:'How do you check a build?',options:['Test the requirements with different inputs','Match the filename only','Count lines'],correctIndex:0,explanation:'Check behavior and edge cases before submitting.'}}};
}
const basics={xp:150,shortcutTokens:[]};
export const topics=[
 ['Invoice totals','invoice','Multiply quantity a by price b. Apply a flat fee of 4 only if quantity is positive.','Keep the fee separate from the subtotal.',(a:number,b:number)=>a>0?a*b+4:0],
 ['Health limits','heal','Add healing b to health a. Cap the result at 20.','Test the boundary at exactly 20.',(a:number,b:number)=>Math.min(20,a+b)],
 ['Complete crates','crates','Count whole crates of size b that fit in a items. Return 0 for zero capacity.','Use integer division or repeated subtraction. In Python use // and in JS use Math.floor.',(a:number,b:number)=>b?Math.floor(a/b):0],
 ['Cyclic menus','nextSlot','Return the zero-based position after a steps in a menu with b items. Return 0 when empty.','Use the remainder operator after checking the size.',(a:number,b:number)=>b?a%b:0],
 ['Wave budget','waves','Sum the integers from 1 through a, multiplied by b.','Initialize a running sum and include the last round.',(a:number,b:number)=>a*(a+1)*b/2],
 ['Inventory filters','filterSum','Given the list [a, b, 4, 9], return the sum of all even entries, including duplicates.','Iterate an array or slice. An even number has remainder zero when divided by 2.',(a:number,b:number)=>[a,b,4,9].reduce((s,v)=>s+(v%2?0:v),0)],
 ['Digit parser','digits','Count how many times digit b occurs in the decimal representation of a. Zero has one digit. Return 0 for b above 9.','Use a string or extract the last digit with remainder 10.',(a:number,b:number)=>[...String(a)].filter(c=>+c===b).length],
 ['Equipment objects','defense','Represent armor a and shield b in a record. Return twice the armor plus shield, capped at 30.','Use a dictionary, object or struct and read its fields to compute the score.',(a:number,b:number)=>Math.min(30,2*a+b)],
 ['Shared grid','gcd','Return the greatest common divisor of a and b. For (0,0) return 0.','Repeatedly replace the pair with b and the remainder of a divided by b. Stop when b is zero.',(a:number,b:number)=>{while(b){const t=b;b=a%b;a=t}return a}],
 ['Path planning','paths','A robot takes steps of length 1 or 2. Count ways to travel distance a and multiply by b. There is one empty route.','Build up from one route each at distances 0 and 1. Each later count is the sum of the previous two.',(a:number,b:number)=>{let p=1,q=1;for(let i=0;i<a;i++)[p,q]=[q,p+q];return p*b}],
 ["Refund ledger","refund","Refund a units at price b minus a single processing fee of 4. Never return a negative amount.","Check small orders before subtracting the fee.",(a:number,b:number)=>Math.max(0,a*b-4)],
 ["Rate limiter","overflowCount","Count requests above quota b out of a arrivals.","At the quota there is no excess.",(a:number,b:number)=>Math.max(0,a-b)],
 ["Queue batching","batches","Return batches needed for a jobs at capacity b. Include partial batches. Return 0 for zero capacity.","Count how often you can remove a batch while jobs remain.",(a:number,b:number)=>b?Math.ceil(a/b):0],
 ["Ring buffer","previousSlot","Move backward a positions from index zero in a ring of size b. Return 0 for an empty ring.","Subtract the remainder from the size and wrap once more.",(a:number,b:number)=>b?(b-a%b)%b:0],
 ["Retry scheduler","backoff","For a retries, start at 1 second and double each delay up to a ceiling of b. Return total wait.","Clamp each delay before adding it.",(a:number,b:number)=>Array.from({length:a},(_,i)=>Math.min(b,2**i)).reduce((x,y)=>x+y,0)],
 ["Latency monitor","spikes","Count samples in [a, b, 4, 9] strictly above their mean.","Compare four times each sample to the sum.",(a:number,b:number)=>[a,b,4,9].filter(x=>4*x>a+b+13).length],
 ["Telemetry checksum","digitSum","Add the decimal digits of both readings a and b. Return the last digit of the sum.","Extract digits with remainder 10.",(a:number,b:number)=>[...String(a)+String(b)].reduce((n,x)=>n+Number(x),0)%10],
 ["Storage allocation","storageCost","Charge 2 per unit for the first b units of usage a and 5 for each remaining unit.","Split usage into two tiers.",(a:number,b:number)=>2*Math.min(a,b)+5*Math.max(0,a-b)],
 ["Service synchronization","syncTime","Two services run every a and b minutes. Find their first shared positive run time. Return 0 if either is disabled (zero).","Step through multiples of one interval until both divide evenly.",(a:number,b:number)=>a&&b?Array.from({length:b},(_,i)=>a*(i+1)).find(x=>x%b===0)!:0],
 ["Deployment planner","rollouts","Count ways to release a changes in groups of one or three. Multiply by b regions. An empty release has one plan per region.","Use counts 1, 1, 1 for sizes 0 through 2. Combine counts one and three steps back.",(a:number,b:number)=>(()=>{let x=1,y=1,z=1;for(let i=0;i<a;i++) [x,y,z]=[y,z,x+z];return x*b})()],
 ["Cache eviction","evictions","An empty cache holds b items. Insert a distinct items. Count evictions, with zero capacity meaning the cache is disabled.","Handle disabled storage before checking the capacity.",(a:number,b:number)=>b?Math.max(0,a-b):0],
 ["Shard balance","shardLoad","Distribute a requests evenly across b servers. Return the load of the busiest server, or 0 if no servers exist.","Split into equal shares. A remainder gives one extra request to the busiest server.",(a:number,b:number)=>b?Math.ceil(a/b):0],
 ["Battery budget","runtimeTicks","Start with a energy units. Each tick costs b units more than the previous tick, starting at b. Return the number of complete ticks. For b = 0 return 0.","Subtract only when you can pay the full next cost.",(a:number,b:number)=>b?Math.floor((Math.sqrt(1+8*a/b)-1)/2):0],
 ["Server autoscaling","scaleSteps","Starting with b servers, double capacity until it reaches at least a. Count doublings. If b is zero, return 0 when a is zero and -1 otherwise.","Check for a zero starting capacity before looping.",(a:number,b:number)=>!b?(a?-1:0):Math.max(0,Math.ceil(Math.log2(a/b)))],
 ["Animation ping-pong","frameAt","Move one frame per tick through frames 0 to b and back, repeatedly. Starting on frame 0, return the frame at tick a. A single frame stays at 0.","Use a cycle of 2*b ticks. Reflect positions beyond b.",(a:number,b:number)=>b?b-Math.abs(b-a%(2*b)):0],
 ["Packing optimizer","packCount","Pack exactly a units into boxes of size 3 or b. Count distinct combinations of box counts. If b is 0 or 3, use only size 3. Empty packing counts once.","Enumerate how many boxes of size b fit. Check whether the remaining units divide by 3.",(a:number,b:number)=>!b||b===3?Number(a%3===0):Array.from({length:Math.floor(a/b)+1},(_,k)=>Number((a-k*b)%3===0)).reduce((x,y)=>x+y,0)]
] as const;
const examples=[[0,0],[1,0],[0,3],[7,2],[9,9],[11,1],[12,3],[15,8],[16,13]];
function coding(lang:CodingLanguage){
 return topics.map(([title,name,task,hint,fn],i)=>{
  const [language,ext,signature]=({
    python:['python','py','def '+name+'(a, b):'],
    web:['javascript','js','function '+name+'(a, b) {'],
    go:['go','go','func '+name+'(a, b int) int {'],
    cpp:['cpp','cpp','int '+name+'(int a, int b) {']
  } as const)[lang];
  const id=lang+'-'+i;
  const c:CodingChallenge={...basics,id,title,track:'coding',instruction:signature+'\n'+task+' Write the function only. The test runner supplies the entry point.',
   hint,initialFile:{guide:hint,filename:name+'.'+ext,language,initialCursorLine:1,code:'',runCases:(i>=20?[...examples,[24,6],[48,3],[23,0],[18,4],[32,5]]:examples).map(([a,b])=>({label:name+'('+a+', '+b+')',expected:fn(a,b)}))},
   solution:functionSolution(lang,name,signature),
   validate:s=>s.lastShortcut==='runtime-pass'};
  return project(id,title,task,[c]);
 });
}
const textProblems=[
 ['Text scanner','digitCount','Count ASCII digits in a string.','Check whether each character falls between 0 and 9.',(s:string)=>(s.match(/[0-9]/g)??[]).length],
 ['Search index','words','Count words separated by spaces. Ignore leading, trailing and repeated spaces.','Track whether you are already inside a word. Count transitions into a word.',(s:string)=>s.trim()?s.trim().split(/ +/).length:0],
 ['Duplicate detector','uniqueCount','Return the number of different characters. Case and spaces count.','Record seen characters in a set, map or 128-entry frequency table.',(s:string)=>new Set(s).size],
 ['Run length encoder','longestRun','Find the longest consecutive run of identical characters. Return 0 for empty input.','Keep the previous character, the current run length and the best length seen.',(s:string)=>Math.max(0,...Array.from(s.matchAll(/(.)\1*/g),m=>m[0].length))],
 ['Bracket validator','balanced','Return 1 when round brackets are balanced, otherwise 0. Ignore all other characters.','Count open brackets. Reject an early closing bracket before checking the final depth.',(s:string)=>{let d=0;for(const c of s){if(c==='(')d++;if(c===')'&&--d<0)return 0}return Number(!d)}]
] as const;
export function textLabs(lang:CodingLanguage){
 const samples=['','a','  two   words ','A12z0','aabbbaa','((((x))))',')(', '((x)','abc7 abc7','00  0000'];
 return textProblems.map(([title,name,task,hint,fn],i)=>{
  const [language,ext,signature,tip]=({
   python:['python','py','def '+name+'(text):','Use for ch in text to iterate. A set stores distinct values.'],
   web:['javascript','js','function '+name+'(text) {','Use for (const ch of text) to iterate. A Set stores distinct values.'],
   cpp:['cpp','cpp','int '+name+'(char *text) {','Read text[i] until its zero terminator. Use a local int array for counters.'],
   go:['go','go','func '+name+'(text string) int {','Use for _, ch := range text to iterate. A map[rune]bool can track membership.']
  } as const)[lang];
  const id=lang+'-text-'+i;
  return project(id,title,task,[{...basics,id,title,track:'coding',hint:hint+' '+tip,instruction:signature+'\n'+task+' Inputs are ASCII. Write only the function.',
    initialFile:{guide:hint+' '+tip,filename:name+'.'+ext,language,initialCursorLine:1,code:'',runCases:samples.map(s=>({label:name+'('+JSON.stringify(s)+')',expected:fn(s)}))},
    solution:functionSolution(lang,name,signature),
    validate:s=>s.lastShortcut==='runtime-pass'}]);
 });
}
export const sites=[
 ['Creator portfolio','Create a single HTML file with a title, header, nav linking to #work, main, h1, section id="work" with three articles, and a footer. Style the work section as a responsive grid.','Use a style tag with display: grid and a media query or auto-fit.'],
 ['Ticket calculator','Build a complete page with an h1, a labeled numeric input #qty and a button #buy. On click, show quantity times 12 in #total. Clamp negative quantities to zero.','Use a script tag, read valueAsNumber, and write the number to textContent.'],
 ['Task board','Build an h1, input #task, button #add and list #tasks. Add nonempty tasks as list items. Click an item to delete it.','Create elements with document.createElement. Use textContent and attach click listeners.'],
 ['Studio storefront','Build a responsive store with header, main, footer and three product articles. Give their Add buttons IDs #tea, #mug and #bag with prices 4, 9 and 18. Show a numeric running total in #total and clear it with #reset.','1. Lay out three cards. 2. Track one cart total. 3. Register click handlers and re-render the total. 4. Test reset.'],
 ['Recipe finder','Build a responsive recipe site with header, main, footer and a labeled search field #search. Create three articles titled Apple pie, Tomato soup and Apple tart. Filter visible articles by title as you type, ignoring case.','1. Create a card per recipe. 2. Handle the input event. 3. Compare lowercased text with includes. 4. Toggle hidden or display.'],
 ['Travel booking','Build a responsive booking site with header, main, footer, a destination section and labeled fields #nights and #guests. Clicking #quote must show nights × guests × 45 in #total or Invalid for any count below 1.','1. Structure the page. 2. Read both numeric values. 3. Validate before calculating. 4. Update the quote.'],
 ['Photo gallery','Build a responsive gallery with header, main, footer, three figures, and #next and #prev buttons. Show only one figure at a time. Begin at the first and wrap around at either end. Use inline SVG artwork.','1. Create three figures. 2. Track the current index. 3. Wrap it with modulo. 4. Show only the selected figure.'],
 ['Reading room','Build a responsive FAQ with header, main, footer, and three buttons #q1, #q2, #q3 controlling panels #a1, #a2, #a3. Start closed. Opening one closes the others. Click again to collapse.','1. Mark up question buttons. 2. Hide answers. 3. Track the active question. 4. Test opening, switching and closing.']
].map(([title,task,hint],i)=>project('site-'+i,title,task,[{...basics,id:'site-'+i,track:'coding',title,hint,instruction:task+' Include an h1 and a style tag.'+(i>=3?' Include a media query, auto-fit or auto-fill.':''),
 initialFile:{guide:hint,code:'',language:'html',filename:'index.html',initialCursorLine:1,site:i},solution:SITE_SOLUTIONS[i],validate:s=>s.lastShortcut==='runtime-pass'}]));

type Part=[string,BlenderMesh['type'],number,number,number,number,number,number,number,boolean?];
const assets:[string,Part[]][]=[
 ['Orbital lander',[
 ['Engine','cylinder',0,0,.32,.74,.74,.4,5],['Fuel ring','cylinder',0,0,.64,1.22,1.22,.24,2],['Hull','cylinder',0,0,1.4,1.12,1.12,1.32,1],['Cabin','cone',0,0,2.46,1.15,1.15,.8,1],
 ['Canopy','sphere',0,.53,1.65,.6,.16,.55,3],['Fin','cube',-.68,0,.84,.24,.46,1.2,0,true],['Feet','cylinder',-.78,0,.12,.48,.48,.24,5,true],['Strut','cylinder',-.78,0,.5,.13,.13,.6,1,true],['Beacon','sphere',0,0,2.9,.18,.18,.18,4],['Jet','cone',0,0,.14,.38,.38,.28,4]]],
 ['Arcade cabinet',[
 ['Base','cube',0,0,.1,1.8,1.1,.2,5],['Body','cube',0,0,1.22,1.6,.95,2.1,0],['Bezel','cube',0,.49,1.65,1.4,.12,1,5],['Display','cube',0,.57,1.65,1.21,.08,.8,4],['Marquee','cube',0,0,2.38,1.84,1.12,.28,2],['Deck','cube',0,.7,1,1.7,.7,.14,5],['Stick','cylinder',-.47,.75,1.23,.07,.07,.32,1],['Ball','sphere',-.47,.75,1.43,.22,.22,.22,2],['Action','cylinder',.34,.72,1.1,.16,.16,.08,4],['Jump','cylinder',.56,.72,1.1,.16,.16,.08,0],['Coin slot','cube',0,.48,.55,.38,.1,.17,5]]],
 ['Survey robot',[
 ['Chest','cube',0,0,1.1,1.2,.75,.85,1],['Neck','cylinder',0,0,1.6,.42,.42,.25,5],['Helmet','cube',0,0,2,1.42,.86,.66,1],['Glass','cube',0,.44,2,1.24,.1,.46,5],['Optics','sphere',-.3,.51,2,.21,.1,.21,4,true],['Aerial','cylinder',.44,0,2.54,.055,.055,.47,1],['Signal','sphere',.44,0,2.81,.17,.17,.17,4],['Hip','cylinder',-.35,0,.49,.3,.3,.53,5,true],['Boot','cube',-.35,.08,.15,.54,.72,.3,2,true],['Arm','cube',-.8,0,1,.32,.45,.92,0,true],['Core','sphere',0,.38,1.1,.35,.17,.35,4]]]
];
assets.push(
 ['Harbor lighthouse',[
 ['Pier','cylinder',0,0,.1,2,2,.2,5],['Plinth','cylinder',0,0,.3,1.35,1.35,.2,1],['Tower','cylinder',0,0,1.2,1,1,1.6,0],['Door','cube',0,.49,.7,.36,.12,.6,5],['Knob','sphere',.1,.57,.7,.07,.07,.07,2],['Band','cylinder',0,0,1.32,1.04,1.04,.2,2],['Window','cube',0,.5,1.7,.23,.08,.3,3],['Gallery','cylinder',0,0,2.06,1.5,1.5,.12,5],['Light','cylinder',0,0,2.4,.44,.44,.51,4],['Lens','cylinder',0,0,2.4,.88,.88,.56,3],['Front posts','cylinder',-.4,.4,2.4,.08,.08,.56,1,true],['Rear posts','cylinder',-.4,-.4,2.4,.08,.08,.56,1,true],['Roof','cone',0,0,2.94,1.52,1.52,.52,5],['Finial','sphere',0,0,3.23,.16,.16,.16,2]]],
 ['Analog synthesizer',[
 ['Chassis','cube',0,0,.14,3.2,1.65,.28,5],['Cheeks','cube',-1.53,0,.27,.14,1.65,.42,2,true],['Panel','cube',0,-.5,.34,2.9,.61,.12,1],
 ...Array.from({length:8},(_,i):Part=>['Key '+(i+1),'cube',(i-3.5)*.35,.32,.33,.33,.95,.1,0]),
 ...[1,2,4,5,6].map((i):Part=>['Sharp '+i,'cube',(i-4)*.35,.1,.44,.18,.52,.12,5]),
 ['Screen','cube',0,-.5,.43,.8,.33,.06,4],['Gain','cylinder',-.8,-.5,.47,.22,.22,.14,5,true],['Tone','cylinder',-1.18,-.5,.47,.23,.23,.14,2,true]]],
 ['Deep space relay',[
 ['Foot','cylinder',0,0,.1,1.6,1.6,.2,5],['Hub','cube',0,0,.58,1,1,.76,1],['Panel','cube',0,.51,.58,.72,.08,.44,5],['Gauge','cube',0,.56,.64,.57,.04,.13,4],['Buttons','sphere',-.2,.56,.47,.11,.09,.11,2,true],['Bearing','cylinder',0,0,1.07,.8,.8,.22,2],['Stem','cylinder',0,0,1.5,.29,.29,.64,1],['Crossbar','cube',0,0,1.7,2.8,.17,.16,5],['Arrays','cube',-1,0,1.8,.91,1.3,.1,3,true],
 ...[-.5,-.25,0,.25,.5].map((y,i):Part=>['Bus '+i,'cube',-1,y,1.87,.9,.05,.04,2,true]),
 ['Radome','sphere',0,0,2.07,.85,.85,.85,0],['Antenna','cylinder',0,0,2.67,.09,.09,.42,1],['Beacon','sphere',0,0,2.93,.18,.18,.18,4]]]
);
assets.push(
 ['Midnight food truck',[
 ['Frame','cube',0,0,.43,3.3,1.28,.19,5],['Kitchen','cube',-.47,0,1.21,2.33,1.2,1.38,0],['Cab','cube',1.16,0,.9,.94,1.19,.8,2],['Windscreen','cube',1.16,0,1.5,.84,1.1,.4,3],['Roof','cube',1.16,0,1.76,1.03,1.23,.12,1],
 ...[-1.08,1.08].flatMap(x=>[-1,1].map((d):Part=>['Wheel '+x+' '+d,'sphere',x,d*.58,.34,.68,.31,.68,5])),
 ['Counter','cube',-.47,.8,.99,2.1,.49,.12,1],['Hatch','cube',-.47,.61,1.36,1.94,.055,.6,5],['Menu','cube',-1.09,.65,1.38,.51,.04,.43,4],['Awning','cube',-.47,.82,1.77,2.25,.7,.1,2],
 ...Array.from({length:5},(_,i):Part=>['Stripe '+i,'cube',-1.37+i*.45,.82,1.83,.22,.7,.04,0]),
 ['Sign','cube',-.47,0,2.14,1.51,.19,.48,5],['Logo','cube',-.47,.1,2.14,1.28,.05,.31,4],['Grill','cube',1.65,0,.86,.05,.78,.34,1]]],
 ['Sky garden pavilion',[
 ['Foundation','cylinder',0,0,.1,3.1,3.1,.2,5],['Terrace','cylinder',0,0,.26,2.83,2.83,.12,1],
 ...Array.from({length:8},(_,i):Part=>['Column '+i,'cylinder',Math.round(115*Math.cos(i*Math.PI/4))/100,Math.round(115*Math.sin(i*Math.PI/4))/100,1.22,.14,.14,1.8,2]),
 ['Pool','cylinder',0,0,.4,1.4,1.4,.16,3],['Trunk','cylinder',0,0,.82,.22,.22,.8,0],['Canopy','sphere',0,0,1.42,1.18,1.18,.92,4],['Cornice','cylinder',0,0,2.16,2.86,2.86,.13,1],['Dome','cone',0,0,2.55,3.21,3.21,.65,5],['Spire','cone',0,0,3,.35,.35,.45,2],['Star','sphere',0,0,3.25,.22,.22,.22,4],['Step','cube',0,1.48,.09,1.15,.49,.18,0]]],
 ['Twin turbine racer',[
 ['Keel','cube',0,0,.45,.8,2.65,.23,5],['Cockpit','sphere',0,.2,.82,.78,1.62,.74,3],['Nose','sphere',0,1.11,.54,.69,1.36,.42,1],['Splitter','cube',0,1.56,.41,1.35,.28,.09,2],['Wings','cube',-.86,-.28,.55,1.15,1.24,.15,1,true],['Intakes','sphere',-1.15,-.1,.75,.66,1.93,.65,5,true],['Pods','cylinder',-1.15,-.43,.97,.56,.56,.49,1,true],['Rotor','cylinder',-1.15,-.43,1.24,.46,.46,.08,5,true],['Bearing','cylinder',-1.15,-.43,1.33,.19,.19,.1,4,true],
 ...Array.from({length:5},(_,i):Part=>['Vent '+i,'cube',-.61,-.62+i*.21,.67,.31,.09,.08,5,true]),
 ['Fins','cube',-.65,-1.12,.93,.1,.54,.9,2,true],['Spoiler','cube',0,-1.12,1.41,1.74,.43,.1,5],['Light','sphere',-.39,1.43,.59,.17,.29,.15,4,true],['Thruster','sphere',-1.15,-1.02,.75,.42,.21,.42,4,true]]]
);
const starterModels: [string,Part[]][] = [
 ['Display base', [['Base','cylinder',0,0,.25,2,2,.5,1]]],
 ['Crystal pedestal', [['Base','cylinder',0,0,.25,2,2,.5,1],['Crystal','sphere',0,0,1,1,1,1,3]]],
 ['Signal tower', [['Foot','cube',0,0,.1,1,1,.2,5],['Pole','cylinder',0,0,1,.2,.2,1.6,1],['Light','sphere',0,0,2,.4,.4,.4,4]]],
];

function buildModel([title,parts]: [string,Part[]], index:string){

 const guide=parts.map(([name,type,x,y,z,w,d,h,f,mirrorX]):BlenderMesh=>{
  const [finish,color,roughness,metalness]=finishes[f];
  return {id:name,name,type,position:[x,z,y],rotation:[0,0,0],scale:[w,h,d],mirrorX,finish,color,roughness,metalness,extrusions:[],bevel:type==='cube'};
 });
 const c:BlenderChallenge={...basics,id:'asset-'+index,title,track:'blender',hint:'Use the inspector. Bevel every cube. Mirror only the marked parts. Scroll the measurements to see every piece.',
 instruction:'Build the '+title.toLowerCase()+' from '+guide.length+' parts.\n'+guide.map(partLine).join('\n'),
 initialScene:{...createDefaultBlenderScene(),guide,meshes:[],selectedMeshId:null,shading:'material'},
 validate:s=>matchesParts(s,guide)};
 return project(c.id,title,'Start with an empty scene. Add each shape, set its dimensions and choose a finish.',[c]);
}

const firstSteps = [
 ['Your first cube', 'Click + Mesh and choose Cube. Leave it just as it appears.', 'A mesh is a shape in your scene. You can also open the menu with Shift + A.'],
 ['Make it wider', 'Add a cube. Open Inspector, change Scale X to 2 and press Enter.', 'Scale changes size. X controls width. Leave the other fields alone.'],
 ['Lift the cube', 'Add a cube. Open Inspector, set Move Z to 2 and press Enter.', 'Position moves the shape. Z controls height. The cube stays the same size.'],
 ['Soften the edges', 'Add a cube. Open Inspector and turn on Bevel.', 'Bevel rounds sharp corners. You do not need to change any numbers.']
].map(([title,instruction,hint],i)=>{
 const id='asset-intro-'+i;
 const cube:BlenderMesh={id,name:'Cube',type:'cube',position:[0,i===2?2:.55,0],
   scale:[i===1?2:1,1,1],rotation:[0,0,0],color:'#94a3b8',extrusions:[],bevel:i===3};
 const c:BlenderChallenge={id,title,instruction,hint,track:'blender',xp:30,shortcutTokens:[],
   initialScene:{...createDefaultBlenderScene(),guide:[cube],meshes:[],selectedMeshId:null,selectedIds:[]},
   validate:scene=>matchesParts(scene,[cube])};
 const lesson=project(id,title,instruction,[c]);
 if(lesson.briefing){
   lesson.briefing.stepsSummary=['Open + Mesh and select Cube.',i ? instruction.slice(12) : 'Look for the cube in the center of your scene.', 'Check the green tick beside Cube.'];
   lesson.briefing.whyItMatters=hint;
   lesson.briefing.quiz={question:'Which shape do you start with?',options:['Sphere','Cube','Cone'],correctIndex:1,explanation:instruction};
 }
 return {...lesson,unitTitle:'First steps',estimatedMinutes:i?2:1};
});

export const sculptures=[
 ...firstSteps,
 ...starterModels.map((model,i)=>({...buildModel(model,'start-'+i),estimatedMinutes:4+i*3})),
 ...assets.map((model,i)=>buildModel(model,String(i)))
];

const firstGraphs = gameLabs.slice(0,3).map((lesson,i)=>{
 const base = lesson.challenges[0];
 if(base.track!=='blueprints') throw new Error('Expected a Blueprint lesson');
 const id='graph-start-'+i;
 const instruction=[
   'Add Event BeginPlay and two Step forward nodes. Connect their white pins in a chain to move two tiles.',
   'Add Event BeginPlay and connect it to Leap two tiles. Jump over the gap onto the flag.',
   'Start with Event BeginPlay. Connect Step forward, Pick up crystal and a second Step forward, in that order.'
 ][i];
 const entry=project(id,lesson.title,instruction,[{...base,id,initialNodes:[],initialEdges:[],
   instruction:instruction+' Run Test & Check.',hint:'Right-click the empty grid to add each node. Drag from a white output to the next white input.'}]);
 if(entry.briefing) entry.briefing.stepsSummary=['Right-click the grid to add Event BeginPlay.',instruction,'Run Test & Check to verify your route.'];
 return {...entry,estimatedMinutes:4+i};
});
export const games=['S.*~.*F','S~*.*~.*F','S*~.*~*.*~F','S#*~.*#F','S*#~.*#*F','S#*~#*#~*.*F','S*~~.#*F','S#*>.*~*F','S*~~#*>.*#F'].map((map,i)=>{
 const title=['Courier island','Skyline rescue','Crystal vault','Switchback ridge','Neon crossing','Orbital slalom','Canyon dash','Glacier drift','Hyperdrive finals'][i];
 return project('play-'+i,title,'Create an input graph, then play your level to the finish.',[{...basics,id:'play-'+i,track:'blueprints',title,
 instruction:'Start with an empty graph. Wire Input Right to Step forward, InputAction Jump to Leap two tiles and Input Collect to Pick up crystal. ' + (i>=3?'Wire Input Lane to Switch lane. Q swaps lanes. ':'')+(map.includes('~~')?'Wire Input Dash to Dash three tiles for double gaps. ':'')+(map.includes('>')?'Slide pads carry you one extra tile. ':'')+'Press Play, design a course and beat it using your controls.',
 hint:'Right-click to add events and actions. Use the white execution pins. Each jump covers two tiles.',
 initialNodes:[],initialEdges:[],testSpecs:[{id:'play-'+i,kind:'interactive',label:title,value:map,scratch:true}],validate:s=>s.lastAction==='course-won'&&!!s.allTestsPassed}]);
});
const inputLabs = [
 ['Greet a player','Read one name and print Hello followed by a space and the name.','Ada','Hello Ada','name = input()\nprint("Hello", name)','input() returns a string. Use a comma in print to separate the words.'],
 ['Double a number','Read an integer and print twice its value.','14','28','number = int(input())\nprint(number * 2)','Convert the text with int before multiplying.'],
 ['Checkout total','Read quantity and unit price on separate lines. Print their product.','3\n15','45','quantity = int(input())\nprice = int(input())\nprint(quantity * price)','Each input() consumes the next line.'],
 ['Split a score','Read two integers from one line and print their sum.','12 7','19','left, right = input().split()\nprint(int(left) + int(right))','Split on spaces, then convert each value.'],
 ['Guard division','Read two integers on separate lines. Print their quotient, or undefined if the second is zero.','9\n0','undefined','a = int(input())\nb = int(input())\nif b == 0:\n    print("undefined")\nelse:\n    print(a / b)','Check the denominator before dividing.'],
 ['Command calculator','Read an integer, an operator (+ or -) and another integer on separate lines. Print the result.','23\n-\n5','18','a = int(input())\nop = input()\nb = int(input())\nif op == "+":\n    print(a + b)\nelse:\n    print(a - b)','Compare the operator with "+" and select the calculation explicitly.']
].map(([title,goal,stdin,output,solution,hint],i)=>{
 const id='python-input-'+i;
 const instruction=goal+' Use input() without a prompt. The runner supplies these lines:\n'+stdin;
 const c:CodingChallenge={id,title,track:'coding',xp:90,shortcutTokens:[],instruction,hint,solution,
   initialFile:{filename:'main.py',language:'python',initialCursorLine:1,code:'',guide:hint,example:'value = input()\nprint(value)',stdin,output},
   validate:s=>s.lastShortcut==='runtime-pass'};
 const entry=project(id,title,goal,[c]);
 if(entry.briefing){
   entry.briefing.stepsSummary=[instruction,hint,'Run the program. Expected output: '+output];
   entry.briefing.proTip='The IDE also accepts your own values in its console.';
 }
 return {...entry,unitTitle:'Console input',estimatedMinutes:5};
});

function course(lang:CodingLanguage){
 return [...pathway(lang),...(lang==='python'?inputLabs:[]),...coding(lang).slice(0,5),...pathway(lang,true),...textLabs(lang),...coding(lang).slice(5),...(lang==='web'?sites:[])];
}
export const tracks={python:course('python'),go:course('go'),cpp:course('cpp'),web:course('web'),blender:sculptures,blueprints:[...firstGraphs,...games]};
export const labs=Object.values(tracks).flat();
