'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,CheckCircle2,CircleAlert,LoaderCircle,RefreshCw} from 'lucide-react';
import {SEOReportPreview} from './seo-report-preview';
import './geo-results.css';

type Row=Record<string,any>;
type Props={
  rows:Row[]; platforms:Record<string,string>; refreshing:boolean; onRefresh:()=>void;
  selected:string[]; toggle:(url:string)=>void; onBack:()=>void; refreshError:string;
};

export function GeoResults({rows,platforms,refreshing,onRefresh,selected,toggle,onBack,refreshError}:Props){
 const [code,choose]=useState(''),[view,setView]=useState('回答');
 const done=rows.filter(r=>r.status==='已完成');
 const pending=rows.some(r=>r.status==='处理中');
 const row=rows.find(r=>r.code===code)||done[0]||rows[0];
 useEffect(()=>{
  if(!code&&row?.status==='已完成')choose(row.code);
 },[code,row]);
 const ready=row.status==='已完成';
 const refs:Row[]=row.refs||[],queries:string[]=row.queries||[];
 const panels=['回答','引用来源','检索词'];
 return <section className="geo-results" aria-label="AI平台回答">
  <div className="geo-heading">
   <div><small>Innatia</small><strong aria-live="polite">{done.length}/{rows.length}个平台已完成</strong></div>
   <div className="geo-actions">
    <button disabled={refreshing} onClick={onBack}>返回任务列表</button>
    {pending&&<button disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} className={refreshing?'geo-spin':''}/>{refreshing?'刷新中':'刷新结果'}</button>}
   </div>
  </div>
  {pending&&<small>页面每分钟自动刷新。查询通常需要5–30分钟，可稍后在历史任务中查看。</small>}
  {refreshError&&<p className="geo-error" role="alert">{refreshError}</p>}
  <div className="geo-platforms" role="group" aria-label="切换AI平台">
   {rows.map(r=>{
    const complete=r.status==='已完成',waiting=r.status==='处理中';
    const Icon=complete?CheckCircle2:waiting?LoaderCircle:CircleAlert;
    return <button key={r.code} aria-pressed={r===row} onClick={()=>{choose(r.code);setView('回答');}}>
     <strong>{platforms[r.code]}</strong>
     <span data-state={complete?'done':waiting?'wait':'error'}><Icon size={14} className={waiting?'geo-spin':''}/>{complete?'已完成 · '+r.refs.length+'条引用':waiting?'处理中':'未完成'}</span>
    </button>;
   })}
  </div>
  {row.error&&<p className="geo-error" role="alert">{row.error}</p>}
  {!ready?row.status!=='处理中'&&<p className="geo-error">{row.status}</p>:
   <div className="geo-reader">
    <div role="group" aria-label={platforms[row.code]+'回答详情'} className="geo-nav">
     {panels.map((name,i)=><button key={name} aria-pressed={view===name} onClick={()=>setView(name)}>{name}{i>0&&<span>{i===1?refs.length:queries.length}</span>}</button>)}
    </div>
    {view==='回答'&&(row.answer?<SEOReportPreview markdown={row.answer} label={platforms[row.code]+'的回答'}/>:<p>该平台未返回回答正文。</p>)}
    {view==='检索词'&&(queries.length?<ol>{queries.map((q,i)=><li key={i}>{q}</li>)}</ol>:<p>该平台未返回检索词。</p>)}
    {view==='引用来源'&&(refs.length?<><small>勾选文章用于后续学习，跨平台已选{selected.length}/5篇。</small>
     {refs.map(r=><div key={r.url} className="geo-reference">
      <input type="checkbox" aria-label={'学习'+(r.title||r.domain)} checked={selected.includes(r.url)} disabled={selected.length>=5&&!selected.includes(r.url)} onChange={()=>toggle(r.url)}/>
      <div><a href={r.url} target="_blank" rel="noreferrer">{r.title||r.url} <ArrowUpRight size={14}/></a><small>{r.domain}</small>{r.snippet&&<p>{r.snippet}</p>}</div>
     </div>)}</>:<p>该平台未返回可用的公开引用。</p>)}
   </div>}
 </section>;
}
