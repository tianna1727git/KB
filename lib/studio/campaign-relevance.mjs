import {flowOf} from './transaction-role.mjs';
import {key} from './campaign.mjs';
import {campaignJobs,isBrandTerm,isPlatformTerm,platformKeys,outsidePlatforms} from './keyword-parts.mjs';
import {sourcing} from './sourcing-editorial.mjs';

// Use the same normalized entities for selected terms, variants and old records.
// Keep the original keyword for display and metrics.
const compact=value=>key(value).replace(/[\p{P}\p{S}\p{Cf}]/gu,'');

// A named storefront and an open marketplace task can coexist. Keep
// channel evidence separate from the list of explicitly named markets.
export function campaignTasks(value){
 const text=key(value);
 const markets=platformKeys(value);
 markets.delete('shopify');
 markets.delete('1688');
 const site=/独立站|自建站|shopify|(?:^|[^a-z])dtc(?![a-z])/.test(text);
 const commerce=text.replace(/(?:支付|收款|付款|金融|软件|广告|ai|独立站|自建站)平台/g,' ');
 const marketplace=markets.size>0||/电商平台|多平台|(?:1688|阿里巴巴)(?:店铺)?(?:收款|回款)|平台(?:向|给)?(?:商户|卖家|商家|店铺)?(?:收款|回款|打款|放款|收入|到账|提现|结算|划款)|(?:商户|卖家|商家)收到平台/.test(commerce)||
  !site&&/(?:店铺|卖家|网店)(?:回款|结算|收入到账)/.test(text);
 const supplier=/供应商|供货商|供应链|货款|采购|直采|进货|批发/.test(text);
 return {marketplace,site,supplier,markets};
}
export function outsideCampaignPlatforms(topic,word){
 const named=platformKeys(topic);
 if(!outsidePlatforms(named,word))return false;
 const {site,marketplace,markets}=campaignTasks(topic);
 for(const name of platformKeys(word)){
  if(named.has(name))continue;
  if(name==='shopify'?site:name!=='1688'&&marketplace&&!markets.size)continue;
  return true;
 }
 return false;
}
const platform=/(?:^|[^a-z])(?:ai(?![a-z])|aiapi|payoneerai|payoai)|人工智能|大模型/;
const vendor=/openai|chatgpt|gpt[345]|claudecode|claude|gemini|midjourney|cursor|githubcopilot|windsurf|lovart|heygen|elevenlabs|openrouter|lambdacloud|deepgram|klingai|novitaai|perplexity|deepseek|anthropic|runwayml|可灵|通义千问/;
const allVendors=new RegExp(vendor.source,'g');
const vendorKey=name=>name?.replace(/^gpt[345]$/,'chatgpt');
export const vendorOf=value=>vendorKey(compact(value).match(vendor)?.[0]);
export const vendorsOf=value=>new Set((compact(value).match(allVendors)||[]).map(vendorKey));
export function outsideVendors(allowed,word){
 if(!allowed.size)return false;
 for(const name of vendorsOf(word))if(!allowed.has(name))return true;
 return false;
}
// Resolve an explicit use case before inferring one from a product name.
// For example, a model API and an end-user subscription are different jobs.
const toolTasks=[
 [/编程|代码助手|代码补全|编写代码/,/^(cursor|githubcopilot|windsurf|claudecode)$/],
 [/对话式|对话工具|聊天机器人|对话助手/,/^(chatgpt|claude|gemini|perplexity|deepseek|通义千问)$/],
 [/绘图|绘画|图像设计|设计工具|设计软件|ai设计/,/^(midjourney|lovart)$/],
 [/视频工具|视频生成|配音|语音工具|ai视频/,/^(heygen|elevenlabs|klingai|可灵|runwayml)$/],
 [/api|模型接口|按量计费/,/^(openrouter|lambdacloud|deepgram|novitaai)$/]
];
function toolTasksOf(value){
 return key(value).split(/[与及和、,，;；]/).filter(Boolean).flatMap(text=>{
  const tasks=toolTasks.filter(([re])=>re.test(text));
  if(tasks.length)return tasks;
  const tools=[...vendorsOf(text)];
  return toolTasks.filter(([,re])=>tools.some(tool=>re.test(tool)));
 });
}
export function outsideToolTasks(topic,word){
 const tasks=toolTasksOf(topic);
 return !!tasks.length&&toolTasksOf(word).some(task=>!tasks.includes(task));
}
const isToolEntity=text=>!!vendorOf(text)&&[text,text.replace(/(?:plus|pro|team)$/,'')].includes(vendorOf(text));
const unrelated=/课程|培训班|培训费|代写|写论文|加盟商|广告投放|广告费|刷卡机(?!会)|收银机|线下收单|(?:^|[^a-z])pos(?![a-z])/;
const expense=/订阅|续订|(?<!手)续费|扣款|扣费|账单|付费|付款|支付|付钱|刷卡|绑卡|绑定.*卡|信用卡|借记卡|虚拟卡|充值|计费|费用|价格|报价|定价|套餐|会员|采购|对账|报销|用量|开通|升级|支出|退款|退订|购买|怎么付|如何付|银行卡|billing|subscription|payment/;
const payo=/派安盈|payoneer|^payo(?=随心付|卡)/;
const providers=/连连(?:支付|国际|全球)?|富友|趣拿|拉卡拉|汇付天下|随行付|万里汇|worldfirst|lianlian/;
const otherCard=/连连|富友|趣拿|拉卡拉|银联商务|汇付天下|随行付|(?:^|[^a-z])pos(?![a-z])|刷卡机(?!会)|收银机|商户入网|代理加盟|合伙人/;
const broad=/^(?:随心付|取消订阅|自动续费|海外软件|软件订阅|ai应用开发|ai设计工具|跨境电商ai工具|deepgramapi)$/;
export const hasAI=value=>platform.test(compact(value))||!!vendorOf(value)||
 /(?:^|[^a-z])ai(?![a-z])/i.test(String(value).normalize('NFKC'));
