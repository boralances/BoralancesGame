const path=require('node:path'),fs=require('node:fs');
const compiler=require('next/dist/compiled/webpack/webpack');
compiler.init();
const w=compiler.webpack;
const src=path.resolve('src'),offline=path.join(src,'offline'),out=path.resolve('.next-production','standalone-studio');
const {engine,script,notes}=require('./build-ide.cjs');
w({mode:'production',target:'web',entry:path.join(offline,'entry.jsx'),devtool:false,
 output:{path:out,filename:'studio.js',publicPath:'',chunkLoading:false},
 resolve:{extensions:['.tsx','.ts','.jsx','.js','.mjs','.json'],alias:{'@':src,'next/link$':path.join(offline,'router.js'),'next/navigation$':path.join(offline,'router.js'),'next/dynamic$':path.join(offline,'dynamic.js')}},
 module:{rules:[{test:/\.(tsx?|jsx)$/,include:src,loader:path.join(offline,'transpile.cjs')},{test:/\.css$/,type:'asset/source'}]},
 optimization:{minimize:false,splitChunks:false},
 plugins:[new w.optimize.LimitChunkCountPlugin({maxChunks:1})]
},(error,stats)=>{
 if(error||stats.hasErrors())throw error||Error(stats.toString({all:false,errors:true}));
 const read=file=>fs.readFileSync(file,'utf8');
 const cssDir='.next-production/static/css/';
 const css=fs.readdirSync(cssDir).filter(f=>f.endsWith('.css')).map(f=>read(cssDir+f)).join('\n').replace(/@font-face\s*\{[^}]*\}/g,'')+read('node_modules/monaco-editor/min/vs/editor/editor.main.css').replace(/url\([^)]*codicon[^)]*\)/g,()=> 'url(data:font/ttf;base64,'+fs.readFileSync('node_modules/monaco-editor/min/vs/assets/'+fs.readdirSync('node_modules/monaco-editor/min/vs/assets').find(f=>f.endsWith('.ttf'))).toString('base64')+')');
 const licenses=new Set([notes]);
 for(const mod of stats.compilation.modules){
 let dir=mod.resource&&path.dirname(mod.resource);
 while(dir?.includes('node_modules')){
 const file=['LICENSE','LICENSE.md','LICENSE.txt','license'].map(f=>path.join(dir,f)).find(fs.existsSync);
 if(file){licenses.add(read(file));break}
 dir=path.dirname(dir);
 }
 }
 // Keep the app self-contained and decode only the UI bundle at startup.
 const bundle=read(path.join(out,'studio.js'));
 new (require('node:vm').Script)(bundle);
 const packed=require('node:zlib').gzipSync(bundle,{level:9}).toString('base64');
 const restore=async function(){
   const data=document.getElementById('studio-gzip');
   try{
     const bytes=Uint8Array.from(atob(data.textContent),c=>c.charCodeAt(0));
     data.remove();
     const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
     const app=document.createElement('script');
     app.textContent=await new Response(stream).text();
     document.body.appendChild(app);
   }catch{
     document.getElementById('app').textContent='Could not open Studio. Try a current browser with gzip decompression support.';
   }
 };
 const boot='<script type="application/octet-stream" id="studio-gzip">'+packed+'</script>'+script('('+restore.toString()+')()');
 const html='<!doctype html><html lang="en" class="dark" data-studio><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KeyCraft Studio</title><style>'+css+':root{--jakarta:system-ui;--jetbrains:Consolas}</style></head><body class="font-sans antialiased bg-[#070a14] text-slate-100 min-h-screen overflow-x-hidden"><div id="app">Opening KeyCraft Studio…</div>'+script(engine)+boot+'<template>'+[...licenses].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body></html>';
 if(Buffer.byteLength(html)>24000000)throw Error('Studio exceeds the 24 MB upload limit');
 fs.writeFileSync('public/KeyCraft-Studio.html',html);
 fs.mkdirSync('publish',{recursive:true});
 fs.writeFileSync('publish/index.html',html);
 console.log('Full studio bytes',Buffer.byteLength(html));
});