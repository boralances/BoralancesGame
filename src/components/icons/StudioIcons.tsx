import React from 'react';

const art:Record<string,[string,string,string,string]>={
 owl:['#4ade80','M3 3l6 3h6l6-3-1 12-8 7-8-7Z','M5 9q3-4 7 0 4-4 7 0v5l-7 4-7-4Z','M8 11v1m8-1v1m-5 2h2l-1 1Z'],
 bot:['#38bdf8','M11 2h2v4h6l3 4v8l-4 3H6l-4-3v-8l3-4h6Z','M5 9h14v7H5Z','M8 11v2m8-2v2m-6 5h4'],
 dragon:['#fb7185','M4 2l6 5 5-1 4-4v8l4 5-5 6H7l-5-7 4-4Z','M5 13l7 2 7-2-2 6H8Z','M7 9l2 1m8-1-2 1m-5 6v1m4-1v1'],
 cat:['#f9a8d4','M12 2a10 10 0 1 0 .01 0Z','M5 7l5 2h4l5-2v9l-7 3-7-3Z','M9 12v1m6-1v1m-4 2h2'],
 mage:['#c4b5fd','M2 15l5-3 4-10 8 4-4 1 3 6 4 2-4 2-6 5-6-5Z','M6 14h12l-6 6Z','M10 16h.1m4 0h.1M11 9h2m-1-1v2'],
 heart:['#fb7185','M12 21L3 12Q-1 4 7 3l5 3 5-3q8 1 4 9Z','M5 10Q4 6 9 6L6 9Z',''],
 gem:['#22d3ee','M2 9l5-6h10l5 6-10 13Z','M7 9l5-6 5 6-5 11Z','M3 9h18'],
 fire:['#fb923c','M12 22Q0 20 5 9l2 3q5-5 3-11 8 4 7 10l3-3q4 12-8 14Z','M12 20q-5-2 1-9 5 7-1 9Z',''],
 bolt:['#facc15','M13 1L3 14h7l-1 9L22 9h-8l3-8Z','M13 5l-6 7h4Z',''],
 trophy:['#fbbf24','M6 3h12v2h5q0 8-7 9l-3 2v3h5v3H6v-3h5v-3l-3-2Q1 13 1 5h5Z','M9 5h3v8L9 9Z','M6 6l1 5m11-5-1 5'],
 skull:['#fda4af','M5 17Q0 14 3 7q9-10 18 0 3 7-2 10l-2 1v4H7v-4Z','M5 8l7-4 6 4Z','M7 12l2 1m8-1-2 1m-5 6v2m4-2v2'],
 star:['#fde047','M12 1l3 7 8 1-6 6 2 7-7-4-7 4 2-7-6-6 8-1Z','M12 5v8l-7-3 5-1Z',''],
 job:['#5eead4','M2 7h5V3h10v4h5v14H2Z','M4 9h16v3l-8 3-8-3Z','M9 7h6m-3 6v3'],
 sun:['#fbbf24','M12 1l3 4 5-1-1 5 4 3-4 3 1 5-5-1-3 4-3-4-5 1 1-5-4-3 4-3-1-5 5 1Z','M12 7a5 5 0 1 0 .01 0Z',''],
 sunset:['#fb923c','M2 15a10 10 0 0 1 20 0ZM4 18h16v2H4Z','M6 13q6-12 12 0Z',''],
 moon:['#a78bfa','M15 2a10 10 0 1 0 7 14Q9 18 15 2Z','M16 8h5l-3-3v6Z',''],
 neon:['#22d3ee','M3 20L9 3h4l3 10 3-10h4l-6 17h-4L9 10 7 20Z','M9 5h3l-1 5Z',''],
 jump:['#86efac','M2 11l10-9 10 9h-6v8H8v-8Z','M12 5l-5 5h5Z','M5 22h14'],
 scan:['#7dd3fc','M1 12Q12-3 23 12 12 27 1 12Z','M12 7a5 5 0 1 0 .01 0Z','M12 11v2'],
 portal:['#c084fc','M12 1a9 11 0 1 0 .01 0Z','M12 5a5 7 0 1 0 .01 0Z','M12 9v6'],
 freeze:['#7dd3fc','M12 1l9 5.5v11L12 23l-9-5.5v-11Z','M12 4l5 3-5 3-5-3Z','M12 8v10M8 10.5l8 5M16 10.5l-8 5'],
 sword:['#cbd5e1','M21 2l-1 6-9 9-4-4 9-9Z','M19.5 3.500l-1 3-7.500 7.500-1-1Z','M5 12l7 7M8 16l-5 5'],
 rocket:['#f472b6','M12 1q6 5 5 12l3 4-1 4-4-2H9l-4 2-1-4 3-4Q6 6 12 1Z','M12 4q3 4 2 9h-4Q9 8 12 4Z','M12 8v.1M10 22h4'],
 pad:['#818cf8','M6 6h12q5 1 5 9 0 5-3 5-2 0-4-4H8q-2 4-4 4-3 0-3-5 0-8 5-9Z','M5 8h14l1 5H4Z','M8 8.500v4M6 10.500h4M15 9.500v.1M18 11.500v.1'],
 palette:['#f59e0b','M12 2a10 10 0 1 0 1 20q3-1 1-4-1-3 3-3h3q2 0 2-4Q21 2 12 2Z','M12 4Q5 4 4 11q8-1 12-5Z','M7 12v.1M9 7.500v.1M14 6.500v.1M18 10v.1'],
 quill:['#2dd4bf','M21 2Q7 3 6 16l-4 6 6-4Q20 17 21 2Z','M18 5Q10 7 9 14q7-1 9-9Z','M4 20L15 9'],
 switch:['#34d399','M7 5h10a7 7 0 0 1 0 14H7A7 7 0 0 1 7 5Z','M16 8a4 4 0 1 0 .01 0Z','']
};
const alias:Record<string,string>={ '🌀':'portal','🔘':'switch','🔍':'scan','🌃':'neon','🌆':'neon','🌌':'neon','🦉':'owl','🤖':'bot','🐉':'dragon','🐱‍🚀':'cat','🧙‍♂️':'mage','💎':'gem','❤':'heart','❤️':'heart','🔥':'fire','⚡':'bolt','🏆':'trophy','💀':'skull','☀️':'sun','🌅':'sunset','🌙':'moon','🦘':'jump','🧊':'freeze','💥':'fire','💔':'heart','🧙':'mage','🦊':'cat','🚀':'jump','🎮':'bot','🎨':'portal','✍️':'job','🛡️':'heart','⚔️':'sword','👻':'mage','💡':'sun','♾️':'switch','🗝️':'job','⚑':'job'};
export function StudioIcon({name,size='1.2em'}:{name:string;size?:number|string}){
 const key=alias[name]??name;
 const [color,shape,light,detail]=art[key]??art.star;
 const id='studio'+React.useId().replace(/[^a-z0-9]/gi,'');
 return <svg role="img" aria-label={key} width={size} height={size} viewBox="0 0 24 24" style={{display:'inline-block',verticalAlign:'middle',flexShrink:0}}>
 <defs><linearGradient id={id} x2="25%" y2="100%"><stop stopColor={color}/><stop offset="1" stopColor={color} stopOpacity=".65"/></linearGradient></defs>
 <path d={shape} fill={'url(#'+id+')'} stroke={color} strokeLinejoin="round"/><path d={light} fill="#fff" opacity=".8"/><path d={detail} stroke="#0a1628" strokeWidth="1.7" strokeLinecap="round" fill="none"/></svg>
}
export function StudioText({text}:{text:string}){
 return <>{text.split(/(\p{Extended_Pictographic}\uFE0F?(?:\u200d\p{Extended_Pictographic}\uFE0F?)*)/gu).map((s,i)=>i%2?<StudioIcon key={i} name={s}/>:s)}</>;
}