export const aiSpend=value=>hasAI(value)&&expense.test(compact(value))&&!unrelated.test(compact(value));
export const aiCampaign=topic=>hasAI(topic)&&!['inbound','mixed'].includes(flowOf(topic))&&/付款|支付|刷卡|绑卡|订阅|付费|随心付|充值|扣费|扣款|续费|采购|用卡/.test(compact(topic));
// Keep an entity's actual demand available for comparison without attributing
// all of its searches to a single campaign, product or customer journey.
export function researchReason(topic,word,brand){
 const text=compact(word);
 if(isBrandTerm(word,brand))return '品牌总搜索量仅供参考，不计入本次Campaign的预计流量。';
 if(isPlatformTerm(word)||isToolEntity(text))return '平台总搜索量仅供参考，请结合具体业务场景规划。';
 if(text==='随心付')return '存在同名产品，需结合品牌和付款场景确认搜索意图。';
 if(/^(1688采购|跨境采购平台|批发采购)$/.test(text)||broad.test(text)||/^[a-z][a-z0-9-]{1,24}api$/.test(text)||
    /^(?:跨境支付|跨境收款|跨境付款|跨境电商|国际支付|外贸收款|跨境电商平台|跨境结算|跨境汇款|海外支付)$/.test(text))
  return '搜索范围较宽，需结合具体业务场景规划。';
 return '';
}
export const reviewOnly=(topic,word,brand)=>!!researchReason(topic,word,brand);

// Distinguish evidence about a term from free-form copy, e.g. a product
// title or a sentence in a Brief need not repeat every campaign anchor.
export function conflictReason(topic,word){
 const text=compact(word);
 if(text.includes('随心付')&&otherCard.test(text)&&!otherCard.test(compact(topic)))
  return '其他品牌或线下收单，不能归为派安盈随心付。';
 return '';
}

