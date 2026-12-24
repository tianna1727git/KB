import {invalidCore,key,validateSeeds,screenCoreRows} from './campaign.mjs';
import {flowConflict,flowOf,maxClusterTerms,queryIntentKey} from './research-clusters.mjs';

export const maxClusters=6;
export const maxResearchTerms=12;
export const flowLabels={outbound:'对外付款',inbound:'接收款项',exchange:'币种兑换',mixed:'收付管理',unknown:'待核实'};
export const queryKey=value=>key(value).replace(/[\u200b-\u200d\ufeff]/g,'');
const termLimit=new TextEncoder();

// Validate again on the server before any paid query. Do not accept client
// product or proof metadata; match against the configured index instead.
export function selectClusters(input,topic){
 if(!Array.isArray(input)||!input.length||input.length>maxClusters)throw Error('请选择1至6个关键词簇。');
 const names=new Set(),queries=new Map(),pairs=new Set();
 const clusters=input.map(row=>{
  const name=typeof row?.name==='string'?row.name.trim():'';
  const id=queryKey(name);
  if(!id||name.length>60||/[\n\r]|https?:/i.test(name)||invalidCore(name,topic))throw Error('请填写简短、具体的业务方向。');
  if(id===queryKey(topic))throw Error('请把Campaign拆成更具体的业务方向。');
  if(names.has(id))throw Error('该关键词簇已存在，请换一个名称。');
  const terms=validateSeeds(row.terms,maxClusterTerms);
  if(!terms||new Set(terms.map(queryIntentKey)).size!==terms.length||terms.some(t=>invalidCore(t,topic)||queryKey(t)===id||queryKey(t)===queryKey(topic)||termLimit.encode(t).length>120))
   throw Error('每簇请填写1至4个需求不同的查询词，不能直接使用Campaign或簇名。');
  const scenario=typeof row.scenario==='string'?row.scenario.trim().slice(0,80):'';
  if([name,scenario,...terms].some(t=>flowConflict(topic,t))||flowConflict(name,scenario)||
     terms.some(t=>flowConflict(name,t)||flowConflict(scenario,t))||
     (flowOf(name)!=='mixed'&&terms.some(a=>terms.some(b=>flowConflict(a,b)))))
   throw Error('「'+name+'」的资金流向不一致，请区分对外付款和接收款项。');
  const pair=JSON.stringify(terms.map(queryIntentKey).sort());
  if(pairs.has(pair))throw Error('两个关键词簇的查询词完全相同，请合并或调整。');
  pairs.add(pair);
  names.add(id);
  for(const t of terms)if(!queries.has(queryKey(t)))queries.set(queryKey(t),t);
  if(queries.size>maxResearchTerms)throw Error('去重后最多研究12个查询词，请减少选簇或精简查询词。');
  const flow=flowOf([name,scenario,...terms].join('，'));
  return {name,scenario:scenario||name,terms:terms.map(t=>queries.get(queryKey(t))),flow:flow==='unknown'?flowOf(topic):flow};
 });
 return {clusters,seeds:[...queries.values()]};
}

// A query can belong to several clusters. Source relationships survive
// provider deduplication, imports and later manual keyword expansion.
export function clusterScope(topic,clusters){
 const origins=new Map();
 for(const c of clusters||[])for(const word of c.terms){
  const id=queryKey(word);
  if(!origins.has(id))origins.set(id,new Set());
  origins.get(id).add(c);
 }
 const list=({keyword,seeds=[],expandedFrom})=>{
  const linked=new Set();
  for(const word of [keyword,...seeds,expandedFrom])for(const c of origins.get(queryKey(word))||[])linked.add(c);
  return [...linked];
 };
 const matches=(c,word)=>!flowConflict([c.name,c.scenario,...c.terms].join('，'),word);
 const rejected=row=>{
  if(!clusters?.length)return false;
  const linked=list(row);
  return queryKey(row.keyword)===queryKey(topic)||flowConflict(topic,row.keyword)||
   !(linked.length?linked:clusters).some(c=>matches(c,row.keyword));
 };
 function screen(rows){
  const checked=screenCoreRows(rows,topic);
  if(!clusters?.length)return checked;
  return checked.map(row=>rejected(row)?{...row,fit:{grade:'D',audienceMatch:false,
    reason:queryKey(row.keyword)===queryKey(topic)?'Campaign名称不参与研究。':'资金流向与所选关键词簇不符。'}}:row);
 }
 return {screen,rejected,names:row=>list(row).filter(c=>matches(c,row.keyword)).map(c=>c.name)};
}
