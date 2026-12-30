import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,ArrowLeftRight,X} from 'lucide-react';
import {day,official,publishedURL,dependencyIssue,type Work} from '../lib/studio/seo-board';
import {moveDate,swapDates} from '../lib/studio/schedule';
import {shortDay,sortedWork} from './schedule-setup';
import {UIFeedback} from './ui-feedback';

type Props={
 item:Work;items:Work[];status:string;keyword:string;reader?:string;target?:string;busy:string;error:string;
 onClose:()=>void;onChange:(items:Work[])=>void;onTask?:()=>void;onBrief?:()=>void;openTask?:()=>void;
};
export function ScheduleEntry({item,items,status,keyword,reader,target,busy,error,onClose,onChange,onTask,onBrief,openTask}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const [date,setDate]=useState(target||item.date),[following,shift]=useState(false),[swap,exchange]=useState('');
 const [problem,warn]=useState('');
 const {article,mode,published,url}=item;
 const geo=article.geo;
 const briefGuide=geo?'geo-brief':'seo-brief';
 const link=geo?publishedURL(item.live||url):official(item.live||url);
 const queue=sortedWork(items),options=queue.filter(w=>!w.published&&w!==item&&w.date!==item.date);
 const required=queue.filter(w=>w.article.geo&&geo?.dependsOn.includes(w.article.geo.id));
 const pending=!published&&(!!swap||date!==item.date);
 const collision=options.find(w=>w.date===date);
 useEffect(()=>{
   const node=dialog.current!;
   node.showModal();
   return ()=>node.close();
 },[]);
 function submit(){
   try{
    warn('');
    const next=swap?swapDates(items,article.id,swap):moveDate(items,article.id,date,following);
    const problem=dependencyIssue(next);
    if(problem)throw Error(problem);
    onChange(next);
   }catch(e){warn(e instanceof Error?e.message:'请核对日期')}
 }
 return <dialog ref={dialog} className="sb-drawer" aria-labelledby="release-title"
   onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)onClose()}}>
  <header><span><span className="inna-task-kind" data-kind={geo?'GEO':'SEO'}>{geo?'GEO':'SEO'}</span>{geo?'系列内容':keyword} · 第 {queue.indexOf(item)+1} 篇</span>
   <button type="button" data-guide={!pending&&!onTask?(geo?'geo-schedule':'seo-schedule'):undefined}
     data-guide-text="核对这篇的日期，关闭详情后继续确认排期。" aria-label="关闭详情" className="sb-text" onClick={onClose}><X size={18}/></button>
  </header>
  <div className="sb-drawer-body">
   <div><h3 id="release-title">{article.title}</h3><small>{mode} · {geo?geo.type:article.kind} · {status}</small></div>
   <dl className="intent-info">
    {reader&&<><dt>主读者</dt><dd>{reader}</dd></>}
    {geo?<><dt>主提示词</dt><dd>{keyword}</dd>
      <dt>子问题</dt><dd>{geo.question}</dd>
      <dt>发布渠道</dt><dd>{geo.channel}</dd>
      <dt>产品或服务</dt><dd>{[geo.product,geo.bridge].filter(Boolean).join(' · ')||'不强行承接'}</dd>
      {!!required.length&&<><dt>先发布</dt><dd>{required.map(w=>w.date+' · '+w.article.title).join('；')}</dd></>}
     </>:<><dt>核心词</dt><dd>{article.keywords.split(/[、,，\n]/)[0]}</dd></>}
    <dt>计划发布</dt><dd>{item.date}</dd>
    {!!published&&<><dt>实际发布</dt><dd>{published}</dd></>}
    {!geo&&article.intent&&<><dt>搜索意图</dt><dd>{article.intent}</dd></>}
   </dl>
   {link&&<a href={link} target="_blank" rel="noopener noreferrer">{geo?(item.live?'查看发布文章':'查看原文'):'查看官网原文'} <ArrowUpRight size={14}/></a>}
   {!published&&<>
    <label>调整发布日期<input type="date" min="2000-01-01" max="2099-12-31" value={date} onChange={e=>{setDate(e.target.value);exchange('')}}/></label>
    {!swap&&options.some(w=>w.date>item.date)&&<label className="intent-choice"><input type="checkbox" checked={following} onChange={e=>shift(e.target.checked)}/>后续未发布的文章同步调整相同天数</label>}
    {!!collision&&!swap&&!following&&<small>当天还有「{collision.article.title}」。可以保留同日排期，或直接交换日期。</small>}
    {!!options.length&&<label>与另一篇交换日期<span className="launch-select">
      <select value={swap} onChange={e=>{exchange(e.target.value);setDate(item.date);shift(false)}}>
       <option value="">不交换</option>
       {options.map(w=><option key={w.article.id} value={w.article.id}>{shortDay(w.date)} · {w.article.title}</option>)}
      </select><ArrowLeftRight size={15}/></span></label>}
    {pending&&<button type="button" className="launch-primary" disabled={!swap&&!day(date)} onClick={submit}>{swap?'交换日期':'应用改期'}</button>}
   </>}
   {busy&&<div role="status" className="prompt-thinking-label">{busy}</div>}
   {(problem||error)&&<UIFeedback tone="error">{problem||error}</UIFeedback>}
   {!pending&&<div className="sb-line">
    {openTask&&<button type="button" data-guide={briefGuide} data-guide-text="打开这篇的写作任务继续。" className="launch-primary" onClick={openTask}>打开写作任务</button>}
    {onBrief&&<button type="button" data-guide={briefGuide} className="launch-primary" onClick={onBrief}>生成 Brief</button>}
    {onTask&&<button type="button" data-guide={!openTask&&!onBrief?briefGuide:undefined} data-guide-text="查看这篇的任务和写作要求。" onClick={onTask}>{item.brief?'查看 Brief':'查看任务'}</button>}
   </div>}
  </div>
 </dialog>
}
