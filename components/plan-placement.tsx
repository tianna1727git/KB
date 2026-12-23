import {ArrowUpRight,ChevronDown} from 'lucide-react';
import {placementFor,type Article,type Placement,type Plan} from '../lib/studio/content-plan';
import {forecast,match,seed,today,type Page} from '../lib/studio/seo-board';

type Row=Record<string,any>;
const fmt=(v:number|null)=>v===null?'—':v.toLocaleString('zh-CN');
export function PlanForecast({plan,report,keyword,change}:{plan:Plan;report:Row;keyword:string;change:(p:Plan)=>void}){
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
 article:Article;site:{status:string;page?:{url:string}};keyword:string;pages:Page[];choice?:Placement|null;change:(p:Placement)=>void;
}){
 const {mode,url}=choice===null?{mode:'待核对',url:''}:choice||placementFor(article,site);
 const matches=match(article,pages,keyword);
 const label='页面处理：'+article.title;
 return <div className="plan-placement">
   <div role="group" aria-label={label} className="term-filters">
    {(['新增','优化','保留'] as const).map(value=><button key={value} type="button" aria-pressed={mode===value}
     disabled={site.status==='covered'&&value==='新增'} onClick={()=>change({mode:value,url:value==='新增'?'':url||matches[0]?.url||''})}>{value}</button>)}
    <small>{mode==='待核对'?'请选择处理方式':mode==='保留'?'保留原文，不排期':mode==='优化'?'更新原文，安排上线日期':'安排新文章'}</small>
   </div>
   {(mode==='保留'||mode==='优化')&&<label>官网原文链接<input type="url" placeholder="请输入" value={url} maxLength={2048}
      onChange={e=>change({mode,url:e.target.value})}/></label>}
   {matches.length>1&&<details>
    <summary>核对相近页面 · {matches.length} 篇<ChevronDown size={15}/></summary>
    {matches.map(p=><div className="plan-row" key={p.url}>
      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}<ArrowUpRight size={14}/></a>
      <button type="button" aria-pressed={p.url===url} onClick={()=>change({mode:mode==='保留'?mode:'优化',url:p.url})}>{p.url===url?'已选':'选用原文'}</button>
    </div>)}
   </details>}
 </div>;
}
