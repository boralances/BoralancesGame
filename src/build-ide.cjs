// Run from the workspace root after npm run build.
const fs=require('fs'),path=require('path'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const vs='node_modules/monaco-editor/min/vs/';
function asset(prefix,dir=''){
  const file=fs.readdirSync(vs+dir).find(f=>f.startsWith(prefix+'-')&&f.endsWith('.js'));
  if(!file) throw Error('Missing '+prefix);
  return read(vs+dir+file);
}
const cssDir='.next-production/static/css/';
const style=fs.readdirSync(cssDir).filter(f=>f.endsWith('.css')).map(f=>read(cssDir+f)).find(s=>s.includes('.duo-btn')).replace(/@font-face\s*\{[^}]*\}/g,'');
const modules={};
for(const [name,file] of Object.entries({
  'react':'react/cjs/react.production','react/jsx-runtime':'react/cjs/react-jsx-runtime.production',
  'react-dom':'react-dom/cjs/react-dom.production','react-dom/client':'react-dom/cjs/react-dom-client.production',
  scheduler:'scheduler/cjs/scheduler.production'
})) modules[name]=read('node_modules/'+file+'.js');
function load(name,file){
  if(modules[name])return;
  modules[name]='';
  modules[name]=read(file).replace(/require\(['"]([^'"]+)['"]\)/g,(_,dep)=>{
    const target=dep.startsWith('.')?require.resolve(path.resolve(path.dirname(file),dep)):require.resolve(dep);
    const id=dep.startsWith('.')?path.relative('node_modules',target).replaceAll('\\','/'):dep;
    load(id,target);
    return 'require('+JSON.stringify(id)+')';
  });
}
load('@monaco-editor/react',require.resolve('@monaco-editor/react'));
for(const [name,file] of Object.entries({'@/components/icons/LanguageLogo':'src/components/icons/LanguageLogo.tsx','@/data/runtimeExamples':'src/data/runtimeExamples.ts','ide':'src/components/ide/KeyCraftIde.tsx','@/components/ide/workspace':'src/components/ide/workspace.ts','@/components/ide/RunStatus':'src/components/ide/RunStatus.tsx','@/components/ide/CompareEditor':'src/components/ide/CompareEditor.tsx','@/components/ide/ErrorPanel':'src/components/ide/ErrorPanel.tsx','@/components/ide/markers':'src/components/ide/markers.ts','@/components/ide/savedSound':'src/components/ide/savedSound.ts','@/components/ide/traceTypes':'src/components/ide/traceTypes.ts','@/components/ide/instrumentScript':'src/components/ide/instrumentScript.ts','@/components/ide/traceRecorder':'src/components/ide/traceRecorder.ts','@/components/ide/pythonRecorder':'src/components/ide/pythonRecorder.ts','@/components/ide/instrumentPython':'src/components/ide/instrumentPython.ts','@/components/ide/trace':'src/components/ide/trace.ts','@/components/ide/watch':'src/components/ide/watch.ts','@/components/ide/debugSession':'src/components/ide/debugSession.ts','@/components/ide/useDebugger':'src/components/ide/useDebugger.ts','@/components/ide/DebugPanel':'src/components/ide/DebugPanel.tsx','@/components/ide/sha1':'src/components/ide/sha1.ts','@/components/ide/textDiff':'src/components/ide/textDiff.ts','@/components/ide/virtualGit':'src/components/ide/virtualGit.ts','@/components/ide/gitStore':'src/components/ide/gitStore.ts','@/components/ide/gitMissions':'src/components/ide/gitMissions.ts','@/components/ide/useGit':'src/components/ide/useGit.ts','@/components/ide/CommitGraph':'src/components/ide/CommitGraph.tsx','@/components/ide/GitTerminal':'src/components/ide/GitTerminal.tsx','@/lib/audio':'src/lib/audio.ts','@/lib/codeRunner':'src/lib/codeRunner.ts','@/lib/diagnostics':'src/lib/diagnostics.ts','@/components/common/SandboxErrorBoundary':'src/components/common/SandboxErrorBoundary.tsx'})){
  modules[name]=ts.transpileModule(read(file),{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true
  }}).outputText;
}
const icons={};
for(const name of ['ArrowLeft','Bug','Check','ChevronDown','Circle','CircleCheck','CircleDot','Code2','CornerDownRight','Download','Eye','FastForward','FileCode2','GitBranch','GitCompare','Lightbulb','ListChecks','Pencil','Play','Plus','RotateCcw','Square','StepBack','StepForward','Terminal','Trash2','TriangleAlert','X']){
  icons[name]=require('lucide-react')[name].render({}).props.iconNode;
}
modules['lucide-react']='const h=require("react").createElement;for(const [name,paths] of Object.entries('+JSON.stringify(icons)+')) exports[name]=props=>h("svg",{width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",...props},...paths.map(([tag,attrs])=>h(tag,attrs)));';
// A missing module would only show up as a blank IDE in the browser.
for(const [name,code] of Object.entries(modules))for(const [,dep] of code.matchAll(/\brequire\(["']([^"']+)["']\)/g))if(!(dep in modules))throw Error(name+' needs '+dep+', which is not in the standalone IDE');
// The editor chunk alone has no commands: line moves, comments, multi-cursor, find and folding register in the second one.
const amd=['editor','toggleHighContrast','typescript','javascript','css','html','python','go','cpp'].map(k=>asset(k)).join('\n');
const worker=JSON.stringify(asset('editor.worker','assets/'));
const engine=[require('./pack-runtimes.cjs'),
  '(function(){const parts={};const workerURL=URL.createObjectURL(new Blob(['+worker+'],{type:"text/javascript"}));',
  'window.MonacoEnvironment={getWorker:()=>new Worker(workerURL)};',
  'function define(name,deps,make){const out={};const id=name.split("/").pop().split("-")[0]; const req=Object.assign(()=>{},{toUrl:()=>workerURL});make(...deps.map(d=>d==="exports"?out:d==="require"?req:parts[d.split("/").pop().split("-")[0]]));parts[id]=out}',
  amd,
  'const api=parts.editor;for(const [lang,def] of Object.entries(parts)){if(lang==="editor"||lang==="toggleHighContrast")continue;api.languages.register({id:lang});api.languages.setLanguageConfiguration(lang,def.conf);api.languages.setMonarchTokensProvider(lang,def.language)}window.monaco=api;})();'
].join('\n');
const runtime=[
  '(function(){const cache={},factories={',
  Object.entries(modules).map(([key,src])=>JSON.stringify(key)+':function(module,exports,require){\n'+src+'\n}').join(',\n'),
  '};function require(name){if(cache[name])return cache[name].exports;const m=cache[name]={exports:{}};factories[name](m,m.exports,require);return m.exports}',
  'const React=require("react"); if(window.monaco) require("@monaco-editor/react").loader.config({monaco:window.monaco});',
  'require("react-dom/client").createRoot(document.getElementById("app")).render(React.createElement(require("@/components/common/SandboxErrorBoundary").SandboxErrorBoundary,{label:"KeyCraft IDE",homeLink:window.parent!==window},React.createElement(require("ide").default)));})();'
].join('\n');
function script(s){
  new (require('vm').Script)(s);
  return '<script>'+s.replace(/<\/script/gi,'<\\/script')+'</script>';
}
const notes=['JSCPP/LICENSE','lodash/LICENSE','printf/LICENSE','pegjs-util/README.md','typescript/LICENSE.txt','typescript/ThirdPartyNoticeText.txt','react/LICENSE','react-dom/LICENSE','scheduler/LICENSE','monaco-editor/LICENSE','monaco-editor/ThirdPartyNotices.txt','lucide-react/LICENSE','@monaco-editor/react/LICENSE','@monaco-editor/loader/LICENSE','state-local/LICENSE'].map(f=>'node_modules/'+f).filter(f=>fs.existsSync(f)).concat(['go','yaegi','micropython'].map(n=>'src/offline/'+n+'-license.txt')).map(read).join('\n');
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KeyCraft IDE</title><style>'+style+read(vs+'editor/editor.main.css')+':root{--jakarta:system-ui;--jetbrains:Consolas}body{margin:0;background:#070a14;color:white;font-family:system-ui}#app{height:100dvh}</style><body><div id="app">Opening KeyCraft IDE…</div>'+script(engine)+script(runtime)+'<template>'+notes.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body></html>';
fs.mkdirSync('public',{recursive:true});
if(Buffer.byteLength(html)>24000000)throw Error('IDE exceeds the 24 MB upload limit');
fs.writeFileSync('public/KeyCraft-IDE.html',html);
console.log('Standalone HTML bytes:',Buffer.byteLength(html));

module.exports={engine,script,notes};
