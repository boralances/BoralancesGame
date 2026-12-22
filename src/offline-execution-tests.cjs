// Offline contract test. Reads only the delivered HTML. Emulates the Web Worker
// interface using isolated Node worker threads, with no network or DOM loader.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {Worker:Thread}=require('node:worker_threads');
const location=require('node:url').pathToFileURL(require('node:path').resolve('public/KeyCraft-Studio.html'));
const html=fs.readFileSync(location,'utf8');
const packed='globalThis.keycraftWorkers=';
const offset=html.indexOf(packed);
assert(offset>=0);
const assets=JSON.parse(html.slice(offset+packed.length,html.indexOf('};',offset)+1));
const start=html.lastIndexOf('let loading;',html.lastIndexOf('async function execute(lang'));
const end=html.indexOf('/***/ }),',start);
assert(start>0&&end>start);
class OfflineWorker{
 constructor(url){
  assert(url.startsWith('data:text/javascript'));
  this.thread=new Thread('('+threadMain.toString()+')()',{eval:true,workerData:url});
  this.thread.on('message',data=>this.onmessage({data}));
  this.thread.on('error',error=>this.onerror({message:error.message,preventDefault(){}}));
 }
 postMessage(data){this.thread.postMessage(data)}
 terminate(){this.thread.terminate()}
}
function threadMain(){
 const {workerData,parentPort}=require('node:worker_threads'),vm=require('node:vm');
 const ctx=vm.createContext({WorkerGlobalScope:class WorkerGlobalScope{},URL,TextDecoder,TextEncoder,Blob,Response,atob,btoa,DecompressionStream,
  setTimeout,clearTimeout,crypto:require('node:crypto').webcrypto,performance,console,
  fetch(){throw Error('Unexpected network request')},location:new URL(workerData),
  postMessage:data=>parentPort.postMessage(data)});
 vm.runInContext('globalThis.self=globalThis;globalThis.importScripts=()=>{throw Error("external script request")};'+decodeURIComponent(workerData.slice(workerData.indexOf(',')+1)),ctx);
 parentPort.on('message',data=>ctx.onmessage({data}));
}
const ctx=vm.createContext({window:{location,keycraftWorkers:assets},Worker:OfflineWorker,Blob,Response,URL,DecompressionStream,atob,setTimeout,clearTimeout});
const execute=vm.runInContext(html.slice(start,end)+'\nexecute',ctx);
module.exports={execute,html};
if(require.main===module)(async()=>{
 for(const n of [13,37]){
 const inputs={
 python:'import math\nprint(int(math.sqrt(81)) * '+n+')',
 go:'package main\nimport "fmt"\nfunc main(){fmt.Println(9*'+n+')}',
 cpp:'#include <iostream>\nint main(){std::cout << 9*'+n+';return 0;}',
 javascript:'console.log(await Promise.resolve(9*'+n+'))',
 typescript:'const n:number='+n+'; console.log(9*n)'
 };
 for(const [lang,code] of Object.entries(inputs)){
  const out=await execute(lang,code);
  assert.equal(out.trim(),String(n*9));console.log(lang,out.trim());
 }
 }
 console.log('Offline HTML execution tests passed');
})().catch(e=>{console.error(String(e).slice(0,500));process.exitCode=1});
