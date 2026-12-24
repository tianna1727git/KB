'use client';
import {coverage,hub,product,sourcing} from '../lib/studio/sourcing-editorial.mjs';
import {useState} from 'react';
import {MergePreview,KeywordFields,ReaderChoice} from './seo-merge-preview';
import {invalidCore} from '../lib/studio/campaign.mjs';
import {planFit,suggestedTerms} from '../lib/studio/plan-fit.mjs';
import {ArrowUpRight,ChevronDown,Ellipsis,Plus} from 'lucide-react';
import {PlanForecast,PlacementChoice} from './plan-placement';
import {titleReview,seriesOptions,placementFor,kinds,priorities,terms,type Article,type Plan,type PlanReader} from '../lib/studio/content-plan';
import {UIFeedback} from './ui-feedback';

function Choice({label,value,options,change}:{label:string;value:string;options:readonly string[];change:(v:string)=>void}){
  return <label>{label}<span className="launch-select">
    <select value={value} onChange={e=>change(e.target.value)}>{options.map(v=><option key={v}>{v}</option>)}</select>
    <ChevronDown size={16} aria-hidden="true"/>
  </span></label>;
}

function TopicActions({article,remove}:{article:Article;remove:()=>void}){
  const [open,setOpen]=useState(false);
  return <div className="topic-actions" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}
    onKeyDown={e=>{if(open&&e.key==='Escape'){
      e.preventDefault();e.stopPropagation();setOpen(false);e.currentTarget.querySelector('button')?.focus();
    }}}>
    <button type="button" aria-label={'更多操作：'+(article.title||'待填写标题')} aria-expanded={open}
      onClick={e=>{e.currentTarget.focus();setOpen(!open);}}><Ellipsis size={17} aria-hidden="true"/></button>
    {open&&<div className="topic-popover"><button type="button" onMouseDown={e=>e.preventDefault()} onClick={remove}>删除选题</button></div>}
  </div>;
}

