import {key,invalidCore,coreRejection} from './campaign.mjs';
import {productMatches} from './brands.mjs';
import {sourcing} from './sourcing-editorial.mjs';
import {siteReview} from './site-review.mjs';
import {editorialTitle,opportunityRows} from './seo-opportunities.mjs';
import {clusterScope} from './cluster-selection.mjs';
const opportunitiesFor=new WeakMap();
// Selection in keyword research can include standalone names for comparison.
// Only the planning projection narrows it; never rewrite the saved selections.
export function opportunities(report){
 const previous=opportunitiesFor.get(report);
 if(previous&&previous.source===report.opportunities&&previous.entries===report.opportunities?.entries&&previous.version===report.opportunities?.version)return previous.map;
 const rows=report.opportunities||report.campaign?.clusters?.length?opportunityRows(report):[];
 const map=new Map(rows.map(row=>[key(row.keyword),row.planningEligible===false?{...row,selected:false}:row]));
 opportunitiesFor.set(report,{source:report.opportunities,entries:report.opportunities?.entries,version:report.opportunities?.version,map});
 return map;
}
// A manual editorial alternative can lack search data. It still needs to
// match the selected market; it cannot revive a blocked research term.
export function planningTerm(report,word){
 if(!report.campaign?.clusters?.length)return true;
 const metric=opportunities(report).get(key(word));
 if(metric)return metric.planningEligible!==false&&metric.selected;
 const record=opportunitiesFor.get(report);
 record.scope??=clusterScope(report.campaign.topic||report.keyword,report.campaign.clusters);
 return record.scope.canPlan({keyword:word});
}

// These are reader tasks, not claims about features or search volume.
// Prefer a specific task (e.g. reconciling orders) over a currency mentioned in passing.
const jobs=[
 [/退款|退货|冲销|部分退/,'1688采购退款','核对退款记录与原始订单、付款流水的对应关系。'],
 [/先采后付|账单还款/,'1688先采后付','核对采购账单与还款记录，需确认适用条件。'],
 [/批量|集中付|多笔|多订单|多供应商/,'1688批量付款','解决多笔采购订单付款前如何核对清单的问题。'],
 [/对账|对帐/,'1688采购对账','核对采购订单与付款记录，定位对账差异。'],
 [/汇兑|汇损|换汇|汇率|外币兑换|点差|优汇/,'1688采购换汇','比较采购换汇时的汇率、手续费与实际付款成本。'],
 [/离岸人民币|在岸人民币|cnh|cny|结算币种/,'1688采购结算币种','解释采购结算时如何区分计价币种和付款币种。'],
 [/开通|开户|注册|准入|资格|香港企业/,'1688直采开通条件','核对跨境采购付款前的账户及开通要求。'],
 [/账户选型|收款账户|回款|收付一体/,'1688采购账户选型','梳理海外收款与采购付款之间的账户选择。'],
 [/备货|周转|补货/,'1688备货周转','核对回款、采购付款与备货时间的衔接。'],
 [/怎么付|如何付|支付|付款|货款/,'1688采购付款','比较采购订单适用的付款方式和条件。'],
 [/跨境采购|直采/,'1688跨境直采','核对跨境采购的账户要求与订单支付流程。']
];
const job=s=>jobs.find(([re])=>re.test(key(s)));
const rowsFor=new WeakMap();
const hasEstimate=value=>value!=null&&String(value).trim()!==''&&Number.isFinite(+value)&&+value>=0;
function evidence(report){
 let lookup=rowsFor.get(report);
 if(!lookup){
  lookup=new Map();
  for(const group of report.keywordClusters||[])for(const row of group.keywordData||[])lookup.set(key(row.keyword),{pc:row.pcEstimate,mobile:row.mobileEstimate});
  for(const row of [...(report.importedKeywords||[]),...(report.demand?.keywords||[])]){
   const id=key(row.keyword);
   const pc=lookup.get(id)?.pc??row.metrics?.baidutrafficwords?.pcSearchVolume??row.metrics?.longkeyword?.pcSearchVolume;
   const mobile=lookup.get(id)?.mobile??row.metrics?.baidutrafficwords?.mobileSearchVolume??row.metrics?.longkeyword?.mobileSearchVolume;
   lookup.set(id,{pc,mobile,grade:row.fit?.grade,volume:row.volume??lookup.get(id)?.volume});
  }
  rowsFor.set(report,lookup);
 }
 return lookup;
}
const decisions=[
 [/收款请求|请求付款/,'核对发起收款请求的适用对象和付款流程。'],
 [/收款|回款|收汇/,'核对收款渠道、账户条件与回款流程。'],
 [/供应商|付款|支付货款/,'核对供应商收款方式及付款前所需资料。'],
 [/换汇|汇损|汇率|兑换/,'比较不同换汇方式的成本和适用条件。'],
 [/退税|vat|增值税/,'核对税款办理的适用条件和所需凭证。']
];

