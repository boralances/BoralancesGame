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
type Unpacked=[source:string,wasm:ArrayBuffer|null];
const unpacked=new Map<Runtime,Promise<Unpacked>>();
const gunzip=(base64:string)=>new Response(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip')));
/**
 * Decodes a runtime once per page. A stopped run leaves the unpacking going, so the next run can use it.
 * The WASM bytes are only ever cloned to a worker: transferring them would empty the cached copy.
 */
function runtime(lang:Runtime):Promise<Unpacked>{
 let entry=unpacked.get(lang);
 if(!entry){
  entry=(async()=>{
   const [script,binary]=await assets(lang);
   return Promise.all([script?gunzip(script).text():'',binary?gunzip(binary).arrayBuffer():null]);
  })();
  unpacked.set(lang,entry);
  entry.catch(()=>unpacked.delete(lang));
 }
 return entry;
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
/** Python, Go and C++ report their own positions. Frames from inside the engine would only be noise. */
const plain="catch(e){throw typeof e==='string'?e:String(e)}";
// Output is handed over line by line, so flush() pushes out a last line that has no line break.
// The built-in input() waits for a terminal's Enter key and would never return here.
const pythonInput=`import builtins
def _kc_input(prompt='', *, echo=False):
    import sys
    print(prompt, end='')
    line = sys.stdin.readline()
    if not line:
        raise EOFError('no more input')
    if echo:
        print(line, end='')
    return line[:-1] if line[-1] == '\\n' else line
builtins.input = _kc_input
del _kc_input, builtins`;
/** Worker source that starts Python: gives the body `mp`, `flush` and `report`. */
export const PYTHON_START="const input=new TextEncoder().encode(!stdin||stdin.endsWith('\\n')?stdin:stdin+'\\n');let i=0;const compiled=await WebAssembly.compile(wasm);const mp=await loadMicroPython({instantiateWasm:(imports,ready)=>ready(new WebAssembly.Instance(compiled,imports)),heapsize:4194304,stdin:()=>input[i++]??null,stdout:s=>{if(!s.endsWith('\\0'))write(s+'\\n');else if(s.length>1)write(s.slice(0,-1))},stderr:s=>write(s+'\\n')});mp.runPython("+JSON.stringify(pythonInput)+".replace('echo=False',terminal?'echo=True':'echo=False'));const flush=()=>{try{mp.runPython('import builtins;builtins.print(chr(0))')}catch{}};const report=e=>String(e).replace(/ {2}File \"<stdin>\", line \\d+, in _kc_input\\n/,'');";
/** Worker source of `build(source)`: JavaScript from TypeScript, with the function that finds a place in the original. */
export const TYPESCRIPT_BUILD="const build=source=>{const r=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.None,sourceMap:true}});const at=n=>{const p=ts.getLineAndCharacterOfPosition(ts.createSourceFile('a.ts',source,99),n);return [p.line+1,p.character+1]};const bad=r.diagnostics[0];if(bad){const from=at(bad.start),to=at(bad.start+bad.length);throw 'SyntaxError: '+ts.flattenDiagnosticMessageText(bad.messageText,' ')+'\\n    at program:'+from.join(':')+(to[0]===from[0]&&to[1]>from[1]?'-'+to[1]:'')}const map=[...ts.decodeMappings(JSON.parse(r.sourceMapText).mappings)].filter(m=>m.sourceLine!==undefined);return [r.outputText.replace(/\\/\\/# sourceMappingURL=.*\\s*$/,''),(line,column)=>{const m=map.findLast(m=>m.generatedLine===line-1&&m.generatedCharacter<column);return m&&[m.sourceLine+1,m.sourceCharacter+1]}]};";
const bodies:Record<Runtime,string>={
 python:PYTHON_START+"try{mp.runPython(code);flush()}catch(e){flush();throw report(e)}",
 go:"const go=new Go();const r=await WebAssembly.instantiate(wasm,go.importObject);go.run(r.instance);setStdin(stdin);globalThis.fs.writeSync=(fd,b)=>{write(new TextDecoder().decode(b));return b.length};try{const res=yaegi.eval(code);if(!res.success)throw 'Error: '+res.error;if(res.output)write(res.output)}"+plain,
 // Blanking comments and std:: instead of deleting them keeps the engine's line and column numbers true.
 cpp:"const blank=s=>s.replace(/[^\\n]/g,' ');const clean=code.replace(/\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|\\/\\/[^\\n]*|\\/\\*[^]*?\\*\\//g,s=>s.startsWith('/*')?blank(s):s).replace(/\\bstd::(?=cout|cin|endl|cerr|fixed|setprecision)/g,blank);let result;try{result=require(0).run(clean,stdin,{stdio:{write}})}"+plain+"if(result)throw 'Error: Exit status '+result;",
 javascript:"await execJS(code);",
 // Lesson files say export, which becomes a write to this object.
 typescript:"globalThis.exports={};"+TYPESCRIPT_BUILD+"await execJS(...build(code));"
};
const harness=String.raw`
;globalThis.onmessage=async ({data:{code,stdin,wasm,mark,terminal,extra}})=>{
 let text='',room=64000,marked=false;
 // A line holding the lab's private mark gets a time stamp and always fits, however much was printed before it.
 function write(v){
  v=String(v);
  if(mark&&v.includes(mark)){marked=true;v=v.replaceAll(mark,mark+performance.now().toFixed(2)+'|')}
  if(marked)text+=v.slice(0,64000);
  else{text+=v.slice(0,room);room=Math.max(0,room-v.length)}
  if(v.endsWith('\n'))marked=false;
 }
 const note=data=>postMessage({channel:'kc-note',data});
 const head='(async function(console,stdin){"use strict";\n';
 function compiles(src){try{Function(src);return true}catch{return false}}
 // The Function constructor reports a syntax error without a position. Compiling the same text as a
 // timer script makes the browser report line and column. The leading throw stops it from running.
 function locate(src){
  for(let i=src.indexOf('}'),n=0;i>=0&&n<300;i=src.indexOf('}',i+1),n++){
   // Only a brace that nothing opened can close the wrapper itself.
   if(compiles(head+src.slice(0,i+1)+')')){
    const before=src.slice(0,i).split('\n');
    return Promise.resolve({message:"SyntaxError: Unexpected token '}'",line:before.length,column:before.at(-1).length+1});
   }
  }
  return new Promise(resolve=>{
   const done=found=>{globalThis.onerror=null;resolve(found)};
   globalThis.onerror=(message,_file,line,column)=>{
    message=String(message).replace(/^Uncaught /,'');
    done(line>1&&/^SyntaxError/.test(message)?{message,line:line-1,column}:null);
    return true;
   };
   try{setTimeout('throw null;'+head+src+'\n})')}catch{done(null)}
   setTimeout(()=>done(null),500);
  });
 }
 const samePlace=(line,column)=>[line,column];
 const pointer=place=>(line,column)=>{const at=place(line,column);return at?'program:'+at.join(':'):'program'};
 async function compileJS(src,place=samePlace){
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const point=pointer(place);
  try{return AsyncFunction('console','stdin','"use strict";\n'+src)}
  catch(e){
   const found=await locate(src);
   if(!found)throw String(e);
   const lines=src.trimEnd().split('\n');
   if(found.line<=lines.length)throw found.message+'\n    at '+point(found.line,found.column);
   throw 'SyntaxError: Unexpected end of input\n    at '+point(lines.length,lines.at(-1).length+1);
  }
 }
 async function execJS(src,place=samePlace){
  const log=(...args)=>write(args.map(v=>typeof v==='object'?JSON.stringify(v):String(v)).join(' ')+'\n');
  const point=pointer(place);
  const run=await compileJS(src,place);
  try{await run({log,info:log,warn:log,error:log},stdin)}
  catch(e){
   if(!(e instanceof Error))throw e;
   // Keep the frames of the learner's own code, counted from the first line of that code.
   const frames=String(e.stack).split('\n').flatMap(row=>{
    const v8=/^\s*at (?:([^()]*) \()?eval at compileJS \(.*<anonymous>:(\d+):(\d+)\)?$/.exec(row);
    const gecko=/^(.*?)@.*> AsyncFunction:(\d+):(\d+)$/.exec(row);
    const [,name,line,column]=v8??gecko??[];
    if(!line)return [];
    const label=!name||name==='eval'||name==='anonymous'?'':name.replace(/^eval at /,'')+' ';
    return ['    at '+label+'('+point(line-3,+column)+')'];
   });
   throw [String(e),...frames].join('\n');
  }
 }
 try{
  /*RUN*/
  postMessage({channel:'kc-exit',text});
 }catch(e){
  // The first lines name the innermost frame and the last line can hold the reason, so cut the middle.
  let detail=String(e);
  if(detail.length>2000)detail=detail.slice(0,1000)+'\n…\n'+detail.slice(-900);
  postMessage({channel:'kc-exit',error:text+(text&&!text.endsWith('\n')?'\n':'')+detail,text});
 }
};`;
/** A failed run keeps what the program printed before it stopped. */
export type RunError=Error&{stdout?:string};
/** `mark` is a random word. The worker puts a time in ms and "|" after it wherever the program prints it. */
export async function execute(lang:Runtime,code:string,stdin='',signal?:AbortSignal,mark='',terminal=false):Promise<string>{
 return runWorker(lang,bodies[lang],{code,stdin,mark,terminal},signal);
}
export interface WorkerInput{code:string;stdin?:string;mark?:string;terminal?:boolean;extra?:unknown}
/**
 * Runs worker source inside the harness, with the runtime of `lang` loaded. The body can call write(), execJS()
 * and note(); each note reaches `onNote` while the program is still running.
 */
export async function runWorker(lang:Runtime,body:string,{code,stdin='',mark='',terminal=false,extra}:WorkerInput,signal?:AbortSignal,onNote?:(data:unknown)=>void):Promise<string>{
 if(signal?.aborted)throw Error('Stopped');
 const [source,wasm]=await abortable(runtime(lang),signal);
 if(signal?.aborted)throw Error('Stopped');
 // A tiny classic worker can start on file:// without a module fetch.
 const bootstrap=`onmessage=({data})=>{
   try{Function(data.program)();globalThis.onmessage({data})}
   catch(e){postMessage({channel:'kc-exit',error:'Runtime initialization: '+String(e)})}
 };postMessage({channel:'ready'});`;
 const program=source+'\n'+harness.replace('/*RUN*/',()=>body);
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
     if(error)reject(Object.assign(Error(error),{stdout:text}));else resolve(text);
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
           clearTimeout(startup);started=true;w.postMessage({program,code,stdin,wasm,mark,terminal,extra});
         }else if(data?.channel==='kc-note')onNote?.(data.data);
         else if(data?.channel==='kc-exit')finish(data.error,data.text);
       };
       w.onerror=e=>{e.preventDefault();if(w===worker)failed(e.message)};
     }catch(e){failed(String(e))}
   }
   signal?.addEventListener('abort',stop);
   launch();
  });
 }finally{if(url)URL.revokeObjectURL(url)}
}
