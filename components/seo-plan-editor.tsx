'use client';
import {useState} from 'react';
import {ChevronDown,Plus} from 'lucide-react';
import {combine,kinds,priorities,terms,type Article,type Plan} from '../lib/studio/content-plan';
import {UIFeedback} from './ui-feedback';

function Choice({label,value,options,change}:{label:string;value:string;options:readonly string[];change:(v:string)=>void}){
  return <label>{label}<span className="launch-select">
    <select value={value} onChange={e=>change(e.target.value)}>{options.map(v=><option key={v}>{v}</option>)}</select>
    <ChevronDown size={16} aria-hidden="true"/>
  </span></label>;
}

export function PlanEditor({plan,change,names,initial,error}:{plan:Plan;change:(p:Plan)=>void;names:Record<number,string>;initial:number;error:string}){
  const [undo,setUndo]=useState<Plan|null>(null);
  const [collapsed,setCollapsed]=useState<number[]>([]);
  const [warning,setWarning]=useState('');
  const selected=plan.items.filter(a=>a.included);
  const current=selected.find(a=>a.id===plan.current);
  function update(items:Article[],id=plan.current,remember=false){
    setWarning('');setUndo(remember?plan:null);
    change({...plan,items,current:items.find(a=>a.included&&a.id===id)?.id||items.find(a=>a.included)?.id||''});
  }
  function patch(a:Article,fields:Partial<Article>){
    update(plan.items.map(i=>i===a?{...a,...fields}:i));
  }
  function merge(a:Article){
    if(!current)return;
    const joined=combine([current,a]);
    if(joined.keywords.length>800){setWarning('合并后关键词超过800字，请先精简。');return;}
    update(plan.items.filter(i=>i!==a).map(i=>i===current?joined:i),current.id,true);
  }
  return <div className="seo-plan">
    <div className="plan-row"><span>建议{initial}篇 · 已纳入{selected.length}篇 · 覆盖{new Set(selected.flatMap(a=>terms(a.keywords))).size}个关键词</span>
      {undo&&<button type="button" onClick={()=>{change(undo);setUndo(null);}}>撤销上次操作</button>}
    </div>
    <small>依据所选意图和研究选题去重。勾选要保留的文章，再指定一篇生成Brief。合并时保留当前篇的标题。</small>
    {plan.groups.map(n=>{
      const list=plan.items.filter(a=>a.groups[0]===n);
      const all=list.length>0&&list.every(a=>a.included);
      return <section key={n} className="term-panel plan-group">
        <div className="plan-row"><button type="button" className="plan-toggle" aria-expanded={!collapsed.includes(n)} onClick={()=>setCollapsed(collapsed.includes(n)?collapsed.filter(i=>i!==n):[...collapsed,n])}>
            {names[n]} · {list.filter(a=>a.included).length}/{list.length}篇<ChevronDown size={15}/>
          </button>
          <div className="plan-tools">
            {!!list.length&&<button type="button" onClick={()=>update(plan.items.map(a=>list.includes(a)?{...a,included:!all}:a))}>{all?'取消本组':'全选本组'}</button>}
            <button type="button" disabled={plan.items.length>=50} onClick={()=>{
              setCollapsed(collapsed.filter(i=>i!==n));
              let serial=1;
              while(plan.items.some(i=>i.id==='manual:'+serial))serial++;
              const id='manual:'+serial;
              update([...plan.items,{id,groups:[n],title:'',keywords:names[n].slice(0,800),kind:'专题文章',priority:'中',reason:'手动新增',included:true}],id,true);
            }}><Plus size={14}/>新增选题</button>
          </div>
        </div>
        {!collapsed.includes(n)&&list.map(a=><div key={a.id} className="plan-item" data-active={a===current}>
          <div className="plan-row">
            <label className="intent-choice"><input type="checkbox" checked={a.included} onChange={()=>patch(a,{included:!a.included})}/>{a.title||'待填写标题'}</label>
            <small>{a.kind} · {a.priority}优先级</small>
          </div>
          <small>{a.reason}</small>
          {a.groups.length>1&&<small>同时覆盖：{a.groups.slice(1).map(i=>names[i]).join('、')}</small>}
          <details open={a===current}>
            <summary>编辑选题 · {terms(a.keywords).length}个关键词<ChevronDown size={15}/></summary>
            <div className="plan-fields">
              <label>文章标题<input maxLength={200} value={a.title} placeholder="请输入" onChange={e=>patch(a,{title:e.target.value})}/></label>
              <label>覆盖关键词<textarea rows={2} maxLength={800} placeholder="用顿号分隔" value={a.keywords} onChange={e=>patch(a,{keywords:e.target.value})}/></label>
              <div className="plan-options">
                <Choice label="文章类型" value={a.kind} options={kinds} change={kind=>patch(a,{kind:kind as Article['kind']})}/>
                <Choice label="优先级" value={a.priority} options={priorities} change={priority=>patch(a,{priority:priority as Article['priority']})}/>
              </div>
            </div>
          </details>
          <div className="plan-row">
            <label className="intent-choice"><input type="radio" name="plan-current" disabled={!a.included} checked={a===current} onChange={()=>update(plan.items,a.id)}/>本次生成Brief</label>
            <div className="plan-tools">
              {current&&a!==current&&<button type="button" onClick={()=>merge(a)}>合入当前篇</button>}
              <button type="button" onClick={()=>update(plan.items.filter(i=>i!==a),plan.current,true)}>删除</button>
            </div>
          </div>
        </div>)}
      </section>;
    })}
    {(warning||error)&&<UIFeedback tone="error">{warning||error}</UIFeedback>}
    {current&&<small>本次生成：{current.title||'待填写标题'}。仅生成这一篇，消耗模型用量。</small>}
  </div>;
}
