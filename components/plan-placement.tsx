import {ArrowUpRight,ChevronDown,Plus,Trash2} from 'lucide-react';
import {placementFor,propose,type Article,type Placement,type Plan,type PlanLink,type Strategy} from '../lib/studio/content-plan';
import {opportunities,planFit} from '../lib/studio/plan-fit.mjs';
import {canonical,official,pageType} from '../lib/studio/site-review.mjs';
import {competingPages,strategyIssue} from '../lib/studio/seo-strategy.mjs';
import {reviewTargets} from '../lib/studio/seo-review.mjs';
import {forecast,match,seed,today,type Page} from '../lib/studio/seo-board';
import './seo-planning.css';

type Row=Record<string,any>;
const fmt=(v:number|null)=>v==null?'—':v.toLocaleString('zh-CN');
export function SiteAudit({report,indices,keyword}:{report:Row;indices:number[];keyword:string}){
 if(!report.planning)return null;
 const plan=propose(report,keyword,indices);
 const results=plan.items.map(a=>planFit(a,keyword,report));
 const pages=report.planning.pages||[];
 const types=new Map<string,number>();
 for(const page of pages){
   const type=pageType(page.url);
   types.set(type,(types.get(type)||0)+1);
 }
 const exact=results.filter(r=>r.site.status==='covered').length;
 const similar=results.filter(r=>r.site.status==='similar').length;
 return <section className="term-panel site-audit">
   <details>
     <summary>官网核对 · 同题 {exact} · 相近 {similar} · 待查 {results.length-exact-similar}<ChevronDown size={15}/></summary>
     <small>{pages.length?'已启用信源收录 '+pages.length+' 页 · '+[...types].map(([name,count])=>name+' '+count).join(' · ')+' · 比对标题与正文前 4000 字':
       report.planning.sources?.length?'尚无官网索引，请更新或人工查重。':'未启用 .cn 官网信源，请人工查重。'}</small>
     {results.map(({site,core},i)=><div className="audit-row" key={plan.items[i].id}>
       <span>{core||plan.items[i].title}</span>
       {site.page?<a href={site.page.url} target="_blank" rel="noopener noreferrer">{site.page.title} ↗</a>:<span>未匹配</span>}
       <small>{competingPages(site).length>1?'检查重叠':site.status==='covered'?site.achieved?'已达标':'建议优化':'待核对'}</small>
     </div>)}
   </details>
 </section>;
}

