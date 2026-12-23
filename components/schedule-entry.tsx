import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,ArrowLeftRight,X} from 'lucide-react';
import {day,official,type Work} from '../lib/studio/seo-board';
import {moveDate,swapDates} from '../lib/studio/schedule';
import {shortDay,sortedWork} from './schedule-setup';
import {UIFeedback} from './ui-feedback';

type Props={
 item:Work;items:Work[];status:string;keyword:string;target?:string;busy:string;error:string;
 onClose:()=>void;onChange:(items:Work[])=>void;onTask?:()=>void;onBrief?:()=>void;openTask?:()=>void;
};
export function ScheduleEntry({item,items,status,keyword,target,busy,error,onClose,onChange,onTask,onBrief,openTask}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const [date,setDate]=useState(target||item.date),[following,shift]=useState(false),[swap,exchange]=useState('');
 const [problem,warn]=useState('');
 const {article,mode,published,url}=item;
 const queue=sortedWork(items),options=queue.filter(w=>!w.published&&w!==item&&w.date!==item.date);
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
    onChange(swap?swapDates(items,article.id,swap):moveDate(items,article.id,date,following));
   }catch(e){warn(e instanceof Error?e.message:'请核对日期')}
 }
 return <dialog ref={dialog} className="sb-drawer" aria-labelledby="release-title"
   onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)onClose()}}>
  <header><span>{keyword} · 第 {queue.indexOf(item)+1} 篇</span>
   <button type="button" aria-label="关闭详情" className="sb-text" onClick={onClose}><X size={18}/></button>
  </header>
  <div className="sb-drawer-body">
   <div><h3 id="release-title">{article.title}</h3><small>{mode} · {article.kind} · {status}</small></div>
   <dl className="intent-info">
    <dt>核心词</dt><dd>{article.keywords.split(/[、,，\n]/)[0]}</dd>
    <dt>计划发布</dt><dd>{item.date}</dd>
    {!!published&&<><dt>实际发布</dt><dd>{published}</dd></>}
    {article.intent&&<><dt>搜索意图</dt><dd>{article.intent}</dd></>}
   </dl>
   {(item.live||url)&&<a href={official(item.live||url)} target="_blank" rel="noopener noreferrer">查看官网原文 <ArrowUpRight size={14}/></a>}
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
    {openTask&&<button type="button" className="launch-primary" onClick={openTask}>打开写作任务</button>}
    {onBrief&&<button type="button" className="launch-primary" onClick={onBrief}>生成 Brief</button>}
    {onTask&&<button type="button" onClick={onTask}>{item.brief?'查看 Brief':'查看任务'}</button>}
   </div>}
  </div>
 </dialog>
}