const purchase=/采购|付款|支付|直采|批量付|换汇|汇兑|汇损|结算|对账|货款|退款|备货|先采后付|怎么付|如何付|收银台|离岸人民币|cnh/;
const aiScope='缺少AI付款场景，需明确工具订阅、充值或用卡需求。';
// A vertical's tighter vocabulary must not veto a parallel business task.
// Require an independent object (not the common payment verb) and apply
// that task's own constraints. The campaign-wide checks still run first.
function parallelTask(topic,word,brand){
 const terms=campaignJobs(topic,brand);
 if(!terms.length)return;
 const text=key(word);
 return terms.find(term=>{
  if(hasAI(term)!==hasAI(word)||sourcing(term)!==sourcing(word))return false;
  if([...platformKeys(term)].some(k=>platformKeys(word).has(k)))return true;
  const anchor=key(term).replace(/^(?:企业|公司|海外|跨境|境外|全球|国际|向|给)+/,'')
   .replace(/(?:回款|收款|打款|付款|支付|采购|充值|订阅|直采)$/,'');
  return anchor.length>=2&&!/^(平台|服务|管理|账户|客户|产品|软件|工具)$/.test(anchor)&&text.includes(anchor);
 });
}
export function keywordReason(topic,word,exact=false,brand){
 const text=compact(word);
 const conflict=conflictReason(topic,word);
 if(conflict)return conflict;
 if(exact&&isBrandTerm(word,brand))return '';
 if(outsideCampaignPlatforms(topic,word))return '与Campaign指定的业务平台不符。';
 if(outsideToolTasks(topic,word))return '与Campaign指定的工具用途不符。';
 const provider=text.match(providers)?.[0];
 if(provider&&!compact(topic).includes(provider)&&!isBrandTerm(provider,brand))return '其他服务商的需求，与当前Campaign不符。';
 if(/客服电话|客服热线|电话人工|公司信息|代理商|网点|加盟|人工客服/.test(text)||/招聘/.test(text)&&!/招聘|雇佣|用工|人力资源|员工|人才/.test(compact(topic)))return '客服或商户信息，与研究场景不符。';
 if(text.includes('随心付')&&!payo.test(text)&&!(exact&&text==='随心付')&&!aiSpend(word))
  return '仅命中同名“随心付”，无法确认品牌或付款场景。';
 if((aiCampaign(topic)&&!hasAI(word)||sourcing(topic)&&!sourcing(word))&&/[、，,;；与和及]/.test(topic)){
  const match=parallelTask(topic,word,brand);
  if(match&&match!==topic)return keywordReason(match,word,exact,brand);
 }
 if(aiCampaign(topic)){
  const targets=vendorsOf(topic);
  if(outsideVendors(targets,text))return '与Campaign指定的AI平台不符。';
  if(exact&&(broad.test(text)||isToolEntity(text)))return '';
  // "AI" may instead refer to a domain suffix, an in-game aiming aid,
  // or a public feed. Buying these is not a tool subscription.
  if(['域名','自瞄','外挂','订阅号'].some(term=>text.includes(term)&&!compact(topic).includes(term)))return aiScope;
  if(unrelated.test(text))return aiScope;
  if(/订阅量|订阅人数|订阅用户数|市场份额|用户规模|订阅收入/.test(text))
   return '平台市场数据，不属于用户订阅或付款需求。';
  if(/(?:我们|系统)无法验证(?:您|你)的订阅状态/.test(text)&&!vendorOf(text))
   return '未指明平台的系统提示，无法确认付款场景。';
  if(/支付政策|支付行业|支付概念股|支付股票|支付新闻/.test(text)&&!/订阅|充值|绑卡|续费|扣款/.test(text))
   return '行业资讯，未体现具体工具的付款需求。';
  if(/^(?:派安盈|payoneer|payo)随心付(?:卡|解决方案)?$/.test(text))return '';
  if(aiSpend(word)||/^(?:ai|openai)api$/.test(text))return '';
  // New tool names may be proposed by the model or editor before the
  // vendor list catches up. Keep them for exact measurement, never use
  // their name alone to bring back unrelated provider suggestions.
  if(exact&&!targets.size&&!platformKeys(word).size&&/^[a-z][a-z0-9.+#-]{1,40}(?:订阅|续订|续费|充值|付费)?$/.test(text))return '';
  if(exact&&(/^(?:(?:海外|境外|企业|云端)?软件(?:采购|付费|付款|扣款|支付|续费|费用|订阅|服务)?|订阅管理|saas(?:软件|订阅|采购)?|大模型|人工智能|机器学习|ai(?:[\p{Script=Han}]{1,6})?(?:工具|软件|平台|接口|服务)|[a-z0-9]+api)$/u.test(text)||
    /(?:海外|境外)软件/.test(text)&&expense.test(text)))return '';
  return aiScope;
 }
 if(sourcing(topic)){
  if(exact&&/^(1688|阿里巴巴|1688采购|跨境采购平台|批发采购|海外采购|境外采购)$/.test(text))return '';
  if(sourcing(text)&&purchase.test(text))return '';
  if(/跨境直采|跨境采购|采购换汇|采购付款|采购结算/.test(text)&&!hasAI(text))return '';
  if(exact&&/^(?:离岸人民币|汇兑损失|优汇解决方案|派安盈|cnh)$/.test(text))return '';
  return '未体现1688采购、付款或结算需求。';
 }
 return '';
}

// For other campaigns, a shared word such as “payment” is insufficient:
// look for an entity, a business object, or a specific phrase from the cluster.
const families=[/亚马逊|amazon/,/独立站|shopify/,/1688|阿里巴巴/,/供应商|供应链|货款/,/电商|店铺|商店/,/外贸|海外客户|境外客户/,/换汇|汇兑|汇损|结汇|优汇|外汇/,/收款请求|请款|请求付款/,/批量|多笔|批次/,/本地收款|收款账户/,/跨境|海外|境外|国际|全球/,/随心付|商业卡|企业卡/];
const businessAction=/收款|入账|回款|提现|请款|交易|到账|打款|收汇|汇款|付款|货款|收单|手续费|汇损|资金|支付|结算|换汇|兑换|结汇|对账|退款|账单|采购|用卡|绑卡|扣款|pay(?:ment|out)|receiv/;
export function clusterRelevance(topic,cluster){
 const anchors=cluster.terms.map(compact);
 const specificTerms=cluster.terms.filter(t=>!reviewOnly(topic,t,cluster.researchBrand)).map(compact);
 const context=compact([cluster.name,cluster.scenario,...cluster.terms].join(' '));
 const platforms=platformKeys([cluster.name,...cluster.terms].join('、'));
 const matches=families.filter(re=>re.test(context));
 const specific=matches.filter(re=>!re.test('跨境'));
 const ai=aiCampaign(topic),procurement=sourcing(topic);
 const label=cluster.name+'、'+(cluster.scenario||'');
 const named=vendorsOf(label),vendors=vendorsOf(cluster.terms.join('、'));
 const tasks=ai?toolTasksOf(label):[];
 return word=>{
  const text=compact(word);
  if(anchors.includes(text))return true;
  if(ai){
   // A named market (e.g. coding assistants) should not absorb another
   // tool's unrelated subscriptions. Generic buyer tasks span vendors.
   if(named.size)return !outsideVendors(named,text);
   if(tasks.length&&toolTasksOf(text).some(task=>tasks.includes(task)))return true;
   return !outsideVendors(vendors,text)||/取消|续费|异常|财务|账单/.test(cluster.name);
  }
  if(procurement)return true;
  if(outsidePlatforms(platforms,word))return false;
  if(hasAI(text)&&!hasAI(context+compact(topic)))return false;
  if(sourcing(text)&&!sourcing(context+compact(topic)))return false;
  if(specificTerms.some(t=>t.length>=3&&text.includes(t)))return true;
  if(businessAction.test(context)&&!businessAction.test(text))return false;
  if(platforms.size&&platformKeys(word).size&&businessAction.test(text))return true;
  return (specific.length?specific:matches).some(re=>re.test(text))||
   !matches.length&&specificTerms.some(t=>t.length>=2&&text.includes(t));
 };
}
