import {calculate} from './functionLabs';
import type {CodingChallenge} from './types';
import type {CodingInitialFile} from '@/engines/coding/types';

const themes=[
 ['Armor repair','repairCost','plates','price'],
 ['Shipping desk','shippingCost','boxes','rate'],
 ['Arcade rewards','reward','hits','points'],
 ['Solar farm','energy','panels','output'],
 ['Inventory','stock','packs','size'],
 ['Freelance invoice','invoice','hours','rate'],
 ['Game combat','damage','attacks','power'],
 ['Server load','load','workers','requests']
];
export const theme=(seed:number)=>themes[seed%themes.length];

// Parse classroom statements only. Loops run over bounded test inputs, never host code.
export function program(seed:number,stage:number,language:CodingInitialFile['language']):CodingChallenge{
 const [,name,a,b]=theme(seed);
 const lang=language==='css'||language==='html'?'javascript':language;
 const py=lang==='python',go=lang==='go',cpp=lang==='cpp';
 const [head,ext]={
  python:['def '+name+'('+a+', '+b+'):','py'],
  javascript:['function '+name+'('+a+', '+b+') {','js'],
  typescript:['function '+name+'('+a+': number, '+b+': number): number {','ts'],
  go:['func '+name+'('+a+', '+b+' int) int {','go'],
  cpp:['int '+name+'(int '+a+', int '+b+') {','cpp']
 }[lang];
 const bonus=2+seed%9,limit=3+Math.floor(seed/9)%7;
 const intro=[
 'A workshop charges price per plate. ','A courier charges rate per box. ',
 'Each hit earns points. ','Each panel produces output units of energy. ',
 'Each pack contains size items. ','Each billable hour earns rate. ',
 'Each attack deals power damage. ','Each worker processes requests per turn. '
 ][seed%themes.length];
 const variant=Math.floor(seed/72)%3;
 const adjustment=['add '+bonus,'double the result','add '+bonus+' per unit of '+a][variant];
 const increment=[b+' plus the current index times '+bonus,b+' plus the index squared',b+' times the one-based round number'][variant];
 const goal=[
  'Store the product in a local variable. Then '+adjustment+' and return the result.',
  'Store the product. Use if to '+adjustment+' only when '+a+' is at least '+limit+'. Return the total.',
  'Use a running total and a loop from 0 to '+a+' (exclusive). Each iteration adds '+increment+'. Return the total.'
 ][stage];
 const declare=py?'total = 0':go?'total := 0':cpp?'int total = 0;':'let total = 0;';
 const branch=py?'if x >= 5:':go?'if x >= 5 {':'if (x >= 5) {';
 const loop=py?'for i in range('+a+'):':go?'for i := 0; i < '+a+'; i++ {':'for ('+(cpp?'int':'let')+' i = 0; i < '+a+'; i++) {';
 const hint='One statement per line. '+(py?'Indent each block by four spaces.':go?'Close each block with }.':'End simple statements with ; and close blocks with }.')+
  ' Local variable example: '+declare+(stage===1?' Condition example: '+branch:stage===2?' Loop header: '+loop:' Use return to send a value back.');
 const compact=(s:string)=>s.replace(/\s/g,'');
 function test(source:string){
  let error='';
  const lines=source.split(/\r?\n/).map(s=>s.replace(py?/#.*/:/\/\/.*/,'').trimEnd()).filter(Boolean);
  const header=lines.shift()?.trim()??'';
  if(source.length>5000||lines.length>80)error='Keep the function under 80 lines and 5,000 characters.';
  else if(compact(header)!==compact(head)||!/^(def|int|func|function)\s+/.test(header))error='Begin with the function signature shown above.';
  else if(!py&&lines.pop()?.trim()!=='}')error='Close your function with }.';
  const cases=[[0,5],[1,0],[2,3],[limit-1,4],[limit,3],[limit+1,1],[14,7]];
  const rows=cases.map(([x,y])=>{
   const adjusted=[x*y+bonus,2*x*y,x*(y+bonus)][variant];
   const series=[x*y+bonus*x*(x-1)/2,x*y+x*(x-1)*(2*x-1)/6,y*x*(x+1)/2][variant];
   const expected=stage===2?series:stage===1&&x<limit?x*y:adjusted;
   const vars:Record<string,number>={[a]:x,[b]:y};
   let local=false,block=false,used=false,value=NaN;
   function expr(text:string){
    const v=calculate(text,vars);
    if(!Number.isSafeInteger(v)||/--|\+\+/.test(text))throw Error('Check variable names and arithmetic. Use +, - and *.');
    return v;
   }
   function statement(line:string,inside:boolean){
    if(!py&&!go&&!line.endsWith(';'))throw Error('Finish this statement with ;');
    const s=line.replace(/;$/,'').trim();
    if(/^return\s+/.test(s)){
      if(inside||Number.isFinite(value))throw Error('Return once, after the block.');
      value=expr(s.slice(6));
      return;
    }
    const m=s.match(/^(?:(let|const|int|var)\s+)?([a-zA-Z_]\w*)\s*(:=|\+=|-=|=)\s*(.+)$/);
    if(!m)throw Error('Expected a local variable, assignment or return.');
    const [,type,key,op,rhs]=m;
    const exists=Object.hasOwn(vars,key);
    if(!exists){
      if(inside||local||key==='i'||op!==(go?':=':'=')|| (py||go?!!type:cpp?type!=='int':type!=='let'&&type!=='const'))
        throw Error('Declare one local variable before the block. See Hint for syntax.');
      local=true;
      immutable=type==='const';
    }else if(type||op===':='||[a,b,'i'].includes(key)||immutable)throw Error('Update the mutable local variable only.');
    vars[key]=op==='+='?vars[key]+expr(rhs):op==='-='?vars[key]-expr(rhs):expr(rhs);
   }
   let immutable=false;
   try{
    if(!error)for(let k=0;k<lines.length;k++){
      const raw=lines[k],line=raw.trim();
      if(py&&!/^ {4}\S/.test(raw))throw Error('Indent the function body by four spaces.');
      if(Number.isFinite(value))throw Error('Move return to the end.');
      if(!/^(if|for)\b/.test(line)){statement(line,false);continue;}
      if(block||!local)throw Error('Initialize one local variable before the block.');
      block=true;
      let count=0;
      if(stage===2&&compact(line)===compact(loop))count=x;
      else if(stage===1&&/^if\b/.test(line)&&line.endsWith(py?':':'{')){
        const condition=line.slice(2,-1).trim();
        if(!py&&!go&&!(condition.startsWith('(')&&condition.endsWith(')')))throw Error('Wrap the comparison in parentheses.');
        const match=condition.replace(/^\((.*)\)$/,'$1').match(/^(.+?)(>=|<=|==|!=|>|<)(.+)$/);
        if(!match)throw Error('Compare two numeric values.');
        const l=expr(match[1]),r=expr(match[3]);
        count=Number(({'>=':l>=r,'<=':l<=r,'>':l>r,'<':l<r,'==':l===r,'!=':l!==r} as Record<string,boolean>)[match[2]]);
      }else throw Error('Check the block header in Hint.');
      const body:string[]=[];
      while(k+1<lines.length&&(py?/^ {8}\S/.test(lines[k+1]):lines[k+1].trim()!=='}'))body.push(lines[++k].trim());
      if(!body.length||(!py&&lines[++k]?.trim()!=='}'))throw Error('Add an indented block and close it.');
      for(let j=0;j<count;j++){
        if(stage===2)vars.i=j;
        for(const stmt of body)statement(stmt,true);
        used=true;
      }
      delete vars.i;
    }
    if(!local||stage>0&&!block||!Number.isFinite(value))throw Error('Include a local variable, the requested control flow and a final return.');
    if(stage===2&&x>0&&!used)throw Error('Update the total in the loop.');
   }catch(e){error ||= (e as Error).message;}
   return {label:name+'('+x+', '+y+')',expected,value};
  });
  return error?rows.map(row=>({...row,value:NaN,feedback:error})):rows;
 }
 const end=py||go?'':';';
 const condition=a+' >= '+limit;
 const block=stage===2?loop:py?'if '+condition+':':go?'if '+condition+' {':'if ('+condition+') {';
 const extra=[String(bonus),'total',a+' * '+bonus][variant];
 const step=stage===1?extra:[b+' + i * '+bonus,b+' + i * i',b+' * (i + 1)'][variant];
 const solution=[head,
  '    '+(py?'total = ':go?'total := ':cpp?'int total = ':'let total = ')+(stage===2?'0':a+' * '+b)+end,
  ...(stage?['    '+block,'        total += '+step+end,...(py?[]:['    }'])]:[]),
  '    return total'+(stage?'':' + '+extra)+end,
  ...(py?[]:['}'])].join('\n');
 return {track:'coding',solution,id:'program-'+seed+'-'+stage,title:['Local variables','Conditional bonuses','Accumulation loops'][stage],
 instruction:head+'\n'+intro+goal,hint,xp:100+stage*50,shortcutTokens:[],
 initialFile:{filename:name+'.'+ext,language:lang,initialCursorLine:1,code:'',test},
 validate:s=>test(s.code).every(r=>r.expected===r.value)};
}