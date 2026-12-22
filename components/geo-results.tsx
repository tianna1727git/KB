'use client';
import {useEffect,useState} from 'react';
import {ArrowLeft,ChevronDown,ArrowUpRight,CheckCircle2,CircleAlert,LoaderCircle,RefreshCw} from 'lucide-react';
import {SEOReportPreview} from './seo-report-preview';
import './geo-results.css';

type Row=Record<string,any>;
type Props={
  allRefs:Row[]; rows:Row[]; platforms:Record<string,string>; refreshing:boolean; onRefresh:()=>void;
  selected:string[]; toggle:(url:string)=>void; onBack:()=>void; refreshError:string;
};

export function GeoResults({allRefs,rows,platforms,refreshing,onRefresh,selected,toggle,onBack,refreshError}:Props){
 const [code,choose]=useState('');
 const [showSources,setShowSources]=useState(true);
 const [pickedOnly,setPickedOnly]=useState(false);
 const done=rows.filter(r=>r.status==='已完成');
 const pending=rows.some(r=>r.status==='处理中');
 const row=rows.find(r=>r.code===code)||done[0]||rows[0];
 useEffect(()=>{
  if(!code&&row?.status==='已完成')choose(row.code);
 },[code,row]);
 const ready=row.status==='已完成';
 const refs:Row[]=row.refs||[],queries:string[]=row.queries||[];
 const picked=allRefs.filter(r=>selected.includes(r.url));
 const visible:Row[]=pickedOnly?picked:refs;
 const domains=new Set(visible.map(r=>r.domain)).size;
 return <section className="geo-results" aria-label="AI平台回答">
  <div className="geo-heading">
   <div><small>Innatia</small><strong aria-live="polite">{done.length}/{rows.length}个平台已完成</strong></div>
   <div className="geo-actions">
    <button type="button" className="launch-back" disabled={refreshing} onClick={onBack}><ArrowLeft size={16} aria-hidden/>返回任务列表</button>
    {pending&&<button disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} className={refreshing?'geo-spin':''}/>{refreshing?'刷新中':'刷新结果'}</button>}
   </div>
  </div>
  {pending&&<small>页面每分钟自动刷新。查询通常需要5–30分钟，可稍后在历史任务中查看。</small>}
  {refreshError&&<p className="geo-error" role="alert">{refreshError}</p>}
  <div className="geo-platforms" role="group" aria-label="切换AI平台">
   {rows.map(r=>{
    const complete=r.status==='已完成',waiting=r.status==='处理中';
    const Icon=complete?CheckCircle2:waiting?LoaderCircle:CircleAlert;
    return <button key={r.code} aria-pressed={r===row} onClick={()=>{choose(r.code);setPickedOnly(false);}}>
     <strong>{platforms[r.code]}</strong>
     <span data-state={complete?'done':waiting?'wait':'error'}><Icon size={14} className={waiting?'geo-spin':''}/>{complete?'已完成 · '+(r.refs?.length||0)+'条引用':waiting?'处理中':'未完成'}</span>
    </button>;
   })}
  </div>
  {row.error&&<p className="geo-error" role="alert">{row.error}</p>}
  {!ready?row.status!=='处理中'&&<p className="geo-error">{row.status}</p>:
   <div className="geo-comparison" data-sources={showSources}>
    <div className="geo-reader">
     <div className="geo-bar">
      <strong>{platforms[row.code]}的回答</strong>
      <button type="button" aria-expanded={showSources} aria-controls="geo-sources" onClick={()=>setShowSources(!showSources)}>
       {showSources?'收起引用':'查看引用'} · {refs.length}<ChevronDown size={14} aria-hidden/>
      </button>
     </div>
     {queries.length>0&&<details key={row.code} className="geo-queries">
      <summary>检索词 · {queries.length}<ChevronDown size={14} aria-hidden/></summary>
      <ul>{queries.map((q,i)=><li key={i}>{q}</li>)}</ul>
     </details>}
     {row.answer?<SEOReportPreview markdown={row.answer} label={platforms[row.code]+'的回答'}/>:<p>该平台未返回回答正文。</p>}
    </div>
    <aside id="geo-sources" hidden={!showSources} aria-label="引用来源">
     <div className="geo-bar"><strong>引用来源</strong><small>{domains}个域名</small></div>
     <div className="geo-scope" role="group" aria-label="筛选引用">
      <button type="button" aria-pressed={!pickedOnly} onClick={()=>setPickedOnly(false)}>当前平台 · {refs.length}</button>
      <button type="button" aria-pressed={pickedOnly} onClick={()=>setPickedOnly(true)}>已选 · {selected.length}/5</button>
     </div>
     <small aria-live="polite">{selected.length>=5?'已选满5篇，取消勾选后可更换。':pickedOnly?'汇总各平台已选文章，同一链接只计一次。':'勾选文章用于学习，可跨平台选择。'}</small>
     {visible.map(r=>{
      const chosen=selected.includes(r.url);
      const matches=allRefs.find(item=>item.url===r.url)?.platforms||[];
      return <div className="geo-reference" key={r.url} data-selected={chosen}>
       <input type="checkbox" aria-label={'学习'+(r.title||r.domain)} checked={chosen} disabled={!chosen&&selected.length>=5} onChange={()=>toggle(r.url)}/>
       <div>
        <small>{r.site&&r.site!==r.domain?r.site+' · ':''}{r.domain}</small>
        <a href={r.url} target="_blank" rel="noreferrer">{r.title||r.url} <ArrowUpRight size={14} aria-hidden/></a>
        {(pickedOnly||matches.length>1)&&<small className="geo-shared">{matches.join('、')}引用</small>}
        {r.snippet&&<details><summary>摘要<ChevronDown size={14} aria-hidden/></summary><p>{r.snippet}</p></details>}
       </div>
      </div>;
     })}
     {!visible.length&&<p>{pickedOnly?'还没有勾选文章。':'该平台未返回可用的公开引用。'}</p>}
    </aside>
   </div>}
 </section>;
}
