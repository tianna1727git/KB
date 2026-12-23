'use client';
import {coverage,gaps,hub,product,sourcing,related} from '../lib/studio/sourcing-editorial.mjs';
import {useState} from 'react';
import {MergePreview} from './seo-merge-preview';
import {isQuoteOnly} from '../lib/studio/campaign-intent.mjs';
import {ChevronDown,Ellipsis,Plus} from 'lucide-react';
import {titleReview,kinds,priorities,terms,type Article,type Plan} from '../lib/studio/content-plan';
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

export function PlanEditor({report,keyword,plan,change,names,error}:{report:Record<string,any>;keyword:string;plan:Plan;change:(p:Plan)=>void;names:Record<number,string>;error:string}){
  const [undo,setUndo]=useState<Plan|null>(null);
  const [collapsed,setCollapsed]=useState<number[]>([]);
  const [newTopic,setNewTopic]=useState('');
  const [mergeIds,setMergeIds]=useState<string[]|null>(null);
  const selected=plan.items.filter(a=>a.included);
  const coverageCount=new Set(selected.flatMap(a=>terms(a.keywords).filter(w=>!isQuoteOnly(w,keyword)))).size;
  const reviews=plan.items.map(a=>titleReview(a,selected,keyword,report));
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
    update(plan.items.map(i=>i===a?{...a,...fields}:i));
  }
  function merge(joined:Article,ids:string[]){
    update(plan.items.flatMap(a=>a.id===joined.id?[joined]:ids.includes(a.id)?[]:[a]),joined.id,true);
    setCollapsed(collapsed.filter(n=>n!==joined.groups[0]));
    setMergeIds(null);
  }
  return <div className="seo-plan">
    <div className="plan-row"><span>候选{plan.items.length}篇 · 已纳入{selected.length}篇 · 覆盖{coverageCount}个关键词{flagged.length>0&&" · "+flagged.length+" 个标题需修改"}</span>
      <div className="plan-tools">{undo&&<button type="button" onClick={()=>{change(undo);setUndo(null);}}>撤销上次操作</button>}
        {selected.length>=2&&<button type="button" onClick={()=>setMergeIds(selected.map(a=>a.id))}>合并选题</button>}
      </div>
    </div>
    <small>勾选要纳入规划的文章，下一步核对官网并排期。{selected.length>=2&&'合并前可选择参与的文章并编辑预览。'}</small>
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
      <details><summary>待验证的实操选题<ChevronDown size={15}/></summary>
        <div className="plan-fields">
        <small>根据已发布文章梳理，未验证搜索需求。加入「{names[plan.groups[0]]}」后可编辑。</small>
        {gaps.map((g,i)=>{
          const existing=plan.items.some(a=>a.title===g.title||g.pattern.test(a.title));
          return <div key={g.title} className="plan-item">
            <span>{g.title}</span><small>{g.reason}</small>
            <div className="plan-tools"><button type="button" disabled={existing||plan.items.length>=50} onClick={()=>{
              const group=plan.groups[0];
              setCollapsed(collapsed.filter(n=>n!==group));
              const id='gap:'+i+':'+Date.now();
              update([...plan.items,{id,groups:[group],title:g.title,reason:'待验证 · '+g.reason,kind:'专题文章',priority:'中',keywords:g.title.split('，')[0],included:true}],id,true);
            }}>{existing?'已有相似选题':'加入规划'}</button></div>
          </div>;
        })}
        </div>
      </details>
    </section>}
    {plan.groups.map(n=>{
      const list=plan.items.filter(a=>a.groups[0]===n);
      const all=list.length>0&&list.every(a=>a.included);
      return <section key={n} className="term-panel plan-group">
        <div className="plan-row"><button type="button" className="plan-toggle" aria-expanded={!collapsed.includes(n)} onClick={()=>setCollapsed(collapsed.includes(n)?collapsed.filter(i=>i!==n):[...collapsed,n])}>
            {names[n]} · {list.filter(a=>a.included).length}/{list.length}篇<ChevronDown size={15}/>
          </button>
          <div className="plan-tools">
            {list.length>1&&<button type="button" onClick={()=>update(plan.items.map(a=>list.includes(a)?{...a,included:!all}:a))}>{all?'取消本组':'全选本组'}</button>}
            <button type="button" disabled={plan.items.length>=50} onClick={()=>{
              setCollapsed(collapsed.filter(i=>i!==n));
              let serial=1;
              while(plan.items.some(i=>i.id==='manual:'+serial))serial++;
              const id='manual:'+serial;
              setNewTopic(id);
              update([...plan.items,{id,groups:[n],title:'',keywords:([report.keywordClusters?.[n]?.coreKeyword,keyword].find(w=>w&&!isQuoteOnly(w,keyword))||'').slice(0,800),kind:'专题文章',priority:'中',reason:'手动新增',included:true}],id,true);
            }}><Plus size={14}/>新增选题</button>
          </div>
        </div>
        {!collapsed.includes(n)&&!list.length&&<small>{plan.items.some(a=>a.groups.includes(n))?'本组已合并到其他选题。':'本组暂无选题，可手动新增。'}</small>}
        {!collapsed.includes(n)&&list.map(a=>{
          const {error:issue,tips,suggestion}=reviews[plan.items.indexOf(a)];
          const words=terms(a.keywords),clean=words.filter(t=>!isQuoteOnly(t,keyword));
          return <div key={a.id} className="plan-item">
          <div className="plan-row">
            <label className="intent-choice"><input type="checkbox" checked={a.included} onChange={()=>patch(a,{included:!a.included})}/>{a.title||'待填写标题'}</label>
            <div className="plan-tools"><small>{a.kind} · {a.priority}优先级</small>
              <TopicActions article={a} remove={()=>update(plan.items.filter(i=>i!==a),plan.current,true)}/>
            </div>
          </div>
          <small>核心词 · {terms(a.keywords)[0]||'待填写'}</small>
          {a.intent!==undefined&&<small>搜索意图 · {a.intent}</small>}
          <small>{a.reason}</small>
          {words.length>clean.length&&<div className="plan-row title-alternative">
            <span>有 {words.length-clean.length} 个词仅查询汇率行情，不计入预估。{!clean.length&&'请改为具体业务词。'}</span>
            {!!clean.length&&<button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...a,keywords:clean.join('、')}:i),plan.current,true)}>移除行情词</button>}
          </div>}
          {issue&&<UIFeedback tone="error">{issue}</UIFeedback>}
          {suggestion&&<div className="plan-row title-alternative"><span>{suggestion}</span>
            <button type="button" onClick={()=>update(plan.items.map(i=>i===a?{...i,title:suggestion}:i),plan.current,true)}>采用建议</button>
          </div>}
          {tips.length>0?<details className="title-review">
            <summary>标题建议 · {tips.length}<ChevronDown size={15} aria-hidden="true"/></summary>
            <ul>{tips.map(tip=><li key={tip}>{tip}</li>)}</ul>
          </details>:!issue&&<small>标题基础检查通过</small>}
          {sourcing(keyword)&&related(a.title,a.keywords).slice(0,2).map(x=><small key={x.url}>相近原文：<a href={x.url} target="_blank" rel="noopener noreferrer">{x.name}↗</a> · {x.format}</small>)}
          {a.groups.length>1&&<small>同时覆盖：{a.groups.slice(1).map(i=>names[i]).join('、')}</small>}
          <details key="edit-topic" open={a.id===newTopic}>
            <summary>编辑选题 · {terms(a.keywords).length}个关键词<ChevronDown size={15}/></summary>
            <div className="plan-fields">
              <label>文章标题<input aria-invalid={!!issue} maxLength={200} value={a.title} placeholder="请输入" onChange={e=>patch(a,{title:e.target.value})}/></label>
              <label>覆盖关键词（首个为核心词）<textarea rows={2} maxLength={800} placeholder="用顿号分隔" value={a.keywords} onChange={e=>patch(a,{keywords:e.target.value})}/></label>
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
