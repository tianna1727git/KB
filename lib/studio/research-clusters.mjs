import {keywordReason,conflictReason,hasAI,vendorOf} from './campaign-relevance.mjs';
import {suggestedHead,writingQuestion} from './keyword-focus.mjs';
import {isBrandTerm,isPlatformTerm,platformName,discoverParts,brandMatch} from './keyword-parts.mjs';
import {key,invalidCore,validateSeeds} from './campaign.mjs';
import {comparisonReason,evaluateCandidate,pastDemand,relates,unrelatedDemand,unsuitable} from './discovery.mjs';
import {aiPayments} from './brands.mjs';
import {sourcing} from './sourcing-editorial.mjs';

// Direction is relative to the business using the service. A buyer receiving
// a refund is reversing a payment, not collecting sales revenue.
const clean=s=>key(s).replace(/[\u200b-\u200d\ufeff]/g,'');
const incoming=/回款|收款|收汇|收单|收钱|收取货款|入账|到账|入金|提现|结算款|平台打款|货款回收|请款|商户结算|checkout|receiv(?:e|ing)|paymentrequest/;
const outgoing=/刷卡|绑卡|扣款|付费|支付|付款|订阅|采购|直采|续费|充值|汇出|付给|支出|打款|缴费|还款|随心付|p卡|paybycard|subscription/;
const exchange=/换汇|结汇|汇损|汇兑|汇率|优汇|币种转换|货币兑换|外币兑换/;
export function flowOf(text){
 const s=clean(text)
  .replace(/(?:退款|退回|退费)(?:多久|何时|什么时候|如何)?(?:到账|入账)|收款方|收款人/g,'')
  .replace(/(?:给|向)(?:海外|境外|国外|国内|国际)?(?:客户|平台|供应商)(?:打款|支付|付款)/g,'付款')
  .replace(/收款请求(?:支付|付款)|请求付款|付款请求|(?:客户|顾客|消费者)(?:刷卡)?(?:支付|付款)|平台打款/g,'收款');
 if(/收付一体|收付款|收支管理|收付(?:业务|服务|方案|机会)?$/.test(s))return 'mixed';
 const pay=outgoing.test(s),receive=incoming.test(pay?s.replace(/到账|入账/g,''):s);
 if(receive&&pay)return 'mixed';
 if(exchange.test(s)&&!receive&&!/支付|付款|扣款|刷卡|订阅|绑卡/.test(s))return 'exchange';
 return receive?'inbound':pay||aiPayments.test(s)?'outbound':'unknown';
}

export function flowConflict(scope,term){
 const a=flowOf(scope),b=flowOf(term);
 if(a==='outbound')return b==='inbound'||b==='mixed';
 if(a==='inbound')return b==='outbound'||b==='mixed';
 return false;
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
 /api|模型接口|按量计费/,/取消|续订|续费|异常/,/财务|订阅成本|账单/
];
function taskExamples(topic,examples){
 const tasks=scopes.filter(re=>re.test(topic));
 if(!tasks.length)return examples;
 const matched=examples.filter(([name,scenario])=>tasks.some(re=>re.test(clean(name+scenario))));
 return matched.length?matched:examples.filter(([name])=>clean(topic).includes(clean(name)));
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
 const subject=topic.replace(/(?:企业|公司)(?=B2[BC])/i,'').replace(/(?:营销|推广|增长|获客|刷卡)?(?:计划|机会|项目|专题|方案|推广|增长)$/,'').trim();
 const terms=discoverParts(subject,brand,{topic,products});
 if(subject!==topic&&subject.length>=2)terms.unshift(subject);
 const task=subject.replace(/^(?:企业|公司|团队)?(?:海外|境外|跨境|全球|国际)?/,'');
 if(task!==subject&&task.length>2&&!/[与及和]/.test(task)&&/付款|换汇|雇佣|用工|收款|招聘|投放|广告|采购|订阅|软件|发薪|薪酬|管理/.test(task))terms.push(task);
 if(/广告.*(?:付款|支付|投放|刷卡|充值|费用?)|支付广告/.test(subject))terms.push('广告费支付','广告账户充值','海外广告费');
 if(/换汇|汇兑|外汇|结汇/.test(subject))terms.push('换汇成本','汇兑损失','企业换汇','跨境换汇');
 if(!terms.length)return [];
 return [{name:subject+'相关需求',scenario:'核对目标读者使用的不同表达',terms}];
}

