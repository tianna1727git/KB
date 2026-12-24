import {clusterRelevance,conflictReason,keywordReason,reviewOnly} from './campaign-relevance.mjs';
import {invalidCore,key,validateSeeds,screenCoreRows} from './campaign.mjs';
import {candidateLimit,flowConflict,flowOf,maxClusterTerms,queryIntentKey} from './research-clusters.mjs';
import {keywordFocus} from './keyword-focus.mjs';

export const maxClusters=12;
export const maxResearchTerms=12;
export const maxCandidates=candidateLimit;
// Preserve the editor's order within each market. Give each selected
// market a turn before spending a second request on a broader market.
export function researchSeeds(clusters,topic=''){
 const markets=clusters.map(c=>c.terms.filter(t=>!reviewOnly(topic,t)&&!keywordReason(topic,t,true)));
 const unique=new Map();
 for(const terms of markets)for(const term of terms)if(!unique.has(queryKey(term)))unique.set(queryKey(term),term);
 if(unique.size<=maxResearchTerms)return [...unique.values()];
 const chosen=new Set();
 for(let i=0;i<maxClusterTerms;i++)for(const terms of markets){
  if(terms[i])chosen.add(queryKey(terms[i]));
  if(chosen.size===maxResearchTerms)return [...chosen].map(id=>unique.get(id));
 }
 return [...chosen].map(id=>unique.get(id));
}
export const flowLabels={outbound:'对外付款',inbound:'接收款项',exchange:'币种兑换',mixed:'收付管理',unknown:'待核实'};
export const queryKey=value=>key(value).replace(/[\u200b-\u200d\ufeff]/g,'');
const termLimit=new TextEncoder();

// Validate again on the server before any paid query. Do not accept client
// product or proof metadata; match against the configured index instead.
export function selectClusters(input,topic){
 if(!Array.isArray(input)||!input.length||input.length>maxClusters)throw Error('请选择1至12个关键词簇。');
 const names=new Set(),queries=new Map(),pairs=new Set();
 const clusters=input.map(row=>{
  const name=typeof row?.name==='string'?row.name.trim():'';
  const id=queryKey(name);
  if(!id||name.length>60||/[\n\r]|https?:/i.test(name)||invalidCore(name,topic))throw Error('请填写简短、具体的业务方向。');
  if(id===queryKey(topic))throw Error('请把Campaign拆成更具体的业务方向。');
  if(names.has(id))throw Error('该关键词簇已存在，请换一个名称。');
  const terms=validateSeeds(row.terms,maxClusterTerms);
  if(!terms||new Set(terms.map(queryIntentKey)).size!==terms.length||terms.some(t=>invalidCore(t,topic)||queryKey(t)===id||queryKey(t)===queryKey(topic)||termLimit.encode(t).length>120))
   throw Error('每簇请填写1至10个需求不同的关键词，不能直接使用Campaign或簇名。');
  const scenario=typeof row.scenario==='string'?row.scenario.trim().slice(0,80):'';
  if([name,scenario,...terms].some(t=>flowConflict(topic,t))||flowConflict(name,scenario)||
     terms.some(t=>flowConflict(name,t)||flowConflict(scenario,t))||
     (flowOf(name)!=='mixed'&&terms.some(a=>terms.some(b=>flowConflict(a,b)))))
   throw Error('「'+name+'」的资金流向不一致，请区分对外付款和接收款项。');
  const conflict=conflictReason(topic,name+scenario);
  if(conflict)throw Error(conflict);
  for(const term of terms){
   const reason=keywordReason(topic,term,true);
   if(reason)throw Error('「'+term+'」'+reason);
  }
  const pair=JSON.stringify(terms.map(queryIntentKey).sort());
  if(pairs.has(pair))throw Error('两个关键词簇的关键词完全相同，请合并或调整。');
  pairs.add(pair);
  names.add(id);
  for(const t of terms)if(!queries.has(queryKey(t)))queries.set(queryKey(t),t);
  if(queries.size>maxCandidates)throw Error('去重后最多保留60个关键词，请减少选簇或精简关键词。');
  const flow=flowOf([name,scenario,...terms].join('，'));
  return {name,scenario:scenario||name,terms:terms.map(t=>queries.get(queryKey(t))),flow:flow==='unknown'?flowOf(topic):flow};
 });
 const seeds=researchSeeds(clusters,topic);
 if(!seeds.length)throw Error('请补充能明确识别平台和付款场景的关键词，例如ChatGPT订阅。');
 return {clusters,seeds};
}

// A query can belong to several clusters. Source relationships survive
// provider deduplication, imports and later manual keyword expansion.
export function clusterScope(topic,clusters){
 const focus=clusters?.length?keywordFocus(topic,clusters):null;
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
 const tests=new Map((clusters||[]).map(c=>[c,clusterRelevance(topic,c)]));
 const reason=(row,freeText=false)=>{
  if(!clusters?.length)return '';
  const word=row.keyword;
  if(queryKey(word)===queryKey(topic))return 'Campaign名称不参与研究。';
  const linked=list(row);
  const compatible=(linked.length?linked:clusters).filter(c=>matches(c,word));
  if(flowConflict(topic,word)||!compatible.length)return '资金流向与所选关键词簇不符。';
  if(freeText)return conflictReason(topic,word);
  return keywordReason(topic,word,origins.has(queryKey(word)))||
    (compatible.some(c=>tests.get(c)(word))?'':'与所选关键词簇的业务场景不符。');
 };
 const rejected=row=>!!reason(row);
 const canExpand=row=>!clusters?.length||!reviewOnly(topic,row.keyword)&&!rejected(row);
 function screen(rows){
  const checked=screenCoreRows(rows,topic);
  if(!clusters?.length)return checked;
  return checked.map(row=>{
   const why=invalidCore(row.keyword,topic)?'':reason(row);
   return why?{...row,fit:{grade:'D',audienceMatch:false,reason:why}}:row;
  });
 }
 return {screen,rejected,canExpand,focus,rejectText:row=>!!reason(row,true),
  names:row=>list(row).filter(c=>matches(c,row.keyword)).map(c=>c.name)};
}
