const key=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
const nav=s=>/登录|网址|官网入口|官方网站|下载|招聘|^(?:1688)?(?:阿里巴巴)?批发网(?:官网)?$|^1688(?:官网|阿里巴巴|批发市场)?$/.test(key(s));
const numeric=x=>typeof x==='number'||typeof x==='string'&&x.trim()?Number.isFinite(+x)&&+x>=0?+x:null:null;
const sum=(rows,field)=>{
 const values=rows.map(r=>r[field]).filter(n=>n!==null);
 return values.length?values.reduce((a,b)=>a+b,0):null;
};
const points=(level,max)=>[0,1,2].includes(level)?level*max/2:null;
export function rankIntents(report){
 const rows=new Map();
 for(const r of [...(report.demand?.keywords||[]),...(report.importedKeywords||[])])
  if(!rows.has(key(r.keyword)))rows.set(key(r.keyword),r);
 const groups=(report.keywordClusters||[]).map((group,index)=>{
  const terms=new Map();
  for(const term of [group.coreKeyword,...(group.relatedKeywords||[])])if(key(term))terms.set(key(term),term);
  const topics=(group.topicIndices||[]).map(i=>report.topics?.[i]).filter(Boolean);
  const evidence=Array.from(terms,([id,keyword])=>{
   const row=rows.get(id),metric=group.keywordData?.find(m=>key(m.keyword)===id);
   const traffic=row?.metrics?.baidutrafficwords,long=row?.metrics?.longkeyword;
   const topic=topics.find(t=>key(t.recommendedKeyword)===id);
   const grade=row?.fit?.grade||topic?.businessBrief?.grade||'';
   const ignored=nav(keyword)||!['A','B'].includes(grade);
   return {keyword,grade,ignored,pc:numeric(metric?.pcEstimate??traffic?.pcSearchVolume??long?.pcSearchVolume),
    mobile:numeric(metric?.mobileEstimate??traffic?.mobileSearchVolume??long?.mobileSearchVolume)};
  });
  const eligible=evidence.filter(r=>!r.ignored);
  const candidates=topics.filter(t=>{
   const name=key(t.businessBrief?.product);
   return name.length>=2&&!/^(派安盈|payoneer|payo|1688|亚马逊|amazon|付款|收款|支付|账户|跨境支付)$/.test(name)
    &&t.knowledgeIds?.length&&(!t.productSource||t.knowledgeIds.includes(t.productSource.id))
    &&eligible.some(r=>key(r.keyword)===key(t.recommendedKeyword));
  });
  const topic=candidates.find(t=>t.businessBrief.grade==='A')||candidates[0];
  const brief=topic?.businessBrief,assessment=topic?.intentAssessment;
  const direct=topic&&eligible.some(r=>r.grade==='A'&&key(r.keyword)===key(topic.recommendedKeyword));
  const excluded=nav(group.coreKeyword)||evidence.every(r=>nav(r.keyword)||['D','E'].includes(r.grade));
  const match=excluded||topic&&group.brandMatch&&!group.brandMatch.terms.some(t=>key(t)===key(topic.recommendedKeyword))?null:group.brandMatch;
  const verified=match?.priority===0&&eligible.some(r=>match.terms.includes(r.keyword));
  const qualified=!excluded&&!!(topic||verified);
  const samples=(report.demand?.serp?.results||report.searchResults||[]).find(s=>topic&&key(s.keyword)===key(topic.recommendedKeyword)&&s.results?.length);
  const pc=sum(eligible,'pc'),mobile=sum(eligible,'mobile');
  const gap=samples&&assessment?.gap||'';
  const breakdown={business:direct||verified&&eligible.some(r=>r.grade==='A'&&match.terms.includes(r.keyword))?35:28,traffic:null,conversion:points(assessment?.conversion,15),persona:points(assessment?.persona,10),seo:gap?points(assessment?.opportunity,10):null};
  const reason=excluded?'以平台导航或无关需求为主，不参与推荐。':!eligible.length?'仅有间接相关词，需验证具体业务需求。':!topic&&verified?'相关关键词与主站产品页匹配。':!topic&&match?'已找到相关服务，仍需核实关键词与目标市场的适用性。':!topic?'未找到与该意图对应的产品证据，请补充知识切片或重新研究。':
   [direct?'直接关联产品需求':'匹配跨境业务场景',brief.placement||topic.readerProblem||brief.scenario||('“'+topic.recommendedKeyword+'”匹配知识库中的'+brief.product)].filter(Boolean).join('：');
  return {index,group,evidence,qualified,excluded,pc,mobile,breakdown,reason,match,product:match?.title||(qualified?brief.product:''),source:match?.source||(!match?topic?.productSource?.title:'')||'',gap,score:null,label:excluded?'不推荐':'待验证'};
 });
 const peak=Math.max(0,...groups.filter(g=>g.qualified).map(g=>g.pc||0));
 for(const g of groups){
  if(!g.qualified)continue;
  const b=g.breakdown;
  b.traffic=g.pc===null?null:peak?Math.round(300*Math.log1p(g.pc)/Math.log1p(peak))/10:0;
  g.score=Math.round(Object.values(b).reduce((sum,n)=>sum+(n??0),0)*10)/10;
  g.label=g.score>=75?'优先推荐':'建议布局';
 }
 return groups.sort((a,b)=>Number(b.qualified)-Number(a.qualified)||Number(a.excluded)-Number(b.excluded)||
  (b.score??0)-(a.score??0)||(b.pc??-1)-(a.pc??-1)||a.index-b.index);
}
