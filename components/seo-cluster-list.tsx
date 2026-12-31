'use client';
import {useEffect,useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {flowLabels,maxCandidates,maxClusters,queryKey} from '../lib/studio/cluster-selection.mjs';
import {maxClusterTerms,queryIntentKey} from '../lib/studio/research-clusters.mjs';
import {researchCategory} from '../lib/studio/research-category.mjs';
import {noData,seoText} from './seo-display';
import {UIFeedback} from './ui-feedback';
import './seo-cluster-list.css';

type Keyword={keyword:string;reason:string;label:string;category:string;verifiedDemand:boolean;historyVolume?:number|'<5';historyPeriod?:string};
type Cluster={
  name:string;terms:string[];keywords?:Keyword[];label:string;flow:string;
  reason:string;scenario?:string;product?:string;url?:string;source?:string;readerIds?:string[];
  coveredTitle?:string;coveredURL?:string;
};
export type ClusterChoice=Cluster&{picked:string[]};
export type RoutingTerm={keyword:string;reason:string;from?:string;to?:string;targets?:string[]};
export type KeywordRouting={reassigned:RoutingTerm[];pending:RoutingTerm[];filtered:RoutingTerm[]};

// Preserve the proposed order for both the manual copy list and the API seed budget.
export function priorityTerms(row:Cluster){
  if(!row.keywords)return row.label==='优先推荐'?row.terms:[];
  const priority=new Set(row.keywords.filter(k=>k.label==='优先研究').map(k=>queryKey(k.keyword)));
  return row.terms.filter(term=>priority.has(queryKey(term)));
}

type Props={
  rows:ClusterChoice[];brand?:Record<string,any>;readers:{id:string;title:string}[];
  editing?:string;editor:React.ReactNode;onEdit:(row:ClusterChoice)=>void;
  onPick:(row:ClusterChoice,words:string[])=>void;
};

export function SeoClusterList({rows,brand,readers,editing,editor,onEdit,onPick}:Props){
  const [expanded,setExpanded]=useState('');
  const atLimit=rows.filter(r=>r.picked.length).length>=maxClusters;
  const guideRow=!editor&&(rows.find(r=>r.name===expanded)??rows.find(r=>r.picked.length)??rows[0]);
  return <div className="candidate-scroll"><table className="inna-records candidate-table sc-list" aria-label="关键词簇">
    <thead><tr><th scope="col">关键词簇</th><th scope="col">关键词</th><th scope="col">推荐理由与关联服务</th></tr></thead>
    {rows.map(row=>{
      const {terms,picked,name}=row;
      const all=picked.length===terms.length,active=!!picked.length;
      const disabled=!!editor||(!active&&atLimit);
      const open=expanded===name||editing===name;
      const matches=readers.filter(r=>row.readerIds?.includes(r.id));
      const preview=(active?picked:terms).slice(0,3);
      const flow=row.flow==='unknown'?'':flowLabels[row.flow as keyof typeof flowLabels];
      return <tbody key={name}>
        <tr data-picked={active}>
          <td><label className="seed-choice">
            <input type="checkbox" aria-label={'全选'+name} disabled={disabled} checked={all}
              ref={el=>{if(el)el.indeterminate=active&&!all}}
              onChange={e=>onPick(row,e.target.checked?terms:[])}/>
            <span>{seoText(name)}<small>{row.label==='优先推荐'?'优先研究':row.label}{flow&&' · '+flow}</small></span>
          </label></td>
          <td>{seoText(preview.join('、'))}{(active?picked:terms).length>preview.length&&'…'}
            <button type="button" className="sc-show" data-guide={row===guideRow&&!open?'seo-clusters':undefined} aria-expanded={open} disabled={!!editor}
              aria-label={'调整'+name+'的关键词，已选'+picked.length+'个，共'+terms.length+'个'}
              onClick={()=>setExpanded(open?'':name)}>
              已选{picked.length}/{terms.length} · {open?'收起':'调整关键词'}<ChevronDown size={14} aria-hidden="true"/>
            </button>
          </td>
          <td>{seoText(row.reason)}<small>关联服务：{row.product&&row.url?
            <a href={row.url} target="_blank" rel="noopener noreferrer">{seoText(row.product)} ↗</a>:
            seoText(row.product)||noData}{row.coveredTitle&&' · 官网有相近内容'}</small></td>
        </tr>
        {open&&<tr className="sc-open"><td colSpan={3}>
          {editing===name?editor:<>
            <div className="term-heading">
              <strong>{seoText(name)}</strong>
              <div className="term-filters">
                <button type="button" disabled={disabled} onClick={()=>onPick(row,active?[]:terms)}>{active?'清空本簇':'全选本簇'}</button>
                <button type="button" className="launch-primary" disabled={disabled} onClick={()=>onEdit(row)}>编辑关键词</button>
              </div>
            </div>
            <div className="sc-words" data-guide={row===guideRow?'seo-clusters':undefined}
              data-guide-text="只勾选需要查量的词。要补充新词，请点「编辑关键词」。" role="group" aria-label={name+'的关键词'}>
              {terms.map(term=>{
                const data=row.keywords?.find(k=>queryKey(k.keyword)===queryKey(term));
                return <label key={term} className="sc-word">
                  <input type="checkbox" checked={picked.includes(term)} disabled={disabled} aria-label={term}
                    onChange={e=>onPick(row,terms.filter(t=>t===term?e.target.checked:picked.includes(t)))}/>
                  <span>{seoText(term)}</span>
                  <span>{data?.category||researchCategory(term,brand,brand?.products)}</span>
                  <span>{data?.label||'手动补充'}</span>
                  <span title={data?.historyPeriod&&data.historyPeriod+'月均搜索量'}>{data?.historyVolume!=null?'历史月均'+data.historyVolume:'搜索量待验证'}</span>
                  {data?.reason&&<small>{seoText(data.reason)}</small>}
                </label>;
              })}
            </div>
            {(row.source||row.coveredTitle||matches.length>0||row.scenario&&row.scenario!==name)&&
              <details className="seed-details"><summary>查看推荐依据<ChevronDown size={14} aria-hidden="true"/></summary>
                {row.scenario&&row.scenario!==name&&<small>业务场景：{seoText(row.scenario)}</small>}
                {!!matches.length&&<small>目标读者：{seoText(matches.map(r=>r.title).join('、'))}</small>}
                {row.source&&<small>知识切片：{seoText(row.source)}</small>}
                {row.coveredTitle&&<small>相近内容：{row.coveredURL?<a href={row.coveredURL} target="_blank" rel="noopener noreferrer">{seoText(row.coveredTitle)} ↗</a>:seoText(row.coveredTitle)}</small>}
              </details>}
          </>}
        </td></tr>}
      </tbody>;
    })}
  </table></div>;
}

type Assign=(term:RoutingTerm,target:string)=>boolean;
function AssignKeyword({term,rows,disabled,onAssign,limit}:{term:RoutingTerm;rows:ClusterChoice[];disabled:boolean;onAssign:Assign;limit:(row:ClusterChoice)=>string}){
  const [choice,setChoice]=useState('');
  // Only the destinations returned for this specific keyword are eligible.
  const options=rows.filter(r=>term.targets?.includes(r.name));
  if(!options.length)return null;
  const target=options.length===1?options[0]:options.find(r=>r.name===choice);
  const full=options.every(r=>limit(r));
  return <div className="term-filters sc-assign">
    {options.length===1?<span>目标簇：{seoText(options[0].name)}{limit(options[0])}</span>:<span className="launch-select">
      <select disabled={disabled||full} aria-label={'选择'+term.keyword+'的关键词簇'} value={target?.name||''}
        onChange={e=>setChoice(e.target.value)}>
        <option value="">{full?'已达选择上限':'选择关键词簇'}</option>
        {options.map(r=><option key={r.name} value={r.name} disabled={!!limit(r)}>
          {seoText(r.name)}{limit(r)}
        </option>)}
      </select>
      <ChevronDown size={14} aria-hidden="true"/>
    </span>}
    <button type="button" className="launch-primary" disabled={disabled||!target||!!limit(target)}
      aria-label={'加入并选中'+term.keyword} onClick={()=>target&&onAssign(term,target.name)}>加入并选中</button>
  </div>;
}

export function SeoKeywordRouting({routing,rows,disabled,onAssign}:{
  routing:KeywordRouting;rows:ClusterChoice[];disabled:boolean;onAssign:Assign;
}){
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>setNotice(''),3200);
    return ()=>clearTimeout(timer);
  },[notice]);
  const assign:Assign=(term,target)=>{
    const ok=onAssign(term,target);
    setNotice(ok?seoText('已将「'+term.keyword+'」加入「'+target+'」并选中。'):'');
    return ok;
  };
  // Reconcile with edits as well as direct assignments, without changing the original audit.
  const known=new Set(rows.flatMap(r=>r.terms.map(queryIntentKey)));
  const unresolved=(term:RoutingTerm)=>!known.has(queryIntentKey(term.keyword));
  const selected=rows.filter(r=>r.picked.length);
  const count=new Set(selected.flatMap(r=>r.picked.map(queryKey))).size;
  const limit=(r:ClusterChoice)=>r.terms.length>=maxClusterTerms?'（已满）':
    count>=maxCandidates?'（已选'+maxCandidates+'个词）':
    !r.picked.length&&selected.length>=maxClusters?'（已选'+maxClusters+'个簇）':'';
  const sections=[
    {title:'自动调整归属',items:routing.reassigned.filter(t=>rows.some(r=>r.name===t.to&&r.terms.some(word=>queryKey(word)===queryKey(t.keyword))))},
    {title:'待确认关键词',items:routing.pending.filter(unresolved),pending:true},
    {title:'已过滤关键词',items:routing.filtered.filter(unresolved)}
  ];
  return <>
    {sections.map(({title,items,pending})=>items.length>0&&<details key={title} className="seed-details sc-routing">
      <summary>{title}<span className="inna-count">{items.length}</span><ChevronDown size={14} aria-hidden="true"/></summary>
      {pending&&<small>未确认的词不参与查量，可跳过。{items.some(t=>!rows.some(r=>t.targets?.includes(r.name)))&&'暂无匹配簇的词，可手动补充关键词簇或编辑已有簇。'}</small>}
      <ul aria-label={title} tabIndex={0}>{items.map(term=><li key={term.keyword}>
        <div><strong>{seoText(term.keyword)}</strong>
          {term.from&&<span>{term.to?seoText(term.from)+' → '+seoText(term.to):'原簇：'+seoText(term.from)}</span>}
          <small>{seoText(term.reason)}</small>
        </div>
        {!!term.targets?.length&&<AssignKeyword term={term} rows={rows} disabled={disabled} onAssign={assign} limit={limit}/>}
      </li>)}</ul>
    </details>)}
    {notice&&<UIFeedback tone="success" variant="toast" onDismiss={()=>setNotice('')}>{notice}</UIFeedback>}
  </>;
}
