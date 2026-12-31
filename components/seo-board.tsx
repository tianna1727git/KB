'use client';
import {useEffect,useId,useState,useRef} from 'react';
import {editorialTask,seoGenres} from '../lib/studio/seo-editorial-task.mjs';
import {ChevronDown,ChevronRight,LoaderCircle,ArrowLeft,Check,RotateCcw} from 'lucide-react';
import {reviewEvents,parseReviewId} from '../lib/studio/seo-review.mjs';
import {SeoReview} from './seo-review';
import {ContentCalendar,type Entry} from './content-calendar';
import {conflictDates,moveDate} from '../lib/studio/schedule';
import {issue,dependencyIssue,official,publishedURL,today,type Board,type Work} from '../lib/studio/seo-board';
import {articleReader,readerLabel} from '../lib/studio/article-reader.mjs';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {holidays} from '../lib/studio/publication-days.mjs';
import {PlacementChoice} from './plan-placement';
import {ScheduleEntry} from './schedule-entry';
import {ScheduleSetup,sortedWork,dayRange} from './schedule-setup';
import {UIFeedback} from './ui-feedback';
import './seo-board.css';
type Row=Record<string,any>;
type Props={calendarTarget?:{board:string;item?:string};onOpenTask?:(id:string)=>void;onConfirmed?:(board:Board)=>void;onScheduleChange?:()=>void;
 stop:React.MutableRefObject<boolean>;initial?:Board;request:(key:string,body:Row,signal?:AbortSignal)=>Promise<Row>;onTask:(t:Row)=>void;modelReady:boolean;busy:(v:string)=>void;reading:(v:string)=>void;dirty:(v:boolean)=>void};
const fields=[['title','文章标题',200],['intent','搜索意图',300],['angle','核心问题',500],['secondaryKeywords','次级关键词',400],['outline','文章结构',1800],['brand','品牌切入点',500],['requirements','补充要求',800]] as const;
const views=['任务','日历','复盘'];
function SeoBriefFocus({brief,reader,locked,change}:{brief:Record<string,string>;reader:string;locked:boolean;change:(part:Record<string,string>)=>void}){
 const list=useId(),focus=editorialTask({writingBrief:brief,audience:reader});
 return <div className="sb-focus">
  <div className="sb-grid">
   <label>发布栏目（可选）
    <input list={list} readOnly={locked} maxLength={50} value={brief.section||''} placeholder="选择或输入栏目名称" onChange={e=>change({section:e.target.value})}/>
    <datalist id={list}>{['跨境电商学院','博客 · 跨境趋势','博客 · 引领者观','博客 · 外汇前瞻','博客 · 跨境收付','产品指南','客户案例'].map(name=><option key={name} value={name}/>)}</datalist>
   </label>
   <label>主稿型<span className="launch-select">
    <select disabled={locked} value={brief.genre||''} onChange={e=>change({genre:e.target.value})}>
     <option value="">按搜索意图匹配</option>{seoGenres.map(genre=><option key={genre}>{genre}</option>)}
    </select><ChevronDown size={16} aria-hidden="true"/>
   </span></label>
  </div>
  <dl aria-live="polite">
   <dt>专业视角</dt><dd>{focus.perspective}</dd>
   <dt>验收重点</dt><dd>{focus.suggestedGenre&&<strong>建议稿型：{focus.suggestedGenre}。 </strong>}{focus.acceptance}</dd>
  </dl>
 </div>;
}
const scrollTop=()=>document.querySelector('.inna-main')?.scrollTo(0,0);
const stateFor=(w:Work,t?:Row)=>w.published?'已发布':(w.date&&w.date<today()?'已逾期 · ':'')+
 (t?.status||(w.brief?'Brief待确认':'待生成Brief'));
