const fs = require('fs');
const assert = require('node:assert/strict');
eval(fs.readFileSync(__dirname+'/project-tests.cjs','utf8').split('const {functionLabs}')[0]);
const {measureMotion,physicalKey,keyGrid,keyboard,keyPosition,detectFinger,fingertips}=require('./components/writing/fingers.ts');
const {courseRoute,playCourse}=require('./engines/blueprints/runner.ts');
const {games}=require('./data/lessons/studioProjects.ts');
const {POST}=require('./app/api/finger/route.ts');

const p=(x,y)=>({x:.1+.065*x,y:.25+.09*y});
const points=[p(0,0),p(9,0),p(.75,2),p(9.75,2)];
assert(!keyboard([...points].reverse().slice(0,3)));
assert(!keyboard([points[0],points[0],points[0],points[0]]));
const project=keyboard(points);
assert.equal(physicalKey('KeyI'),'i');
assert.equal(physicalKey('Slash'),'/');
assert.equal(physicalKey('Enter'),undefined);
for(const dot of keyGrid(points)){
 const actual=project(dot),target=keyPosition(dot.key);
 assert(Math.hypot(actual.x-target.x,actual.y-target.y)<.001);
}
assert(Math.abs(project(p(3.25,1)).x-3.25)<.00001);
assert.deepEqual(keyPosition('F'),{x:3.25,y:1});
assert.deepEqual(keyPosition('!'),keyPosition('1'));
assert.deepEqual(keyPosition('?'),keyPosition('/'));
const left=Array.from({length:21},()=>p(6,2));
left[0]=p(2,4);left[5]=p(3,2);left[17]=p(0,2);left[8]=p(3.25,1);
const right=left.map(({x,y})=>({x:.2+.065*9.5-x,y}));
const resting=fingertips([left,right],points);
assert.equal(resting.length,10);
for(const [i,hand] of [left,right].entries()){
 for(const index of [4,8,12,16,20]){
   const moved=hand.map(t=>({...t}));
   moved[index].z=.014;
   const measured=measureMotion(fingertips(i?[left,moved]:[moved,right],points),resting);
   assert.deepEqual(measured.filter(t=>t.motion>.105).map(t=>t.dot),[i*5+index/4-1]);
 }
}
const idle=measureMotion(fingertips([left,right],points),resting);
assert.equal(detectFinger([{at:80,tips:resting},{at:150,tips:idle}],'f',190),undefined);
const tap=left.map(t=>({...t}));
tap[8].z=.014;
const tips=measureMotion(fingertips([tap,right],points),resting);
assert.equal(tips.filter(t=>t.motion>.105).length,1);
const shifted=measureMotion(fingertips([left.map(t=>({...t,y:t.y+.02})),right],points),resting);
assert(!shifted.some(t=>t.motion>.105));
const frames=[80,150].map(at=>({at,tips}));
assert.equal(detectFinger(frames,'f',190),'left-index');
assert.equal(detectFinger(frames,'f',800),undefined);
assert.equal(detectFinger(frames,'a',190),undefined);
assert.equal(detectFinger(frames.slice(1),'f',190),undefined);
const wrong={motion:tips[1].motion,...keyPosition('f'),finger:'right-middle'};
assert.equal(detectFinger(frames.map(f=>({...f,tips:[wrong]})),'f',190),'right-middle');
assert.equal(detectFinger(frames.map(f=>({...f,tips:[wrong,...tips]})),'f',190),undefined);
assert.equal(detectFinger([frames[0],{at:150,tips:[wrong]}],'f',190),undefined);
console.log('Calibration, physical keys, incorrect fingers and uncertain readings passed');
const controls={ArrowRight:'runner_step',Space:'runner_jump',KeyE:'runner_take'};
for(const game of games){
 const map=game.challenges[0].testSpecs[0].value;
 const lanes=[...map].map(t=>t==='#'?1:0);
 const bindings={...controls,...(map.includes('#')?{KeyQ:'runner_lane'}:{}),...(map.includes('~~')?{KeyD:'runner_dash'}:{})};
 const route=courseRoute(map,lanes,bindings);
 assert(route?.length,game.id);
 const log=route.map(key=>({type:'exec',message:bindings[key]}));
 assert(playCourse(map,log,lanes).won);
 assert.equal(courseRoute(map,lanes,bindings,log.slice(0,1)).length,route.length-1);
}
assert.equal(courseRoute('S~~F',[],controls),null);
assert.equal(courseRoute('S.*F',[],controls).length,3);
console.log('All '+games.length+' playable course routes and impossible layouts passed');
(async()=>{
 const token='abcdef01'.repeat(4);
 const exchange=(op,sdp)=>POST(new Request('https://local/api/finger',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,op,sdp})}));
 const offer='v=0\r\nm=application offer';
 const answer='v=0\r\nm=application answer';
 assert.equal((await exchange('offer','bad')).status,400);
 assert((await exchange('offer',offer)).ok);
 assert.equal((await (await exchange('read')).json()).sdp,offer);
 assert((await exchange('answer',answer)).ok);
 assert.equal((await (await exchange('poll')).json()).sdp,answer);
 assert.equal((await exchange('read')).status,410);
 console.log('One-time phone pairing passed');
})().catch(err=>{console.error(err);process.exitCode=1});
