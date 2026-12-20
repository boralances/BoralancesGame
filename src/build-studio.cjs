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
 const html='<!doctype html><html lang="en" class="dark"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KeyCraft Studio</title><style>'+css+':root{--jakarta:system-ui;--jetbrains:Consolas}</style></head><body class="font-sans antialiased bg-[#070a14] text-slate-100 min-h-screen overflow-x-hidden"><div id="app">Opening KeyCraft Studio…</div>'+script(engine)+script(read(path.join(out,'studio.js')))+'<template>'+[...licenses].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body></html>';
 fs.writeFileSync('public/KeyCraft-Studio.html',html);
 console.log('Full studio bytes',Buffer.byteLength(html));
});