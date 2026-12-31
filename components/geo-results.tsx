'use client';
import {useEffect,useState} from 'react';
import {ArrowLeft,ChevronDown,ArrowUpRight,CheckCircle2,CircleAlert,LoaderCircle,RefreshCw} from 'lucide-react';
import {SEOReportPreview} from './seo-report-preview';
import './geo-results.css';

type Row=Record<string,any>;
type Props={
  guide?:boolean;readOnly?:boolean;canRefresh?:boolean;hideBack?:boolean;samples?:Row[]; allRefs:Row[]; rows:Row[]; platforms:Record<string,string>; refreshing:boolean; onRefresh:()=>void;
  selected:string[]; toggle:(url:string)=>void; onBack:()=>void; refreshError:string;
};

export function GeoResults({guide,readOnly,canRefresh=true,hideBack,samples=[],allRefs,rows,platforms,refreshing,onRefresh,selected,toggle,onBack,refreshError}:Props){
 const [code,choose]=useState('');
 const [showSources,setShowSources]=useState(true);
 const [scope,setScope]=useState<'current'|'domains'|'picked'>('current');
 const pickedOnly=scope==='picked';
 const done=rows.filter(r=>r.status==='已完成');
 const pending=rows.some(r=>r.status==='处理中');
 const row=rows.find(r=>r.code===code)||done[0]||rows[0];
 useEffect(()=>{
  if(!code&&row?.status==='已完成')choose(row.code);
 },[code,row]);
 const ready=row.status==='已完成';
 const refs:Row[]=row.refs||[],queries:string[]=row.queries||[];
 const picked=allRefs.filter(r=>selected.includes(r.url));
 const visible:Row[]=pickedOnly?picked:scope==='domains'?allRefs:refs;
 const domainCount=new Set(visible.map(r=>r.domain)).size;
 const domains=Array.from(new Set<string>(allRefs.map(r=>r.domain))).map(domain=>{
  const links=allRefs.filter(r=>r.domain===domain);
  return {domain,links,names:[...new Set(links.flatMap(r=>r.platforms))]};
 }).sort((a,b)=>b.names.length-a.names.length||b.links.length-a.links.length);
 function article(r:Row, grouped=false){
      const chosen=selected.includes(r.url);
      const sample=samples.find(s=>s.url===r.url);
      const snippet=r.snippet||sample?.snippet;
      const summary=allRefs.find(item=>item.url===r.url);
      const matches=summary?.platforms||[];
      return <div className="geo-reference" key={r.url} data-selected={chosen}>
       <input type="checkbox" aria-label={'学习'+(r.title||r.domain)} checked={chosen} disabled={readOnly||!chosen&&(summary?.restricted||selected.length>=5)} onChange={()=>toggle(r.url)}/>
       <div>
        {!grouped&&<small>{r.site&&r.site!==r.domain?r.site+' · ':''}{r.domain}</small>}
        <a href={r.url} target="_blank" rel="noopener noreferrer"><span>{r.title||r.url}</span><ArrowUpRight size={14} aria-hidden/></a>
        {summary?.restricted&&<small>信源未启用GEO学习</small>}
        {(scope!=='current'||matches.length>1)&&matches.length>0&&<small className="geo-shared">{matches.join('、')}引用</small>}
        {sample&&<small>
         {[sample.source||sample.mode,sample.learningOnly?'仅供学习':'',sample.reason,sample.headings?.join(' → ')].filter(Boolean).join(' · ')}
        </small>}
        {snippet&&<details><summary>摘要<ChevronDown size={14} aria-hidden/></summary><p>{snippet}</p></details>}
       </div>
      </div>;
 }
 return <section className="geo-results" aria-label="AI平台回答">
  <div className="geo-heading">
   <div><small>Innatia</small><strong aria-live="polite">{done.length}/{rows.length}个平台已完成</strong></div>
   <div className="geo-actions">
    {!hideBack&&<button type="button" className="launch-back" disabled={refreshing} onClick={onBack}><ArrowLeft size={16} aria-hidden/>返回任务列表</button>}
    {pending&&canRefresh&&<button disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} className={refreshing?'geo-spin':''}/>{refreshing?'刷新中':'刷新结果'}</button>}
   </div>
  </div>
  {pending&&canRefresh&&<small>页面每分钟自动刷新。查询通常需要5–30分钟，可稍后在历史任务中查看。</small>}
  {refreshError&&<p className="geo-error" role="alert">{refreshError}</p>}
  <div className="geo-platforms" role="group" aria-label="切换AI平台">
   {rows.map(r=>{
    const complete=r.status==='已完成',waiting=r.status==='处理中';
    const Icon=complete?CheckCircle2:waiting?LoaderCircle:CircleAlert;
    return <button key={r.code} aria-pressed={r===row} onClick={()=>{choose(r.code);setScope('current');}}>
     <strong>{platforms[r.code]}</strong>
     <span data-state={complete?'done':waiting?'wait':'error'}><Icon size={14} className={waiting?'geo-spin':''}/>{complete?'已完成 · '+(r.refs?.length||0)+'条引用':waiting?'处理中':'未完成'}</span>
    </button>;
   })}
  </div>
  {row.error&&<p className="geo-error" role="alert">{row.error}</p>}
  {!ready&&!allRefs.length?null:
   <div className="geo-comparison" data-sources={showSources}>
    <div className="geo-reader">
     <div className="geo-bar">
      <strong>{platforms[row.code]}的回答</strong>
      <button type="button" data-guide={guide&&!showSources?'geo-results':undefined}
        data-guide-text="展开引用来源，看看这份回答参考了哪些文章。" aria-expanded={showSources} aria-controls="geo-sources" onClick={()=>setShowSources(!showSources)}>
       {showSources?'收起引用':'查看引用'} · {refs.length}<ChevronDown size={14} aria-hidden/>
      </button>
     </div>
     {queries.length>0&&<details key={row.code} className="geo-queries">
      <summary>检索词 · {queries.length}<ChevronDown size={14} aria-hidden/></summary>
      <ul>{queries.map((q,i)=><li key={i}>{q}</li>)}</ul>
     </details>}
     {!ready?<p>{row.status}</p>:row.answer?<SEOReportPreview markdown={row.answer} label={platforms[row.code]+'的回答'}/>:<p>该平台未返回回答正文。</p>}
    </div>
    <aside id="geo-sources" hidden={!showSources} aria-label="引用来源">
     <div className="geo-bar"><strong>引用来源</strong><small>{domainCount}个域名</small></div>
     <div className="geo-scope" data-guide={guide&&showSources?'geo-results':undefined}
       data-guide-text={!visible.length?'切换到「按域名」，看看其他平台引用了哪些文章。':undefined} role="group" aria-label="筛选引用">
      <button type="button" aria-pressed={scope==='current'} onClick={()=>setScope('current')}>当前平台 · {refs.length}</button>
      <button type="button" aria-pressed={scope==='domains'} onClick={()=>setScope('domains')}>按域名 · {domains.length}</button>
      <button type="button" aria-pressed={pickedOnly} onClick={()=>setScope('picked')}>已选 · {selected.length}/5</button>
     </div>
     <small aria-live="polite">{readOnly?'已确认系列的参考文章。':selected.length>=5?'已选满5篇，取消勾选后可更换。':pickedOnly?'汇总各平台已选文章，同一链接只计一次。':'勾选文章用于学习，可跨平台选择。'}</small>
     {scope==='domains'?<>
      <small>全部平台按引用平台数排序，同一链接合并。每个平台最多40条，样本不代表长期引用率。</small>
      {domains.map(d=><details className="geo-domain" key={d.domain} open={domains.length<=5}>
       <summary><strong>{d.domain}</strong><span>{d.links.length}篇</span><ChevronDown size={14} aria-hidden/></summary>
       {d.links.map(r=>article(r,true))}
      </details>)}
     </>:visible.map(r=>article(r))}
     {!visible.length&&<p>{pickedOnly?'还没有勾选文章。':scope==='domains'?'暂无可用引用。':'该平台未返回可用的公开引用。'}</p>}
    </aside>
   </div>}
 </section>;
}