const byPriority=(a,b)=>Number(b.label==='优先研究')-Number(a.label==='优先研究')||
 Number(!!a.lowDemand)-Number(!!b.lowDemand)||b.score-a.score;
const bytes=new TextEncoder();
const wrongFlow='与Campaign或本簇的资金方向不一致。';
const offTopic='与Campaign及本簇的搜索需求不符。';
const conflicts=(topic,name,scenario,t)=>[topic,name,scenario].some(s=>flowConflict(s,t));

export function recommendClusters({topic,brand,index=[],history=[],titles=[],ideas=[],published=[],readers=[],filtered=[]}){
 const scope=clean(topic),direction=flowOf(scope);
 const isAI=hasAI(topic),is1688=sourcing(scope);
 const broad=/^(派安盈|payoneer|payo)?(?:企业)?(跨境|全球|海外|国际|外贸)?(收款|回款|收汇|付款|供应商付款|支付|收付|收付款)(服务|方案|机会)?$/.test(scope);
 const payo=[brand?.name,brand?.localName].map(clean).some(s=>s==='派安盈'||s==='payoneer');
 const products=[...new Set(index.filter(verified).map(p=>p.title))].slice(0,36);
 const identity={...brand,products};
 const demand=pastDemand(history);
 const productKeys=new Set(products.map(p=>clean(p).replace(/解决方案$/,'')));
 const productMatches=(word,context)=>{
  const id=clean(word).replace(clean(brandMatch(word,identity)),'').replace(/(?:开通|申请|注册|费用)$/,'');
  return productKeys.has(id)&&clean(context).includes(id);
 };
 const candidates=new Map(),rejected=new Map();
 function reject(word,reason){
  const keyword=short(word,80);
  if(keyword&&reason&&!unsafe.test(keyword)&&rejected.size<60)
   rejected.set(clean(keyword),{keyword,reason});
 }
 function add({name,scenario,terms,readerIds,reason,service},preset=false,split=true){
  name=short(name,50);scenario=short(scenario,80);
  const id=clean(name);
  if(!name||!Array.isArray(terms)||unsafe.test(name+scenario))return;
  const scopeProblem=conflictReason(topic,name+scenario)||
   (id===scope||invalidCore(name,topic)||unrelatedDemand(topic,name)?offTopic:
   flowConflict(topic,name)||flowConflict(topic,scenario)||flowConflict(name,scenario)?wrongFlow:'');
  if(scopeProblem){for(const t of terms.slice(0,20))reject(t,scopeProblem);return}
  const matched=readers.filter(r=>Array.isArray(readerIds)&&readerIds.includes(r.id)).map(r=>r.id);
  const context={topic,name,scenario,products};
  const linkedCluster=preset||relates(topic,name+'、'+scenario,identity);
  const existing=candidates.get(id);
  if(existing&&(flowConflict(existing.scenario,scenario)||terms.some(t=>typeof t==='string'&&flowConflict(existing.scenario,t)))){
   for(const word of terms.slice(0,20))reject(word,wrongFlow);
   return;
  }
  const entries=new Map(existing?.entries);
  const structural=(t,original=false)=>{
   if(!validateSeeds([t])||bytes.encode(t).length>120||unsafe.test(t)||unsuitable(t)||
    invalidCore(t,topic)&&!isPlatformTerm(t))return '缺少独立的搜索需求或属于导航、行情。';
   if(clean(t)===scope||!original&&clean(t)===id)return 'Campaign和簇名不直接作为关键词。';
   if(conflicts(topic,name,scenario,t))return wrongFlow;
   return keywordReason(topic,t,true,identity)||(unrelatedDemand(topic,t)?offTopic:'');
  };
  const linkedToTask=word=>relates(topic,word,identity)||productMatches(word,topic)||
    linkedCluster&&(relates(name+'、'+scenario,word,identity)||productMatches(word,name+scenario));
  const record=(word,derived)=>{
   const linked=preset&&!derived||linkedToTask(word);
   const observation=demand(word);
   if(writingQuestion(word)&&!(observation?.volume>=5)){
    reject(word,'问句暂留作写作参考，优先研究简短表达。');return;
   }
   const k=queryIntentKey(word);
   const prior=entries.get(k);
   if(!prior||!derived&&prior.derived||derived===prior.derived&&observation&&!prior.observation)
    entries.set(k,{word,linked,derived,observation});
  };
  for(const raw of terms.slice(0,20)){
   const word=short(raw,80);
   const error=structural(word,true);
   if(error){reject(word,error);continue}
   const connected=preset||linkedToTask(word)||
    isBrandTerm(word,identity)&&(linkedCluster||brandMatch(topic,identity));
   if(!connected){reject(word,offTopic);continue}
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
 if(Array.isArray(ideas))for(const idea of ideas.slice(0,12)){
  if(idea&&typeof idea==='object')add({name:idea.name,scenario:idea.scenario,terms:idea.terms,readerIds:idea.readerIds});
 }
 for(const [id,row] of candidates){
  if([...row.entries.values()].every(e=>isBrandTerm(e.word,identity)))candidates.delete(id);
 }
 // The curated examples fill gaps only. Never turn them into a fixed
 // number of markets or displace the model's more specific proposals.
 const proposed=new Set(candidates.keys());
 if(payo){
  const platform=direction==='inbound'?platformName(topic):undefined;
  const rows=isAI?(direction==='outbound'&&!vendorOf(topic)?subscriptions:[]):is1688?procurement:templates(scope,direction,broad,platform);
  for(const [name,scenario,reason,role,...terms] of taskExamples(scope,rows)){
   if(proposed.size&&!proposed.has(clean(name)))continue;
   const service=isAI?(name.includes('随心付')?'随心付解决方案':'ai平台支付'):
    is1688?(name.includes('换汇')?'优汇解决方案':'1688跨境直采'):
    platform?'本地收款账户':undefined;
   add({name,scenario,reason,terms,service,readerIds:readers.filter(r=>role.test(r.title)).map(r=>r.id)},true);
  }
 }
 if(!candidates.size)for(const row of fallbackIdeas(topic,identity,products))add(row,false,false);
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
  // A neutral direction may yield both types of terms. Never submit a
  // misleading mixed cluster when the UI says they are one reader task.
  const task=flowOf(name)==='mixed'?'':keywords.find(k=>['inbound','outbound'].includes(flowOf(k.keyword)))?.keyword;
  const coherent=keywords.filter(k=>{
   if(task&&flowConflict(task,k.keyword)){reject(k.keyword,wrongFlow);return false}
   return true;
  });
  if(!coherent.length)continue;
  const first=coherent[0];
  const job=scenario||name;
  rows.push({name,scenario:job,keywords:coherent,readerIds,
   reason:reason||(scenario?'研究「'+scenario+'」相关的搜索需求。':'核对目标读者在此场景下的搜索需求。'),
   ...(product?{product:product.title,url:product.url,source:product.source}:{}),
   label:first.label,score:first.score});
 }
 const chosen=[],taken=new Set();
 // Assign each spelling to the most relevant cluster; prefer original
 // terms to incidental splits. Do not conflate variants when joining metrics.
 const owners=new Map();
 for(const row of rows.sort(byPriority))for(const k of row.keywords){
  const id=queryIntentKey(k.keyword),existing=owners.get(id);
  const derived=candidates.get(clean(row.name)).entries.get(id).derived;
  if(!existing||existing.derived&&!derived)owners.set(id,{row,derived});
 }
 for(const row of rows){
  row.keywords=row.keywords.filter(k=>owners.get(queryIntentKey(k.keyword)).row===row).slice(0,maxClusterTerms);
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
  const flow=flowOf(text);
  row.flow=row.terms.every(t=>isBrandTerm(t,identity))?'unknown':flow==='unknown'?direction:flow;
  const specific=row.terms.filter(t=>!comparisonReason(topic,t,identity));
  const hit=titles.find(t=>[row.name,...specific].some(w=>clean(t).includes(clean(w))));
  const section=!hit&&published.find(s=>s.pattern.test(text));
  row.coveredTitle=hit||(section?'官网专题：'+section.question:undefined);
  row.coveredURL=section?.url;
 }
 for(const [id,entry] of rejected)if(!taken.has(id))filtered.push(entry);
 return top;
}
