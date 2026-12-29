import {invalidCore,key,mergeSeedBatches} from './campaign.mjs';
import {clusterScope,selectClusters} from './cluster-selection.mjs';
import {rankTerms} from './research-fit.mjs';
import {baiduWordLength,normalizedKeyword} from './seo-keywords.mjs';

// Both transports use one shortlist. Compare explicitly confirmed broad names
// without expanding them or treating their traffic as a campaign opportunity.
export function campaignCandidates({scope,seeds,previous,rows,audience}){
 const extra=previous?seeds[0]:null;
 const confirmed=scope?.clusters?.length&&!extra?scope.clusters.flatMap(c=>c.terms):seeds;
 const merged=new Map((previous?.keywords||[]).map(r=>[key(r.keyword),r]));
 const approved=new Set(confirmed.map(key)),candidates=new Set(approved);
 for(const term of confirmed){
  const id=key(term);
  if(!merged.has(id))merged.set(id,{keyword:term,sources:[],metrics:{},seeds:seeds.includes(term)?[term]:[]});
 }
 for(const row of rows){
  const id=key(row.keyword),prior=merged.get(id);
  candidates.add(id);
  merged.set(id,{...prior,keyword:prior?.keyword||row.keyword,metrics:prior?.metrics||{},
   sources:[...new Set([...(prior?.sources||[]),...row.sources])],
   seeds:[...new Set([...(prior?.seeds||[]),...row.seeds])],...(extra?{expandedFrom:extra}:{})});
 }
 const ranked=rankTerms([...candidates].map(id=>merged.get(id)),audience);
 const screened=scope?scope.screen(ranked):ranked;
 // An explicit choice permits a one-off comparison, never a hard conflict.
 const eligible=screened.filter(r=>approved.has(key(r.keyword))?!scope?.rejected(r):
  r.fit.grade<='C'&&(!scope||scope.canExpand(r)));
 const words=eligible.filter(r=>!r.metrics?.baiduMarketing).map(r=>r.keyword);
 return {merged,eligible,words};
}

function checkedWord(word){
 if(typeof word!=='string'||word.length>80||!key(word)||
  /[\p{Cc}\u200b-\u200d\ufeff<>;,，；、]|^\s*[=+@]|…|\.\.\.\s*$/u.test(word))
  throw Error('关键词规划师返回了无效关键词，请重新查询。');
 return word.trim();
}

// Order is not evidence of origin. Require one batch per eligible seed and
// restore campaign order before deduplicating suggestions across batches.
function browserBatches(seeds,expansions){
 if(!Array.isArray(expansions)||expansions.length!==seeds.length)
  throw Error('拓词结果与所选关键词数量不符，请重新查询。');
 const batches=new Map();
 for(const row of expansions){
  const id=normalizedKeyword(checkedWord(row?.seed));
  if(batches.has(id)||!Array.isArray(row.keywords)||row.keywords.length>50)
   throw Error('拓词结果重复或格式无效，每个关键词最多拓展50个词。');
  const unique=new Map();
  for(const word of row.keywords){
   const keyword=checkedWord(word);
   if(!unique.has(key(keyword)))unique.set(key(keyword),{keyword,sources:['baiduExpansion']});
  }
  batches.set(id,{keywords:[...unique.values()]});
 }
 return mergeSeedBatches(seeds,seeds.map(seed=>{
  const batch=batches.get(normalizedKeyword(seed));
  if(!batch)throw Error('拓词结果与所选关键词不符，请重新查询。');
  return batch;
 }));
}

// The browser and server must agree on the exact measurement set before
// looking up volumes. Personalization is applied later in runResearchAgent.
export function browserCandidates({scope,seeds,previous,expansions}){
 const collected=browserBatches(seeds,expansions);
 const candidates=campaignCandidates({scope,seeds,previous,rows:collected.keywords});
 const words=candidates.words.filter(word=>baiduWordLength(checkedWord(word))<=40);
 return {...candidates,collected,words,skipped:candidates.words.length-words.length};
}

/**
 * @param {{topic:string,clusters:object[],brand?:object,expand?:string,previous?:object,
 *   expansions?:{seed:string,keywords:string[]}[]}} input
 * @returns {{seeds:string[],words:string[]}}
 */
export function browserPlan({topic,clusters,brand,expand,previous,expansions}){
 if(!clusters?.length)throw Error('请先选择关键词簇。');
 const selected=expand?{clusters,seeds:[expand]}:selectClusters(clusters,topic,brand);
 const scope=clusterScope(topic,selected.clusters);
 const seeds=selected.seeds.filter(keyword=>!invalidCore(keyword,topic)&&scope.canExpand({keyword})).map(checkedWord);
 if(expand&&(!previous||!seeds.length))throw Error('请从当前报告选择待拓展的关键词。');
 const {words}=browserCandidates({scope,seeds,previous:expand?previous:undefined,
  expansions:expansions===undefined?seeds.map(seed=>({seed,keywords:[]})):expansions});
 return {seeds,words};
}

// The planner distinguishes "chatgpt" and "chat gpt". Bind observations
// to the exact requested spelling before merging into campaign identities.
// Accept only monthly volumes; all other page fields are untrusted.
export function browserVolumes(input,words,skipped=0){
 if(!Array.isArray(input)||input.length>1000||input.length>words.length)
  throw Error('月均搜索量结果格式无效，请重新查询。');
 if(words.length&&!input.length)throw Error('浏览器未读取到月均搜索量，请检查关键词规划师后重试。');
 const requested=new Map(words.map(word=>[normalizedKeyword(word),word])),seen=new Set();
 const queriedAt=new Date().toISOString();
 const volumes=input.map(row=>{
  const id=normalizedKeyword(checkedWord(row?.keyword));
  if(!requested.has(id)||seen.has(id))throw Error('月均搜索量含重复或非本次查询的关键词。');
  const volume=row.volume;
  if(volume!=='<5'&&(!Number.isSafeInteger(volume)||volume<0||volume>1e12))
   throw Error('月均搜索量应为非负整数或“<5”。');
  seen.add(id);
  return {keyword:requested.get(id),volume,queriedAt,transport:'browser'};
 });
 return {volumes,requested:requested.size,skipped,missing:requested.size-volumes.length,failures:[],transport:'browser'};
}