export function PlanForecast({plan,report,keyword,change}:{plan:Plan;report:Row;keyword:string;change:(p:Plan)=>void}){
 if(report.opportunities){
   const selected=plan.items.filter(a=>a.included);
   const results=reviewTargets(selected,Array.from(opportunities(report).values()));
   const mixed=new Set(results.flatMap(r=>r.months)).size>1;
   const sum=(field:'gain'|'forecastUV')=>{
     const rows=field==='gain'?results.filter((_,i)=>selected[i].placement?.mode!=='保留'):results;
     return !mixed&&rows.some(r=>r[field]!=null)?rows.reduce((n,r)=>n+(r[field]??0),0):null;
   };
   const depth=plan.estimates?.depth||'',uv=sum('forecastUV');
   const pv=uv!=null&&Number.isFinite(+depth)&&+depth>=1?Math.round(uv*+depth):null;
   const measured=results.reduce((n,r)=>n+r.measured,0);
   return <details className="term-panel plan-estimate">
     <summary>预估月 UV {fmt(uv)}{pv!=null?' · PV '+fmt(pv):''} · 新增机会 {fmt(sum('gain'))} · {mixed?'跨月未合计':measured+' 词可估算'}<ChevronDown size={15}/></summary>
     <div className="site-audit">
       <small>同词只计主页面，访客未去重。缺数据的词不计入，保留页不计新增机会。</small>
       <div className="plan-options"><label>人均浏览量（可选）<input inputMode="decimal" value={depth} placeholder="填写后估算月 PV" maxLength={16}
         onChange={e=>change({...plan,estimates:{factor:plan.estimates?.factor||'',depth:e.target.value}})}/></label></div>
       {results.map((r,i)=><div key={selected[i].id} className="audit-row">
         <span>{selected[i].title}</span><span>预估 {fmt(r.forecastUV)} · {selected[i].placement?.mode==='保留'?'保留':'新增 '+fmt(r.gain)}</span>
         <small>缺数据 {r.missing} · 重叠 {r.shared}</small>
       </div>)}
     </div>
   </details>;
 }
 const config={start:today(),interval:'7',factor:'',depth:'',...plan.estimates};
 const items=seed(plan,[],keyword);
 const stats=forecast(items,report,config,keyword);
 const estimates={factor:config.factor,depth:config.depth};
 return <details className="term-panel plan-estimate">
   <summary>上线后 30 天预估 · PV {fmt(stats.pv)} · UV {fmt(stats.uv)} <ChevronDown size={15}/></summary>
   <div className="plan-fields">
    <small>同一关键词只计入首篇。{stats.total} 个词中，{stats.missing} 个缺少双端数据，未计入。以下为已选页面估算，非新增流量。</small>
    <small>用同类页面的历史数据校准：系数 = 上线后 30 天百度自然搜索 PV ÷ 同口径 PC 与移动预估值之和。UV = PV ÷ 人均浏览量。无依据请留空。</small>
    <div className="plan-options">
     {(['factor','depth'] as const).map(k=><label key={k}>{k==='factor'?'PV 换算系数':'人均浏览量'}<input inputMode="decimal" value={estimates[k]} placeholder="请输入" maxLength={16}
       onChange={e=>change({...plan,estimates:{...estimates,[k]:e.target.value}})}/></label>)}
    </div>
    {items.map(({article},i)=>{
      const r=stats.rows[i];
      return <div key={article.id}>{article.title}<small>PC {r.count?fmt(r.pc):'—'} · 移动 {r.count?fmt(r.mobile):'—'} · 重叠 {r.shared} 词 · PV {fmt(r.pv)} · UV {fmt(r.uv)}</small></div>;
    })}
   </div>
 </details>;
}

export function PlacementChoice({article,site,keyword,pages,choice,change}:{
 article:Article;site:{status:string;page?:{url:string};matches?:Page[]};keyword:string;pages:Page[];choice?:Placement|null;change:(p:Placement)=>void;
}){
 const {mode,url}=choice===null?{mode:'待核对',url:''}:choice||placementFor(article,site);
 const matches=site.matches||match(article,pages,keyword);
 const label='页面处理：'+article.title;
 return <div className="plan-placement">
   <div role="group" aria-label={label} className="term-filters">
    {(['新增','优化','保留'] as const).map(value=><button key={value} type="button" aria-pressed={mode===value}
     disabled={site.status==='covered'&&value==='新增'} onClick={()=>change({mode:value,url:value==='新增'?'':url||matches[0]?.url||''})}>{value}</button>)}
    <small>{mode==='待核对'?'请核对后选择':mode==='保留'?'不排期':mode==='优化'?'更新原文':'新建页面'}</small>
   </div>
   <details key={mode} ref={el=>{if(el&&!url&&(mode==='保留'||mode==='优化'))el.open=true;}}>
    <summary>{(mode==='保留'||mode==='优化')?'查看或修改主页面':'核对官网原文'}{matches.length>0&&' · '+matches.length+' 页'}<ChevronDown size={15}/></summary>
    {(mode==='保留'||mode==='优化')&&<label>官网原文链接<input type="url" placeholder="https://www.payoneer.cn/" value={url} maxLength={2048}
      onChange={e=>change({mode,url:e.target.value})}/></label>}
    {!matches.length&&<small>当前索引未命中。如已有对应页面，选择「优化」或「保留」并填写原文链接。</small>}
    {matches.map(p=><div className="plan-row" key={p.url}>
      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}<ArrowUpRight size={14}/></a>
      <button type="button" aria-pressed={p.url===url} onClick={()=>change({mode:mode==='保留'?mode:'优化',url:p.url})}>{p.url===url?'已选':'选用原文'}</button>
    </div>)}
   </details>
 </div>;
}

