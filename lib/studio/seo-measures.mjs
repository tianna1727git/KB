import {baiduWordLength} from './seo-keywords.mjs';
import {applyVolumes,browserSource} from './baidu-campaign.mjs';
import {browserVolumes} from './browser-candidates.mjs';
import {measureBaidu} from './baidu-marketing.mjs';
import {key} from './campaign.mjs';
import {defaultSettings, normalizeOpportunities, opportunityRows, snapshotFromSerp} from './seo-opportunities.mjs';
import {matchBrand} from './brands.mjs';
import {flowConflict} from './research-clusters.mjs';

export async function forecastDefaults(db,uid){
 const row=await db.prepare("SELECT payload,revision FROM studio_records WHERE id=? AND owner=? AND kind='seoForecastSettings'")
   .bind('seo-forecast:'+uid,uid).first();
 return {settings:row?JSON.parse(row.payload).settings:defaultSettings,revision:row?.revision||0};
}

// Store only the latest top ten and a bounded history for each keyword.
// A failed query is visible but never overwrites a successful observation.
export function withHistory(previous,added){
 const byTerm=new Map();
 for(const item of [...previous,...added]){
  const id=key(item.keyword);
  if(!byTerm.has(id))byTerm.set(id,[]);
  byTerm.get(id).push(item);
 }
 return Array.from(byTerm.values()).flatMap(series=>{
  let kept=false;
  const days=new Set(),history=[];
  for(const s of series.sort((a,b)=>b.queriedAt.localeCompare(a.queriedAt))){
   const stamp=Date.parse(s.queriedAt);
   const day=Number.isFinite(stamp)?new Date(stamp+8*36e5).toISOString().slice(0,10):s.queriedAt.slice(0,10);
   if(days.has(day))continue;
   if(s.state!=='failed')days.add(day);
   else if(history.length)continue;
   const {results,...sample}=s;
   history.push(!kept&&results?.length?s:sample);
   if(results?.length)kept=true;
   if(history.length>=13)break;
  }
  return history;
 });
}

// A shared term carries every origin, but belongs to one intent for counting.
// Keep model groups in place and attach unassigned searches to their owner.
function syncClusterTerms(report,rows,groups,seen){
 const clusters=report.campaign.clusters;
 // Preserve every saved group index, but do not let a research-only group
 // attract new planning terms simply because it shares their origin.
 const eligible=rows.filter(r=>!r.filtered&&r.planningEligible!==false);
 const byTerm=new Map(eligible.map(row=>[key(row.keyword),row]));
 const owners=new Map();
 const terms=g=>[g.coreKeyword,...(g.relatedKeywords||[])];
 for(const group of groups){
  const names=terms(group).flatMap(term=>byTerm.get(key(term))?.clusters||[]);
  group.clusterNames=[...new Set(names)];
  owners.set(group,group.clusterNames[0]);
 }
 const order=new Map((report.campaign.seeds||[]).map((term,i)=>[key(term),i]));
 const byOrder=r=>order.get(key(r.keyword))??Infinity;
 for(const row of eligible.sort((a,b)=>byOrder(a)-byOrder(b))){
  const id=key(row.keyword);
  if(!row.selected||seen.has(id))continue;
  const owner=clusters.find(c=>c.name===row.clusters[0]);
  const group=owner&&groups.find(g=>owners.get(g)===owner.name&&!flowConflict(g.coreKeyword,row.keyword));
  const topicIndices=(report.topics||[]).flatMap((t,i)=>key(t.recommendedKeyword)===id?[i]:[]);
  if(group){
   (group.relatedKeywords??=[]).push(row.keyword);
   if(row.seed&&!group.seeds?.includes(row.keyword))(group.seeds??=[]).push(row.keyword);
   group.clusterNames=[...new Set([...group.clusterNames,...row.clusters])];
   group.topicIndices=[...new Set([...(group.topicIndices||[]),...topicIndices])];
  }else{
   const created={manual:true,name:owner?.name||row.keyword,coreKeyword:row.keyword,relatedKeywords:[],
    seeds:row.seed?[row.keyword]:[],clusterNames:row.clusters,topicIndices,
    reason:owner?.scenario||'所选关键词尚未分组，请确认读者需求。'};
   groups.push(created);
   owners.set(created,owner?.name);
  }
  seen.add(id);
 }
}