// Share the same exact-term evidence as the plan editor. Never assign the
// traffic of an entire cluster to an individual article in the schedule.
export function coreDemand(article,report){
 const core=article.keywords.split(/[、,，\n]/)[0].trim();
 const row=evidence(report).get(key(core));
 const grade=invalidCore(core,report.campaign?.topic||report.keyword)||!planningTerm(report,core)?'':row?.grade;
 const business=grade==='A'?2:grade==='B'?1:0;
 return {business,pc:business&&hasEstimate(row?.pc)?Number(row.pc):-1};
}
const business=/(?:换汇|汇损|汇兑|点差|收款|付款|支付|结算|收汇|退税|缴税|采购|供应商|直采|税款|兑换|优汇|账户|vat)/;
function link(word,title,keyword,products){
 if(invalidCore(word,keyword)||invalidCore(title,keyword))return {};
 const term=key(word),heading=key(title);
 const direct=sourcing(keyword);
 const task=direct&&job(heading);
 if(direct&&(!sourcing(heading)||!task||job(term)!==task))return {};
 if(!direct&&sourcing(term)&&!sourcing(heading))return {};
 const matches=products.filter(p=>{
  if(!productMatches(p,term))return false;
  if(direct){
   // Don't substitute a transfer to a bank account for paying an order.
   if(p.title==='全球付款'&&!heading.includes('全球付款'))return false;
   if(p.title==='1688跨境直采')return sourcing(term);
   if(p.title==='优汇解决方案'&&!business.test(term))return false;
  }
  return productMatches(p,heading);
 });
 const supported=matches.find(p=>p.priority===0&&p.url||p.source);
 return {product:supported||matches[0],verified:!!supported,task};
}

export function planFit(article,keyword,report){
 const {pages=[],products=[]}=report.planning||{};
 const core=article.keywords.split(/[、,，\n]/)[0].trim();
 const row=opportunities(report).get(key(core));
 const blocked=core&&!planningTerm(report,core);
 const metric=blocked?undefined:row;
 const site=siteReview(article,pages,keyword,metric);
 if(row?.filtered||blocked)return {core,site,metric,product:undefined,grade:row?.fit?.grade,verified:false,measured:false,
  reason:row?.filtered?row.fit.reason:row?.planningEligible!==false&&row?.selected===false?'请先在关键词研究中选择「'+core+'」。':'「'+core+'」不适合单独规划，请选择与业务场景匹配的关键词。'};
 const {product,verified=false,task}=link(core,article.title,keyword,products);
 const data=evidence(report).get(key(core));
 const grade=metric?.fit?.grade||data?.grade;
 if(metric?.editorial){
  const verified=editorialTitle(metric,article.title,keyword);
  const measured=['manual','baidu-marketing'].includes(report.demand?.provider)?metric.volume>0:data?.pc>0;
  return {core,site,metric,grade,product:undefined,verified,measured,
   reason:!verified?'请让标题回应「'+core+'」的读者任务；涉及产品或交易时需单独核实依据。':
    measured?'「'+core+'」与标题及所选读者任务一致。':'请补充「'+core+'」对应的搜索数据。'};
 }
 const measured=metric?.selected!==false&&(['A','B'].includes(grade)||!!metric?.explicit&&metric.selected)&&
   [data?.pc,data?.mobile,data?.volume,metric?.volume,metric?.rank,metric?.averageRank].some(hasEstimate);
 const scenario=task||decisions.find(([re])=>re.test(key(core))&&re.test(key(article.title)));
 const reason=!core?'请填写核心关键词。':invalidCore(core,keyword)?'「'+core+'」属于'+coreRejection(core,keyword)+'，请改为读者要解决的业务问题。':
  !product?'核心词与标题未匹配到同一产品和业务需求，请调整选词或核实产品依据。':
  !verified?'仅在补充站点找到相关产品，请先核实本地适用性。':
  (measured?(grade==='A'?'核心业务词':'场景相关词')+' · ':'搜索需求待验证 · ')+
  (scenario?.[2]||scenario?.[1]||'「'+core+'」和文章标题均对应「'+product.title+'」的使用场景。');
 return {core,product,verified,reason,site,measured,grade,metric};
}

// Keep the original keywords in research. Only move eligible, task-specific terms
// into an article. Unmeasured editorial alternatives never inherit another term's PC data.
export function suggestedTerms(article,keyword,report){
 const {products=[]}=report.planning||{};
 const title=article.title;
 const found=new Map();
 const alternatives=sourcing(keyword)&&sourcing(title)?[job(title)?.[1]]:[];
 const evidenceRows=evidence(report);
 for(const word of [...article.keywords.split(/[、,，\n]/),...alternatives]){
  const id=key(word);
  if(!id||found.has(id)||!planningTerm(report,word))continue;
  const row=evidenceRows.get(id);
  const metric=opportunities(report).get(id);
  if(metric?.editorial?!editorialTitle(metric,title,keyword):!link(word,title,keyword,products).verified)continue;
  if(metric&&!metric.selected||row?.grade&&!['A','B'].includes(row.grade)&&!metric?.selected)continue;
  const grade=[row?.pc,row?.mobile,row?.volume,metric?.volume].some(hasEstimate)?(row?.grade==='A'?2:row?.grade==='B'?1:0):0;
  const exact=key(title).includes(id);
  const growth=metric?.gain??metric?.forecastUV??(report.demand?.provider==='manual'?metric?.targetUV:null);
  const score=Number(!!metric?.selected)*300+grade*100+Number(exact)*35+
    Math.min(30,Math.log1p(growth??(hasEstimate(row?.pc)?+row.pc:0))*3);
  found.set(id,{word:word.trim(),score});
 }
 return [...found.values()].sort((a,b)=>b.score-a.score).map(x=>x.word);
}
