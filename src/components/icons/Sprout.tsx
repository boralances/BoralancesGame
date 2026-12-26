import React from 'react';

export default function Sprout({happy=false,size=60,mood=happy?'party':'idle'}:{happy?:boolean;size?:number;mood?:'idle'|'care'|'party'|'sleep'}){
 return <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true" className="kc-sprout" data-mood={mood}>
  <ellipse cx="40" cy="72" rx="29" ry="5" fill="#080e1b" opacity=".5"/>
  <path stroke="#8ad9ab" strokeWidth="4" d="M40 25Q43 13 31 10"/>
  <path fill="#c0e988" d="M39 17Q22 22 17 5Q35 2 39 17"/>
  <path fill="#68d7a7" d="M40 18Q43 2 61 6Q55 20 40 18"/>
  <rect x="11" y="20" width="58" height="51" rx="21" fill="#dc7654"/>
  <rect x="10" y="18" width="60" height="48" rx="21" fill="#ffb488"/>
  <rect x="15" y="24" width="50" height="35" rx="16" fill="#302c42"/>
  <path d="M19 25Q24 21 34 22" stroke="#ffe0ba" strokeWidth="3" strokeLinecap="round" fill="none"/>
  <g fill="none" strokeLinecap="round">
   <path className="sprout-eyes" d={mood==='sleep'?'M24 40q5 5 10 0M46 40q5 5 10 0':happy?'M25 40q4-8 8 0M47 40q4-8 8 0':'M29 36v5M51 36v5'} stroke="#fff8dc" strokeWidth="4"/>
   <path d={mood==='care'?'M35 50q5-6 10 0':mood==='sleep'?'M37 49h6':'M35 46q5 6 10 0'} stroke="#fff8dc" strokeWidth="2.6"/>
   <path d="M22 46h4M54 46h4" stroke="#fb857e" strokeWidth="3"/>
  </g>
  <ellipse cx="10" cy="56" rx="6" ry="8" fill="#ffd1a4"/>
  {mood==='party'&&<path d="M68 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="#ffe08a"/>}
  {mood==='care'&&<path d="M65 26c-9-7-13-15-6-16 3-1 5 1 6 3 2-4 6-5 9-2 4 5-3 11-9 15" fill="#fb7185"/>}
  <ellipse className="sprout-arm" cx="70" cy={happy?41:55} rx="6" ry="8" fill="#ffd1a4"/>
 </svg>
}
