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

const ai=/(?:^|[^a-z])(?:ai|openai|chatgpt|claude|gemini|midjourney)|人工智能|大模型/;
const finance=/财务|会计|资金|出纳/;
const studio=/开发|技术|服务出口|工作室|自由职业/;
const operator=/运营|经营|电商|工作室|外贸/;
// Each template describes a reader task, never a platform acceptance claim.
// It is usable only with a matching service in this brand's own index.
const subscriptions=[
 ['AI工具订阅支付','首次开通或续订工具','比较付款方式，确认开通和自动续费条件。',operator,'AI工具怎么付款','海外AI订阅自动续费'],
 ['AI平台绑卡与扣款','绑卡或续费失败','区分绑卡被拒和续费扣款失败，定位排查步骤。',operator,'AI平台绑卡失败','AI订阅扣款失败'],
 ['AI订阅成本','核算外币订阅费用','核对套餐价格、计费币种和实际扣款的差异。',finance,'AI订阅手续费','AI工具订阅换汇成本'],
 ['AI接口按量付费','为开发项目购买用量','区分预充值和按量扣款，核对项目支出。',studio,'OpenAI API充值','AI接口按量计费','AI接口用量账单'],
 ['AI订阅财务管理','团队多账号对账','把席位变更、订阅账单和付款记录对应起来。',finance,'AI订阅账单核对','AI工具订阅报销'],
 ['派安盈随心付与AI订阅','评估企业卡付款条件','核对持卡主体、交易限制和平台接受条件。',studio,'派安盈随心付怎么订阅AI工具']
];
const procurement=[
 ['1688直采开通条件','首次使用跨境直采','按企业主体和账户类型核对申请条件。',operator,'1688直采开通资格','派安盈1688直采怎么开通'],
 ['1688采购付款方式','选择订单付款路径','区分平台订单付款和向供应商直接打款。',operator,'1688采购怎么付款','1688跨境支付方式'],
 ['1688批量付款','集中支付多笔订单','核对多笔订单的待付金额和审批流程。',finance,'1688批量付款流程'],
 ['1688采购换汇成本','采购前兑换币种','比较不同换汇安排下的采购成本。',finance,'1688采购换汇','1688采购汇兑损失'],
 ['1688采购对账与退款','付款后核对流水','按订单对应实付金额、部分退款和退款记录。',finance,'1688采购对账','1688采购部分退款','1688采购退款到账']
];
const receipts=[
 ['本地收款账户选择','比较不同市场的收款方式','核对收款币种、入账限制和账户申请条件。',operator,'本地收款账户怎么申请','本地收款账户支持币种','本地收款账户入账限制'],
 ['电商平台回款','接收平台结算款','区分店铺绑定和回款到账两个环节。',operator,'电商收款账户绑定','店铺收款到账时间'],
 ['向海外客户请款','按订单发起收款请求','确认客户付款方式和待提交的交易资料。',studio,'收款请求怎么发','收款请求付款方式']
];
const disbursements=[
 ['供应商付款','按订单支付境外货款','核对收款方信息、付款币种和预计费用。',operator,'境外供应商付款流程'],
 ['全球付款对账','按批次核对付款明细','区分付款金额、银行扣费和订单结清记录。',finance,'全球付款手续费','全球付款交易记录']
];
const verified=p=>!!(p.source||p.priority===0&&p.url);
const short=(s,max)=>typeof s==='string'&&s.trim().length<=max?s.trim():'';
const unsafe=/保证|百分百|一定能|必过|零手续费|100%|https?:|[\n\r]/i;
// Collapse obvious paraphrases but preserve vendor, audience, timing, fee and
// failure qualifiers. This key is for seed selection, never for merging metrics.
export const maxClusterTerms=4;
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
 const isAI=ai.test(scope),is1688=sourcing(scope);
 const broad=/^(派安盈|payoneer|payo)?(?:企业)?(跨境|全球|海外|国际|外贸)?(收款|回款|收汇|付款|供应商付款|支付|收付|收付款)(服务|方案|机会)?$/.test(scope);
 const payo=[brand?.name,brand?.localName].map(clean).some(s=>s==='派安盈'||s==='payoneer');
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
  if(!name||id===scope||invalidCore(name,topic)||!Array.isArray(terms)||unsafe.test(name+scenario)||
     flowConflict(topic,name)||flowConflict(topic,scenario)||flowConflict(name,scenario))return;
  const usable=terms.slice(0,8).filter(t=>validateSeeds([t])&&bytes.encode(t).length<=120&&!unsafe.test(t)&&!invalidCore(t,topic)&&
    clean(t)!==scope&&clean(t)!==id&&!flowConflict(topic,t)&&!flowConflict(name,t)&&!flowConflict(scenario,t)).map(t=>t.trim());
  if(!usable.length)return;
  if(isAI&&!ai.test(id)&&!usable.some(t=>ai.test(clean(t)))||is1688&&!sourcing(id)&&!usable.some(sourcing))return;
  // Neither a product label nor a URL supplied by the model is evidence.
  const aligned=(direction==='inbound'||direction==='outbound')&&direction===flowOf(id)&&
   (scope.match(/客户|供应商|外贸|电商|店铺|亚马逊/g)||[]).some(word=>id.includes(word));
  const product=official.find(p=>service?clean(p.title)===service:
   (p.match(id)||usable.some(t=>p.match(clean(t))))&&
   (broad||aligned||p.match(scope)||scope.includes(clean(p.title))||(isAI&&aiPayments.test(id)&&clean(p.title)==='ai平台支付')));
  if(!product||flowConflict(topic,product.title)||flowConflict(name,product.title))return;
  const termsForProduct=usable.filter(t=>service||product.match(clean(t))||
   (isAI&&ai.test(clean(t))&&flowOf(t)==='outbound')||(is1688&&sourcing(t)));
  const words=distinct(termsForProduct),qualified=verified(product);
  if(!words.length)return;
  const text=clean([name,scenario,...words].join('，')),flow=flowOf(text);
  if(flow==='mixed'&&flowOf(name)!=='mixed')return;
  const existing=candidates.get(id);
  const matched=readers.filter(r=>Array.isArray(readerIds)&&readerIds.includes(r.id)).map(r=>r.id);
  if(existing){
   existing.readerIds=[...new Set([...existing.readerIds,...matched])];
   return;
  }
  const hit=titles.find(t=>[name,...words].some(w=>clean(t).includes(clean(w))));
  const section=!hit&&published.find(s=>s.pattern.test(text));
  const why=reason||('核对'+product.title+'在「'+(scenario||name)+'」中的适用条件。');
  candidates.set(id,{name,scenario:scenario||name,flow:flow==='unknown'?direction:flow,terms:words,readerIds:matched,
   reason:qualified?why:'仅在补充站点找到关联，需核实目标市场适用性。',
   product:product.title,url:product.url,source:product.source,label:qualified?'优先推荐':'待验证',
   coveredTitle:hit||(section?'官网专题：'+section.question:undefined),coveredURL:section?.url});
 }
 if(payo){
  const rows=isAI?(direction==='outbound'?subscriptions:[]):is1688?procurement:
    !broad?[]:direction==='inbound'?receipts:direction==='outbound'?disbursements:direction==='mixed'?[...receipts,...disbursements]:[];
  for(const [name,scenario,reason,role,...terms] of rows){
   const service=isAI?(name.includes('随心付')?'随心付解决方案':'ai平台支付'):
    is1688?(name.includes('换汇')?'优汇解决方案':'1688跨境直采'):undefined;
   add({name,scenario,reason,terms,service,readerIds:readers.filter(r=>role.test(r.title)).map(r=>r.id)});
  }
 }
 if(Array.isArray(ideas))for(const idea of ideas.slice(0,12)){
  if(idea&&typeof idea==='object')add({name:idea.name,scenario:idea.scenario,terms:idea.terms,readerIds:idea.readerIds});
 }
 // History is a relative signal only. Do not add traffic across variants.
 const peak=r=>Math.max(...r.terms.map(t=>traffic.get(clean(t))||0));
 const rows=[...candidates.values()];
 const max=Math.max(1,...rows.filter(r=>r.label==='优先推荐').map(peak));
 for(const r of rows)r.score=r.label==='优先推荐'?35+20+(r.readerIds.length?10:0)+
   Math.round(30*Math.log1p(peak(r))/Math.log1p(max)):0;
 const seen=new Set();
 return rows.sort((a,b)=>b.score-a.score).filter(r=>{
  const signature=JSON.stringify(r.terms.map(queryIntentKey).sort());
  if(seen.has(signature))return false;
  seen.add(signature);return true;
 }).slice(0,8);
}
