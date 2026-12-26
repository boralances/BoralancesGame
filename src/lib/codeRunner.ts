export type Runtime='python'|'go'|'cpp'|'typescript'|'javascript';
type Assets=Record<Runtime,string[]>;
declare global {interface Window{keycraftWorkers?:Assets}}
let loading:Promise<void>|undefined;
async function assets(lang:Runtime){
 if(!window.keycraftWorkers&&window.location?.protocol==='file:')throw Error('Missing embedded runtimes. Open the complete KeyCraft Studio HTML.');
 if(!window.keycraftWorkers)await (loading??=new Promise<void>((resolve,reject)=>{
   const s=document.createElement('script');s.src='/keycraft-runtimes.js';
   s.onload=()=>resolve();s.onerror=()=>{loading=undefined;reject(Error('Runtime assets unavailable. Rebuild Studio.'))};
   document.head.append(s);
 }));
 return window.keycraftWorkers![lang];
}
/** Python and Go execute a WebAssembly build. C++ (JSCPP), JavaScript and TypeScript are plain JavaScript. */
export const usesWasm=(lang:Runtime)=>lang==='python'||lang==='go';
/** Rejects as soon as the signal aborts, even while the underlying work is still loading. */
function abortable<T>(work:Promise<T>,signal?:AbortSignal):Promise<T>{
 if(!signal)return work;
 return new Promise<T>((resolve,reject)=>{
  const stop=()=>reject(Error('Stopped'));
  if(signal.aborted)stop();
  else signal.addEventListener('abort',stop,{once:true});
  work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
 });
}
const bodies:Record<Runtime,string>={
 python:"const input=new TextEncoder().encode(stdin.endsWith('\\n')?stdin:stdin+'\\n');let i=0;const compiled=await WebAssembly.compile(wasm);const mp=await loadMicroPython({instantiateWasm:(imports,ready)=>ready(new WebAssembly.Instance(compiled,imports)),heapsize:4194304,stdin:()=>input[i++]??null,stdout:s=>write(s+'\\n'),stderr:s=>write(s+'\\n')});mp.runPython(code);",
 go:"const go=new Go();const r=await WebAssembly.instantiate(wasm,go.importObject);go.run(r.instance);setStdin(stdin);globalThis.fs.writeSync=(fd,b)=>{write(new TextDecoder().decode(b));return b.length};const res=yaegi.eval(code);if(!res.success)throw Error(res.error);if(res.output)write(res.output);",
 cpp:"const clean=code.replace(/\\bstd::(?=cout|cin|endl|cerr|fixed|setprecision)/g,'');const result=require(0).run(clean,stdin,{stdio:{write}});if(result)throw Error('Exit status '+result);",
 javascript:"await execJS(code);",
 typescript:"const r=ts.transpileModule(code,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.None}});if(r.diagnostics.length)throw Error(ts.flattenDiagnosticMessageText(r.diagnostics[0].messageText,' '));await execJS(r.outputText);"
};
const harness=String.raw`
;globalThis.onmessage=async ({data:{code,stdin,binary}})=>{
 let text='';
 function write(v){if(text.length<64000)text+=String(v).slice(0,64000-text.length)}
 function execJS(src){
  const log=(...args)=>write(args.map(v=>typeof v==='object'?JSON.stringify(v):String(v)).join(' ')+'\n');
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  return AsyncFunction('console','stdin','"use strict";\n'+src)({log,info:log,warn:log,error:log},stdin);
 }
 try{
  const wasm=binary?await new Response(new Blob([Uint8Array.from(atob(binary),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():null;
  /*RUN*/
  postMessage({channel:'kc-exit',text});
 }catch(e){postMessage({channel:'kc-exit',error:text+String(e?.stack||e).slice(0,2000)})}
};`;
export async function execute(lang:Runtime,code:string,stdin='',signal?:AbortSignal):Promise<string>{
 if(signal?.aborted)throw Error('Stopped');
 const [script,binary]=await abortable(assets(lang),signal);
 const source=script?await abortable(new Response(new Blob([Uint8Array.from(atob(script),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text(),signal):'';
 if(signal?.aborted)throw Error('Stopped');
 // A tiny classic worker can start on file:// without a module fetch.
 const bootstrap=`onmessage=({data})=>{
   try{Function(data.program)();globalThis.onmessage({data})}
   catch(e){postMessage({channel:'kc-exit',error:'Runtime initialization: '+String(e)})}
 };postMessage({channel:'ready'});`;
 const program=source+'\n'+harness.replace('/*RUN*/',()=>bodies[lang]);
 const disk=window.location?.protocol==='file:';
 const portable='data:text/javascript;charset=utf-8,'+encodeURIComponent(bootstrap);
 let url='';
 const blobURL=()=>url ||=URL.createObjectURL(new Blob([bootstrap],{type:'text/javascript'}));
 try{
  return await new Promise<string>((resolve,reject)=>{
   let worker:Worker|undefined,started=false,closed=false;
   let startup:ReturnType<typeof setTimeout>|undefined;
   const stop=()=>finish('Stopped');
   const timer=setTimeout(()=>finish('Time limit reached (12 seconds).'),12000);
   function finish(error?:string,text=''){
     if(closed)return;
     closed=true;clearTimeout(startup);clearTimeout(timer);worker?.terminate();signal?.removeEventListener('abort',stop);
     if(error)reject(Error(error));else resolve(text);
   }
   function launch(fallback=false){
     function failed(message:string){
       clearTimeout(startup);worker?.terminate();
       if(!fallback&&!started&&!closed){launch(true);return}
       finish(lang+' '+(started?'execution':'worker startup')+' failed. '+(message||'This browser blocked local workers. Open Studio in a current Chrome or Edge window.'));
     }
     try{
       const w=new Worker(disk!==fallback?portable:blobURL());
       worker=w;
       startup=setTimeout(()=>failed('No startup response.'),2400);
       w.onmessage=({data})=>{
         if(w!==worker||closed)return;
         if(data?.channel==='ready'&&!started){
           clearTimeout(startup);started=true;w.postMessage({program,code,stdin,binary});
         }else if(data?.channel==='kc-exit')finish(data.error,data.text);
       };
       w.onerror=e=>{e.preventDefault();if(w===worker)failed(e.message)};
     }catch(e){failed(String(e))}
   }
   signal?.addEventListener('abort',stop);
   launch();
  });
 }finally{if(url)URL.revokeObjectURL(url)}
}
