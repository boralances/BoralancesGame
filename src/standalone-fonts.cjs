// The two studio fonts for the standalone files: Latin and Latin Extended, which covers Turkish.
const fs=require('fs'),path=require('path');
const dir='.next-production/static/css/';

module.exports=function fonts(){
  const css=fs.readdirSync(dir).filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync(dir+f,'utf8')).join('');
  const seen=new Set();
  let out='';
  for(const [face] of css.matchAll(/@font-face\s*\{[^}]*\}/g)){
    const file=/url\(([^)]+)\)/.exec(face)?.[1];
    const range=/unicode-range:([^;}]+)/i.exec(face)?.[1]??'';
    // Every weight points at the same variable font file, so one copy serves them all.
    if(!file||seen.has(file)||!/u\+(00\?\?|0000-00ff|0100-02ba)/i.test(range))continue;
    seen.add(file);
    const data=fs.readFileSync('.next-production/static/media/'+path.basename(file)).toString('base64');
    const family=/font-family:([^;}]+)/.exec(face)[1];
    out+='@font-face{font-family:'+family+';font-style:normal;font-weight:400 800;font-display:swap;src:url(data:font/woff2;base64,'+data+') format("woff2");unicode-range:'+range+'}';
  }
  if(seen.size!==4)throw Error('Expected 4 font files, found '+seen.size);
  return out+':root{--jakarta:"Plus Jakarta Sans";--jetbrains:"JetBrains Mono"}';
};