export function PlanEditor({report,keyword,plan,change,names,error,refresh}:{refresh?:(update:boolean)=>void;report:Record<string,any>;keyword:string;plan:Plan;change:(p:Plan)=>void;names:Record<number,string>;error:string}){
  const [undo,setUndo]=useState<Plan|null>(null);
  const [collapsed,setCollapsed]=useState<number[]>([]);
  const [newTopic,setNewTopic]=useState('');
  const [mergeIds,setMergeIds]=useState<string[]|null>(null);
  const selected=plan.items.filter(a=>a.included);
  const readers:PlanReader[]=report.campaign?.readers||[];
  const coverageCount=new Set(selected.flatMap(a=>terms(a.keywords).filter(w=>!invalidCore(w,keyword)))).size;
  const reviews=plan.items.map(a=>titleReview(a,selected,keyword,report));
  const fits=new Map(plan.items.map(a=>[a,planFit(a,keyword,report)]));
  const suggestions=seriesOptions(keyword,plan.items,readers).map(a=>{
    const terms=suggestedTerms(a,keyword,report);
    return terms.length?{...a,keywords:terms.join('、')}:a;
  }).filter(a=>planFit(a,keyword,report).verified);
  const count=selected.filter(a=>placementFor(a,fits.get(a)!.site).mode!=='保留').length;
  const flagged=selected.filter(a=>reviews[plan.items.indexOf(a)].error);
  const pairs=selected.flatMap(a=>{
    const near=selected.find(b=>b.id===reviews[plan.items.indexOf(a)].nearId);
    return near&&selected.indexOf(a)<selected.indexOf(near)?[[a,near]]:[];
  });
  function update(items:Article[],id=plan.current,remember=false){
    setUndo(remember?plan:null);
    change({...plan,items,current:items.find(a=>a.included&&a.id===id)?.id||items.find(a=>a.included)?.id||''});
  }
  function patch(a:Article,fields:Partial<Article>){
    if(fields.title!==undefined||fields.keywords!==undefined)fields.placement=undefined;
    if(fields.included===false)fields.placement=undefined;
    update(plan.items.map(i=>i===a?{...a,...fields}:i));
  }
  function merge(joined:Article,ids:string[]){
    update(plan.items.flatMap(a=>a.id===joined.id?[joined]:ids.includes(a.id)?[]:[a]),joined.id,true);
    setCollapsed(collapsed.filter(n=>n!==joined.groups[0]));
    setMergeIds(null);
  }
  return <div className="seo-plan">
    <div className="plan-row"><span>候选{plan.items.length}篇 · 已纳入{selected.length}篇 · 待排期{count}篇 · 覆盖{coverageCount}个关键词{flagged.length>0&&" · "+flagged.length+" 个标题需修改"}</span>
      <div className="plan-tools">{undo&&<button type="button" onClick={()=>{change(undo);setUndo(null);}}>撤销上次操作</button>}
        {selected.length>=2&&<button type="button" onClick={()=>setMergeIds(selected.map(a=>a.id))}>合并选题</button>}
      </div>
    </div>
    {readers.length>1&&<small>主读者分布 · {readers.map(r=>r.title+' '+selected.filter(a=>a.readerId===r.id).length+' 篇').join(' · ')}</small>}
    <div className="plan-row plan-inventory">
      <small>已核对 {report.planning?.pages.length||0} 个官网页面{sourcing(keyword)&&'及 1688 专题目录'}。只为新增和优化的文章排期。</small>
      {refresh&&<div className="plan-tools"><button type="button" onClick={()=>refresh(false)}>重新读取</button>
        {!!report.planning?.sources?.length&&<button type="button" onClick={()=>refresh(true)}>更新官网索引</button>}</div>}
    </div>
    <PlanForecast plan={plan} report={report} keyword={keyword} change={change}/>
    {pairs.map(([a,b])=><div key={a.id} className="plan-row title-alternative">
      <span>选题相近：「{a.title}」和「{b.title}」</span>
      <button type="button" onClick={()=>setMergeIds([a.id,b.id])}>预览合并</button>
    </div>)}
    {mergeIds&&<MergePreview selected={selected} initial={mergeIds} keyword={keyword} report={report} names={names}
      cancel={()=>setMergeIds(null)} confirm={merge}/>}

    {sourcing(keyword)&&<section className="term-panel">
      <details><summary>官网已发布 · {coverage.length}篇<ChevronDown size={15}/></summary>
        <div className="plan-fields">
          {coverage.map(x=><div key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.name} · {x.question} ↗</a>
            <small>{x.format}</small></div>)}
          <div className="plan-row"><a href={hub} target="_blank" rel="noopener noreferrer">查看专题↗</a>
            <a href={product} target="_blank" rel="noopener noreferrer">核对产品条件↗</a></div>
        </div>
      </details>
      {!!suggestions.length&&<details><summary>补充系列选题 · {suggestions.length} 个建议<ChevronDown size={15}/></summary>
        <div className="plan-fields">
          {suggestions.map(a=><div className="plan-item" key={a.id}>
            <span>{a.title}</span><small>{a.reason}</small>
            <div className="plan-tools"><button type="button" disabled={plan.items.length>=50} onClick={()=>{
              setCollapsed(collapsed.filter(n=>n!==a.groups[0]));
              update([...plan.items,{...a,included:true}],a.id,true);
            }}>加入规划</button></div>
          </div>)}
        </div>
      </details>}
    </section>}
    {plan.groups.map(n=>{
      const list=plan.items.filter(a=>a.groups[0]===n);
      if(!list.length&&invalidCore(names[n],keyword)&&!plan.items.some(a=>a.groups.includes(n)))return null;
      const recommended=list.filter(a=>{
        const fit=fits.get(a)!;
        return fit.verified&&fit.measured&&fit.site.status!=='covered'&&!reviews[plan.items.indexOf(a)].nearId;
      });
      const all=recommended.every(a=>a.included);
      return <section key={n} className="term-panel plan-group">
        <div className="plan-row"><button type="button" className="plan-toggle" aria-expanded={!collapsed.includes(n)} onClick={()=>setCollapsed(collapsed.includes(n)?collapsed.filter(i=>i!==n):[...collapsed,n])}>
            {names[n]} · {list.filter(a=>a.included).length}/{list.length}篇<ChevronDown size={15}/>
          </button>
          <div className="plan-tools">
            {list.length>1&&recommended.length>0&&<button type="button" onClick={()=>update(plan.items.map(a=>recommended.includes(a)?{...a,included:!all,placement:all?undefined:a.placement}:a))}>{all?'取消推荐项':'选择推荐项'}</button>}
            <button type="button" disabled={plan.items.length>=50} onClick={()=>{
              setCollapsed(collapsed.filter(i=>i!==n));
              let serial=1;
              while(plan.items.some(i=>i.id==='manual:'+serial))serial++;
              const id='manual:'+serial;
              const readerId=list.find(a=>a.included&&a.readerId)?.readerId||readers[0]?.id;
              setNewTopic(id);
              update([...plan.items,{id,readerId,groups:[n],title:'',keywords:([report.keywordClusters?.[n]?.coreKeyword,keyword].find(w=>w&&!invalidCore(w,keyword))||'').slice(0,800),kind:'专题文章',priority:'中',reason:'手动新增',included:true}],id,true);
            }}><Plus size={14}/>新增选题</button>
          </div>
        </div>
        {!collapsed.includes(n)&&!list.length&&<small>{plan.items.some(a=>a.groups.includes(n))?'本组已合并到其他选题。':'本组暂无选题，可手动新增。'}</small>}
        {!collapsed.includes(n)&&list.map(a=>{
          const {error:issue,tips,suggestion}=reviews[plan.items.indexOf(a)];
          const words=terms(a.keywords),clean=words.filter(t=>!invalidCore(t,keyword));
          const fit=fits.get(a)!;
          const reader=readers.find(r=>r.id===a.readerId);
          const {core,product:service,site}=fit;
          const alternative=!fit.verified?suggestedTerms(a,keyword,report)[0]:'';
          return <div key={a.id} className="plan-item">
          <div className="plan-row">
            <label className="intent-choice"><input type="checkbox" checked={a.included} onChange={()=>patch(a,{included:!a.included})}/>{a.title||'待填写标题'}</label>
            <div className="plan-tools"><small>{a.kind} · {site.status==='covered'?'官网已覆盖':!fit.verified||!fit.measured?'待验证':a.priority+'优先级'}</small>
              <TopicActions article={a} remove={()=>update(plan.items.filter(i=>i!==a),plan.current,true)}/>
            </div>
          </div>
          <dl className="intent-info plan-info">
            {readers.length>1&&<><dt>主读者</dt><dd>{reader?reader.name+'｜'+reader.title:'请在「编辑选题」中选择主读者'}</dd></>}
            <dt>核心词</dt><dd>{core||'待填写'}</dd>
            {a.intent&&<><dt>搜索意图</dt><dd>{a.intent}</dd></>}
            <dt>关联产品</dt><dd>{service?.url?<a className="intent-official" href={service.url} target="_blank" rel="noopener noreferrer">{service.title}<ArrowUpRight className="plan-external" size={14} aria-hidden="true"/></a>:
              service?service.title+' · 知识切片：'+service.source:'暂无匹配'}{!fit.verified&&' · 待核实'}</dd>
            <dt>推荐理由</dt><dd>{fit.reason}</dd>
            <dt>官网核对</dt><dd>{site.status==='covered'?'优先优化':site.status==='similar'?'相近内容':'索引内未命中，请核对后再新增'}
              {site.page&&<> · <a className="intent-official" href={site.page.url} target="_blank" rel="noopener noreferrer">{site.page.title}<ArrowUpRight className="plan-external" size={14} aria-hidden="true"/></a></>}
              {site.page&&<small>{site.reason}</small>}</dd>
          </dl>
          {a.included&&<PlacementChoice article={a} keyword={keyword} pages={report.planning?.pages||[]} site={site} change={placement=>patch(a,{placement})}/>}
          {alternative&&<div className="plan-row title-alternative">
            <span>建议核心词：{alternative}</span><button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...a,placement:undefined,keywords:suggestedTerms(a,keyword,report).join('、')}:i),plan.current,true)}>采用建议词</button>
          </div>}
          {words.length>clean.length&&<div className="plan-row title-alternative">
            <span>有 {words.length-clean.length} 个平台入口、起批设置或行情词，不计入预估。{!clean.length&&'请改为具体业务词。'}</span>
            {!!clean.length&&<button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...a,placement:undefined,keywords:clean.join('、')}:i),plan.current,true)}>移除无关词</button>}
          </div>}
          {issue&&<UIFeedback tone="error">{issue}</UIFeedback>}
          {suggestion&&<div className="plan-row title-alternative"><span>{suggestion}</span>
            <button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...i,placement:undefined,title:suggestion}:i),plan.current,true)}>采用建议</button>
          </div>}
          {tips.length>0?<details className="title-review">
            <summary>标题建议 · {tips.length}<ChevronDown size={15} aria-hidden="true"/></summary>
            <ul>{tips.map(tip=><li key={tip}>{tip}</li>)}</ul>
          </details>:!issue&&<small>标题基础检查通过</small>}

          {a.groups.length>1&&<small>同时覆盖：{a.groups.slice(1).map(i=>names[i]).join('、')}</small>}
          <details key="edit-topic" open={a.id===newTopic}>
            <summary>编辑选题 · {terms(a.keywords).length}个关键词<ChevronDown size={15}/></summary>
            <div className="plan-fields">
              <label>文章标题<input aria-invalid={!!issue} maxLength={200} value={a.title} placeholder="请输入" onChange={e=>patch(a,{title:e.target.value})}/></label>
              <ReaderChoice readers={readers} value={a.readerId} change={readerId=>patch(a,{readerId})}/>
              <KeywordFields value={a.keywords} change={keywords=>patch(a,{keywords})}/>
              {a.intent!==undefined&&<label>搜索意图<textarea rows={2} maxLength={300} value={a.intent} onChange={e=>patch(a,{intent:e.target.value})}/></label>}
              <div className="plan-options">
                <Choice label="文章类型" value={a.kind} options={kinds} change={kind=>patch(a,{kind:kind as Article['kind']})}/>
                <Choice label="优先级" value={a.priority} options={priorities} change={priority=>patch(a,{priority:priority as Article['priority']})}/>
              </div>
            </div>
          </details>
        </div>})}
      </section>;
    })}
    {error&&<UIFeedback tone="error">{error}</UIFeedback>}
  </div>;
}
