import {readFile} from 'node:fs/promises';
import path from 'node:path';
export async function GET(_:Request,{params}:{params:Promise<{asset:string[]}>}){
 const {asset}=await params;
 const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const mime:Record<string,string>={js:'application/javascript',css:'text/css',ttf:'font/ttf',woff2:'font/woff2'};
 const type=mime[asset.at(-1)?.split('.').pop()??''];
 if(!type||!asset.every(s=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s)))return missing();
 try{
 const file=await readFile(path.join(process.cwd(),'node_modules/monaco-editor/min/vs',...asset));
 return new Response(new Uint8Array(file),{headers:{'Content-Type':type,'Cache-Control':'public, max-age=31536000, immutable'}});
 }catch{return missing()}
}