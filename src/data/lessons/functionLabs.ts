import type { CodingLanguage } from '@/store/useGameStore';
import type { Lesson } from './types';

const tasks = [
  ['coinScore','Multiply coins by points per coin','coins','points','coins * points'],
  ['remaining','Subtract damage from health','health','damage','health - damage'],
  ['speedBoost','Add twice the boost to base speed','speed','boost','speed + boost * 2'],
  ['perimeter','Double the sum of width and height','width','height','2 * (width + height)'],
  ['waveSize','Square the wave number and add the base count','wave','base','wave * wave + base'],
  ['ammo','Count full magazines of 12 plus loose rounds','mags','loose','mags * 12 + loose'],
  ['distanceSquared','Sum the squares of the two offsets','dx','dy','dx * dx + dy * dy'],
  ['craftCost','Charge 5 per item after subtracting free items','items','free','(items - free) * 5'],
  ['dash','Travel for ticks at speed plus 3 units per tick','ticks','speed','ticks * (speed + 3)'],
  ['comboScore','Award 100 for each hit plus the square of the streak','hits','streak','hits * 100 + streak * streak'],
] as const;

// Interpret only integer arithmetic. Never execute the editor buffer as host code.
export function calculate(text:string, vars:Record<string,number>) {
  const tokens = text.match(/[a-zA-Z_]\w*|\d+|\S/g) ?? [];
  let i = 0;
  if (tokens.length > 100) return NaN;
  function atom():number {
    const t = tokens[i++];
    if (t === '(') {
      const n = sum();
      return tokens[i++] === ')' ? n : NaN;
    }
    if (t === '-') return -atom();
    if (/^(0|[1-9]\d*)$/.test(t)) return Number(t);
    return Object.hasOwn(vars,t) ? vars[t] : NaN;
  }
  function product() {
    let n = atom();
    while(tokens[i] === '*') { i++; n *= atom(); }
    return n;
  }
  function sum() {
    let n = product();
    while(tokens[i] === '+' || tokens[i] === '-') {
      const sign = tokens[i++] === '+' ? 1 : -1;
      n += sign * product();
    }
    return n;
  }
  const result = sum();
  return i === tokens.length ? result : NaN;
}

export function functionLabs(lang:CodingLanguage):Lesson[] {
  return tasks.map(([name,goal,a,b,answer],i) => {
    const id = 'project-'+lang+'-'+(i+1);
    const [head,end,ext] = {
      python:['def '+name+'('+a+', '+b+'):','','py'],
      web:['function '+name+'('+a+', '+b+') {',';\n}','js'],
      cpp:['int '+name+'(int '+a+', int '+b+') {',';\n}','cpp'],
      go:['func '+name+'('+a+', '+b+' int) int {','\n}','go'],
    }[lang];
    const prefix = head+'\n    return ';
    const test = (source:string) => {
      const code = source.replace(/\r/g,'').trimEnd();
      const body = code.startsWith(prefix) && code.endsWith(end)
        ? code.slice(prefix.length,code.length-end.length).trim() : '';
      return [[4,2],[9,3],[0,0],[13,8],[21,1]].map(([x,y])=>{
        const vars = {[a]:x,[b]:y};
        const expected = calculate(answer,vars);
        const value = /[\r\n]/.test(body) ? NaN : calculate(body,vars);
        return {label:name+'('+x+', '+y+')',expected,value};
      });
    };
    return {id,track:'coding',unitNumber:21,unitTitle:'Game math projects',title:name,
      subtitle:goal,estimatedMinutes:4,challenges:[{
        id:id+'-code',track:'coding',title:name,xp:65,
        instruction:goal+'. Replace TODO with an expression using '+a+' and '+b+'. Keep the function wrapper unchanged.',
        shortcutTokens:[],hint:'Use +, -, * and parentheses. Example solution: '+answer,
        initialFile:{filename:name+'.'+ext,language:lang === 'web' ? 'javascript':lang,
          code:prefix+'TODO'+end,initialCursorLine:2,initialCursorColumn:12,test},
        solution:prefix+answer+end,
        validate:s=>test(s.code).every(row=>row.value===row.expected)
      }]};
  });
}
