'use client';
import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {flowLabels,maxClusters,queryKey} from '../lib/studio/cluster-selection.mjs';
import {researchCategory} from '../lib/studio/research-category.mjs';
import {noData,seoText} from './seo-display';
import './seo-cluster-list.css';

type Keyword={keyword:string;reason:string;label:string;category:string;verifiedDemand:boolean;historyVolume?:number|'<5';historyPeriod?:string};
type Cluster={
  name:string;terms:string[];keywords?:Keyword[];label:string;flow:string;
  reason:string;scenario?:string;product?:string;url?:string;source?:string;readerIds?:string[];
  coveredTitle?:string;coveredURL?:string;
};
export type ClusterChoice=Cluster&{picked:string[]};
export type FilteredTerm={keyword:string;reason:string};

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
            <button type="button" className="sc-show" aria-expanded={open} disabled={!!editor}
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
            <div className="sc-words" role="group" aria-label={name+'的关键词'}>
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

export function FilteredKeywords({items}:{items:FilteredTerm[]}){
  if(!items.length)return null;
  return <details className="seed-details sc-filtered"><summary>已过滤{items.length}个关键词 · 查看原因<ChevronDown size={14} aria-hidden="true"/></summary>
    <dl>{items.map(({keyword,reason})=><div key={keyword}><dt>{seoText(keyword)}</dt><dd>{seoText(reason)}</dd></div>)}</dl>
  </details>;
}
