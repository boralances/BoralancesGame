'use client';
import React,{useState} from 'react';
import {ChevronLeft,ChevronRight,ChevronDown,ChevronUp,RotateCcw} from 'lucide-react';
import {useReportReader,useGuide} from './liveFeed';
import type {LessonChallenge} from '@/data/lessons/types';
import {useLabels} from '@/lib/i18n';
import Sprout from '@/components/icons/Sprout';
import type {Cue} from '@/data/lessons/coachSteps';

export function StepCoach({steps,track,brief,compact=false,challenge}:{challenge?:LessonChallenge;steps:Cue[];track:string;brief?:string;compact?:boolean}){
 const {t}=useLabels();
 const read=useReportReader(track);
 const live=read?.(challenge,steps);
 const [page,turn]=useState<number|null>(null);
 const auto=live?.index;
 React.useEffect(()=>{turn(null);show(false)},[auto]);
 const [hidden,tuck]=useState(false);
 const [all,show]=useState(false);
 const follow=page===null&&!!live&&!all;
 useGuide(follow&&!hidden?live.target:'',!!live?.wrong);
 const i=Math.min(page??auto??0,steps.length-1);
 if(i<0)return null;
 const final=i===steps.length-1;
 const label=({coding:'Code',blender:'Modeling',blueprints:'Blueprint',quest:'Quest'} as Record<string,string>)[track]??'Studio';
 const name=t(label+' coach');
 return <section aria-label={name} className={'step-coach'+(compact?' coach-narrow':'')} data-track={track} data-folded={hidden}>
   <div className="coach-bar">
     <button className="coach-face" aria-label={t(hidden?'Show coach':'Hide coach')} aria-expanded={!hidden} onClick={()=>tuck(!hidden)}>
       <Sprout size={hidden?28:46} happy={final&&!live?.wrong} mood={live?.wrong?'care':final?'party':'idle'}/>{hidden?<ChevronDown size={14}/>:<ChevronUp size={14}/>}
     </button>
     <div className="coach-copy" aria-live="polite">
       <div className="coach-name"><span>{name} · {i+1}/{steps.length}</span><strong>{all?t('Full task'):steps[i].title}</strong></div>
       {!hidden&&follow&&live.observation&&<div className="text-sm text-teal-200 leading-5 break-words">{live.observation}</div>}
       {!hidden&&<div className="coach-task" data-fix={follow&&live.wrong} key={String(all)+i}>{all?brief:follow?live.note:steps[i].body}</div>}
     </div>
     {!hidden&&<div className="coach-paging">
       {live&&<button title="Follow my work" aria-pressed={follow} onClick={()=>{turn(null);show(false)}}>{t(follow?'Live':'Follow')}</button>}
       {brief&&<button aria-pressed={all} onClick={()=>show(!all)}>{t(all?'Steps':'Task')}</button>}
       <button aria-label={t('Previous coach step')} disabled={!i} onClick={()=>{show(false);turn(i-1)}}><ChevronLeft size={16}/></button>
       <button className="coach-go" aria-label={t(final?'Review coach steps':'Next coach step')} onClick={()=>{show(false);turn(final?0:i+1)}}>{final?<><RotateCcw size={14}/> {t('Review')}</>:<>{t('Next')} <ChevronRight size={15}/></>}</button>
     </div>}
   </div>
   {!hidden&&<div className="coach-meter"><div style={{width:100*(i+1)/steps.length+'%'}}/></div>}
 </section>
}
