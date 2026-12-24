'use client';
import {useState,type DragEvent} from 'react';
import {ChevronLeft,ChevronRight,GripVertical,TriangleAlert} from 'lucide-react';
import {today,plus,day} from '../lib/studio/seo-board';
import './content-calendar.css';

export type Entry={id:string;date:string;mode:string;title:string;board:string;keyword:string;status?:string;locked?:boolean;taskType?:'SEO'|'GEO';channel?:string};
type Mode='系列'|'月'|'周'|'日'|'列表';
type Props={
 entries:Entry[];date:string;move:(d:string)=>void;open:(e:Entry)=>void;
 reschedule?:(entry:Entry,newDate:string)=>void;preview?:boolean;animate?:boolean;conflicts?:string[];initialMode?:Mode;
};
const weekdays=[...'一二三四五六日'];
const dayIndex=(date:string)=>(new Date(date).getUTCDay()+6)%7;
const monday=(date:string)=>plus(date,-dayIndex(date));
const short=(d:string)=>Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日';
const monthLabel=(s:string)=>s.slice(0,4)+'年'+Number(s.slice(5,7))+'月';
const range=(a:string,b:string)=>a.slice(0,4)+'年'+short(a)+' – '+(a.slice(0,4)===b.slice(0,4)?'':b.slice(0,4)+'年')+short(b);
const entryKey=(e:Entry)=>e.board+':'+e.id;