function eventList(list:Row[]):Entry[]{
 return list.filter(b=>b.confirmed).flatMap(b=>(b.events||[]).map((v:Row)=>({...v,board:b.id,keyword:b.keyword,taskType:b.taskType||'SEO',
  status:(v.overdue?'已逾期 · ':'')+(v.status||'')})));
}
function overlaps(events:Entry[]){
 const occupied=new Set<string>(),clashes=new Set<string>();
 for(const {date} of events){if(occupied.has(date))clashes.add(date);occupied.add(date)}
 return [...clashes];
}
function GenerationCount({count}:{count:number}){
 const [shown,show]=useState(1);
 useEffect(()=>{
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){show(count);return}
   const id=window.setInterval(()=>show(n=>{if(n+1>=count)window.clearInterval(id);return Math.min(n+1,count)}),Math.min(120,1100/count));
   return ()=>window.clearInterval(id);
 },[count]);
 return <span>{shown<count?'正在安排'+shown+'/'+count+'篇':'已安排'+count+'篇'}</span>;
}
export function SeoBoard({initial,calendarTarget,onOpenTask,onConfirmed,onScheduleChange,request,onTask,modelReady,busy,reading,dirty,stop}:Props){
 const [board,set]=useState(initial),[list,setList]=useState<Row[]>([]);
 const [filter,setFilter]=useState('全部');
 const [legacy,setLegacy]=useState<Row>();
 const [tasks,setTasks]=useState<Row[]>([]);
 const [tab,view]=useState(1),[date,move]=useState(today),[overview,browse]=useState(today),[picked,pick]=useState<string[]>([]);
 const [focus,highlight]=useState('');
 const [preview,show]=useState<Board>();
 const [configuring,configure]=useState(false);
 const [generation,animate]=useState(0);
 const [detail,inspect]=useState('');
 const [welcome,welcomeSet]=useState(false);
 const [undo,remember]=useState<Work[]>();
 const [err,error]=useState(''),[status,msg]=useState(''),[changed,mark]=useState(false);
 const [failed,failures]=useState<string[]>([]),[progress,notify]=useState('');
 const lock=useRef(false);
 const pendingRead=useRef<AbortController|null>(null);
 function flag(v:boolean){mark(v);dirty(v);}
 async function run(label:string,fn:()=>Promise<void>,read?:AbortController){
  if(lock.current)return;
  const report=read?reading:busy;
  pendingRead.current=read??null;
  lock.current=true;stop.current=false;error('');msg('');notify(label);report(label);
  try{await fn()}catch(e){
   if(!read?.signal.aborted)error(e instanceof Error?e.message:'操作失败，请重试');
  }finally{
   if(!read?.signal.aborted){pendingRead.current=null;notify('');report('');lock.current=false;}
  }
 }
 function runRead(label:string,fn:(signal:AbortSignal)=>Promise<void>){
  const controller=new AbortController();
  return run(label,()=>fn(controller.signal),controller);
 }
 async function fetchList(signal?:AbortSignal){
  const result=await request('seoBoards',{},signal);
  signal?.throwIfAborted();
  if(!Array.isArray(result.items))throw Error('无法读取已有排期，请重试。');
  setList(result.items);
  return eventList(result.items);
 }
 async function fetchLegacy(v:Board,signal:AbortSignal){
  if(!v.confirmed&&v.items.some(w=>w.mode==='待核对')){
   const inventory=await request('seoInventory',{},signal);
   signal.throwIfAborted();
   setLegacy(inventory);
  }
 }
 async function load(signal:AbortSignal){
  if(calendarTarget)await open(signal,calendarTarget.board,calendarTarget.item);
  else if(initial?.confirmed)await open(signal,initial.id);
  else if(initial)await fetchLegacy(initial,signal);
  else await fetchList(signal);
 }
 useEffect(()=>{
  void runRead('正在读取发布日历…',load);
  return ()=>{
   if(!pendingRead.current)return;
   pendingRead.current.abort();
   pendingRead.current=null;lock.current=false;reading('');
  };
 },[]);
 async function open(signal:AbortSignal,id:string,item?:string){
  const {board:b,tasks:t}=await request('seoBoardOpen',{id},signal);
  signal.throwIfAborted();
  setLegacy(undefined);
  await fetchLegacy(b,signal);
  if(initial?.confirmed||calendarTarget)await fetchList(signal);
  signal.throwIfAborted();
  set(b);highlight('');setTasks(t||[]);view(1);pick([]);failures([]);flag(false);
  configure(false);show(undefined);welcomeSet(false);remember(undefined);animate(0);
  move(b.items.find((w:Work)=>w.article.id===item)?.date||sortedWork(b.items)[0]?.date||b.config.start);
  if(item&&parseReviewId(item)){view(2);highlight(item);inspect('')}else inspect(item||'');scrollTop();
 }
 function locate(id:string){
  view(0);highlight(id);pick([]);inspect('');
  requestAnimationFrame(()=>document.getElementById('sb-'+id)?.scrollIntoView({block:'center'}));
 }
 const events=eventList(list);
 // A dashboard drag edits only the referenced date, using a fresh revision.
 function dragGlobal(e:Entry,next:string){
  void run('正在保存新日期…',async()=>{
   const {board:v}=await request('seoBoardOpen',{id:e.board}) as {board:Board};
   const w=v.items.find(w=>w.article.id===e.id);
   if(!v.confirmed||!w||w.date!==e.date){await fetchList();throw Error('排期已变化，已刷新日历，请重新拖动。')}
   const items=moveDate(v.items,e.id,next);
   const problem=dependencyIssue(items);
   if(problem)throw Error(problem);
   await request('seoBoardSave',{id:v.id,revision:v.revision,items,config:v.config,confirmed:true});
   onScheduleChange?.();
   browse(next);
   const all=await fetchList();
   msg('已改至'+next+(all.filter(x=>x.date===next).length>1?' · 当天另有发布任务':''));
  });
 }
 const visible=filter==='全部'?list:list.filter(b=>(b.taskType||'SEO')===filter);
 const filtered=filter==='全部'?events:events.filter(e=>e.taskType===filter);
 const pending=visible.filter(b=>!b.confirmed);
 const feedback=<>{progress&&<div role="status" className="sb-wait"><LoaderCircle size={16}/>{progress}</div>}
 {err&&<UIFeedback tone="error" onDismiss={()=>error('')}>{err}</UIFeedback>}{status&&<small role="status">{status}</small>}</>;
 if(!board)return <div className="sb">{feedback}
   <div className="sb-line sb-heading">
    <div className="term-filters" role="group" aria-label="内容类型">{['全部','SEO','GEO'].map(type=>
     <button type="button" key={type} aria-pressed={type===filter} onClick={()=>setFilter(type)}>{type}</button>)}</div>
    {!!pending.length&&<button className="sb-text" onClick={()=>document.querySelector('.sb-plans')?.scrollIntoView({block:'center'})}>
     {pending.length}个系列待确认<ChevronRight size={14}/></button>}
   </div>
   <ContentCalendar entries={[...filtered,...visible.flatMap(b=>reviewEvents(b,today()))]} conflicts={overlaps(events)} reschedule={dragGlobal} date={overview} move={browse} open={v=>runRead('正在打开…',signal=>open(signal,v.board,v.id))}/>
   {!progress&&<div className="sb-line"><span data-guide={visible.length?'series':undefined}>内容系列 · {visible.length}个</span>
    <small>{filtered.length?'拖动文章可改期，点击查看任务及Brief。':'暂无已排期文章'}</small></div>}
   <div className="inna-list-panel sb-plans"><div className="table-wrap">
    <table className="inna-records" aria-label="内容规划列表">
     <thead><tr><th scope="col">主题</th><th scope="col">文章数</th><th scope="col">状态</th><th scope="col">更新日期</th><th scope="col">操作</th></tr></thead>
     <tbody>{visible.map(b=><tr key={b.id} onClick={()=>{if(!progress)void runRead('正在打开…',signal=>open(signal,b.id))}}>
       <td title={b.keyword}><span className="inna-task-kind" data-kind={b.taskType||'SEO'}>{b.taskType||'SEO'}</span>{b.keyword}</td>
       <td>{b.total}</td><td>{!b.confirmed?'待确认':b.events?.length?'已排期':'已保留'}</td>
       <td><time dateTime={b.updated}>{b.updated.slice(0,10)}</time></td>
       <td><button type="button" aria-label={'查看：'+b.keyword} disabled={!!progress}>{b.confirmed?'查看':'继续'}<ChevronRight aria-hidden="true" size={14}/></button></td>
     </tr>)}
     {!visible.length&&!progress&&!err&&<tr><td colSpan={5}>暂无{filter==='全部'?'':filter}系列。完成内容规划并确认排期后，文章将显示在日历中。</td></tr>}
     </tbody>
    </table>
   </div></div>
   {err&&<button onClick={()=>runRead('正在重试…',load)}>重试</button>}</div>;
 const b=board,{items,config,confirmed}=b;
 const geo=b.taskType==='GEO';
 const queue=sortedWork(items);
 const validation=issue(items,config,confirmed);
 const blocked=preview?dependencyIssue(preview.items):'';
 const reviewing=!confirmed&&items.some(w=>w.mode==='待核对');
 const showSetup=configuring||!confirmed&&!preview;
 const shown=preview||board;
 const ordered=sortedWork(shown.items),dates=ordered.map(w=>w.date);
 const taskFor=(w:Work)=>tasks.find(t=>t.item===w.article.id);
 const entries:Entry[]=ordered.map(w=>({id:w.article.id,board:b.id,keyword:b.keyword,title:w.article.title,mode:w.mode,date:w.date,taskType:b.taskType||'SEO',channel:w.article.geo?.channel,
   locked:!!w.published,status:preview&&!confirmed?'待确认':stateFor(w,taskFor(w))}));
 const conflicts=conflictDates(shown.items,events.filter(e=>e.board!==b.id));
 const current=ordered.find(w=>w.article.id===detail);
 const currentTask=current&&taskFor(current);
 const pendingBrief=queue.filter(w=>!w.published&&!w.brief&&!taskFor(w));
 const targets=pendingBrief.filter(w=>picked.includes(w.article.id));
 const scheduleGuide=geo?'geo-schedule':'seo-schedule';
 const briefGuide=geo?'geo-brief':'seo-brief';
 const guideItem=tab===0&&confirmed&&!showSetup&&!preview
   ?queue.find(w=>!w.published&&w.article.id===focus)
     ??queue.find(w=>w.brief&&!w.published&&!taskFor(w))
     ??pendingBrief[0]??queue.find(w=>taskFor(w))
   :undefined;
 function edit(part:Partial<Board>){set({...b,...part});flag(true);msg('');error('');}
 function patch(w:Work,part:Partial<Work>){edit({items:items.map(i=>i===w?{...w,...part}:i)});}
 function field(label:string,value:string,change:(s:string)=>void,type='text'){
  return <label>{label}<input type={type} value={value} placeholder="请输入" onChange={e=>change(e.target.value)}/></label>;
 }
 async function save(data=b){
  const problem=issue(data.items,data.config,data.confirmed);
  if(problem)throw Error(problem);
  const result=await request('seoBoardSave',{id:b.id,revision:b.revision,items:data.items,config:data.config,confirmed:data.confirmed});
  set(result.board);flag(false);msg('');if(data.confirmed)onScheduleChange?.();
  return result.board as Board;
 }
 const ref=(v:Board,w:Work)=>({keyword:v.keyword,supportSnapshots:v.support,
   briefResearch:{id:v.researchId,boardId:v.id,revision:v.revision,articleId:w.article.id}});
 async function batch(targets:Work[]){
  let latest=changed?await save():b;
  const bad:string[]=[];failures([]);msg('');
  let done=0;
  for(const w of targets){
    if(stop.current)break;
    notify('生成Brief（'+(done+bad.length+1)+'/'+targets.length+'） · '+w.article.title);
    try{
     const r=await request('generateWritingBrief',{...ref(latest,w),previous:w.brief});
     latest={...latest,revision:r.revision,items:latest.items.map(i=>i.article.id===w.article.id?{...i,brief:r.brief}:i)};
     set(latest);done++;
    }catch(e){bad.push(w.article.id);error(e instanceof Error?e.message:'生成失败');failures([...bad]);}
  }
  pick(targets.slice(done+bad.length).map(w=>w.article.id).concat(bad));
  if(done)onScheduleChange?.();
  msg('已保存'+done+'篇Brief'+(bad.length?' · '+bad.length+'篇失败':'')+(stop.current?' · 已停止后续生成':''));
 }
 async function write(w:Work){
  const v=changed?await save():b,article=v.items.find(i=>i.article.id===w.article.id)!;
  const task=await request('createTask',{...ref(v,article),topic:article.brief!.title,audience:readerLabel(articleReader(v.report.campaign,article.article))||v.audience,platform:'官网',
    writingRules:[...(v.report.dialogue||[]).map((t:Row)=>t.user),article.article.geo&&
      '按'+article.article.geo.channel+'的文章体例写作，开篇回答本篇子问题。学习笔记只参考结构和表达，不作为事实依据，不复制原文。',article.brief!.requirements].filter(Boolean).join('\n'),
    confirmedBrief:article.brief,autoProduce:true,titleSelection:true});
  onTask(task);
 }
 function generate(v:Board){
   void run('正在核对本系列与其他系列的发布日…',async()=>{
     await fetchList();
     show(v);configure(false);flag(true);inspect('');welcomeSet(false);remember(undefined);
     animate(i=>i+1);move(sortedWork(v.items)[0].date);scrollTop();
   });
 }
 function confirm(v:Board){
   void run('正在同步日历与任务…',async()=>{
     const fresh=await fetchList();
     const conflictsNow=conflictDates(v.items,fresh.filter(e=>e.board!==v.id));
     if(conflictsNow.some(d=>!conflicts.includes(d))){
       throw Error('日历中有新的同日任务，请核对后再次确认。');
     }
     const updated=await save({...v,confirmed:true});
     if(initial)onConfirmed?.(updated);
     show(undefined);configure(false);remember(undefined);animate(0);
     welcomeSet(!confirmed&&!!ordered.length);view(1);scrollTop();
     msg(ordered.length?'已同步至Calendar和任务列表 · '+ordered.length+'篇':'已保留原文，无需新增任务。');
   });
 }
 function changeDates(next:Work[],undoing=false){
   inspect('');error('');animate(0);
   if(preview){
     remember(undoing?undefined:preview.items);show({...preview,items:next});
     msg(undoing?'已撤销改期':'预览已更新，确认后才会写入日历。');return;
   }
   void run('正在同步新日期…',async()=>{
     await save({...b,items:next});
     remember(undoing?undefined:b.items);msg(undoing?'已撤销改期':'已更新日历和任务日期');
   });
 }
 function drag(e:Entry,next:string){
   if(lock.current)return;
   try{
     changeDates(moveDate(shown.items,e.id,next));
   }catch(cause){error(cause instanceof Error?cause.message:'无法修改日期')}
 }
 function leavePreview(){
   configure(false);show(undefined);flag(false);animate(0);remember(undefined);error('');msg('');
   move(queue[0]?.date||b.config.start);scrollTop();
 }
 function startBrief(rows:Work[]){
   inspect('');remember(undefined);welcomeSet(false);view(0);scrollTop();
   void run('准备生成…',async()=>{await batch(rows);if(rows.length===1)locate(rows[0].article.id)});
 }
 const canAdjust=ordered.some(w=>!w.published);
 const skips=shown.config.rule;
 const excluded=new Set([...(skips?.skip?holidays:[]),...(skips?.excluded||[])]);
 const manualDates=ordered.filter(w=>!w.published&&excluded.has(w.date));
 const count=(mode:string)=>items.filter(w=>w.mode===mode).length;
 return <div className="sb">
  <div className="sb-line sb-heading">
   {!initial&&<button className="sb-text" disabled={changed} onClick={()=>runRead('正在读取日历…',async signal=>{
     await fetchList(signal);set(undefined);inspect('');scrollTop();
   })}><ArrowLeft size={15}/>全部系列</button>}
   <span><span className="inna-task-kind" data-kind={geo?'GEO':'SEO'}>{geo?'GEO':'SEO'}</span><b>{b.keyword}</b>
    <small>{geo?[items.length+'个子问题','新增'+count('新增')+'篇','优化'+count('优化')+'篇',b.audience,b.report.geo?.stage].filter(Boolean).join(' · '):
     <>{items.length}篇内容{b.report.campaign?.readers?.length>1?' · '+b.report.campaign.readers.length+'类读者':''} · 新增{count('新增')} · 优化{count('优化')}{count('保留')?' · 保留'+count('保留'):''}</>}</small></span>
   {confirmed&&!showSetup&&!preview&&<div className="term-filters">{[1,0,2].map(i=>
     <button key={i} data-guide={i===0&&tab===1&&!current&&queue.length&&!(welcome&&pendingBrief.length)?briefGuide:undefined}
       data-guide-text="切换到「任务」，生成或核对写作 Brief。" aria-pressed={tab===i} onClick={()=>{view(i);remember(undefined);welcomeSet(false);msg('')}}>{geo&&i===2?'发布记录':views[i]}</button>)}</div>}
   {changed&&!preview&&!reviewing&&!legacy&&<button className="launch-primary" disabled={!!validation} onClick={()=>run('正在保存…',async()=>{await save();msg('修改已保存')})}>保存修改</button>}
  </div>
  <div className="sb-feedback">{feedback}</div>
  {validation&&<UIFeedback tone="error">{validation}</UIFeedback>}
  {reviewing&&<small data-guide={scheduleGuide} data-guide-text="先核对每篇文章对应的官网页面，再保存分配。">此系列尚未确认官网页面。请先在下方完成剩余{count('待核对')}篇的核对。</small>}
  {legacy&&!confirmed&&!preview&&<>
    {items.map(w=>{
      const fit=planFit(w.article,b.keyword,{...b.report,planning:legacy});
      return <section className="term-panel" key={w.article.id}>
       <span>{w.article.title}</span>
       <small>{fit.reason}</small>
       {fit.site.page&&<a target="_blank" rel="noopener noreferrer" href={fit.site.page.url}>{fit.site.page.title} ↗</a>}
       <PlacementChoice article={w.article} site={fit.site} keyword={b.keyword} pages={legacy.pages}
        choice={w.mode==='待核对'?null:{mode:w.mode,url:w.url}} change={v=>patch(w,v)}/>
      </section>
    })}
    {changed&&<button data-guide={!reviewing?scheduleGuide:undefined} data-guide-text="保存页面分配后，再设置发布日期。" disabled={!!validation} onClick={()=>run('正在保存…',async()=>{await save();if(!reviewing)setLegacy(undefined)})}>保存页面分配</button>}
  </>}
  {reviewing&&!legacy&&err&&<button onClick={()=>runRead('正在核对官网…',signal=>fetchLegacy(b,signal))}>重试</button>}
  {!reviewing&&!legacy&&!queue.length&&<div className="sb-note" data-guide={confirmed?briefGuide:scheduleGuide}
     data-guide-text={confirmed?'已保留原文。本次无需新建写作任务。':'所有选题都保留原文，确认后无需排期或生成 Brief。'}>所选内容均保留原文，无需排期或生成Brief。
   {!confirmed&&<button className="launch-primary" onClick={()=>confirm(b)}>确认保留</button>}</div>}
  {legacy&&!reviewing&&!changed&&!confirmed&&<button data-guide={scheduleGuide} data-guide-text="页面已核对，可以继续设置排期。" onClick={()=>setLegacy(undefined)}>继续排期</button>}
  {!reviewing&&!legacy&&!!queue.length&&showSetup&&
   <ScheduleSetup board={b} initial={preview?.config.rule||b.config.rule} onGenerate={generate}
    onCancel={preview||confirmed?()=>configure(false):undefined}/>}
  {!showSetup&&!!queue.length&&tab===1&&<>
   {welcome&&pendingBrief.length>0&&<section className="sb-line sb-note sb-welcome">
    <span><Check size={16}/>排期已确认<small>{modelReady?'按发布顺序生成，每篇会调用一次模型。':'配置模型后可生成Brief。'}</small></span>
    <button className="launch-primary" data-guide={!current?briefGuide:undefined}
      data-guide-text={!modelReady?'请先在设置中配置模型，再生成 Brief。':undefined} disabled={!modelReady} onClick={()=>startBrief(pendingBrief.slice(0,1))}>生成首篇Brief</button>
    {pendingBrief.length>1&&<button disabled={!modelReady} onClick={()=>startBrief(pendingBrief)}>生成全部Brief · {pendingBrief.length}</button>}
    <button className="sb-text" onClick={()=>welcomeSet(false)}>稍后生成</button>
   </section>}
   <div className="sb-line sb-calendar-header">
    <span data-guide={preview&&!current?scheduleGuide:undefined}
      data-guide-text={blocked?'请先调整前置文章的日期，再确认排期。':'核对日期和同日任务，再确认排期。加入日历不会自动发布。'}>{preview?<><b>排期预览</b> · <GenerationCount key={generation} count={queue.length}/></>:dayRange(dates)}
     <small>{canAdjust?'拖动文章改期，点击可交换日期或调整后续排期。':'本系列已全部发布。'}</small>
    </span>
    {!!undo&&<button className="sb-text" onClick={()=>changeDates(undo,true)}>撤销改期</button>}
    {canAdjust&&<button disabled={changed&&!preview} onClick={()=>{configure(true);msg('');error('');scrollTop()}}><RotateCcw size={14}/>重新排期</button>}
   </div>
   {conflicts.length>0&&<details className="sb-note" open={!!preview}>
    <summary>{conflicts.length}个日期有多篇文章，确认将保留同日安排<ChevronDown size={16}/></summary>
    {conflicts.map(d=><div key={d}><small>{d} · {[...entries,...events.filter(e=>e.board!==b.id)].filter(e=>e.date===d).map(e=>e.taskType+' · '+e.title).join('；')}</small></div>)}
   </details>}
   {!!manualDates.length&&<small>手动调整的日期中有{manualDates.length}篇落在避开日期，请核对。</small>}
   {blocked&&<UIFeedback tone="error">{blocked}</UIFeedback>}
   <ContentCalendar key={b.id+':'+(preview?'preview':'saved')+':'+generation} date={date} move={move}
    entries={preview?entries:[...entries,...reviewEvents(b,today())]} preview={!!preview} initialMode="系列" animate={!!preview&&generation>0} conflicts={conflicts}
    reschedule={changed&&!preview?undefined:drag} open={e=>{if(changed&&!preview){msg('请先保存修改');return}error('');if(parseReviewId(e.id)){view(2);highlight(e.id);inspect('')}else inspect(e.id)}}/>
   {preview&&<div className="sb-line sb-confirm">
     <span>{dayRange(dates)}<small>{conflicts.length?'有'+conflicts.length+'个日期需要核对':'暂无排期冲突'} · 确认后同步至Calendar和任务列表</small></span>
     <button className="sb-text" onClick={leavePreview}>取消预览</button>
     <button className="launch-primary" disabled={!!blocked} onClick={()=>confirm(preview)}>{confirmed?'确认更新排期':'确认并加入日历'}</button>
   </div>}
   {current&&<ScheduleEntry key={current.article.id} item={current} items={shown.items} keyword={b.keyword}
     reader={readerLabel(articleReader(b.report.campaign,current.article))}
     busy={progress} error={err} status={preview?'排期预览':stateFor(current,currentTask)} onClose={()=>inspect('')}
     onChange={v=>changeDates(v)} onTask={!preview?()=>locate(current.article.id):undefined}
     openTask={!preview&&currentTask&&onOpenTask?()=>onOpenTask(currentTask.id):undefined}
     onBrief={!preview&&modelReady&&pendingBrief.includes(current)?()=>startBrief([current]):undefined}/>}
  </>}
  {confirmed&&!preview&&!showSetup&&<>
   {tab===0&&!!queue.length&&<>
    <div className="sb-line">
     <button onClick={()=>pick(pendingBrief.map(w=>w.article.id))}>全选未生成</button>
     <button onClick={()=>pick([])}>清空选择</button>
     <button className="launch-primary" disabled={!targets.length||!modelReady||!!validation} onClick={()=>run('准备生成…',()=>batch(targets))}>生成Brief（{targets.length}）</button>
    </div>
    <small>{modelReady?'逐篇调用模型并保存，会消耗模型额度。失败后可单独重试。':'请先配置模型服务。'}</small>
    {queue.map(w=>{
     const id=w.article.id,t=tasks.find(t=>t.item===id),topic=w.article.geo;
     const reader=articleReader(b.report.campaign,w.article);
     return <section id={'sb-'+id} className="term-panel" key={id} data-focus={focus===id}>
      <div className="sb-line"><label className="intent-choice"><input type="checkbox" checked={picked.includes(id)&&pendingBrief.includes(w)} disabled={!pendingBrief.includes(w)}
       onChange={()=>pick(picked.includes(id)?picked.filter(k=>k!==id):[...picked,id])}/>{w.article.title}</label>
       <small>{topic&&topic.type+' · '}{w.mode} · {failed.includes(id)?'生成失败':stateFor(w,t)}</small></div>
      {reader&&<small>主读者 · {readerLabel(reader)}</small>}
      {topic&&<dl className="intent-info">
       <dt>子问题</dt><dd>{topic.question}</dd>
       <dt>发布渠道</dt><dd>{topic.channel}</dd>
       <dt>产品或服务</dt><dd>{[topic.product,topic.bridge].filter(Boolean).join(' · ')||'不强行承接'}</dd>
      </dl>}
      <div className="sb-line"><span>计划发布 · {w.date}</span>
       {!w.published&&<button disabled={changed} onClick={()=>{view(1);move(w.date);inspect(id)}}>调整日期</button>}
       {t&&onOpenTask&&<button data-guide={w===guideItem?briefGuide:undefined} data-guide-text={changed?'请先保存修改，再打开写作任务。':'这篇已有写作任务，可直接打开继续。'} disabled={changed} className="launch-primary" onClick={()=>onOpenTask(t.id)}>打开写作任务</button>}
       {w.url&&<a href={topic?publishedURL(w.url):official(w.url)} target="_blank" rel="noopener noreferrer">查看原文↗</a>}
       {pendingBrief.includes(w)&&<button data-guide={w===guideItem?briefGuide:undefined}
        data-guide-text={!modelReady?'请先在设置中配置模型，再生成 Brief。':validation||undefined} disabled={!modelReady||!!validation} onClick={()=>run('准备生成…',()=>batch([w]))}>{failed.includes(id)?'重试':geo?'生成Brief':w.mode==='优化'?'生成优化Brief':'生成新稿Brief'}</button>}</div>
      {w.brief&&<details open={focus===id}><summary data-guide={w===guideItem&&!t&&!w.published?briefGuide:undefined}
        data-guide-text={!modelReady?'请先在设置中配置模型，再开始写作。':'核对 Brief 中的读者和提纲，准备好后点「确认并开始写作」。'}>{(t||w.published?'查看':'编辑')+(geo?'':w.mode==='优化'?'优化':'新稿')+'Brief'}<ChevronDown size={16}/></summary>
       <div className="sb-stack">
        {!geo&&<SeoBriefFocus brief={w.brief} reader={reader?.title||b.audience} locked={!!t||!!w.published} change={part=>patch(w,{brief:{...w.brief,...part}})}/>}
        {fields.map(([key,label,max])=><label key={key}>{!geo&&key==='brand'?'品牌切入点（可选）':!geo&&w.mode==='优化'&&key==='outline'?'原页调整清单':geo&&key==='intent'?'读者意图':geo&&key==='secondaryKeywords'?'相关概念':label}
        <textarea readOnly={!!t||!!w.published} rows={key==='outline'?6:2} value={w.brief![key]||''} maxLength={max} onChange={e=>patch(w,{brief:{...w.brief,[key]:e.target.value}})}/></label>)}
        <div className="sb-line"><button disabled={!changed} onClick={()=>run('正在保存…',async()=>{await save()})}>保存修改</button>
        {!t&&!w.published&&<button disabled={!modelReady} className="launch-primary" onClick={()=>run('正在创建写作任务…',()=>write(w))}>确认并开始写作</button>}</div>
       </div></details>}
     </section>;
    })}
   </>}
   {tab===2&&!geo&&<SeoReview board={b} onChange={patch} focus={focus} onSave={changed&&!validation?()=>run('正在保存…',async()=>{await save();msg('复盘已保存')}):undefined}/>}
   {tab===2&&geo&&<>
    <small>{'已发布'+queue.filter(w=>w.published).length+'/'+queue.length+'篇。填写实际发布日期和公开的HTTPS链接后，该篇排期将锁定。'}</small>
    {queue.map(w=>{
      return <section className="term-panel" key={w.article.id}>
       <span>{w.article.title}{w.article.geo&&<small>{w.article.geo.channel} · 计划发布{w.date}</small>}</span>
       {field('上线链接',w.live,live=>patch(w,{live}),'url')}
       {field('实际发布日期',w.published,published=>patch(w,{published}),'date')}
      </section>;
    })}
    {items.filter(w=>w.mode==='保留').map(w=><a key={w.article.id} href={geo?publishedURL(w.url):official(w.url)} target="_blank" rel="noopener noreferrer">保留 · {w.article.title}↗</a>)}
   </>}
  </>}
 </div>;
}
