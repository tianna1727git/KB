import {keywordReason,conflictReason,reviewOnly,hasAI} from './campaign-relevance.mjs';
import {suggestedHead} from './keyword-focus.mjs';
import {isBrandTerm,isPlatformTerm,platformName,researchParts} from './keyword-parts.mjs';
import {key,invalidCore,validateSeeds} from './campaign.mjs';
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
  .replace(/(?:给|向)(?:客户|平台|供应商)(?:打款|支付|付款)/g,'付款')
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
// It is usable only with a matching service in this brand's own index.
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
  if(/电商|店铺/.test(scope))return receipts.slice(0,2);
  if(/本地收款|收款账户/.test(scope))return receipts.slice(0,1);
  if(/收款请求|付款请求|海外客户/.test(scope))return receipts.slice(2);
 }
 if(direction==='outbound'&&/供应商|全球付款|支付货款/.test(scope))return disbursements;
 return [];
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
function distinct(words){
 const seen=new Set(),results=[];
 for(const word of words){
  const id=queryIntentKey(word);
  if(!id||seen.has(id))continue;
  seen.add(id);results.push(word);
  if(results.length===maxClusterTerms)break;
 }
 return results;
}
const bytes=new TextEncoder();

export function recommendClusters({topic,brand,index=[],history=[],titles=[],ideas=[],published=[],readers=[]}){
 const scope=clean(topic),direction=flowOf(scope);
 const isAI=hasAI(topic),is1688=sourcing(scope);
 const broad=/^(派安盈|payoneer|payo)?(?:企业)?(跨境|全球|海外|国际|外贸)?(收款|回款|收汇|付款|供应商付款|支付|收付|收付款)(服务|方案|机会)?$/.test(scope);
 const payo=[brand?.name,brand?.localName].map(clean).some(s=>s==='派安盈'||s==='payoneer');
 const researchOnly=t=>reviewOnly(topic,t,brand);
 const candidates=new Map(),traffic=new Map();
 for(const report of history)for(const row of report?.demand?.keywords||[]){
  const id=clean(row.keyword);
  const pc=Number(row.metrics?.baidutrafficwords?.pcSearchVolume??row.metrics?.longkeyword?.pcSearchVolume);
  if(!traffic.has(id)&&Number.isFinite(pc)&&pc>=0)traffic.set(id,pc);
 }
 const official=[...index].sort((a,b)=>Number(verified(b))-Number(verified(a)));
 function add({name,scenario,terms,readerIds,reason,service}){
  name=short(name,50);scenario=short(scenario,80);
  const id=clean(name);
  if(!name||id===scope||invalidCore(name,topic)||!Array.isArray(terms)||unsafe.test(name+scenario)||conflictReason(topic,name+scenario)||
     flowConflict(topic,name)||flowConflict(topic,scenario)||flowConflict(name,scenario))return;
  const valid=t=>validateSeeds([t])&&bytes.encode(t).length<=120&&!unsafe.test(t)&&
    (!invalidCore(t,topic)||isPlatformTerm(t))&&!keywordReason(topic,t,true,brand)&&
    !(isAI&&isPlatformTerm(t))&&
    clean(t)!==scope&&clean(t)!==id&&!flowConflict(topic,t)&&!flowConflict(name,t)&&!flowConflict(scenario,t);
  const usable=terms.slice(0,20).filter(valid).map(t=>t.trim());
  if(!usable.length)return;
  if((!service&&isAI&&!hasAI(id)&&!usable.some(t=>hasAI(t)))||(is1688&&!sourcing(id)&&!usable.some(sourcing)))return;
  // Neither a product label nor a URL supplied by the model is evidence.
  const aligned=(direction==='inbound'||direction==='outbound')&&direction===flowOf(id)&&
   (scope.match(/客户|供应商|外贸|电商|店铺|亚马逊/g)||[]).some(word=>id.includes(word));
  const bridge=isAI&&direction==='outbound'&&hasAI(id)&&flowOf(id)==='outbound';
  const product=official.find(p=>service?clean(p.title)===service:
   (bridge&&clean(p.title)==='ai平台支付'||p.match(id)||usable.some(t=>!researchOnly(t)&&p.match(clean(t))))&&
   (broad||aligned||p.match(scope)||scope.includes(clean(p.title))||(isAI&&aiPayments.test(id)&&clean(p.title)==='ai平台支付')));
  if(!product||flowConflict(topic,product.title)||flowConflict(name,product.title))return;
  // Establish a task and a trusted product before splitting. Brand/platform
  // names may be measured separately, but never prove a cluster's relevance.
  const matches=t=>product.match(clean(t))||(isAI&&hasAI(t)&&(bridge||flowOf(t)==='outbound'))||(is1688&&sourcing(t));
  const origins=usable.filter(t=>service||(!researchOnly(t)&&matches(t)));
  const heads=origins.map(t=>service?t:suggestedHead(topic,t)).filter(valid);
  const parts=heads.flatMap(t=>researchParts(t,brand));
  if(parts.some(t=>isBrandTerm(t,brand)))parts.push(brand?.localName,brand?.name);
  const additions=parts.filter(t=>valid(t)&&(matches(t)||researchOnly(t)&&
    (!isPlatformTerm(t)||origins.some(word=>clean(word).includes(clean(t))))));
  const words=distinct([...additions.filter(t=>!researchOnly(t)),...heads,...additions.filter(researchOnly)]);
  const qualified=verified(product);
  if(!words.some(t=>!researchOnly(t)))return;
  const text=clean([name,scenario,...words].join('，')),flow=flowOf(text);
  if(flow==='mixed'&&flowOf(name)!=='mixed')return;
  const existing=candidates.get(id);
  const matched=readers.filter(r=>Array.isArray(readerIds)&&readerIds.includes(r.id)).map(r=>r.id);
  if(existing){
   if(existing.product===product.title&&!flowConflict(existing.name,text)&&!flowConflict(existing.scenario,text)&&!existing.terms.some(t=>flowConflict(t,text)))
    existing.terms=distinct([...existing.terms,...words]);
   existing.readerIds=[...new Set([...existing.readerIds,...matched])];
   return;
  }
  const hit=titles.find(t=>[name,...words.filter(t=>!researchOnly(t))].some(w=>clean(t).includes(clean(w))));
  const section=!hit&&published.find(s=>s.pattern.test(text));
  const why=reason||('核对'+product.title+'在「'+(scenario||name)+'」中的适用条件。');
  candidates.set(id,{name,scenario:scenario||name,flow:flow==='unknown'?direction:flow,terms:words,readerIds:matched,
   reason:qualified?why:'仅在补充站点找到关联，需核实目标市场适用性。',
   product:product.title,url:product.url,source:product.source,label:qualified?'优先推荐':'待验证',
   coveredTitle:hit||(section?'官网专题：'+section.question:undefined),coveredURL:section?.url});
 }
 if(payo){
  const platform=direction==='inbound'?platformName(topic):undefined;
  const rows=isAI?(direction==='outbound'?subscriptions:[]):is1688?procurement:templates(scope,direction,broad,platform);
  for(const [name,scenario,reason,role,...terms] of rows){
   const service=isAI?(name.includes('随心付')?'随心付解决方案':'ai平台支付'):
    is1688?(name.includes('换汇')?'优汇解决方案':'1688跨境直采'):
    platform?'本地收款账户':undefined;
   add({name,scenario,reason,terms,service,readerIds:readers.filter(r=>role.test(r.title)).map(r=>r.id)});
  }
 }
 if(Array.isArray(ideas))for(const idea of ideas.slice(0,12)){
  if(idea&&typeof idea==='object')add({name:idea.name,scenario:idea.scenario,terms:idea.terms,readerIds:idea.readerIds});
 }
 // History is a relative signal only. Do not add traffic across variants.
 const volumes=new Map();
 for(const report of history){
  const overrides=report?.opportunities?.entries||[];
  const manual=new Set(overrides.filter(r=>r.volume!=null).map(r=>clean(r.keyword)));
  const automatic=(report?.demand?.keywords||[]).flatMap(row=>{
   const snapshot=row.metrics?.baiduMarketing;
   return snapshot&&!manual.has(clean(row.keyword))?[{...snapshot,period:snapshot.queriedAt?.slice(0,7)}]:[];
  });
  for(const entry of [...overrides,...automatic]){
   const id=clean(entry.keyword);
   if((typeof entry.volume==='number'||entry.volume==='<5')&&(!volumes.has(id)||entry.period>volumes.get(id).period))
    volumes.set(id,{period:entry.period,value:entry.volume==='<5'?0:entry.volume});
  }
 }
 const demand=t=>volumes.get(clean(t))?.value;
 const peak=r=>Math.max(...r.terms.map(t=>priority(t)));
 const rows=[...candidates.values()];
 const priority=t=>researchOnly(t)?-2:demand(t)==null?Math.min(1,Math.log1p(traffic.get(clean(t))||0)/10):demand(t)<5?-1:1+Math.log1p(demand(t));
 for(const r of rows)r.terms.sort((a,b)=>priority(b)-priority(a));
 const max=Math.max(1,...rows.filter(r=>r.label==='优先推荐').map(peak));
 for(const r of rows)r.score=r.label==='优先推荐'?35+20+(r.readerIds.length?10:0)+
   Math.round(30*Math.log1p(Math.max(0,peak(r)))/Math.log1p(max)):0;
 const seen=new Set();
 const top=rows.sort((a,b)=>b.score-a.score).filter(r=>{
  const signature=JSON.stringify(r.terms.map(queryIntentKey).sort());
  if(seen.has(signature))return false;
  seen.add(signature);return true;
  }).slice(0,12);
 // Keep at least one representative per market even on oversized responses.
 const keep=new Set();
 for(let i=0;i<maxClusterTerms;i++)for(const r of top){
  if(r.terms[i]&&keep.size<candidateLimit)keep.add(clean(r.terms[i]));
 }
 const signatures=new Set();
 return top.filter(r=>{
  r.terms=r.terms.filter(t=>keep.has(clean(t)));
  const signature=JSON.stringify(r.terms.map(queryIntentKey).sort());
  if(signatures.has(signature))return false;
  signatures.add(signature);
  return true;
 });
}
