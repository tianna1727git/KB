import {aiCampaign,clusterRelevance,conflictReason,keywordReason,researchReason,reviewOnly} from './campaign-relevance.mjs';
import {campaignTasks,comparisonReason,relates,unsuitable,unrelatedDemand} from './discovery.mjs';
import {assess} from './research-fit.mjs';
import {brandMatch,isBrandTerm,isPlatformTerm,discoverParts,researchParts,platformKeys,outsidePlatforms} from './keyword-parts.mjs';
import {invalidCore,key,validateSeeds,screenCoreRows} from './campaign.mjs';
import {candidateLimit,clearerTask,flowConflict,flowOf,maxClusterTerms,queryIntentKey,routeFit} from './research-clusters.mjs';
import {keywordFocus,writingQuestion} from './keyword-focus.mjs';
import {businessTask,editorialTask,editorialScope} from './research-category.mjs';
import {roleIssue,clusterFlow,clusterFlowConflict} from './transaction-role.mjs';

export const maxClusters=12;
export const maxResearchTerms=12;
export const maxCandidates=candidateLimit;
// Preserve the editor's order within each market. Give each selected
// market a turn before spending a second request on a broader market.
export function researchSeeds(clusters,topic='',brand){
 const scope=clusters[0]?.researchVersion>=3?clusterScope(topic,clusters):null;
 const markets=clusters.map(c=>c.terms.filter(t=>scope?scope.canExpand({keyword:t}):
  !roleIssue(topic,t)&&!reviewOnly(topic,t,brand||c.researchBrand)&&!keywordReason(topic,t,true,brand||c.researchBrand)));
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
const uncertainRole='尚不能区分付款方和收款方，仅供查量。';
const offTask='与所选关键词簇的业务场景不符。';
function hasScope(topic,word,context,brand){
 // A user-supplied cluster cannot establish its own relevance. Generic
 // commerce campaigns may explicitly choose operational payment tasks.
 return relates(topic,word,brand)||reviewOnly(topic,word,brand)||
  brand?.products?.some(name=>queryKey(name)===queryKey(word))||
  aiCampaign(topic)&&!keywordReason(topic,word,true,brand)||
  relates(context,word,brand)&&(relates(topic,context,brand)||
   /^(?:跨境|海外|国际|全球)?(?:电商|贸易|外贸)(?:经营|运营|业务|管理)?$/.test(queryKey(topic))&&businessTask(word));
}
// A legacy selection may include a rejected word. Never use its role,
// platform or spelling as evidence that additional keywords belong here.
function taskContext(topic,c,brand){
 const context=c.name+'、'+(c.scenario||'');
 const platforms=platformKeys(context);
 const terms=c.terms.filter(t=>!roleIssue(topic,t)&&!keywordReason(topic,t,true,brand)&&
  !outsidePlatforms(platforms,t)&&!unrelatedDemand(topic,t)&&!unsuitable(t)&&hasScope(topic,t,context,brand)&&
  !flowConflict(c.name,t)&&!flowConflict(c.scenario,t));
 const task={...c,terms};
 return {c,context,task,test:clusterRelevance(topic,task),
  platforms:platforms.size||campaignTasks(context).marketplace?platforms:platformKeys(terms.join('、')),
  anchors:terms.filter(t=>queryKey(t).length>=3&&!comparisonReason(topic,t,brand)).map(queryKey)};
}

// Evaluate the word against all selected tasks. A provider's expansion
// seed is provenance, not an override of the reader's actual need.
function routing(topic,clusters,brand,origins){
 const cache=new Map();
 const tasks=clusters.map(c=>taskContext(topic,c,brand));
 const ai=aiCampaign(topic);
 function classify(word){
  const id=queryKey(word);
  const approved=origins.get(id);
  const issue=roleIssue(topic,word);
  const error=issue==='conflict'?'资金流向与Campaign不符。':
   unsuitable(word)||unrelatedDemand(topic,word)?'与Campaign的搜索需求不符。':
   keywordReason(topic,word,!!approved,brand);
  if(error)return {owners:[],error};
  if(issue==='ambiguous')return {owners:[],note:uncertainRole};
  const ranked=[],confirmed=[];
  for(const {c,task,context,platforms,anchors,test} of tasks){
    const score=routeFit(word,task);
    if(score<0||outsidePlatforms(platforms,word)||!hasScope(topic,word,context,brand))continue;
    if(approved?.has(c)&&task.terms.some(t=>queryKey(t)===id))confirmed.push({c,score});
    if(!test(word)&&(ai||!relates(context,word,brand)))continue;
    const specific=anchors.some(anchor=>id!==anchor&&id.includes(anchor));
    if(score>1||specific)ranked.push({row:c,score:score+Number(specific)*3});
  }
  // Apply the same clear-win margin used in discovery to stale exact
  // selections. Preserve intentional multi-cluster ownership on close fits.
  const [best,next]=ranked.sort((a,b)=>b.score-a.score);
  const comparison=comparisonReason(topic,word,brand);
  let owners=confirmed.filter(r=>comparison||!clearerTask(word,r.score,best,next)).map(r=>r.c);
  if(!owners.length){
   if(!best)return {owners:[],error:offTask};
   if(!next||best.score>next.score+1)owners=[best.row];
  }
  if(!owners.length)return {owners,note:'无法确定唯一的业务场景，仅供研究。'};
  const inTask=owners.some(c=>relates(c.name+'、'+c.scenario,word,brand));
  const related=relates(topic,word,brand)||inTask;
  const fit=assess(word);
  const product=id.replace(queryKey(brandMatch(word,brand)),'');
  const editorial=fit.grade!=='A'&&inTask&&editorialTask(word)&&!businessTask(topic)&&
   flowOf(topic)==='unknown'&&flowOf(word)==='unknown'&&relates(topic,word,brand)&&
   editorialScope(topic,word)&&owners.some(c=>clusterFlow(c)==='unknown'&&editorialScope(c.name+'、'+c.scenario,word));
  const task=editorial||businessTask(word)||!!product&&((product===id?fit:assess(product)).grade==='A'||
   brand?.products?.some(name=>queryKey(name)===product));
  const note=comparison||(!related||!inTask&&!best&&!ai||!task&&fit.grade==='D'?'可独立查量，规划前需核对业务需求。':'');
  return {owners,note,direct:!note&&task&&fit.grade!=='E',fit,editorial};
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
  !roleIssue(topic,t)&&![name,scenario].some(context=>flowConflict(context,t));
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
  const incomplete=terms.find(unsuitable);
  if(incomplete)throw Error('「'+incomplete+'」缺少独立搜索需求或与Campaign无关。');
  if([name,scenario,...terms].some(t=>roleIssue(topic,t)==='conflict')||flowConflict(name,scenario)||
     terms.some(t=>flowConflict(name,t)||flowConflict(scenario,t))||
     (flowOf(name)!=='mixed'&&terms.some(a=>terms.some(b=>flowConflict(a,b)))))
   throw Error('「'+name+'」的资金流向不一致，请区分对外付款和接收款项。');
  const conflict=conflictReason(topic,name+scenario);
  if(conflict)throw Error(conflict);
  const platforms=platformKeys(name+'、'+scenario);
  for(const term of terms){
   const reason=keywordReason(topic,term,true,brand)||
    (outsidePlatforms(platforms,term)?'与所选关键词簇的业务平台不符。':'')||
    (unrelatedDemand(topic,term)||!hasScope(topic,term,name+'、'+scenario,brand)?'缺少独立搜索需求或与Campaign无关。':'');
   if(reason)throw Error('「'+term+'」'+reason);
  }
  const pair=JSON.stringify(terms.map(queryIntentKey).sort());
  if(pairs.has(pair))throw Error('两个关键词簇的关键词完全相同，请合并或调整。');
  pairs.add(pair);
  names.add(id);
  for(const t of terms)if(!queries.has(queryKey(t)))queries.set(queryKey(t),t);
  if(queries.size>maxCandidates)throw Error('去重后最多保留60个关键词，请减少选簇或精简关键词。');
  const flow=terms.every(t=>isBrandTerm(t,brand))?'unknown':clusterFlow({name,scenario,terms},topic);
  return {name,scenario:scenario||name,terms:terms.map(t=>queries.get(queryKey(t))),flow,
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
 const matches=(c,word)=>!clusterFlowConflict(c,word);
 const tests=new Map((clusters||[]).map(c=>[c,clusterRelevance(topic,c)]));
 const current=clusters[0]?.researchVersion>=3;
 const route=current?routing(topic,clusters,brand,origins):null;
 const reason=(row,freeText=false)=>{
  if(!clusters?.length)return '';
  const word=row.keyword;
  if(queryKey(word)===queryKey(topic))return 'Campaign名称不参与研究。';
  if(current&&!freeText)return route(word).error||'';
  const linked=freeText&&row.clusterNames?.length?clusters.filter(c=>row.clusterNames.includes(c.name)):list(row);
  const compatible=(linked.length?linked:clusters).filter(c=>matches(c,word));
  const issue=roleIssue(topic,word);
  if(issue==='conflict'||!compatible.length)return '资金流向与所选关键词簇不符。';
  if(freeText){
   if(issue==='ambiguous')return uncertainRole;
   if(current&&linked.length&&!compatible.some(c=>!outsidePlatforms(platformKeys(c.name+'、'+c.scenario),word)))return offTask;
   return conflictReason(topic,word);
  }
  return keywordReason(topic,word,origins.has(queryKey(word)),brand)||
    (compatible.some(c=>tests.get(c)(word))?'':'与所选关键词簇的业务场景不符。');
 };
 const rejected=row=>!!reason(row);
 const notes=new Map();
 const researchNote=word=>{
  if(!notes.has(word))notes.set(word,current?route(word).note||'':
   roleIssue(topic,word)==='ambiguous'?uncertainRole:researchReason(topic,word,brand));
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
    const {direct,fit,editorial}=route(row.keyword);
    if(direct&&editorial)return {...row,fit:{grade:'B',audienceMatch:!!row.fit?.audienceMatch,reason:'符合当前专题和所选读者任务。'}};
    if(direct&&fit.grade>'B'&&fit.grade!=='E')return {...row,fit:{grade:'B',audienceMatch:!!row.fit?.audienceMatch,reason:'对应所选业务任务，需核实适用产品。'}};
   }
   return why?{...row,fit:{grade:'D',audienceMatch:false,reason:why}}:row;
  });
 }
 return {screen,rejected,canExpand,canPlan,focus,clusters,brand,researchNote,rejectText:row=>!!reason(row,true),
  editorial:row=>!!current&&!!route(row.keyword).editorial&&canPlan(row),
  names:row=>(current?route(row.keyword).owners:list(row).filter(c=>matches(c,row.keyword))).map(c=>c.name)};
}
