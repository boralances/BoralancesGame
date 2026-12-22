const fs=require('fs'),path=require('path'),{gzipSync}=require('zlib');
const read=p=>fs.readFileSync(p,'utf8');
const zip=data=>gzipSync(data,{level:7}).toString('base64');
function cpp(){
 const table=new Map();
 function add(file){
  if(table.has(file))return table.get(file).id;
  const entry={id:table.size,body:''};
  table.set(file,entry);
  entry.body=read(file).replace(/(?<!\.)\brequire\((['"])([^'"]+)\1\)/g,(_,q,key)=>{
    if(key==='stream')return '({Stream:class Stream{}})';
    if(key==='util')return '({})';
    return 'require('+add(require.resolve(key,{paths:[path.dirname(file)]}))+')';
  });
  return entry.id;
 }
 add(require.resolve('JSCPP'));
 return 'const modules=['+[...table.values()].map(e=>'function(module,exports,require){\n'+e.body+'\n}').join(',')+'];const cache={};function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](m,m.exports,require)}return cache[id].exports}';
}
const mp='node_modules/@micropython/micropython-webassembly-pyscript/',go='node_modules/yaegi-wasm/src/';
const cppSource=cpp();
new (require("vm").Script)(cppSource);
// Use the embedded bytes directly. No fetch of a file: or blob: WASM resource.
const pythonSource=read(mp+'micropython.mjs')
 .replace('export default _createMicroPythonModule;export async','async')
 .replaceAll('import.meta.url','self.location.href')
 .replace('let Module={locateFile:', 'let Module={instantiateWasm:options.instantiateWasm,locateFile:');
if(!pythonSource.includes('instantiateWasm:options.instantiateWasm'))throw Error('Review the updated MicroPython loader');
new Function(pythonSource);
const bundles={
 python:[zip(pythonSource),zip(fs.readFileSync(mp+'micropython-ulab.wasm'))],
 go:[zip(read(go+'wasm_exec.js')),zip(fs.readFileSync(go+'yaegi-browser.wasm'))],
 cpp:[zip(cppSource)],
 typescript:[zip(read('node_modules/typescript/lib/typescript.js'))],
 javascript:[]
};
const script='globalThis.keycraftWorkers='+JSON.stringify(bundles)+';';
fs.writeFileSync('public/keycraft-runtimes.js',script);
module.exports=script;
