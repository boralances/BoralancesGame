const ts=require('typescript'),fs=require('fs'),vm=require('vm'),z=require('zlib'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {examples}=require('./data/runtimeExamples');
require('../public/keycraft-runtimes.js');
(async()=>{
 const unpack=(lang,i)=>z.gunzipSync(Buffer.from(keycraftWorkers[lang][i],'base64'));
 const {loadMicroPython}=await import('../node_modules/@micropython/micropython-webassembly-pyscript/micropython.mjs');
 let out='';
 const print=(s)=>out+=s+'\n';
 const py=await loadMicroPython({url:'node_modules/@micropython/micropython-webassembly-pyscript/micropython-ulab.wasm',stdout:print});
 const cpp=vm.runInNewContext(unpack('cpp',0).toString()+';require(0)');
 delete global.fs;
 vm.runInThisContext(unpack('go',0).toString());
 const go=new Go();const wasm=await WebAssembly.instantiate(unpack('go',1),go.importObject);
 go.run(wasm.instance);
 global.fs.writeSync=(fd,bytes)=>{out+=new TextDecoder().decode(bytes);return bytes.length};
 let errors=0;
 for(const [lang,rows] of Object.entries(examples))for(const [lib,,code,expected] of rows){
  out='';
  try{
   if(lang==='python')py.runPython(code);
   if(lang==='go'){yaegi.reset();const r=yaegi.eval(code);if(r.error)throw Error(r.error);out+=r.output||''}
   if(lang==='cpp')cpp.run(code,'',{stdio:{write:s=>out+=s}});
   if(lang==='web')vm.runInNewContext(code,{console:{log:print}});
   assert.equal(out.trim(),expected);
   console.log(lang,lib,'OK');
  }catch(e){errors++;console.error(lang,lib,String(e).slice(0,160))}
 }
 // process.exit() can crash Node on Windows while WebAssembly threads are closing.
 process.exitCode=errors?1:0;
})().catch(e=>{console.error(String(e).slice(0,350));process.exit(1)});
