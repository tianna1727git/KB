import {keywordReason,conflictReason,hasAI,vendorOf,campaignTasks,outsideCampaignPlatforms} from './campaign-relevance.mjs';
import {suggestedHead,writingQuestion} from './keyword-focus.mjs';
import {isBrandTerm,isPlatformTerm,platformName,discoverParts,brandMatch,separateTasks,campaignJobs} from './keyword-parts.mjs';
import {key,invalidCore,coreRejection,validateSeeds} from './campaign.mjs';
import {comparisonReason,evaluateCandidate,pastDemand,relates,unrelatedDemand,unsuitable,taskFit} from './discovery.mjs';
import {flowOf,flowConflict,roleIssue,clusterFlow,clusterFlowConflict} from './transaction-role.mjs';
export {flowOf,flowConflict};
import {sourcing} from './sourcing-editorial.mjs';
import {editorialTask} from './research-category.mjs';

const clean=s=>key(s).replace(/[\u200b-\u200d\ufeff]/g,'');
export function routeFit(word,cluster){
 const {name,scenario}=cluster;
 if(roleIssue(name,word)==='ambiguous')return -1;
 if(clusterFlowConflict(cluster,word))return -1;
 const score=taskFit(word,cluster);
 if(score<0)return -1;
 const flow=flowOf(word);
 return score+Number(flow!=='unknown'&&flow!=='mixed'&&[name,scenario].some(s=>flowOf(s)===flow));
}

// A generic head is not evidence of a narrower problem just because the
// target title contains it ("付款" vs "付款失败"). Shared by discovery and
// saved research so a round trip through the editor cannot change owners.
export function clearerTask(word,score,best,next){
 if(!best||best.score<5||best.score<score+4||next&&next.score>=best.score-1)return false;
 const subject=clean(word);
 const extra=clean(best.row.name).replace(subject,'');
 return !(/失败|退款|异常|拒付|报错|故障|排查|费用|手续费|成本|对账|账单/.test(extra)&&
  clean(best.row.name).includes(subject));
}

