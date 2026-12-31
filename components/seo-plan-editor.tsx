'use client';
import {seoText} from './seo-display';
import {coverage,hub,product,sourcing} from '../lib/studio/sourcing-editorial.mjs';
import {useRef,useState} from 'react';
import {MergePreview,KeywordFields,ReaderChoice} from './seo-merge-preview';
import {invalidCore,key} from '../lib/studio/campaign.mjs';
import {opportunities,planningTerm,planFit,suggestedTerms} from '../lib/studio/plan-fit.mjs';
import {proposedStrategy,strategyIssue} from '../lib/studio/seo-strategy.mjs';
import {canonical,official,pageType} from '../lib/studio/site-review.mjs';
import {ArrowUpRight,ChevronDown,Ellipsis,Plus,ArrowDownToLine,CheckCheck} from 'lucide-react';
import {PlanForecast,PlacementChoice,StrategyFields} from './plan-placement';
import {titleReview,seriesOptions,placementFor,placementDecisions,kinds,priorities,terms,type Article,type Plan,type PlanReader} from '../lib/studio/content-plan';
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

export function PlanEditor({report,keyword,plan,change,names:groupNames,error,refresh}:{refresh?:(update:boolean)=>void;report:Record<string,any>;keyword:string;plan:Plan;change:(p:Plan)=>void;names:Record<number,string>;error:string}){
  const [undo,setUndo]=useState<Plan|null>(null);
  const [collapsed,setCollapsed]=useState<number[]>([]);
  const [newTopic,setNewTopic]=useState('');
  const [mergeIds,setMergeIds]=useState<string[]|null>(null);
  const cards=useRef(new Map<string,HTMLDivElement>());
  const [lastLocated,setLastLocated]=useState('');
  const selected=plan.items.filter(a=>a.included);
  const readers:PlanReader[]=report.campaign?.readers||[];
  const measures=opportunities(report);
  const eligible=(w:string)=>!invalidCore(w,keyword)&&measures.get(key(w))?.selected!==false&&planningTerm(report,w);
  const names={...groupNames};
  for(const n of plan.groups){
    if(!report.campaign?.clusters?.length||measures.get(key(names[n]))?.selected!==false)continue;
    const group=report.keywordClusters?.[n];
    names[n]=[group?.coreKeyword,...(group?.relatedKeywords||[])].find(w=>w&&measures.get(key(w))?.selected)||'待调整选题';
  }
  const coverageCount=new Set(selected.flatMap(a=>terms(a.keywords).filter(eligible).map(key))).size;
  const reviews=plan.items.map(a=>titleReview(a,selected,keyword,report));
  const fits=new Map(plan.items.map(a=>[a,planFit(a,keyword,report)]));
  const suggestions=seriesOptions(keyword,plan.items,readers).map(a=>{
    const terms=suggestedTerms(a,keyword,report);
    return terms.length?{...a,keywords:terms.join('、')}:a;
  }).filter(a=>planFit(a,keyword,report).verified);
  const decisions=placementDecisions(selected,report,a=>fits.get(a)!);
  const choice=(a:Article)=>decisions.get(a.id)?.choice||placementFor(a,fits.get(a)!.site);
  const pending=(a:Article)=>!!decisions.get(a.id)?.conflict;
  const conflicts=selected.filter(pending);
  const suggested=selected.filter(a=>!a.placement&&!pending(a)&&fits.get(a)!.verified&&!reviews[plan.items.indexOf(a)].error);
  const allNew=suggested.every(a=>choice(a).mode==='新增');
  const assigned=selected.map(a=>({...a,placement:pending(a)?undefined:choice(a)}));
  const count=(mode:string)=>selected.filter(a=>!pending(a)&&choice(a).mode===mode).length;
  function locate(){
    const next=conflicts[(conflicts.findIndex(a=>a.id===lastLocated)+1)%conflicts.length];
    if(!next)return;
    setLastLocated(next.id);
    setCollapsed(prev=>prev.filter(n=>n!==next.groups[0]));
    requestAnimationFrame(()=>{
      const card=cards.current.get(next.id);
      card?.focus({preventScroll:true});
      card?.scrollIntoView({block:'center'});
    });
  }
  const pairs=selected.flatMap(a=>{
    const url=canonical(official(decisions.get(a.id)?.choice?.url));
    const near=selected.slice(selected.indexOf(a)+1).find(b=>b.id===reviews[plan.items.indexOf(a)].nearId||
      url&&url===canonical(official(decisions.get(b.id)?.choice?.url))||report.opportunities&&fits.get(a)?.core&&key(fits.get(a)?.core)===key(fits.get(b)?.core));
    return near?[[a,near]]:[];
  });
  function update(items:Article[],id=plan.current,remember=false){
    const active=new Set(items.filter(i=>i.included).map(i=>i.id));
    const revised=items.map(a=>{
      if(!a.included&&(a.placement&&a.placement.mode!=='新增'&&!official(a.placement.url)||strategyIssue(a,items,a.placement))){
        remember=true;
        return {...a,placement:undefined,strategy:undefined};
      }
      if(!a.strategy)return a;
      const links=a.strategy.links.filter(l=>!l.targetId||active.has(l.targetId));
      if(links.length===a.strategy.links.length)return a;
      remember=true;
      return {...a,strategy:{...a.strategy,links}};
    });
    setUndo(remember?plan:null);
    change({...plan,items:revised,current:items.find(a=>a.included&&a.id===id)?.id||items.find(a=>a.included)?.id||''});
  }
  function patch(a:Article,fields:Partial<Article>){
    if(fields.title!==undefined||fields.keywords!==undefined)fields.placement=undefined;
    if('placement' in fields&&a.strategy&&(!fields.placement||fields.placement.mode!==choice(a).mode||
      canonical(official(fields.placement.url))!==canonical(official(choice(a).url))))fields.strategy=undefined;
    update(plan.items.map(i=>i===a?{...a,...fields}:i),plan.current,!!a.strategy&&'strategy' in fields&&!fields.strategy);
  }
  function confirmBatch(){
    update(plan.items.map(a=>suggested.includes(a)?{...a,placement:choice(a)}:a),plan.current,true);
  }
  function merge(joined:Article,ids:string[]){
    update(plan.items.flatMap(a=>a.id===joined.id?[joined]:ids.includes(a.id)?[]:[a]),joined.id,true);
    setCollapsed(collapsed.filter(n=>n!==joined.groups[0]));
    setMergeIds(null);
  }
  return <div className="seo-plan">
    <div className="plan-row"><span data-guide={!conflicts.length?'seo-plan':undefined} data-guide-text={selected.length&&selected.length===count('保留')?'已选文章均保留原文，不会生成新稿。':undefined} aria-live="polite">已选{selected.length}/{plan.items.length}篇 · 覆盖{coverageCount}词</span>
      <div className="plan-tools">{undo&&<button type="button" onClick={()=>{change(undo);setUndo(null);}}>撤销上次操作</button>}
        {selected.length>=2&&<button type="button" onClick={()=>setMergeIds(selected.map(a=>a.id))}>合并选题</button>}
        {suggested.length>0&&<button type="button" className="launch-primary plan-batch" onClick={confirmBatch}>
          <CheckCheck size={15} aria-hidden="true"/>{allNew?'批量确认新增':'批量确认推荐'}（{suggested.length}篇）
        </button>}
      </div>
    </div>
    <div className="plan-totals" aria-live="polite">
      {['新增','优化','保留','待核对'].map(v=><span key={v} data-pending={v==='待核对'&&!!conflicts.length}>{v}<b>{v==='待核对'?conflicts.length:count(v)}</b></span>)}
    </div>
    {conflicts.length>0?<div className="plan-row plan-conflicts">
      <UIFeedback tone="error">{conflicts.length}篇有冲突，{suggested.length?'批量确认将跳过这些选题。':'请核对后继续。'}</UIFeedback>
      <button data-guide="seo-plan" data-guide-text="逐篇核对冲突，确认新增、优化或保留，再进入排期。" type="button" onClick={locate}><ArrowDownToLine size={14} aria-hidden="true"/>定位冲突</button>
    </div>:suggested.length>0&&!error&&<small>已自动应用推荐，可逐篇调整或直接进入下一步。</small>}
    <div className="plan-row plan-inventory">
      <small>官网索引{report.planning?.pages?.length||0}页{sourcing(keyword)&&' · 另查1688专题'} · 排期{count('优化')+count('新增')}篇</small>
      {refresh&&<div className="plan-tools"><button type="button" onClick={()=>refresh(false)}>重新读取</button>
        {!!report.planning?.sources?.length&&<button type="button" onClick={()=>refresh(true)}>更新官网索引</button>}</div>}
    </div>
    <PlanForecast plan={plan} selected={assigned} report={report} keyword={keyword} change={change}/>
    {pairs.map(([a,b])=><div key={a.id} className="plan-row title-alternative">
      <span>核对重叠选题：「{a.title}」和「{b.title}」</span>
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
      {!!suggestions.length&&<details><summary>补充系列选题 · {suggestions.length}个建议<ChevronDown size={15}/></summary>
        <div className="plan-fields">
          {suggestions.map(a=><div className="plan-item" key={a.id}>
            <span>{seoText(a.title)}</span><small>{seoText(a.reason)}</small>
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
        return fit.verified&&fit.measured&&terms(a.keywords).every(eligible)&&!reviews[plan.items.indexOf(a)].nearId;
      });
      const all=recommended.every(a=>a.included);
      return <section key={n} className="term-panel plan-group">
        <div className="plan-row"><button type="button" className="plan-toggle" aria-expanded={!collapsed.includes(n)} onClick={()=>setCollapsed(collapsed.includes(n)?collapsed.filter(i=>i!==n):[...collapsed,n])}>
            {names[n]} · {list.filter(a=>a.included).length}/{list.length}篇<ChevronDown size={15}/>
          </button>
          <div className="plan-tools">
            {list.length>1&&recommended.length>0&&<button type="button" onClick={()=>update(plan.items.map(a=>recommended.includes(a)?{...a,included:!all}:a))}>{all?'取消推荐项':'选择推荐项'}</button>}
            <button type="button" disabled={plan.items.length>=50} onClick={()=>{
              setCollapsed(collapsed.filter(i=>i!==n));
              let serial=1;
              while(plan.items.some(i=>i.id==='manual:'+serial))serial++;
              const id='manual:'+serial;
              const readerId=list.find(a=>a.included&&a.readerId)?.readerId||readers[0]?.id;
              const group=report.keywordClusters?.[n];
              const assigned=new Set(selected.map(a=>key(terms(a.keywords)[0])));
              const initial=report.campaign?.clusters?.length
                ?[group?.coreKeyword,...(group?.relatedKeywords||[])].find(w=>w&&measures.get(key(w))?.selected&&!assigned.has(key(w)))
                :[group?.coreKeyword,keyword].find(w=>w&&eligible(w));
              setNewTopic(id);
              update([...plan.items,{id,readerId,groups:[n],title:'',keywords:(initial||'').slice(0,800),kind:'专题文章',priority:'中',reason:'手动新增',included:true}],id,true);
            }}><Plus size={14}/>新增选题</button>
          </div>
        </div>
        {!collapsed.includes(n)&&!list.length&&<small>{plan.items.some(a=>a.groups.includes(n))?'本组已合并到其他选题。':'本组暂无选题，可手动新增。'}</small>}
        {!collapsed.includes(n)&&list.map(a=>{
          const {error:issue,tips,suggestion}=reviews[plan.items.indexOf(a)];
          const words=terms(a.keywords),clean=words.filter(eligible);
          const fit=fits.get(a)!;
          const reader=readers.find(r=>r.id===a.readerId);
          const {core,product:service,site,metric}=fit;
          const decision=decisions.get(a.id),placement=choice(a),needsCheck=pending(a);
          const strategy=a.strategy||proposedStrategy(a,fit,placement,assigned.filter(item=>item.placement));
          const url=official(placement.url);
          const source=url?site.matches.find(p=>canonical(p.url)===canonical(url))||{url,title:'查看原文',excerpt:''}:site.page;
          const achieved=site.achieved&&site.page&&canonical(site.page.url)===canonical(url);
          const alternative=!fit.verified?suggestedTerms(a,keyword,report)[0]:'';
          return <div key={a.id} className="plan-item" data-conflict={needsCheck} tabIndex={needsCheck?-1:undefined}
            ref={el=>{if(el)cards.current.set(a.id,el);else cards.current.delete(a.id)}}>
          <div className="plan-row">
            <label className="intent-choice"><input type="checkbox" checked={a.included} onChange={()=>patch(a,{included:!a.included})}/>{seoText(a.title||'待填写标题')}</label>
            <div className="plan-tools"><small>{!fit.verified||!fit.measured?'待验证':a.priority+'优先级'}{needsCheck?' · 待核对':achieved?' · 已达标':site.status==='covered'?' · 已覆盖':''}</small>
              <TopicActions article={a} remove={()=>update(plan.items.filter(i=>i!==a),plan.current,true)}/>
            </div>
          </div>
          <div className="plan-at-glance">
            <span>核心词 · {seoText(core||'待填写')}</span>
            {metric?.rank&&<span>第{metric.rank}名 → {metric.target}</span>}
            {service?.url?<a href={service.url} target="_blank" rel="noopener noreferrer">{seoText(service.title)} <ArrowUpRight size={13}/></a>:
              service?.title?<span>{seoText(service.title)}</span>:!fit.verified&&<span>待核实选题依据</span>}
            {reader&&<span>{reader.title}</span>}
          </div>
          {source&&!needsCheck&&<small className="plan-source">{placement.url?'主页面':'相关原文'} · {pageType(source.url)} · <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title===a.title?'查看原文':seoText(source.title)} <ArrowUpRight size={13}/></a></small>}
          {needsCheck&&<UIFeedback tone="error">{decision?.conflict}</UIFeedback>}
          {a.included&&<PlacementChoice article={a} keyword={keyword} pages={report.planning?.pages||[]} site={site}
            choice={decision?.choice||null} conflict={decision?.conflict} automatic={!a.placement} change={placement=>patch(a,{placement})}/>}
          <div className="plan-sections">
          <details>
            <summary>推荐依据{tips.length>0?' · '+tips.length+'条标题建议':''}<ChevronDown size={15}/></summary>
            <dl className="intent-info plan-info">
              <dt>推荐理由</dt><dd>{seoText(fit.reason)}</dd>
              <dt>官网核对</dt><dd>{seoText(site.reason)}</dd>
              {service?.source&&<><dt>知识切片</dt><dd>{seoText(service.source)}</dd></>}
              {source?.excerpt&&<><dt>原文摘要</dt><dd>{source.excerpt.slice(0,180)}{source.excerpt.length>180?'…':''}</dd></>}
              <dt>内容方向</dt><dd>{a.kind} · {seoText(a.intent||a.reason)}</dd>
              {tips.length>0&&<><dt>标题建议</dt><dd>{tips.join(' ')}</dd></>}
            </dl>
          </details>
          {a.included&&!needsCheck&&placement.mode!=='保留'&&<StrategyFields article={a} selected={assigned} site={site} value={strategy} choice={placement}
            change={strategy=>patch(a,{strategy})} reset={()=>patch(a,{strategy:undefined})}/>}
          <details key="edit-topic" open={a.id===newTopic}>
            <summary>编辑选题 · {terms(a.keywords).length}个关键词<ChevronDown size={15}/></summary>
            <div className="plan-fields">
              <label>文章标题<input aria-invalid={!!issue} maxLength={200} value={a.title} placeholder="请输入" onChange={e=>patch(a,{title:e.target.value})}/></label>
              <ReaderChoice readers={readers} value={a.readerId} change={readerId=>patch(a,{readerId})}/>
              <KeywordFields value={a.keywords} change={keywords=>patch(a,{keywords})}/>
              <label>搜索意图<textarea rows={2} maxLength={300} value={a.intent||''} placeholder={names[n]} onChange={e=>patch(a,{intent:e.target.value||undefined})}/></label>
              <div className="plan-options">
                <Choice label="文章类型" value={a.kind} options={kinds} change={kind=>patch(a,{kind:kind as Article['kind']})}/>
                <Choice label="优先级" value={a.priority} options={priorities} change={priority=>patch(a,{priority:priority as Article['priority']})}/>
              </div>
            </div>
          </details>
          </div>
          {alternative&&<div className="plan-row title-alternative">
            <span>建议核心词：{alternative}</span><button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...a,strategy:undefined,placement:undefined,keywords:suggestedTerms(a,keyword,report).join('、')}:i),plan.current,true)}>采用建议词</button>
          </div>}
          {words.length>clean.length&&<div className="plan-row title-alternative">
            <span>{words.length-clean.length}个词仅供研究或未选入规划。{!clean.length&&'请调整核心词。'}</span>
            {!!clean.length&&<button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...a,strategy:undefined,placement:undefined,keywords:clean.join('、')}:i),plan.current,true)}>移除这些词</button>}
          </div>}
          {issue&&<UIFeedback tone="error">{issue}</UIFeedback>}
          {suggestion&&<div className="plan-row title-alternative"><span>{suggestion}</span>
            <button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...i,strategy:undefined,placement:undefined,title:suggestion}:i),plan.current,true)}>采用建议</button>
          </div>}
          {a.groups.length>1&&<small>同时覆盖：{a.groups.slice(1).map(i=>names[i]).join('、')}</small>}
        </div>})}
      </section>;
    })}
    {error&&<div className="plan-row plan-conflicts">
      <UIFeedback tone="error">{conflicts.length?'还有'+conflicts.length+'篇待核对：'+decisions.get(conflicts[0].id)?.conflict:error}</UIFeedback>
      {!!conflicts.length&&<button type="button" onClick={locate}>定位冲突</button>}
    </div>}
  </div>;
}