export function ContentCalendar({entries,date,move,open,reschedule,preview,animate,conflicts=[],initialMode}:Props){
 const series=preview||initialMode==='系列';
 const modes:Mode[]=series?['系列','月','周','日','列表']:['月','周','日','列表'];
 const [mode,setMode]=useState<Mode>(initialMode||(series?'系列':'月'));
 const [dragging,drag]=useState<Entry>(),[target,aim]=useState('');
 const now=today(),current=day(date)?date:now;
 const sorted=entries.filter(e=>day(e.date)).sort((a,b)=>a.date.localeCompare(b.date));
 const byDate=new Map<string,Entry[]>(),order=new Map<Entry,number>();
 sorted.forEach((e,i)=>{
  if(!byDate.has(e.date))byDate.set(e.date,[]);
  byDate.get(e.date)!.push(e);
  order.set(e,i);
 });
 const conflict=new Set(conflicts);
 const month=current.slice(0,7),first=month+'-01';
 // Group by calendar weeks, independent of browser timezone. The first six
 // weekly releases stay together even when the year changes.
 const anchor=monday(sorted[0]?.date||current),last=sorted[sorted.length-1]?.date||current;
 const page=current>=anchor&&current<=last?Math.floor((Date.parse(current)-Date.parse(anchor))/(42*86400000)):0;
 const start=mode==='系列'?plus(anchor,page*42):monday(mode==='月'?first:current);
 const endOfMonth=plus(plus(first,32).slice(0,7)+'-01',-1);
 const end=mode==='系列'?last:mode==='月'?endOfMonth:start;
 const count=Math.min(6,Math.floor((Date.parse(end)-Date.parse(start))/(7*86400000))+1);
 const weeks=Array.from({length:count},(_,i)=>Array.from({length:7},(_,j)=>plus(start,i*7+j)));
 const finish=plus(start,count*7-1);
 const inspect=(d:string)=>{move(d);setMode('日')};
 function adjacent(n:number){
  if(mode==='系列')return plus(start,42*n);
  if(mode==='月')return plus(first,n<0?-1:32).slice(0,7)+'-01';
  return plus(current,n*(mode==='周'?7:1));
 }
 const heading=mode==='系列'||mode==='周'?range(start,finish):mode==='日'?current.slice(0,4)+'年'+short(current)+' 周'+weekdays[dayIndex(current)]:monthLabel(current);
 function reset(){drag(undefined);aim('')}
 function over(ev:DragEvent,d:string){
  if(!dragging||!day(d))return;
  ev.preventDefault();ev.dataTransfer.dropEffect='move';if(target!==d)aim(d);
 }
 function drop(ev:DragEvent,d:string){
  if(!dragging||!day(d))return;
  ev.preventDefault();
  reset();
  if(dragging.date!==d&&!dragging.locked)reschedule?.(dragging,d);
 }
 function eventButton(e:Entry,kind:'marker'|'card'|'row'){
  const i=order.get(e)!,canMove=!!reschedule&&!e.locked&&mode!=='列表'&&mode!=='日';
  const marker=kind==='marker',warning=!(e.mode==="复盘"||e.mode==="内链")&&conflict.has(e.date);
  const type=e.taskType||'SEO';
  const title=[type,e.date,e.keyword,e.mode,e.channel,e.title,e.status,warning?'当天另有发布任务':''].filter(Boolean).join(' · ');
  return <button key={entryKey(e)} type="button" aria-label={marker?'第'+(i+1)+'篇 · '+title:title} title={title}
    className={'schedule-item schedule-'+kind} data-entry={entryKey(e)}
    data-dragging={dragging===e} data-animate={!!animate} tabIndex={marker?-1:undefined}
    style={animate?{animationDelay:i*Math.min(120,1100/sorted.length)+'ms'}:undefined}
    draggable={canMove} onDragStart={ev=>{
     if(!canMove||ev.currentTarget.matches(':disabled')){ev.preventDefault();return}
     ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('application/x-campaign-entry',entryKey(e));drag(e);
    }} onDragEnd={reset} onClick={()=>open(e)}>
    {series&&kind!=='card'&&<span className="schedule-seq">{i+1}</span>}
    {!marker&&<>
      {kind==='row'&&<time dateTime={e.date}>{mode==='列表'?e.date:short(e.date)}<span>周{weekdays[dayIndex(e.date)]}</span></time>}
      <span className="schedule-copy">
       <span><span className="inna-task-kind" data-kind={type}>{type}</span>{kind==='card'&&e.mode==='优化'&&'优化 · '}{e.title}</span>
       {kind==='row'&&<span className="schedule-meta">{[!series&&e.keyword,e.mode,type==='GEO'&&e.channel,e.status].filter(Boolean).join(' · ')}</span>}
      </span>
      {warning&&<span className="schedule-warning"><TriangleAlert size={14} aria-hidden="true"/>{kind==='row'&&'同日有其他任务'}</span>}
      {kind==='row'&&canMove&&<GripVertical size={15} aria-hidden="true" className="schedule-handle"/>}
    </>}
   </button>
 }
 function cell(d:string){
  const events=byDate.get(d)||[],markers=mode==='系列';
  const shown=mode==='周'?events:events.slice(0,2);
  const geo=events.filter(e=>e.taskType==='GEO').length;
  const types=[{kind:'SEO',count:events.length-geo},{kind:'GEO',count:geo}].filter(t=>t.count);
  return <div key={d} className="schedule-cell" data-date={d} data-target={target===d}
    data-muted={mode==='月'&&!d.startsWith(month)}
    onDragEnter={ev=>over(ev,d)} onDragOver={ev=>over(ev,d)} onDragLeave={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget as Node|null))aim('')}}
    onDrop={ev=>drop(ev,d)}>
    <button type="button" className="schedule-date" aria-current={d===now?'date':undefined}
     disabled={!day(d)} aria-label={d+'，'+events.length+'项'} title={d} onClick={()=>inspect(d)}>
     {mode==='周'&&<span className="schedule-weekday">周{weekdays[dayIndex(d)]} </span>}
     {d.endsWith('-01')?Number(d.slice(5,7))+'/1':Number(d.slice(-2))}
    </button>
    <div className="schedule-slots">{shown.map(e=>eventButton(e,markers?'marker':'card'))}
     {events.length>shown.length&&<button type="button" className="schedule-more" onClick={()=>inspect(d)}>+{events.length-shown.length}</button>}
    </div>
    {mode==='月'&&events.length>0&&<button type="button" className="schedule-count" aria-label={'查看'+d+'的'+types.map(t=>t.kind+' '+t.count+'项').join('、')+(conflict.has(d)?'，同日有其他任务':'')} onClick={()=>inspect(d)}>
     {types.map(t=><span key={t.kind} className="inna-task-kind" data-kind={t.kind}>{t.kind}{t.count>1&&<span>{t.count}</span>}</span>)}
     {conflict.has(d)&&<TriangleAlert size={11} aria-hidden="true"/>}
    </button>}
   </div>;
 }
 const agenda=mode==='日'?byDate.get(current)||[]:sorted;
 return <section className="schedule" aria-label="发布日历" data-mode={mode}>
  <div className="schedule-bar">
   {mode!=='列表'?<>
    {mode!=='系列'&&<button type="button" onClick={()=>move(now)}>今天</button>}
    {(mode!=='系列'||page>0||finish<last)&&<div className="schedule-nav">
     <button type="button" disabled={mode==='系列'?page===0:!day(adjacent(-1))} aria-label={mode==='系列'?'前六周':'上一'+mode} onClick={()=>move(adjacent(-1))}><ChevronLeft size={16}/></button>
     <button type="button" disabled={mode==='系列'?finish>=last:!day(adjacent(1))} aria-label={mode==='系列'?'后六周':'下一'+mode} onClick={()=>move(adjacent(1))}><ChevronRight size={16}/></button>
    </div>}
    <span aria-live="polite">{heading}</span>
   </>:<span>全部排期 · {sorted.length} 项</span>}
   <div className="schedule-modes" role="group" aria-label="日历视图">{modes.map(m=>
    <button key={m} type="button" aria-pressed={mode===m} onClick={()=>setMode(m)}>{m}</button>
   )}</div>
  </div>
  {mode==='日'||mode==='列表'?<div className="schedule-list">
   {agenda.length?agenda.map(e=>eventButton(e,'row')):<div className="schedule-empty">{mode==='日'?'当天暂无发布任务':'暂无已排期文章'}</div>}
  </div>:<div className="schedule-grid">
   <div className="schedule-head">{weekdays.map(d=><span key={d}>周{d}</span>)}{mode==='系列'&&<span>计划发布</span>}</div>
   {weeks.map(week=><div className="schedule-week" key={week[0]}>
    {week.map(cell)}
    {mode==='系列'&&<div className="schedule-agenda">{week.flatMap(d=>byDate.get(d)||[]).map(e=>eventButton(e,'row'))}</div>}
   </div>)}
  </div>}
 </section>;
}
