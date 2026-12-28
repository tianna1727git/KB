import {expandBaidu,measureBaidu} from './baidu-marketing.mjs';
import {collectSeeds,key} from './campaign.mjs';
import {rankTerms} from './research-fit.mjs';

// A confirmed seed must survive even when KR has no suggestions. The same
// keyword can originate in multiple clusters, but is measured only once.
export async function baiduCampaign({auth,topic,seeds,scope,audience,rank,previous}){
 const extra=previous?seeds[0]:null;
 const confirmed=scope?.clusters?.length&&!extra?scope.clusters.flatMap(c=>c.terms):seeds;
 const collected=await collectSeeds(seeds,async seed=>{
  try{
   const data=await expandBaidu(auth,seed);
   return {keywords:data.keywords.map(row=>({...row,sources:['baiduExpansion']}))};
  }catch(error){
   return {failures:[error.message]};
  }
 });
 const merged=new Map((previous?.keywords||[]).map(r=>[key(r.keyword),r]));
 const candidates=new Set();
 for(const term of confirmed){
  const id=key(term);
  if(!merged.has(id))merged.set(id,{keyword:term,sources:[],metrics:{},seeds:seeds.includes(term)?[term]:[]});
  candidates.add(id);
 }
 for(const row of collected.keywords){
  const id=key(row.keyword),prior=merged.get(id);
  candidates.add(id);
  merged.set(id,{...prior,keyword:prior?.keyword||row.keyword,metrics:prior?.metrics||{},
   sources:[...new Set([...(prior?.sources||[]),...row.sources])],
   seeds:[...new Set([...(prior?.seeds||[]),...row.seeds])],...(extra?{expandedFrom:extra}:{})});
 }
 const ranked=rankTerms([...candidates].map(id=>merged.get(id)),audience);
 const screened=scope?scope.screen(ranked):ranked;
 const approved=new Set(confirmed.map(key));
 // Do not pay to measure unrelated suggestions. Standalone brand/product
 // names approved by the editor can be compared, never expanded by proxy.
 const eligible=screened.filter(r=>approved.has(key(r.keyword))||r.fit.grade<='C'&&(!scope||scope.canExpand(r)));
 const words=eligible.filter(r=>!r.metrics?.baiduMarketing).map(r=>r.keyword);
 const volumeLookup=await fillBaiduVolumes(auth,merged,words);
 const failures=[...collected.failures,...volumeLookup.failures];
 const serp=previous?.serp||{state:'unavailable',queryCount:0,results:[],failures:[]};
 if(rank&&!extra){
  const selected=new Map();
  const core=r=>Number(!!scope?.focus?.isCore(r.keyword));
  const volume=r=>Number(merged.get(key(r.keyword)).metrics?.baiduMarketing?.volume)||0;
  const pool=eligible.filter(r=>r.fit.grade<='C'&&(!scope||scope.canExpand(r)))
   .sort((a,b)=>core(b)-core(a)||volume(b)-volume(a));
  for(const seed of seeds){
   const terms=[seed,...pool.filter(r=>r.seeds?.includes(seed)&&new TextEncoder().encode(r.keyword).length<=120).map(r=>r.keyword)];
   for(const word of [...new Set(terms)].slice(0,4))selected.set(key(word),word);
  }
  const terms=[...selected.values()];
  for(let i=0;i<terms.length;i+=4){
   const batch=terms.slice(i,i+4);
   const results=await Promise.allSettled(batch.map(word=>rank(word)));
   results.forEach((result,j)=>{
    if(result.status==='fulfilled')serp.results.push(result.value);
    else serp.failures.push('百度PC前50名「'+batch[j]+'」查询失败。');
   });
  }
  serp.queryCount=terms.length;
  if(serp.results.length)serp.state='available';
  failures.push(...serp.failures);
 }
 const keywords=[...merged.values()];
 const queriedAt=new Date().toISOString();
 return {...previous,keyword:topic,provider:'baidu-marketing',source:'百度营销·关键词扩展与月均搜索量',
  state:volumeLookup.received||collected.keywords.length||previous?.state==='available'?'available':'unavailable',
  keywords,serp,queriedAt,volumeLookup,failures,
  coverage:previous?.coverage||collected.coverage,
  ...(extra?{expansions:[...(previous.expansions||[]),{keyword:extra,at:queriedAt,count:collected.keywords.length}]}:{})};
}

// For saved research, callers pass only validated, unmeasured keywords.
// This performs no KR, ranking or model requests.
export async function fillBaiduVolumes(auth,merged,words){
 const {volumes,...lookup}=await measureBaidu(auth,words);
 for(const snapshot of volumes){
  const id=key(snapshot.keyword);
  const row=merged.get(id)||{keyword:snapshot.keyword};
  merged.set(id,row);
  row.metrics={...row.metrics,baiduMarketing:snapshot};
  row.sources=[...new Set([...(row.sources||[]),'baiduMarketing'])];
 }
 return {...lookup,received:volumes.length};
}
