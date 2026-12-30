import {organicSample} from './source-scope.mjs';
import {editorialTitle,opportunityRows} from './seo-opportunities.mjs';
import {quoteReason} from './campaign-intent.mjs';
import {key,coreRejection,invalidCore} from './campaign.mjs';
const numeric=x=>typeof x==='number'||typeof x==='string'&&x.trim()?Number.isFinite(+x)&&+x>=0?+x:null:null;
const sum=(rows,field)=>{
 const values=rows.map(r=>r[field]).filter(n=>n!==null);
 return values.length?values.reduce((a,b)=>a+b,0):null;
};
const points=(level,max)=>[0,1,2].includes(level)?level*max/2:null;
// Keep the score disclosure in sync with ranking. Only these five components
// belong in breakdown: additional context must not contribute to the sum.
export const intentScale={business:35,scenario:28,traffic:30,conversion:15,persona:10,seo:10,priority:75};
export function rankIntents(report,campaign=report.campaign?.topic||report.keyword){
 const rows=new Map();
 const useMonthly=['manual','baidu-marketing'].includes(report.demand?.provider);
 const clustered=!!report.campaign?.clusters?.length;
 const measures=new Map((report.opportunities||clustered?opportunityRows(report):[]).map(r=>[key(r.keyword),r]));
 const active=term=>{
  const row=measures.get(key(term));
  return clustered?!!row?.selected&&row.planningEligible!==false:row?.selected!==false;
 };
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
   const reason=coreRejection(keyword,campaign);
   const measure=measures.get(id);
   const grade=reason?'D':measure?.fit.grade||row?.fit?.grade||topic?.businessBrief?.grade||'';
   const selected=active(keyword);
   const ignored=!selected||measure?.reviewOnly||!['A','B'].includes(grade);
   return {keyword,grade,ignored,reason:reason||(measure?.planningEligible===false?'仅供研究':''),selected,period:measure?.volumePeriod,monthly:measure?.volume??null,belowFive:!!measure?.belowFive,gain:measure?.gain??null,forecastUV:measure?.forecastUV??null,pc:numeric(metric?.pcEstimate??traffic?.pcSearchVolume??long?.pcSearchVolume),
    mobile:numeric(metric?.mobileEstimate??traffic?.mobileSearchVolume??long?.mobileSearchVolume)};
  });
  const eligible=evidence.filter(r=>!r.ignored);
  // Preserve a broad sourcing intent for manual review, but never credit its traffic.
  const skipped=(clustered||evidence.length>0)&&!evidence.some(row=>row.selected);
  const excluded=skipped||evidence.every(r=>r.reason!=='泛采购场景'&&['D','E'].includes(r.grade));
  const matches=excluded?[]:(group.brandMatches||(group.brandMatch?[group.brandMatch]:[]))
    .map(m=>({...m,terms:(m.terms||[]).filter(t=>!invalidCore(t,campaign)&&!measures.get(key(t))?.filtered&&(!clustered||active(t)))}))
    .filter(m=>m.terms.length||m.named);
  const supports=(m,r)=>m.terms.some(t=>key(t)===key(r.keyword));
  const proof=t=>{
   const name=key(t.businessBrief?.product);
   return name.length>=2&&!/^(派安盈|payoneer|payo|1688|亚马逊|amazon|付款|收款|支付|账户|跨境支付)$/.test(name)
    &&t.productSource?.id&&t.knowledgeIds?.includes(t.productSource.id);
  };
  // A title is a hypothesis. Rank only a product tied to an eligible query.
  const options=[];
  for(const row of eligible){
   const related=topics.filter(t=>key(t.recommendedKeyword)===key(row.keyword));
   const measure=measures.get(key(row.keyword));
   if(measure?.editorial){
    const topic=related.find(t=>!t.businessBrief?.product&&editorialTitle(measure,t.title,campaign));
    if(topic&&(useMonthly?row.monthly:row.pc)>0)options.push({row,topic,product:'',editorial:true});
    continue;
   }
   const primary=matches.filter(m=>m.priority===0&&supports(m,row));
   for(const m of primary){
    const aligned=related.filter(t=>!t.businessBrief?.product||key(t.businessBrief.product)===key(m.title));
    options.push({row,match:m,topic:aligned.find(proof)||aligned[0],product:m.title});
   }
   if(!primary.length)for(const t of related.filter(proof)){
    const product=t.businessBrief.product;
    options.push({row,topic:t,product,match:matches.find(m=>key(m.title)===key(product)&&supports(m,row))});
   }
  }
  options.sort((a,b)=>a.row.grade.localeCompare(b.row.grade)
   ||Number(b.match?.priority===0)-Number(a.match?.priority===0)
   ||Number(!!b.match?.named)-Number(!!a.match?.named)
   ||Number(!!b.topic)-Number(!!a.topic)
   ||(useMonthly?(b.row.monthly??-1)-(a.row.monthly??-1):(b.row.pc??-1)-(a.row.pc??-1)));
  const best=options[0],qualified=!!best;
  // A saved intent can still carry yesterday's broader or deselected core.
  // Rebase the display without renumbering groups or changing saved inputs.
  if(clustered&&!skipped){
   const current=[...terms.values()].filter(active);
   const coreKeyword=active(group.coreKeyword)?group.coreKeyword:best?.row.keyword||current[0];
   const name=terms.has(key(group.name))&&!active(group.name)?coreKeyword:group.name;
   group={...group,name,coreKeyword,relatedKeywords:current.filter(t=>key(t)!==key(coreKeyword)),seeds:group.seeds?.filter(active)};
  }
  const match=best?best.match:matches.find(m=>eligible.some(r=>supports(m,r)))||matches[0];
  const topic=best?.topic,assessment=topic?.intentAssessment;
  const direct=best?.row.grade==='A';
  const counted=best?.editorial?[best.row]:eligible.filter(r=>options.some(o=>o.row===r&&key(o.product)===key(best.product)));
  for(const row of eligible)if(!counted.includes(row))row.ignored=true;
  const samples=(report.demand?.serp?.results||report.searchResults||[]).find(s=>topic&&key(s.keyword)===key(topic.recommendedKeyword)&&s.results?.some(organicSample));
  const pc=sum(counted,'pc'),mobile=sum(counted,'mobile');
  // Smart matching can overlap across variants. Do not sum their volumes.
  const measured=counted.map(row=>row.monthly).filter(v=>v!=null);
  const monthly=measured.length?Math.max(...measured):null;
  const gap=samples&&assessment?.gap||'';
  const breakdown={business:direct?intentScale.business:intentScale.scenario,traffic:null,conversion:points(assessment?.conversion,intentScale.conversion),persona:points(assessment?.persona,intentScale.persona),seo:gap?points(assessment?.opportunity,intentScale.seo):null};
  const scoreBasis=best?{keyword:best.row.keyword,grade:best.row.grade,editorial:!!best.editorial}:null;
  const editorial=eligible.some(r=>measures.get(key(r.keyword))?.editorial);
  const reason=skipped?'未纳入本轮研究。':excluded?(evidence.some(row=>row.reason==='汇率行情')?quoteReason:'以平台导航、起批设置或无关需求为主，不参与推荐。'):
   best?.editorial?'「'+best.row.keyword+'」与所选读者任务及标题一致，'+(useMonthly?'月均搜索量为'+monthly:'PC 预估流量为'+pc)+'。':
   qualified?'「'+best.row.keyword+'」'+(direct?'直接对应':'涉及')+best.product+'，依据为'+(best.match?.priority===0?'品牌主站':'知识切片')+'。'+
    (useMonthly?(monthly==null?'暂无可计分的月均搜索量。':'单个关键词最高月均搜索量为'+monthly.toLocaleString('zh-CN')+'，相近词不累加。'):
     pc===null?'暂无可计入的 PC 流量数据。':'匹配该产品的 '+counted.length+' 个词，PC 预估合计 '+pc.toLocaleString('zh-CN')+'。'):
   !eligible.length?'没有可计分的核心业务词或场景词，暂不计入流量。':
   editorial?'请核对标题与读者任务，并补充对应关键词的搜索数据。':
   match?'尚未通过主站或对应知识切片核实关键词与产品的关系。':'未找到对应的产品证据，请补充知识切片或重新研究。';
  const mixed=new Set(counted.map(r=>r.period).filter(Boolean)).size>1;
  const gain=mixed?null:sum(counted,'gain'),forecastUV=mixed?null:sum(counted,'forecastUV');
  return {index,group,evidence,qualified,skipped,mixed,scoreBasis,shortReason:qualified&&!best.editorial?'「'+best.row.keyword+'」'+(direct?'直接对应':'涉及')+best.product:reason,gain,forecastUV,excluded,pc,mobile,useMonthly,monthly,breakdown,reason,match,product:best?.product||match?.title||'',source:topic?.productSource?.title||match?.source||'',gap,score:null,label:excluded?'不推荐':'待验证'};
 });
 const traffic=g=>useMonthly?g.monthly:g.pc;
 const peak=Math.max(0,...groups.filter(g=>g.qualified).map(g=>traffic(g)||0));
 for(const g of groups){
  if(!g.qualified)continue;
  const b=g.breakdown;
  g.trafficPeak=peak;
  b.traffic=traffic(g)===null?null:peak?Math.round(intentScale.traffic*10*Math.log1p(traffic(g))/Math.log1p(peak))/10:0;
  g.score=Math.round(Object.values(b).reduce((sum,n)=>sum+(n??0),0)*10)/10;
  g.label=g.score>=intentScale.priority?'优先推荐':'建议布局';
 }
 return groups.sort((a,b)=>Number(b.qualified)-Number(a.qualified)||Number(a.excluded)-Number(b.excluded)||
  (b.gain??-1)-(a.gain??-1)||(b.score??0)-(a.score??0)||(a.qualified?b.breakdown.business-a.breakdown.business:0)||(traffic(b)??-1)-(traffic(a)??-1)||a.index-b.index);
}