// Preserve model cluster indices, including when reopening an existing plan.
// Surface manually chosen queries outside the model's shortlist for review.
export function syncSelectedGroups(report,index){
 const groups=report.keywordClusters??=[];
 const seen=new Set(groups.flatMap(g=>[g.coreKeyword,...g.relatedKeywords||[]]).map(key));
 const rows=opportunityRows(report);
 if(report.campaign?.clusters?.length){
  syncClusterTerms(report,rows,groups,seen);
  matchBrand(report,index);
  return;
 }
 for(const r of rows){
  if(!r.selected||seen.has(key(r.keyword))||r.filtered)continue;
  // Reuse the closest core term for additional long tails, not a new page per term.
  const normalized=key(r.keyword);
  const bucket=!r.explicit&&!r.seed&&groups.filter(g=>{
   const core=key(g.coreKeyword);
   return core.length>=2&&normalized.includes(core)&&(g.relatedKeywords||[]).length<20;
  }).sort((a,b)=>key(b.coreKeyword).length-key(a.coreKeyword).length)[0];
  if(bucket){
   (bucket.relatedKeywords??=[]).push(r.keyword);
   seen.add(normalized);
   continue;
  }
  const prior=groups.find(g=>g.manual&&key(g.coreKeyword)===normalized);
  if(!prior)groups.push({manual:true,name:r.keyword,coreKeyword:r.keyword,relatedKeywords:[],seeds:r.seed?[r.keyword]:[],
   reason:'所选关键词尚未分组，请确认读者需求。',topicIndices:(report.topics||[]).flatMap((t,i)=>key(t.recommendedKeyword)===key(r.keyword)?[i]:[])});
  seen.add(key(r.keyword));
 }
 matchBrand(report,index);
}

