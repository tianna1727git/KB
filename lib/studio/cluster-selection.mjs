import {aiCampaign,clusterRelevance,conflictReason,keywordReason,researchReason,reviewOnly} from './campaign-relevance.mjs';
import {comparisonReason,relates,unsuitable,unrelatedDemand} from './discovery.mjs';
import {assess} from './research-fit.mjs';
import {brandMatch,isPlatformTerm,discoverParts,researchParts,platformKeys,outsidePlatforms} from './keyword-parts.mjs';
import {invalidCore,key,validateSeeds,screenCoreRows} from './campaign.mjs';
import {candidateLimit,flowConflict,flowOf,maxClusterTerms,queryIntentKey,routeFit} from './research-clusters.mjs';
import {keywordFocus,writingQuestion} from './keyword-focus.mjs';
import {businessTask} from './research-category.mjs';

export const maxClusters=12;
export const maxResearchTerms=12;
export const maxCandidates=candidateLimit;
// Preserve the editor's order within each market. Give each selected
// market a turn before spending a second request on a broader market.
export function researchSeeds(clusters,topic='',brand){
 const scope=clusters[0]?.researchVersion>=3?clusterScope(topic,clusters):null;
 const markets=clusters.map(c=>c.terms.filter(t=>scope?scope.canExpand({keyword:t}):
  !reviewOnly(topic,t,brand||c.researchBrand)&&!keywordReason(topic,t,true,brand||c.researchBrand)));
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

// Evaluate the word against all selected tasks. A provider's expansion
// seed is provenance, not an override of the reader's actual need.
function routing(topic,clusters,brand,origins,tests){
 const cache=new Map();
 const tasks=clusters.map(c=>({
  c,context:c.name+'、'+(c.scenario||''),platforms:platformKeys([c.name,...c.terms].join('、')),
  anchors:c.terms.filter(t=>queryKey(t).length>=3&&!comparisonReason(topic,t,brand)).map(queryKey)
 }));
 const ai=aiCampaign(topic);
 function classify(word){
  const id=queryKey(word);
  const approved=origins.get(id);
  const error=flowConflict(topic,word)?'资金流向与Campaign不符。':
   unsuitable(word)||unrelatedDemand(topic,word)?'与Campaign的搜索需求不符。':
   keywordReason(topic,word,!!approved,brand);
  if(error)return {owners:[],error};
  let owners=approved?[...approved].filter(c=>routeFit(word,c)>=0):[];
  if(!owners.length){
   const ranked=[];
   for(const {c,context,platforms,anchors} of tasks){
    const score=routeFit(word,c);
    if(score<0||outsidePlatforms(platforms,word))continue;
    if(!tests.get(c)(word)&&(ai||!relates(context,word,brand)))continue;
    const specific=anchors.some(anchor=>id.includes(anchor));
    if(score>1||specific)ranked.push({c,score:score+Number(specific)*3});
   }
   const [best,next]=ranked.sort((a,b)=>b.score-a.score);
   if(!best&&!approved)return {owners:[],error:'与所选关键词簇的业务场景不符。'};
   if(best&&(!next||best.score>next.score+1))owners=[best.c];
  }
  if(!owners.length)return {owners,note:'无法确定唯一的业务场景，仅供研究。'};
  const related=relates(topic,word,brand)||owners.some(c=>relates(c.name+'、'+c.scenario,word,brand));
  const fit=assess(word);
  const product=id.replace(queryKey(brandMatch(word,brand)),'');
  const task=businessTask(word)||!!product&&((product===id?fit:assess(product)).grade==='A'||
   brand?.products?.some(name=>queryKey(name)===product));
  const note=comparisonReason(topic,word,brand)||(!related||!task&&fit.grade==='D'?'可独立查量，规划前需核对业务需求。':'');
  return {owners,note,direct:!note&&task&&fit.grade!=='E',fit};
 }
 return word=>{
  if(!cache.has(word))cache.set(word,classify(word));
  return cache.get(word);
 };
}

// Suggest additional, independently measurable searches. Never alter a
// confirmed list or copy the source term's rank or search volume.
export function expandClusterTerms(terms,topic,name,scenario='',brand,legacy=false){
 const known=new Set([topic,name,...terms].map(queryKey));
 const result=[];
 const valid=t=>validateSeeds([t])&&(legacy||!unsuitable(t)&&!unrelatedDemand(topic,t))&&termLimit.encode(t).length<=120&&
  (!invalidCore(t,topic)||isPlatformTerm(t))&&!keywordReason(topic,t,true,brand)&&
  ![topic,name,scenario].some(context=>flowConflict(context,t));
 for(const source of terms){
  if(!valid(source))continue;
  const parts=legacy?researchParts(source,brand):discoverParts(source,brand,{topic,name,scenario,products:brand?.products});
  for(const term of parts){
   if(known.has(queryKey(term))||!valid(term))continue;
   known.add(queryKey(term));result.push(term);
  }
 }
 return result;
}

// Validate again on the server before any paid query. Do not accept client
// product or proof metadata; match against the configured index instead.
export function selectClusters(input,topic,brand){
 if(!Array.isArray(input)||!input.length||input.length>maxClusters)throw Error('请选择1至12个关键词簇。');
 const names=new Set(),queries=new Map(),pairs=new Set();
 const clusters=input.map(row=>{
  const name=typeof row?.name==='string'?row.name.trim():'';
  const id=queryKey(name);
  if(!id||name.length>60||/[\n\r]|https?:/i.test(name)||invalidCore(name,topic))throw Error('请填写简短、具体的业务方向。');
  if(id===queryKey(topic))throw Error('请把Campaign拆成更具体的业务方向。');
  if(names.has(id))throw Error('该关键词簇已存在，请换一个名称。');
  const terms=validateSeeds(row.terms,maxClusterTerms);
  if(!terms||new Set(terms.map(queryIntentKey)).size!==terms.length||terms.some(t=>invalidCore(t,topic)&&!isPlatformTerm(t)||queryKey(t)===id||queryKey(t)===queryKey(topic)||termLimit.encode(t).length>120))
   throw Error('每簇请填写1至10个需求不同的关键词，不能直接使用Campaign或簇名。');
  const scenario=typeof row.scenario==='string'?row.scenario.trim().slice(0,80):'';
  if([name,scenario,...terms].some(t=>flowConflict(topic,t))||flowConflict(name,scenario)||
     terms.some(t=>flowConflict(name,t)||flowConflict(scenario,t))||
     (flowOf(name)!=='mixed'&&terms.some(a=>terms.some(b=>flowConflict(a,b)))))
   throw Error('「'+name+'」的资金流向不一致，请区分对外付款和接收款项。');
  const conflict=conflictReason(topic,name+scenario);
  if(conflict)throw Error(conflict);
  const platforms=platformKeys(name+'、'+scenario);
  for(const term of terms){
   const reason=keywordReason(topic,term,true,brand)||
    (outsidePlatforms(platforms,term)?'与所选关键词簇的业务平台不符。':'')||
    (unsuitable(term)||unrelatedDemand(topic,term)?'缺少独立搜索需求或与Campaign无关。':'');
   if(reason)throw Error('「'+term+'」'+reason);
  }
  const pair=JSON.stringify(terms.map(queryIntentKey).sort());
  if(pairs.has(pair))throw Error('两个关键词簇的关键词完全相同，请合并或调整。');
  pairs.add(pair);
  names.add(id);
  for(const t of terms)if(!queries.has(queryKey(t)))queries.set(queryKey(t),t);
  if(queries.size>maxCandidates)throw Error('去重后最多保留60个关键词，请减少选簇或精简关键词。');
  const flow=flowOf([name,scenario,...terms].join('，'));
  return {name,scenario:scenario||name,terms:terms.map(t=>queries.get(queryKey(t))),flow:flow==='unknown'?flowOf(topic):flow,
   researchVersion:3,...(brand?{researchBrand:brand}:{})};
 });
 const seeds=researchSeeds(clusters,topic,brand);
 return {clusters,seeds};
}

// A query can belong to several clusters. Source relationships survive
// provider deduplication, imports and later manual keyword expansion.
export function clusterScope(topic,saved){
 // Recover missing entity rows from legacy research, never from provider noise.
 const brand=saved?.[0]?.researchBrand;
 const clusters=(saved||[]).map(c=>{
  if(c.researchVersion>=2)return c;
  const extra=expandClusterTerms(c.terms,topic,c.name,c.scenario,brand,true).filter(t=>reviewOnly(topic,t,brand));
  return extra.length?{...c,terms:[...c.terms,...extra]}:c;
 });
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
 const current=clusters[0]?.researchVersion>=3;
 const route=current?routing(topic,clusters,brand,origins,tests):null;
 const reason=(row,freeText=false)=>{
  if(!clusters?.length)return '';
  const word=row.keyword;
  if(queryKey(word)===queryKey(topic))return 'Campaign名称不参与研究。';
  if(current&&!freeText)return route(word).error||'';
  const linked=freeText&&row.clusterNames?.length?clusters.filter(c=>row.clusterNames.includes(c.name)):list(row);
  const compatible=(linked.length?linked:clusters).filter(c=>matches(c,word));
  if(flowConflict(topic,word)||!compatible.length)return '资金流向与所选关键词簇不符。';
  if(freeText)return conflictReason(topic,word);
  return keywordReason(topic,word,origins.has(queryKey(word)),brand)||
    (compatible.some(c=>tests.get(c)(word))?'':'与所选关键词簇的业务场景不符。');
 };
 const rejected=row=>!!reason(row);
 const notes=new Map();
 const researchNote=word=>{
  if(!notes.has(word))notes.set(word,current?route(word).note||'':researchReason(topic,word,brand));
  return notes.get(word);
 };
 const canExpand=row=>!clusters.length||!researchNote(row.keyword)&&!invalidCore(row.keyword,topic)&&!rejected(row);
 const canPlan=row=>canExpand(row)&&!invalidCore(row.keyword,topic)&&(!clusters.length||!writingQuestion(row.keyword))&&
  (!current||!!route(row.keyword).direct);
 function screen(rows){
  const checked=screenCoreRows(rows,topic);
  if(!clusters?.length)return checked;
  return checked.map(row=>{
   if(invalidCore(row.keyword,topic)&&!isPlatformTerm(row.keyword))return row;
   const why=reason(row);
   const note=researchNote(row.keyword);
   if(!why&&note&&row.fit?.grade!=='E'&&(current||origins.has(queryKey(row.keyword))))return {...row,fit:{grade:'C',audienceMatch:false,reason:note}};
   if(current&&!why&&row.fit?.grade!=='E'){
    const {direct,fit}=route(row.keyword);
    if(direct&&fit.grade>'B'&&fit.grade!=='E')return {...row,fit:{grade:'B',audienceMatch:!!row.fit?.audienceMatch,reason:'对应所选业务任务，需核实适用产品。'}};
   }
   return why?{...row,fit:{grade:'D',audienceMatch:false,reason:why}}:row;
  });
 }
 return {screen,rejected,canExpand,canPlan,focus,clusters,brand,researchNote,rejectText:row=>!!reason(row,true),
  names:row=>(current?route(row.keyword).owners:list(row).filter(c=>matches(c,row.keyword))).map(c=>c.name)};
}