const finance=/财务|会计|资金|出纳/;
const studio=/开发|技术|服务出口|工作室|自由职业/;
const operator=/运营|经营|电商|工作室|外贸/;
// Each template describes a reader task, never a platform acceptance claim.
// A service link is optional; its evidence must come from the workspace.
const subscriptions=[
 ['AI平台订阅与付款','比较海外软件订阅方案','从订阅需求切入，核对付款方式和续费条件。',operator,'AI订阅','海外软件','软件订阅','AI付费'],
 ['对话式AI订阅付款','购买对话工具会员','比较会员方案和绑卡要求。',operator,'ChatGPT订阅','Claude订阅','Gemini订阅','Perplexity订阅'],
 ['AI编程工具订阅付款','为开发团队购买席位','核对个人订阅与团队付费差异。',studio,'Cursor订阅','GitHub Copilot订阅','Windsurf订阅'],
 ['AI绘图与设计工具订阅付款','采购设计软件','从设计工具选型延伸到付费方案。',operator,'AI设计工具','Midjourney订阅','Lovart订阅'],
 ['AI视频与语音工具订阅付款','采购视频与配音工具','比较会员与按量扣费方式。',studio,'HeyGen订阅','Kling AI订阅','ElevenLabs订阅'],
 ['模型API与AI基础设施付款','为开发项目购买用量','区分预充值和按量计费，核对项目支出。',studio,'AI API','OpenRouter充值','OpenAI API充值','Novita AI充值','Lambda Cloud付款','Deepgram API'],
 ['订阅管理与付款异常','处理续订和异常扣款','核对取消路径、续费日期和扣款记录。',operator,'取消订阅','自动续费','AI绑卡','AI续费'],
 ['行业AI采购与付款场景','评估企业工具预算','从开发和运营场景识别企业采购需求。',operator,'跨境电商AI工具','AI应用开发','AI工具采购'],
 ['派安盈随心付与AI订阅','评估企业卡付款条件','分开核对品牌和产品的搜索需求，确认企业卡付款条件。',studio,'派安盈随心付'],
 ['AI订阅财务管理','核算订阅成本','按账单核对外币扣款和换汇成本。',finance,'AI账单','AI费用','AI计费']
];
const procurement=[
 ['1688直采开通条件','首次使用跨境直采','按企业主体和账户类型核对申请条件。',operator,'1688直采','跨境直采','派安盈1688直采'],
 ['1688采购付款方式','选择订单付款路径','区分平台订单付款和向供应商直接打款。',operator,'1688付款','1688采购付款','1688跨境支付'],
 ['1688批量付款与审批','集中支付多笔订单','核对多笔订单的待付金额和审批流程。',finance,'1688批量付款','1688支付'],
 ['1688采购换汇成本','采购前兑换币种','比较不同换汇安排下的采购成本。',finance,'1688采购换汇','1688采购汇兑损失'],
 ['1688采购对账与退款','付款后核对流水','按订单对应实付金额、部分退款和退款记录。',finance,'1688采购对账','1688采购部分退款','1688采购退款到账']
];
const receipts=[
 ['本地收款账户选择','比较不同市场的收款方式','核对收款币种、入账限制和账户申请条件。',operator,'本地收款账户','本地收款','派安盈本地收款账户'],
 ['电商平台回款','接收平台结算款','区分店铺绑定和回款到账两个环节。',operator,'电商收款','店铺收款','电商收款账户'],
 ['向海外客户请款','按订单发起收款请求','确认客户付款方式和待提交的交易资料。',studio,'收款请求','请求付款','派安盈收款请求']
];
const disbursements=[
 ['供应商付款与货款结算','按订单支付境外货款','核对收款方信息、付款币种和预计费用。',operator,'供应商付款','支付货款','境外供应商付款'],
 ['全球付款对账','按批次核对付款明细','区分付款金额、银行扣费和订单结清记录。',finance,'全球付款','全球付款手续费','派安盈全球付款']
];
const marketplaceReceipts=platform=>[
 [platform+'店铺收款设置','选择店铺的收款账户','核对平台的收款账户要求及适用条件。',operator,platform+'收款',platform+'收款账户','派安盈'+platform+'收款'],
 [platform+'回款核对','核对结算记录和到账金额','核对平台结算记录与收款账户的入账信息。',finance,platform+'收款周期',platform+'收款到账时间']
];
function templates(scope,direction,broad,platform){
 if(broad)return direction==='inbound'?receipts:direction==='outbound'?disbursements:
  direction==='mixed'?[...receipts,...disbursements]:[];
 if(direction==='inbound'){
  if(platform)return marketplaceReceipts(platform);
  if(/独立站/.test(scope))return [
   ['独立站收款方式','比较网站订单收款方式','核对买家付款与商家结算两个环节。',operator,'独立站收单','独立站收款平台','网站收款','独立站']
  ];
  if(/电商|店铺/.test(scope))return receipts.slice(0,2);
  if(/本地收款|收款账户/.test(scope))return receipts.slice(0,1);
  if(/收款请求|付款请求|海外客户/.test(scope))return receipts.slice(2);
 }
 if(direction==='outbound'&&/批量|多笔|批次/.test(scope))return [
  ['批次付款管理','集中处理多笔付款','比较按笔和按批次付款的处理流程。',finance,'批量付款','批量支付','批量转账','批量打款','批量付款手续费']
 ];
 if(direction==='outbound'&&/供应商|全球付款|支付货款/.test(scope))return disbursements;
 return [];
}
// Restrict optional starter examples to an explicitly scoped task.
// Generic subjects may span jobs, but a narrow subject should not.
const scopes=[
 /换汇|汇兑|结汇|汇损|汇率|外汇/,/退款|对账/,/批量|多笔|审批/,
 /编程|代码助手/,/设计|绘图|绘画/,/配音|语音|视频/,/对话式|对话工具|聊天机器人/,
 /api|模型接口|按量计费/,/取消|续订|(?<!手)续费|异常|失败|拒付|绑卡/,/财务|订阅成本|账单|手续费|费用|费率/
];
function taskExamples(topic,examples){
 const tasks=scopes.filter(re=>re.test(topic));
 if(!tasks.length)return examples;
 const matched=examples.filter(row=>tasks.some(re=>re.test(clean([row[0],row[1],...row.slice(4)].join('、')))));
 return matched.length?matched:examples.filter(([name])=>clean(topic).includes(clean(name)));
}