export async function measuresAPI(req,env,{uid,get,fail,json,loadRank,loadMarketing,products}){
 const {DB:db}=env;
 const action=new URL(req.url).pathname.split('/').pop();
 if(action==='seoForecastSettings'){
  if(req.method==='GET')return json(await forecastDefaults(db,uid));
  if(req.method!=='POST')fail('请求方法无效',405);
  const body=await req.json();
  const data=normalizeOpportunities({settings:body.settings});
  const stamp=new Date().toISOString();
  const current=await forecastDefaults(db,uid);
  if(body.revision!==current.revision)fail('预测设置已更新，请刷新。',409);
  const result=await db.prepare(`INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated)
   VALUES(?,'seoForecastSettings',?,'saved',1,?,?,?) ON CONFLICT(id) DO UPDATE
   SET payload=excluded.payload,revision=studio_records.revision+1,updated=excluded.updated
   WHERE studio_records.owner=excluded.owner AND studio_records.kind='seoForecastSettings' AND studio_records.revision=?`)
   .bind('seo-forecast:'+uid,uid,JSON.stringify(data),stamp,stamp,body.revision).run();
  if(!result.meta.changes)fail('预测设置已更新，请刷新。',409);
  return json({...data,revision:body.revision+1});
 }
 if(req.method!=='POST')fail('请求方法无效',405);
 const b=await req.json(),saved=await get(b.savedId,'insightsResearchSaved');
 const report=saved.report,previous=report.opportunities||{};
 if(saved.savedAt!==b.savedAt||(previous.version||0)!==b.version)fail('研究数据已变化，请重新打开。',409);
 const next={...previous,version:b.version+1};
 if(!next.settings)next.settings=(await forecastDefaults(db,uid)).settings;
 const filling=action==='seoVolumes';
 if(filling){
  const missing=new Set(opportunityRows(report).filter(r=>!r.filtered&&r.volume==null&&!r.belowFive).map(r=>r.keyword));
  if(!Array.isArray(b.keywords)||!b.keywords.length||b.keywords.length>1000||
    new Set(b.keywords).size!==b.keywords.length||b.keywords.some(k=>!missing.has(k)||baiduWordLength(k)>40))
   fail('请仅选择本次研究中缺少月均搜索量的有效关键词，每批最多1000个。');
  const browser=b.browserResearch!==undefined;
  if(b.keywordSource!==undefined&&b.keywordSource!==(browser?'browser':'baidu-marketing'))
   fail('请重新确认月均搜索量查询方式。',400);
  let measurements;
  if(browser){
   if(!Array.isArray(b.browserResearch?.expansions)||b.browserResearch.expansions.length)
    fail('补查月均搜索量时不能拓词。',400);
   try{measurements=browserVolumes(b.browserResearch.volumes,b.keywords);}
   catch(error){fail(error.message,400);}
  }else measurements=await measureBaidu(await loadMarketing(),b.keywords);
  const prior=report.demand||{};
  const rows=new Map((prior.keywords||[]).map(r=>[key(r.keyword),r]));
  const lookup=applyVolumes(rows,measurements);
  if(!lookup.received)fail(lookup.failures[0]||'百度未返回这些关键词的月均搜索量，可稍后再试或手动填写。',502);
  const failures=prior.provider==='baidu-marketing'?
   (prior.failures||[]).filter(msg=>!prior.volumeLookup?.failures?.includes(msg)):[];
  report.demand={...prior,state:'available',provider:'baidu-marketing',volumeLookup:lookup,note:undefined,
   transport:browser?'browser':'api',source:browser?browserSource:'百度营销·月均搜索量',
   keywords:[...rows.values()],failures:[...failures,...lookup.failures]};
 }else if(action==='seoRanks'){
  const available=new Set(opportunityRows(report).filter(r=>!r.filtered).map(r=>r.keyword));
  if(!Array.isArray(b.keywords)||!b.keywords.length||b.keywords.length>6||new Set(b.keywords).size!==b.keywords.length||
   b.keywords.some(k=>!available.has(k)||new TextEncoder().encode(k).length>120))fail('请核对关键词，每批最多6个，每词最多120字节。');
  const query=await loadRank();
  const results=await Promise.allSettled(b.keywords.map(query));
  const added=results.map((r,i)=>r.status==='fulfilled'?snapshotFromSerp(r.value):
   {keyword:b.keywords[i],queriedAt:new Date().toISOString(),state:'failed',rank:null,url:''});
  next.snapshots=withHistory(previous.snapshots||[],added);
 }else{
  Object.assign(next,normalizeOpportunities(b.changes,report));
 }
 report.opportunities=next;
 const regroup=filling||action==='seoMeasures'&&b.changes?.entries;
 if(regroup)syncSelectedGroups(report,await products());
 const stamp=new Date().toISOString();
 const payload=JSON.stringify(report);
 if(new TextEncoder().encode(payload).length>1900000)fail('该系列数据量较大，请减少查询范围或拆分系列。');
 const update=await db.prepare(`UPDATE studio_records SET payload=json_set(payload,'$.report',json(?)),revision=revision+1,updated=?
  WHERE id=? AND owner=? AND kind='insightsResearchSaved' AND revision=?`).bind(payload,stamp,saved.id,uid,saved.revision).run();
 if(!update.meta.changes)fail('研究记录已变化，请重新打开。',409);
 return json({opportunities:next,...(filling?{demand:report.demand}:{}),...(regroup?{keywordClusters:report.keywordClusters}:{})});
}

// Freeze the planning baseline without copying search result bodies to every board.
export function boardOpportunities(report){
 const data=report.opportunities||{};
 const previous=(report.demand?.serp?.results||report.searchResults||[]).map(snapshotFromSerp).filter(Boolean);
 const snapshots=withHistory(previous,data.snapshots||[]).map(({keyword,state,rank,url,queriedAt})=>({keyword,state,rank,url,queriedAt}));
 return {...data,snapshots};
}
