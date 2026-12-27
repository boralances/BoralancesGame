import {useEffect,useSyncExternalStore} from 'react';
import type {Reader} from '@/data/lessons/liveCoach';

const channels=new Map<string,Reader>();
const subs=new Set<()=>void>();
const subscribe=(cb:()=>void)=>{subs.add(cb);return ()=>{subs.delete(cb)}};
const notify=()=>subs.forEach(fn=>fn());
export function useReport(track:string,read:Reader,deps:React.DependencyList){
 useEffect(()=>{
  channels.set(track,read);notify();
  return ()=>{if(channels.get(track)===read){channels.delete(track);notify()}};
  // Only meaningful editor changes should wake the coach.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },deps);
}
/** One-off read for event handlers. Components subscribe with useReportReader. */
export const currentReader=(track:string)=>channels.get(track);
export function useReportReader(track:string){
 return useSyncExternalStore(subscribe,()=>track==='blueprints'&&channels.get('course')||channels.get(track),()=>undefined);
}
/** Marks the target. `reveal` also scrolls it into view inside its panel. */
export function useGuide(target:string,wrong:boolean,reveal:boolean){
 useEffect(()=>{
  if(!target)return;
  const selector=target.split('|').map(t=>t==='pane'?'.react-flow__pane':'[data-guide="'+CSS.escape(t)+'"]').join(',');
  const marked=new Set<Element>();
  const update=()=>document.querySelectorAll(selector).forEach(el=>{
   if(marked.has(el))return;
   marked.add(el);el.setAttribute('data-guided',wrong?'fix':'next');
   if(reveal&&!el.closest('.react-flow')&&!['editor','program'].includes(target)){
    for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){
     if(!/(scroll|auto)/.test(getComputedStyle(p).overflowY))continue;
     const r=el.getBoundingClientRect(),b=p.getBoundingClientRect();
     if(r.top<b.top||r.bottom>b.bottom)p.scrollTop+=r.top-b.top-p.clientHeight/2;
     break;
    }
   }
  });
  update();
  const observer=new MutationObserver(update);
  observer.observe(document.body,{childList:true,subtree:true});
  return ()=>{observer.disconnect();marked.forEach(el=>el.removeAttribute('data-guided'))};
 },[target,wrong,reveal]);
}