// Treat an explicit list of jobs as independent coverage requests. Do not
// multiply every entity by every action or inherit a neighbouring channel.
function coverage(topic,direction,broad,proposed){
 const scope=clean(topic),tasks=campaignTasks(topic);
 const groups=[];
 if(direction==='unknown'&&editorialTask(topic))return groups;
 const include=(rows,service,fill=true)=>groups.push({rows,service,fill});
 if(hasAI(topic)||/(?:编程工具|代码助手)订阅/.test(scope)){
  if(direction==='outbound'&&!vendorOf(topic)&&!campaignJobs(topic).some(job=>!hasAI(job)))
   include(taskExamples(scope,subscriptions),name=>name.includes('随心付')?'随心付解决方案':'ai平台支付');
  return groups;
 }
 if(sourcing(scope)){
  include(taskExamples(scope,procurement),name=>name.includes('换汇')?'优汇解决方案':'1688跨境直采');
  return groups;
 }
 const channelCount=Number(tasks.marketplace)+Number(tasks.site)+Number(tasks.supplier);
 if(channelCount>1){
  const missing=channel=>!proposed.some(c=>campaignTasks(c.name+'、'+c.scenario)[channel]&&
   [...c.entries.values()].some(e=>flowOf(e.word)===(channel==='supplier'?'outbound':'inbound')));
  if(direction!=='outbound'){
   if(tasks.site&&missing('site'))include(templates('独立站','inbound'));
   if(tasks.marketplace&&missing('marketplace')&&tasks.markets.size<=1){
    const platform=tasks.markets.size===1&&platformName(topic.split(/[、，与及和]/).find(s=>campaignTasks(s).markets.size));
    include(platform?marketplaceReceipts(platform):[receipts[1]],()=> '本地收款账户');
   }
  }
  if(tasks.supplier&&direction!=='inbound'&&missing('supplier'))include([disbursements[0]]);
 }else if(tasks.markets.size<=1){
  const platform=direction==='inbound'?platformName(topic):undefined;
  const rows=tasks.marketplace&&!platform&&direction==='inbound'?[receipts[1]]:templates(scope,direction,broad,platform);
  include(taskExamples(scope,rows),platform?()=> '本地收款账户':undefined,!!platform);
 }
 return groups;
}
const verified=p=>!!(p.source||p.priority===0&&p.url);
const short=(s,max)=>typeof s==='string'&&s.trim().length<=max?s.trim():'';
const unsafe=/保证|百分百|一定能|必过|零手续费|100%|https?:|[\n\r]/i;
// Collapse obvious paraphrases but preserve vendor, audience, timing, fee and
// failure qualifiers. This key is for seed selection, never for merging metrics.
export const maxClusterTerms=10;
export const candidateLimit=60;
export const queryIntentKey=term=>clean(term)
 .replace(/[?？。！!]+$/g,'').replace(/怎样|如何|怎么(?:样)?/g,'怎么')
 .replace(/(?:支付|付款)(?:方法|方式)|怎么(?:支付|付款)/g,'怎么付款')
 .replace(/(?:支付|付款)失败/g,'付款失败').replace(/(费用|手续费)是多少$/,'$1多少');
// New campaigns may have no model answer or catalogue entry. Only derive
// from the user's subject and the current brand, never manufacture demand.
function fallbackIdeas(topic,brand,products){
 const subject=topic.replace(/^(?:外贸|出海)(?:企业|公司)(?=海外|境外|全球|国际|外贸|跨境|订阅|[a-z])/i,'').replace(/(?:企业|公司)(?=B2[BC])/i,'').replace(/(?:营销|推广|增长|获客|刷卡)?(?:计划|机会|项目|专题|方案|推广|增长)$/,'').trim();
 const terms=discoverParts(subject,brand,{topic,products});
 // Without model proposals, derive a related query from the stated task.
 // Do not add a payment module or infer a platform, country or product.
 if(editorialTask(subject)&&flowOf(topic)==='unknown'){
  const focus=subject.replace(/新手|入门|教程|攻略|专题|指南/g,'');
  const variant=focus.replace(/(市场|行业)(洞察|分析)/,'$1趋势')
   .replace(/广告效果分析$/,'广告转化率').replace(/营销$/,'广告投放');
  if(focus!==subject&&editorialTask(focus))terms.push(focus);
  if(variant!==focus)terms.push(variant);
  else if(/(?:开店|入驻|上架|选品|投放|配送|履约|仓储|运营)$/.test(focus))
   terms.push(focus+(/选品|运营|投放/.test(focus)?'方法':'流程'));
 }
 // Some internal names join two English names without a space. Separate
 // only a configured prefix followed by an independently recognized entity.
 const prefix=brand?.name?.trim();
 if(prefix&&subject.toLowerCase().startsWith(prefix.toLowerCase())&&!brandMatch(subject,brand)){
  const rest=subject.slice(prefix.length).trim();
  const entity=platformName(rest)||vendorOf(rest);
  if(entity&&clean(rest).startsWith(clean(entity))){
   terms.push(rest,...discoverParts(rest,brand,{topic,products}));
  }
 }
 if(subject!==topic&&subject.length>=2)terms.unshift(subject);
 const task=subject.replace(/^(?:企业|公司|团队)?(?:海外|境外|跨境|全球|国际)?/,'');
 if(task!==subject&&task.length>2&&!/[与及和]/.test(task)&&/付款|换汇|雇佣|用工|收款|招聘|投放|广告|采购|订阅|软件|发薪|薪酬|管理/.test(task))terms.push(task);
 if(/广告.*(?:付款|支付|刷卡|充值|费用?)|支付广告/.test(subject))terms.push('广告费支付','广告账户充值','海外广告费');
 if(/换汇|汇兑|外汇|结汇/.test(subject))terms.push('换汇成本','汇兑损失','企业换汇','跨境换汇');
 if(/雇佣|用工/.test(subject))terms.push('海外雇佣','海外用工');
 if(/薪酬|薪资/.test(subject))terms.push('薪酬管理','全球薪酬管理');
 if(!terms.length)return [];
 return [{name:subject+'相关需求',scenario:'核对目标读者使用的不同表达',terms}];
}

