const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const compiler=require('next/dist/compiled/webpack/webpack');
compiler.init();
const webpack=compiler.webpack;
const src=path.resolve('src'),out=path.resolve('.next-production','standalone-phone');
webpack({
 mode:'production',target:'web',entry:path.join(src,'offline/phone.jsx'),devtool:false,
 output:{path:out,filename:'phone.js',publicPath:'',chunkLoading:false},
 resolve:{extensions:['.tsx','.ts','.jsx','.js','.mjs','.json'],alias:{'@':src}},
 module:{rules:[{test:/\.(tsx?|jsx)$/,include:src,loader:path.join(src,'offline/transpile.cjs')}]},
 optimization:{minimize:false,splitChunks:false},
 plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1})]
},(error,stats)=>{
 if(error||stats.hasErrors())throw error||Error(stats.toString({all:false,errors:true}));
 const files={app:path.join(out,'phone.js'),wasmLoaderPath:'public/hand/vision_wasm_internal.js',wasmBinaryPath:'public/hand/vision_wasm_internal.wasm',modelAssetPath:'public/hand/hand_landmarker.task'};
 const packed=Object.entries(files).map(([key,file])=>'<script type="application/octet-stream" id="pack-'+key+'">'+zlib.gzipSync(fs.readFileSync(file),{level:9}).toString('base64')+'</script>').join('');
 const start=async function(){
   try{
     async function unpack(id,type){
       const data=document.getElementById('pack-'+id);
       const binary=atob(data.textContent);
       data.remove();
       const bytes=new Uint8Array(binary.length);
       for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
       const decoded=new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
       return type?URL.createObjectURL(new Blob([await decoded.arrayBuffer()],{type})):decoded.text();
     }
     window.cameraAssets={
       wasmLoaderPath:await unpack('wasmLoaderPath','text/javascript'),
       wasmBinaryPath:await unpack('wasmBinaryPath','application/wasm'),
       modelAssetPath:await unpack('modelAssetPath','application/octet-stream')
     };
     const script=document.createElement('script');
     script.textContent=await unpack('app');
     document.body.appendChild(script);
   }catch{document.getElementById('app').textContent='Could not load the camera. Try a current version of Chrome or Safari.'}
 };
 const css=`
 *{box-sizing:border-box}body{margin:0;background:#0b1422;color:#eff7ff;font:16px/1.5 system-ui,sans-serif}
 main,#app>p{max-width:550px;margin:auto;padding:24px 18px}h1{font-size:1.7rem;margin:5px 0 16px}
 small{font-weight:700;letter-spacing:.1em;color:#77e3d1}p{color:#c7d6e9}p[role=status],.text-teal-200{color:#86efdc}
 svg,video{display:block;max-width:100%;height:auto;margin:auto;border-radius:12px}video{width:100%;touch-action:manipulation}
 button,summary{cursor:pointer;padding:12px 16px;border:0;border-radius:10px;background:#8ae5d6;font:inherit;font-weight:650;color:#062e2c}
 summary,.secondary,.studio-tool{color:#eff7ff;background:#22344c}details,button{margin:12px 0}
 textarea{width:100%;resize:none;background:#101b2a;border:1px solid #52647c;color:white;padding:8px;border-radius:8px}
 .relative{position:relative}.absolute{position:absolute;border:1px solid #102431;border-radius:50%;pointer-events:none}
 .flex{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
 `;
 const notes=['public/hand/LICENSE','public/hand/NOTICE','node_modules/qrcode.react/LICENSE','node_modules/react/LICENSE','node_modules/react-dom/LICENSE','node_modules/scheduler/LICENSE'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>KeyCraft Camera</title><style>'+css+'</style></head><body><div id="app"><p>Preparing keyboard camera…</p></div>'+packed+'<script>('+start.toString()+')()</script><template>'+notes.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body></html>';
 if(Buffer.byteLength(html)>24000000)throw Error('Phone page exceeds 24 MB');
 fs.mkdirSync('publish',{recursive:true});
 fs.writeFileSync('publish/phone.html',html);
 console.log('Phone bytes:',Buffer.byteLength(html));
});
