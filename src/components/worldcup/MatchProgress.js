import React from 'react';
import {worldcupProgress} from '../../utils/worldcupProgress';
import copy from './worldcupFlowCopy.json';
import './worldcupFlow.css';
export default function MatchProgress({lang,bracket,index,pendingWinners,history,roundLabel,tournamentLabel}){
 const t=copy[lang]||copy.en;
 const {completed,total,percent}=worldcupProgress(bracket,index,pendingWinners,history);
 const size=bracket.reduce((sum,pair)=>sum+Number(!!pair?.[0])+Number(!!pair?.[1]),0)+pendingWinners.filter(Boolean).length;
 const match=bracket.slice(0,index+1).filter(pair=>pair?.[0]&&pair?.[1]).length;
 const stage=size===2?t.final:roundLabel(size);
 const detail=t.progress.replace('{done}',String(completed)).replace('{total}',String(total));
 const remaining=t.remaining.replace('{n}',String(total-completed));
 const progress=Math.min(completed<total?99:100,Math.round(percent))+'%';
 return <section className="worldcup-match-progress" dir={lang==='ar'?'rtl':'ltr'}>
  <div className="worldcup-progress-stage" aria-live="polite">{stage}</div>
  <div className="worldcup-progress-head">
   <span><b>{size===2?tournamentLabel:t.matchNumber.replace('{number}',String(match))} · </b>{detail}</span>
   <strong>{remaining} · <bdi dir="ltr">{progress}</bdi></strong>
  </div>
  <div className="worldcup-progress-track" role="progressbar" aria-label={tournamentLabel+' · '+t.progressLabel} aria-valuemin={0} aria-valuemax={Math.max(1,total)} aria-valuenow={completed} aria-valuetext={[stage,detail,remaining,progress].join(' · ')}><span style={{width:percent+'%'}}/></div>
 </section>;
}