const byPriority=(a,b)=>Number(b.label==='优先研究')-Number(a.label==='优先研究')||
 Number(!!a.lowDemand)-Number(!!b.lowDemand)||b.score-a.score;
const bytes=new TextEncoder();
const wrongFlow='原簇与关键词的收付方向不一致。';
const offTopic='与Campaign的业务对象或读者任务不符。';
const conflicts=(topic,name,scenario,t)=>[topic,name,scenario].some(s=>flowConflict(s,t));
const splitName=(name,suffix)=>{
 const label=name.replace(/收付一体|收付款|收支管理|收付$/g,'').replace(/[与及和·]+$/,'');
 return (label||'资金管理').slice(0,45)+'·'+suffix;
};

export function recommendClusters({topic,brand,index=[],history=[],titles=[],ideas=[],published=[],readers=[],filtered=[],pending=[],reassigned=[]}){
 const scope=clean(topic),direction=flowOf(topic);
 const broad=/^(派安盈|payoneer|payo)?(?:(?:外贸|出海)?企业)?(跨境|全球|海外|国际|外贸)?(收款|回款|收汇|付款|供应商付款|支付|收付|收付款)(服务|方案|机会)?$/.test(scope);
 const payo=[brand?.name,brand?.localName].map(clean).some(s=>s==='派安盈'||s==='payoneer');
 const products=[...new Set(index.filter(verified).map(p=>p.title))].slice(0,36);
 const identity={...brand,products};
 const demand=pastDemand(history);
 const productKeys=new Set(products.map(p=>clean(p).replace(/解决方案$/,'')));
 const productMatches=(word,context)=>{
  const id=clean(word).replace(clean(brandMatch(word,identity)),'').replace(/(?:开通|申请|注册|费用)$/,'');
  return productKeys.has(id)&&clean(context).includes(id);
 };
 const candidates=new Map(),rejected=new Map(),displaced=new Map(),reviewable=new Set();
 const uncertain=new Map();
 function needsDecision(word,from){
  if(roleIssue(topic,word)!=='ambiguous')return false;
  const id=queryIntentKey(word);
  if(!uncertain.has(id))uncertain.set(id,{keyword:word,from:from&&!unsafe.test(from)?from:'未命名',
   targets:[],reason:'未明确是商户收款还是企业对外付款，请先确认交易角色。'});
  return true;
 }
 const globalIssue=t=>{
  if(!validateSeeds([t])||bytes.encode(t).length>120||unsafe.test(t))return '关键词过长或格式无效。';
  if(clean(t)===scope)return 'Campaign名称不直接作为关键词。';
  if(!isPlatformTerm(t)&&invalidCore(t,topic))return coreRejection(t,topic)+'，不属于独立搜索需求。';
  if(unsuitable(t))return '缺少独立的搜索对象或动作。';
  if(flowConflict(topic,t))return direction==='outbound'?'包含收款需求，与Campaign的对外付款方向不符。':'包含付款需求，与Campaign的收款方向不符。';
  return keywordReason(topic,t,true,identity)||(unrelatedDemand(topic,t)?offTopic:'');
 };
 function reject(word,reason,allowReview=false){
  const keyword=short(word,80);
  if(allowReview)reviewable.add(clean(keyword));
  if(keyword&&reason&&!unsafe.test(keyword)&&rejected.size<60)
   rejected.set(clean(keyword),{keyword,reason});
 }
 function defer(word,from,reason){
  if(!displaced.has(clean(word)))displaced.set(clean(word),{keyword:word,from,reason});
 }
 function add({name,scenario,terms,readerIds,reason,service},preset=false,split=true){
  name=short(name,50);scenario=short(scenario,80);
  const id=clean(name);
  if(!name||!Array.isArray(terms)||unsafe.test(name+scenario))return;
  const matched=readers.filter(r=>Array.isArray(readerIds)&&readerIds.includes(r.id)).map(r=>r.id);
  const context={topic,name,scenario,products};
  const linkedCluster=preset||relates(topic,name+'、'+scenario,identity);
  const existing=candidates.get(id);
  const entries=new Map(existing?.entries);
  const structural=t=>globalIssue(t)||(clean(t)===id?'簇名不直接作为关键词。':
   conflicts(existing?.scenario,name,scenario,t)?wrongFlow:'');
  const linkedToTask=word=>relates(topic,word,identity)||productMatches(word,topic)||
    linkedCluster&&(relates(name+'、'+scenario,word,identity)||productMatches(word,name+scenario));
  const record=(word,derived)=>{
   if(needsDecision(word,name))return;
   const linked=preset&&!derived||linkedToTask(word);
   const observation=demand(word);
   if(writingQuestion(word)&&!(observation?.volume>=5)){
    reject(word,'问句暂留作写作参考，优先研究简短表达。',true);return;
   }
   const k=queryIntentKey(word);
   const prior=entries.get(k);
   if(!prior||!derived&&prior.derived||derived===prior.derived&&observation&&!prior.observation)
    entries.set(k,{word,linked,derived,observation});
  };
  for(const raw of terms.slice(0,20)){
   const word=short(raw,80);
   const error=globalIssue(word);
   if(error){reject(word,error);continue}
   if(needsDecision(word,name))continue;
   const connected=preset||linkedToTask(word)||
    isBrandTerm(word,identity)&&(linkedCluster||brandMatch(topic,identity));
   if(!connected){reject(word,offTopic);continue}
   if(conflicts(existing?.scenario,name,scenario,word)){
    defer(word,name,wrongFlow);continue;
   }
   const head=suggestedHead(topic,word);
   const issue=structural(head);
   if(!issue)record(head,false);
   else reject(word,issue);
   if(clean(head)!==clean(word)&&demand(word)?.volume>=5&&!structural(word))record(word,false);
   if(!split)continue;
   for(const part of discoverParts(word,identity,context)){
    if(!structural(part))record(part,true);
   }
  }
  if(!entries.size)return;
  const combined=[...new Set([...(existing?.readerIds||[]),...matched])];
  candidates.set(id,{name,scenario:existing?.scenario||scenario,readerIds:combined,entries,
   reason:reason||existing?.reason,service:service||existing?.service});
 }
 // Resolve proposed tasks before scoring their words. A bad label cannot
 // veto a sound keyword or lend it a product, reader or traffic estimate.
 const proposals=[];
 const topicMatch=word=>relates(topic,word,identity)||productMatches(word,topic)||
   isBrandTerm(word,identity)&&!!brandMatch(topic,identity)||
   broad&&(relates('跨境付款',word,identity)||relates('跨境收款',word,identity));
 for(const idea of Array.isArray(ideas)?ideas.slice(0,12):[]){
  if(!Array.isArray(idea?.terms))continue;
  const name=short(idea.name,50),scenario=short(idea.scenario,80);
  const valid=[];
  for(const raw of idea.terms.slice(0,20)){
   const word=short(raw,80);
   if(!globalIssue(word)&&needsDecision(word,name))continue;
   const parts=separateTasks(word,identity);
   if(parts.length&&demand(word)?.volume>=5&&!globalIssue(word))parts.push(word);
   for(const term of parts.length?parts:[word]){
    const error=globalIssue(term);
    if(error)reject(term,error);
    else if(!needsDecision(term,name))valid.push(term);
   }
  }
  if(!valid.length)continue;
  const context=name+'、'+scenario;
  const grounded=topicMatch(context)||broad&&/结算|资金|账单|对账|收支|汇兑|收付/.test(context)||
   valid.some(word=>relates(context,word,identity)||taskFit(word,{name,scenario})>1);
  const badName=!name||unsafe.test(name+scenario)||clean(name)===scope||invalidCore(name,topic)||
   conflictReason(topic,name+scenario)||unrelatedDemand(topic,name)||outsideCampaignPlatforms(topic,context)||!grounded;
  const badFlow=flowConflict(topic,name)||flowConflict(topic,scenario)||flowConflict(name,scenario);
  if(badName||badFlow){
   for(const word of valid)defer(word,!name||unsafe.test(name)?'未命名':name,badFlow?wrongFlow:'原簇与Campaign的研究范围不符。');
   continue;
  }
  proposals.push({name,scenario,readerIds:idea.readerIds,terms:valid});
 }
 const destinations=(word,rows)=>rows.map(row=>({row,score:routeFit(word,row)}))
  .filter(({score,row})=>score>=0&&clean(row.name)!==clean(word)&&
   (relates(row.name+'、'+row.scenario,word,identity)||isBrandTerm(word,identity)||
    score>1&&topicMatch(word)))
  .sort((a,b)=>b.score-a.score);
 // The same model label can describe opposite roles. Disambiguate
 // before merging so neither role wins merely by appearing first.
 const dualNames=new Set(proposals.filter(p=>proposals.some(other=>
  clean(p.name)===clean(other.name)&&flowConflict(p.scenario,other.scenario))).map(p=>clean(p.name)));
 for(const p of proposals)if(dualNames.has(clean(p.name))){
  const flow=flowOf(p.scenario);
  if(['inbound','outbound'].includes(flow)){
   const original=p.name;
   p.name=splitName(p.name,flow==='inbound'?'收款':'付款');
   for(const t of p.terms)defer(t,original,'同名簇按收付方向区分。');
  }
 }
 const scopesOnly=proposals.map(({name,scenario})=>({name,scenario}));
 for(const p of proposals){
  const terms=p.terms.filter(word=>{
   const fit=routeFit(word,{name:p.name,scenario:p.scenario});
   if(fit<0){
    defer(word,p.name,flowConflict(p.name,word)||flowConflict(p.scenario,word)?wrongFlow:'原簇的业务对象与关键词不符。');
    return false;
   }
   if(!isBrandTerm(word,identity)&&topicMatch(word)){
    const [best,next]=destinations(word,scopesOnly);
    if(clearerTask(word,fit,best,next)&&clean(p.name)!==clean(best.row.name)){
     defer(word,p.name,'其他簇更符合关键词的业务对象或具体任务。');
     return false;
    }
   }
   return true;
  });
  if(terms.length)add({...p,terms});
 }
 // A pair of proposals may have traded *all* of their terms. Keep valid
 // task labels available even before either one has acquired a good seed.
 for(const {keyword:word,from} of displaced.values()){
  if(!topicMatch(word))continue;
  const [best,next]=destinations(word,scopesOnly);
  if(!best||best.score<=1||next&&next.score>=best.score-1)continue;
  const {name,scenario}=best.row;
  if(name===from||candidates.has(clean(name)))continue;
  const p=proposals.find(p=>p.name===name&&p.scenario===scenario);
  if(p)add({...p,terms:[word]});
 }
 for(const [id,row] of candidates){
  if([...row.entries.values()].every(e=>isBrandTerm(e.word,identity)))candidates.delete(id);
 }
 // The curated examples fill gaps only. Never turn them into a fixed
 // number of markets or displace the model's more specific proposals.
 const proposed=[...candidates.values()];
 const covered=new Set(proposed.flatMap(c=>[...c.entries.keys()]));
 const constrained=new Set(proposed.flatMap(c=>[...c.entries.values()])
  .filter(e=>!e.derived&&/手续费|费率|失败|异常|退款/.test(e.word)).map(e=>vendorOf(e.word)).filter(Boolean));
 function supplement({name,scenario,terms,reason,readerIds,service},fill){
  // Reuse a unique task sharing a full seed, never a generic fragment.
  // Leave deliberate ties to the normal ownership check.
  const overlap=[...candidates.values()].filter(c=>terms.some(t=>{
   const hit=c.entries.get(queryIntentKey(t));
   return hit&&!hit.derived&&!comparisonReason(topic,t,identity);
  }));
  const uncovered=terms.filter(t=>!covered.has(queryIntentKey(t))&&!constrained.has(vendorOf(t))&&!globalIssue(t));
  // A named platform's own cluster must not swallow its peers just
  // because a broader template also mentions the same platform.
  const target=candidates.get(clean(name))||
   (overlap.length===1&&uncovered.every(t=>routeFit(t,overlap[0])>=0)?overlap[0]:null);
  if(!target&&(proposed.length&&!fill||candidates.size>=12))return;
  const fresh=uncovered.filter(t=>!target||routeFit(t,target)>=0);
  const space=maxClusterTerms-(target?.entries.size||0);
  if(!fresh.length||space<=0)return;
  const label=target?.name||name;
  if(clean(label)===scope||invalidCore(label,topic))return;
  add({name:label,scenario:target?.scenario||scenario,reason:target?.reason||reason,
   readerIds,terms:fresh.slice(0,space),service:target?.service||service},true,!target);
  for(const id of candidates.get(clean(label))?.entries.keys()||[])covered.add(id);
 }
 // Secondary tasks may be outside a known industry catalogue. Only use
 // complete, independently identified object/action pairs from the brief.
 const pairs=campaignJobs(topic,brand);
 for(const term of pairs){
  if(globalIssue(term)||candidates.has(clean(term))||covered.has(queryIntentKey(term)))continue;
  if(roleIssue(topic,term)==='ambiguous')continue;
  const [first,next]=destinations(term,proposed);
  if(first&&first.score>=5){
   if(!next||first.score>next.score+1)
    supplement({name:first.row.name,terms:[term]},true);
   else defer(term,'Campaign','多个簇同样匹配，请确认归属。');
   continue;
  }
  supplement({name:term+'相关需求',scenario:'核对「'+term+'」相关的搜索需求',terms:[term]},true);
 }
 if(payo)for(const {rows,service,fill} of coverage(topic,direction,broad,[...candidates.values()])){
  for(const [name,scenario,reason,role,...terms] of rows){
   supplement({name,scenario,reason,terms,service:service?.(name),
    readerIds:readers.filter(r=>role.test(r.title)).map(r=>r.id)},fill);
  }
 }
 if(!candidates.size){
  // With only a payment method we cannot tell merchant acceptance from
  // company spend. Explain the missing role rather than assume one.
  if(roleIssue('',topic)==='ambiguous'&&short(topic,80)&&!unsafe.test(topic))needsDecision(topic,'Campaign');
  else for(const row of fallbackIdeas(topic,identity,products))add(row,false,false);
 }
 // Separate a neutral task containing both directions before ranking. The
 // first keyword's demand or the order of model suggestions must not decide.
 function splitDirections(){
  for(const [id,row] of [...candidates]){
   const groups={inbound:[],outbound:[],other:[]};
   let mixed=false;
   for(const entry of row.entries.values()){
    const flow=flowOf(entry.word);
    if(flow==='mixed')mixed=true;
    (groups[flow]||groups.other).push(entry);
   }
   if(Number(!!groups.inbound.length)+Number(!!groups.outbound.length)+Number(mixed)<2)continue;
   candidates.delete(id);
   for(const [flow,suffix] of [['inbound','收款'],['outbound','付款'],['other','相关需求']]){
    const group=groups[flow];
    if(!group.length)continue;
    const name=splitName(row.name,suffix);
    const scenario=flow==='other'?'核对其他相关需求':flow==='inbound'?'核对接收款项的需求':'核对对外付款的需求';
    const existing=candidates.get(clean(name));
    const entries=new Map(existing?.entries);
    for(const entry of group){
     const key=queryIntentKey(entry.word);
     defer(entry.word,row.name,'按关键词实际收付方向拆分。');
     if(clean(entry.word)===clean(name)||conflicts(topic,name,existing?.scenario||scenario,entry.word))continue;
     if(!entries.has(key)||entries.get(key).derived&&!entry.derived)entries.set(key,entry);
    }
    if(entries.size)candidates.set(clean(name),{name,scenario,...existing,entries,
     readerIds:[...new Set([...(existing?.readerIds||[]),...row.readerIds])]});
   }
  }
 }
 splitDirections();
 // Score against a fixed snapshot; a moved term must never bootstrap
 // the next move. A tie is a review decision, not a sort-order decision.
 const pool=[...candidates.values()].map(({name,scenario,entries})=>({
  name,scenario,terms:[...entries.values()].map(e=>e.word)
 }));
 const relatedTarget=(word,row)=>topicMatch(word)||
  relates(topic,row.name+'、'+row.scenario,identity)&&relates(row.name+'、'+row.scenario,word,identity);
 // A split or a supplemental task can reveal a better destination after
 // the initial pass. Recheck against the same fixed set before selection.
 for(const source of pool){
  const current=candidates.get(clean(source.name));
  for(const word of source.terms){
   if(comparisonReason(topic,word,identity))continue;
   const [best,next]=destinations(word,pool);
   if(!clearerTask(word,routeFit(word,source),best,next)||best.row===source||!relatedTarget(word,best.row))continue;
   const id=queryIntentKey(word);
   const target=candidates.get(clean(best.row.name));
   if(target.entries.size>=maxClusterTerms&&!target.entries.has(id))continue;
   const entry=current.entries.get(id);
   if(!target.entries.has(id))target.entries.set(id,entry);
   current.entries.delete(id);
   defer(word,source.name,'其他簇更符合关键词的具体任务。');
  }
 }
 for(const [id,{keyword:word,from}] of displaced){
  if(pool.some(row=>row.terms.some(t=>clean(t)===id)))continue;
  const targets=destinations(word,pool).filter(({row})=>relatedTarget(word,row));
  const [first,next]=targets;
  if(!first&&!topicMatch(word)){reject(word,offTopic);displaced.delete(id);continue}
  if(!first||first.score<=1||next&&next.score>=first.score-1)continue;
  const {name,scenario}=first.row;
  if(name!==from)add({name,scenario,terms:[word]});
 }
 // Two independently moved words can introduce opposite roles into a neutral task.
 splitDirections();
 // Offer a named brand independently if the market proposals omitted it.
 const brandName=brandMatch(topic,identity);
 if(brandName&&candidates.size&&candidates.size<12&&
    ![...candidates.values()].some(c=>[...c.entries.values()].some(e=>isBrandTerm(e.word,identity)))){
  add({name:'品牌搜索需求',scenario:'比较不同品牌名称的搜索量',terms:[brandName],
   reason:'单独核对品牌需求，不计入本次Campaign的预计流量。'});
 }
 const rows=[];
 for(const {name,scenario,entries,readerIds,service,reason} of candidates.values()){
  const exact=[...entries.values()].filter(e=>!e.derived&&!comparisonReason(topic,e.word,identity));
  // The model cannot supply evidence for its own product suggestions.
  const compatible=index.filter(p=>verified(p)&&!conflicts(topic,name,scenario,p.title));
  const match=(p,t)=>typeof p.match==='function'&&p.match(clean(t));
  const product=compatible.find(p=>service&&clean(p.title)===service)||
    compatible.find(p=>match(p,name)&&exact.some(e=>match(p,e.word)))||
    compatible.find(p=>exact.some(e=>match(p,e.word)));
  const keywords=[...entries.values()].map(e=>evaluateCandidate({...e,topic,brand:identity,
   product:product&&match(product,e.word),reader:!!readerIds.length})).sort(byPriority);
  if(!keywords.length)continue;
  const first=keywords[0];
  const job=scenario||name;
  rows.push({name,scenario:job,keywords,readerIds,
   reason:reason||(scenario?'研究「'+scenario+'」相关的搜索需求。':'核对目标读者在此场景下的搜索需求。'),
   ...(product?{product:product.title,url:product.url,source:product.source}:{}),
   label:first.label,score:first.score});
 }
 const chosen=[],taken=new Set();
 // Assign each spelling to the most relevant cluster; prefer original
 // terms to incidental splits. Do not conflate variants when joining metrics.
 const owners=new Map(),ties=new Set();
 for(const row of rows.sort(byPriority))for(const k of row.keywords){
  const id=queryIntentKey(k.keyword),existing=owners.get(id);
  const derived=candidates.get(clean(row.name)).entries.get(id).derived;
  // A broader term split from a failure/fee query must not be pulled
  // into that narrower task just because the full text contains it.
  const fit=derived?0:routeFit(k.keyword,row);
  if(!existing||existing.derived&&!derived||existing.derived===derived&&fit>existing.fit){
   ties.delete(id);
   owners.set(id,{row,derived,fit});
  }else if(!derived&&!existing.derived&&fit===existing.fit&&!isBrandTerm(k.keyword,identity)){
   ties.add(id);
   defer(k.keyword,existing.row.name,'多个簇同样匹配，请确认归属。');
  }
 }
 for(const row of rows){
  row.keywords=row.keywords.filter(k=>!ties.has(queryIntentKey(k.keyword))&&
   owners.get(queryIntentKey(k.keyword)).row===row).slice(0,maxClusterTerms);
  if(!row.keywords.length)continue;
  const first=row.keywords[0];
  row.label=first.label;row.score=first.score;
  chosen.push(row);
 }
 const top=chosen.sort(byPriority).slice(0,12);
 for(let i=0;i<maxClusterTerms;i++)for(const row of top){
  if(row.keywords[i]&&taken.size<candidateLimit)taken.add(clean(row.keywords[i].keyword));
 }
 for(const row of top){
  row.keywords=row.keywords.filter(k=>taken.has(clean(k.keyword)));
  row.terms=row.keywords.map(k=>k.keyword);
  const text=clean([row.name,row.scenario,...row.terms].join('，'));
  row.flow=row.terms.every(t=>isBrandTerm(t,identity))?'unknown':clusterFlow(row,topic);
  const specific=row.terms.filter(t=>!comparisonReason(topic,t,identity));
  const hit=titles.find(t=>[row.name,...specific].some(w=>clean(t).includes(clean(w))));
  const section=!hit&&published.find(s=>s.pattern.test(text));
  row.coveredTitle=hit||(section?'官网专题：'+section.question:undefined);
  row.coveredURL=section?.url;
 }
 const options=word=>{
  const choices=destinations(word,top).filter(({row})=>relatedTarget(word,row));
  return choices.filter(({score})=>score>=Math.min(2,choices[0].score)).map(({row})=>row.name);
 };
 const owner=new Map(top.flatMap(row=>row.terms.map(t=>[queryIntentKey(t),{word:t,name:row.name}])));
 const audited=new Set();
 for(const [intent,entry] of uncertain){
  if(owner.has(intent)||rejected.has(clean(entry.keyword)))continue;
  audited.add(intent);
  pending.push(entry);
 }
 for(const [id,entry] of displaced){
  const intent=queryIntentKey(entry.keyword);
  if(audited.has(intent))continue;
  const final=owner.get(intent);
  if(final){
   if(final.name!==entry.from){
    audited.add(intent);
    reassigned.push({...entry,keyword:final.word,to:final.name});
   }
  }else if(!rejected.has(id)){
   audited.add(intent);
   const targets=options(entry.keyword);
   pending.push({...entry,targets,reason:targets.length>1?'有多个相近任务，请选择归属。':
    targets.length?'请核对关键词与目标簇的关系。':'暂无匹配的关键词簇。'});
  }
 }
 for(const [id,entry] of rejected)if(!owner.has(queryIntentKey(entry.keyword))){
  if(reviewable.has(id))entry.targets=options(entry.keyword);
  filtered.push(entry);
 }
 return top;
}
