// Exercise startup recovery without depending on browser security settings.
const assert=require('node:assert/strict'),vm=require('node:vm'),ts=require('typescript');
const src=require('fs').readFileSync(__dirname+'/lib/codeRunner.ts','utf8');
const compiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
require('../public/keycraft-runtimes.js');
let attempts=0,runs=0;
class Worker {
 constructor(url){
   attempts++;
   if(url.startsWith('blob:')){queueMicrotask(()=>this.onerror({preventDefault(){},message:'Mock startup fault'}));return}
   this.ctx=vm.createContext({postMessage:data=>queueMicrotask(()=>this.onmessage({data})),TextEncoder,TextDecoder,URL,Blob,Response,DecompressionStream,atob});
   vm.runInContext(decodeURIComponent(url.slice(url.indexOf(',')+1)),this.ctx);
 }
 postMessage(data){runs++;this.ctx.onmessage({data})}
 terminate(){}
}
const api={};
vm.runInNewContext(compiled,{exports:api,Worker,URL,Blob,Response,DecompressionStream,atob,window:globalThis,setTimeout,clearTimeout});
(async()=>{
 assert.equal(await api.execute('javascript','console.log(await Promise.resolve(23*19))'),'437\n');
 assert.equal(await api.execute('typescript','const size:number=14;console.log(size*3)'),'42\n');
 assert.equal((await api.execute('cpp','#include <iostream>\nint main(){std::cout << 27+4;return 0;}')).trim(),'31');
 await assert.rejects(api.execute('javascript','throw Error("program fault")'),/program fault/);
 assert.equal(attempts,8);assert.equal(runs,4);
 console.log('Worker fallback passed. Four programs, one execution each.');
})().catch(e=>{console.error(String(e).slice(0,300));process.exitCode=1});
