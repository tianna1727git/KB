import {expandBaidu,measureBaidu} from './baidu-marketing.mjs';
import {collectSeeds,key} from './campaign.mjs';
import {browserCandidates,browserVolumes,campaignCandidates} from './browser-candidates.mjs';

export const browserSource='百度关键词规划师·浏览器';

async function apiCandidates({auth,seeds,scope,audience,previous}){
 const collected=await collectSeeds(seeds,async seed=>{
  try{
   const data=await expandBaidu(auth,seed);
   return {keywords:data.keywords.map(row=>({...row,sources:['baiduExpansion']}))};
  }catch(error){
   return {failures:[error.message]};
  }
 });
 const candidates=campaignCandidates({scope,seeds,previous,rows:collected.keywords,audience});
 const measurements=await measureBaidu(auth,candidates.words);
 return {...candidates,collected,measurements};
}

// Keep browser validation entirely outside the API retry/error paths. Even
// malformed or empty browser results must not consume a marketing API call.
export function browserResearchData(input,{scope,seeds,previous}){
 const candidates=browserCandidates({scope,seeds,previous,expansions:input?.expansions});
 const measurements=browserVolumes(input.volumes,candidates.words,candidates.skipped);
 return {...candidates,measurements};
}

// A confirmed seed must survive even when KR has no suggestions. The same
// keyword can originate in multiple clusters, but is measured only once.
export async function baiduCampaign({auth,topic,seeds,scope,audience,rank,previous,browser}){
 const extra=previous?seeds[0]:null;
 const {merged,eligible,collected,measurements}=browser??await apiCandidates({auth,seeds,scope,audience,previous});
 const volumeLookup=applyVolumes(merged,measurements);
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
 const transport=browser?'browser':'api';
 return {...previous,keyword:topic,provider:'baidu-marketing',transport,source:browser?browserSource:'百度营销·关键词扩展与月均搜索量',
  state:volumeLookup.received||collected.keywords.length||previous?.state==='available'?'available':'unavailable',
  keywords,serp,queriedAt,volumeLookup,failures,note:undefined,
  coverage:previous?.coverage||collected.coverage,
  ...(extra?{expansions:[...(previous.expansions||[]),{keyword:extra,at:queriedAt,count:collected.keywords.length,transport}]}:{})};
}

// For saved research, callers pass only validated, unmeasured keywords.
// This performs no KR, ranking or model requests.
export function applyVolumes(merged,{volumes,...lookup}){
 for(const snapshot of volumes){
  const id=key(snapshot.keyword);
  const row=merged.get(id)||{keyword:snapshot.keyword};
  merged.set(id,row);
  row.metrics={...row.metrics,baiduMarketing:snapshot};
  row.sources=[...new Set([...(row.sources||[]),'baiduMarketing'])];
 }
 return {...lookup,received:volumes.length};
}