export function StrategyFields({article,selected,site,value,choice,change,reset}:{
 article:Article;selected:Article[];site:Row;value:Strategy;choice:Placement;change:(s:Strategy)=>void;reset:()=>void;
}){
 const {links,actions,mergeFrom=[]}=value;
 const primary=canonical(official(choice.url));
 const mergePages=competingPages(site).filter(p=>canonical(p.url)!==primary);
 const candidates=new Map<string,string>(mergePages.map(p=>[p.url,p.title]));
 for(const url of mergeFrom)if(!candidates.has(url))candidates.set(url,url);
 function update(index:number,fields:Partial<PlanLink>){
   change({...value,links:links.map((l,i)=>index===i?{...l,...fields}:l)});
 }
 const issue=strategyIssue({...article,strategy:value},selected,choice);
 return <details className="plan-strategy">
   <summary>执行建议与内链 · {links.length} 条{mergeFrom.length>0&&' · 合并 '+mergeFrom.length+' 页'}{issue&&' · 待完善'}<ChevronDown size={15}/></summary>
   <div className="plan-fields">
     <label>执行建议<textarea rows={3} maxLength={1200} value={actions} onChange={e=>change({...value,actions:e.target.value})}/></label>
     {choice.mode==='优化'&&candidates.size>0&&<div className="link-edit">
       <span>合并到主页面</span>
       <small>只勾选回答同一问题的原文，交由编辑复核。</small>
       {[...candidates].map(([url,title])=><label key={url} className="intent-choice">
         <input type="checkbox" checked={mergeFrom.includes(url)} onChange={e=>change({...value,
           mergeFrom:e.target.checked?[...mergeFrom,url]:mergeFrom.filter(v=>v!==url),
           links:e.target.checked?links.filter(l=>canonical(official(l.url))!==canonical(url)):links})}/>
         <a target="_blank" rel="noopener noreferrer" href={url}>{title} ↗</a>
       </label>)}
     </div>}
     {links.map((item,i)=><div className="link-edit" key={i}>
       <div className="plan-row"><span>从本页链接至</span><button type="button" aria-label={'删除第 '+(i+1)+' 条内链'} onClick={()=>change({...value,links:links.filter((_,j)=>i!==j)})}><Trash2 size={14}/>移除</button></div>
       <label>目标页面<span className="launch-select">
         <select value={item.targetId||''} onChange={e=>update(i,{targetId:e.target.value||undefined,url:''})}>
           <option value="">官网网址</option>
           {selected.filter(b=>b.id!==article.id).map(b=><option key={b.id} value={b.id}>{b.title||'待填写标题'}</option>)}
         </select>
         <ChevronDown size={15}/>
       </span></label>
       {!item.targetId&&<input aria-label="目标网址" type="url" maxLength={2048} value={item.url} onChange={e=>update(i,{url:e.target.value})} placeholder="https://www.payoneer.cn/"/>}
       <div className="plan-options">
         <label>锚文本<input value={item.anchor} maxLength={80} onChange={e=>update(i,{anchor:e.target.value})}/></label>
         <label>插入位置<input value={item.position} maxLength={80} onChange={e=>update(i,{position:e.target.value})}/></label>
       </div>
       <label className="intent-choice"><input type="checkbox" checked={item.reverse} onChange={e=>update(i,{reverse:e.target.checked})}/>上线后，从目标页补回本页的链接</label>
     </div>)}
     <div className="plan-tools">
       <button type="button" disabled={links.length>=8} onClick={()=>change({...value,links:[...links,{anchor:'',position:'',url:'',reverse:false}]})}><Plus size={14}/>添加内链</button>
       {article.strategy&&<button type="button" onClick={reset}>恢复建议</button>}
     </div>
     {issue&&<small role="alert">{issue}</small>}
   </div>
 </details>;
}
