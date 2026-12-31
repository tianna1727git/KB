import {roleIssue,flowOf,twoWayPayments} from './transaction-role.mjs';
import {key} from './campaign.mjs';
import {hasAI,keywordReason,researchReason,aiCampaign,vendorsOf,outsideVendors,outsideToolTasks,campaignTasks} from './campaign-relevance.mjs';
import {isBrandTerm,platformKeys,brandMatch,outsidePlatforms,isIncompleteTask} from './keyword-parts.mjs';
import {researchCategory} from './research-category.mjs';
import {writingQuestion} from './keyword-focus.mjs';
export {campaignTasks};

// A relationship is a hypothesis about demand, not product evidence.
// Exclude generic campaign language from phrase overlap. Use script-aware
// fragments so new industries need not be whitelisted to work.
const common=/企业|公司|用户|机会|方案|增长|推广|全球|跨境|海外|境外|国际|服务|管理|平台|市场|客户|营销|业务|需求|方式|工具|指南|跨国|计划|场景|项目|品牌|相关|解决|付款|支付|打款|刷卡/g;
function fragments(text,brand){
 const subject=key(text).replace(key(brandMatch(text,brand)),'').replace(common,' ');
 const result=new Set();
 for(const token of subject.match(/[a-z0-9]{2,}|[\p{Script=Han}]{2,}/gu)||[]){
  if(/^[a-z0-9]/.test(token))result.add(token);
  else for(let i=0;i<token.length-1;i++)result.add(token.slice(i,i+2));
 }
 return result;
}
const families=[
 /收款|回款|收汇|入账|请款|收单|客户付款|收钱|收取货款|店铺提现|(?:收入|结算款|货款)到账|receiving|checkout/,
 /供应商|供应链|货款|采购|直采|进货|批发|备货|供货商|(?:1688|阿里巴巴(?!国际站))(?:批量|订单)?(?:付款|支付|打款)/,
 /换汇|汇率|外汇|结汇|币种|汇损|汇兑|cnh|currencyexchange/,
 /电商|店铺|独立站|网店|电商平台|卖家|开店/,
 /外贸|出口|海外客户|进出口|国际贸易|贸易商/,
 /软件|saas|订阅|(?<!手)续费|续订|退订|api|用量计费/,
 /刷卡|银行卡|商业卡|企业卡|绑卡|随心付|虚拟卡|信用卡|借记卡/,
 /全球付款|批量付款|批量支付|批量打款|海外付款|境外付款|对外付款|跨境付款|汇款|付款方式|供应商付款|支付货款/,
 /用工|雇佣|招聘|雇员|员工|劳动力|薪酬|发薪|工资|人力资源|人事|人才|payroll|eor|hris|劳动合同|入职|离职|社保|劳动关系/,
 /税务|缴税|退税|报税|增值税|vat/,
 /广告|推广费|媒体投放|广告账户|营销投放|海外营销|数字营销|社媒营销|投流|广告费|googleads|metaads|facebookads|tiktokads|adspend/,
 /物流|运输|运费|货代|海外仓|海运|空运|仓储/
];

const overlap=(a,b)=>[...a].some(part=>b.has(part));
// Different storefronts can share the same words (收款/到账). A mix of
// channels in a campaign must not make each individual task a mix as well.
const channelConflict=(scope,demand)=>
 scope.site&&!scope.marketplace&&demand.marketplace||
 scope.marketplace&&!scope.site&&demand.site;
const sameChannel=(scope,demand)=>scope.marketplace&&demand.marketplace||scope.site&&demand.site;
const settlement=/收款|收单|回款|打款|放款|入账|到账|结算|提现|划款|payout/;

// A shared industry or payment direction is a scope check, not a reason
// to select one reader task over another. Names outrank neighbouring terms.
const jobs=[
 /退款|退费|退货/,/对账|账单|核算|报销/,/换汇|结汇|汇兑|汇损|汇率|币种兑换/,
 /收款账户|本地收款|绑定账户/,/回款周期|到账|入账|结算时间/,/收款请求|请款|请求付款/,
 /批量|批次|多笔/,/供应商|货款|供货商/,/广告费|广告账户|投放/,
 /招聘|招募|人才/,/雇佣|劳动合同|签约|用工/,/入职|离职/,/薪资|工资|薪酬|发薪|payroll/,
 /绑卡|绑定.*卡/,/刷卡|信用卡|银行卡|企业卡|用卡/,
 /充值|预付/,/取消|退订/,/失败|异常|拒付/,/费用|手续费|费率|成本/,/接口|api|按量/,
 /注册|开通|申请|开户/,/物流|运输|货代|运费/
];
export function taskFit(word,{name,scenario='',terms=[]}){
 const title=key(name),context=key(name+'、'+scenario),w=key(word);
 const entities=vendorsOf(word),platforms=platformKeys(name+'、'+scenario);
 const scope=campaignTasks(name+'、'+scenario),demand=campaignTasks(word);
 if(channelConflict(scope,demand)||outsideToolTasks(context,word)||outsidePlatforms(platforms,word)||unrelatedDemand(name+'、'+scenario,word)&&
    (!hasAI(word)||hasAI(context))&&(!platformKeys(word).size||platforms.size))return -1;
 const peers=terms.filter(t=>key(t)!==w);
 const objects=fragments(word);
 const commonParts=[...fragments(context)].filter(p=>objects.has(p)&&
  !/^(ai|费用|手续|续费|收款|回款|付费|订阅|采购|员工|账户|电商|平台)$/.test(p));
 const specific=jobs.filter(j=>j.test(w));
 // The object alone (e.g. a marketplace) cannot overrule a specific
 // task such as reconciliation, refunds or currency conversion.
 if(!specific.length)for(const j of [/订阅|续订|会员/,/直采|采购|进货/]){
  if(j.test(w))specific.push(j);
 }
 let score=0;
 if(entities.size&&overlap(entities,vendorsOf(context))||overlap(platforms,platformKeys(word)))score+=5;
 else if(sameChannel(scope,demand)&&settlement.test(context)&&settlement.test(w))score+=4;
 if(entities.size&&peers.some(t=>overlap(entities,vendorsOf(t))))score+=4;
 if(title.includes(w)&&w.length>=3)score+=4;
 const object=w.match(/^(.{2,12}?(?:平台|系统|工具|软件|账户|接口|店铺))/)?.[1];
 if(object&&title.includes(object))score+=4;
 if(object&&title.includes(object)&&/支付|付款|刷卡|信用卡/.test(w)&&/支付|付款/.test(title))score+=1;
 score+=Math.min(3,commonParts.length);
 for(const j of specific)score+=j.test(title)?7:j.test(context)?3:0;
 return score;
}
export function relates(scope,word,brand){
 const a=key(scope),b=key(word);
 if(!a||!b)return false;
 if(overlap(platformKeys(scope),platformKeys(word)))return true;
 if(settlement.test(b)&&sameChannel(campaignTasks(scope),campaignTasks(word)))return true;
 if(hasAI(scope)&&hasAI(word))return true;
 if(/收款|收单|回款|请款|收钱/.test(a)&&flowOf(word)==='inbound'&&
    /客户|顾客|消费者|买家|商户|收银台|支付网关|收取|请求付款|接受|接入|打款/.test(b))return true;
 if(twoWayPayments(a)&&
    /付款|支付|收款|收单|回款|刷卡|收汇|结算|汇款|打款|发薪|(?:收入|货款)到账/.test(b))return true;
 if(aiCampaign(scope)&&/软件|saas|订阅|(?<!手)续费|^随心付$/.test(b))return true;
 if(/电商|店铺|独立站|卖家/.test(a)&&platformKeys(word).size)return true;
 if(/收付款|收款(?:与|和|及|、|\/|&)(?:对外)?付款|收付一体|收付管理/.test(a)&&/收款|付款|回款|收汇|支付|打款|货款|请款|汇款|结汇|换汇|采购|对账|(?:收入|结算款)到账/.test(b))return true;
 if(/^(?:(?:海外|境外|全球|跨境|国际|企业))*付款(?:服务|方案|机会)?$/.test(a)&&/批量|供应商|货款|工资|发薪|汇款|转账|打款/.test(b))return true;
 if(families.some(f=>f.test(a)&&f.test(b)))return true;
 return overlap(fragments(scope,brand),fragments(word,brand));
}

const noise=/(?:刷卡机会|增长机会|营销机会|推广计划|增长计划|获客计划|营销方案|市场推广|营销项目|推广项目)$|^(?:ai|api|工具|服务|订阅|付款|收款|支付|交易|软件|管理|平台|用户|推荐|公司|账户|企业|解决方案|手续费|费用|方式|卡|流程|问题|开通|申请|注册|续费|充值|购买|采购|价格|使用|指南|支付方式|机会|方案|行业|产品|对账|到账|发票|海外|全球|国际|跨境)$|^\d{5,}$|博彩|彩票|电影网|小游戏|黄页网|自瞄|外挂/;
export function unsuitable(term){
 return isIncompleteTask(term)||noise.test(key(term))||key(term).length<2||/[\p{Cc}<>;；]|^\s*[=+@]|[。！…]$|(.)\1{4,}/u.test(term);
}
const domainNoise=/房贷|车贷|旅游|酒店预订|壁纸|视频会员|电视剧|腾讯视频|爱奇艺|游戏点卡|游戏充值|小说|电影票|考研|刷单|交友|外卖|股票|POS机|刷卡机(?!会)|收银机|加盟/i;
// When a campaign specifies a particular market, a shared generic
// platform or payment verb cannot override a conflicting market.
const segments=[
 [/用工|雇佣|招聘|发薪|薪酬|员工管理|payroll/,/供应商|货款|直采|采购付款|店铺回款|电商收款/],
 [/供应商|供货商|采购(?:订单)?(?:付款|支付|结算)|支付货款/,/广告费|广告采购|媒体投放|广告账户|营销投放/]
];
export function unrelatedDemand(topic,word){
 const a=key(topic),b=key(word);
 for(const [x,y] of segments){
  if(x.test(a)&&!y.test(a)&&y.test(b)||y.test(a)&&!x.test(a)&&x.test(b))return true;
 }
 const noise=key(word).match(domainNoise)?.[0];
 if(noise&&!key(topic).includes(noise))return true;
 if(outsideVendors(vendorsOf(topic),word)||outsideToolTasks(topic,word))return true;
 if(/(?:付款|收款|支付|刷卡|直采|换汇|充值|收汇|回款|结汇|订阅)/.test(key(topic))&&
    /(?:家教|话费|水电费|个人钱包|生活缴费|个人借款)/.test(key(word))&&!/个人|生活|话费|水电费|家教/.test(key(topic)))return true;
 if(hasAI(word)&&!hasAI(topic)&&!/(软件|订阅|编程|智能|模型|云服务|自动化)/.test(key(topic)))return true;
 const scope=campaignTasks(topic);
 if(channelConflict(scope,campaignTasks(word)))return true;
 if(!scope.marketplace&&platformKeys(word).size&&!platformKeys(topic).size&&!/广告|电商|网店|店铺|卖家|独立站|自建站|采购|贸易|外贸|跨境|直采|货源|物流/.test(a))return true;
 return false;
}

// Confirmed upstream queries must survive measurement, but must not become
// automatic expansion seeds or inflate the campaign forecast.
export function comparisonReason(topic,word,brand){
 if(roleIssue(topic,word)==='ambiguous')return '交易角色待确认，仅供查量。';
 const original=researchReason(topic,word,brand);
 if(original)return original;
 if(researchCategory(word,brand,brand?.products)==='行业大热词')
  return '行业或平台需求仅供查量，需结合具体任务判断。';
 if(keywordReason(topic,word,false,brand))
  return '关联需求仅供研究，需核对具体业务场景。';
 return '';
}

// Only genuine, per-keyword historical observations contribute to demand.
// The latest manual reading wins ties. Do not treat missing as 0 or transfer
// search volume to split terms, aliases, or another spelling.
const spelling=t=>String(t??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function pastDemand(history){
 const data=new Map();
 function record(keyword,volume,period='',manual=false){
  if(!keyword||!(volume==='<5'||Number.isSafeInteger(volume)&&volume>=0))return;
  const id=spelling(keyword),old=data.get(id);
  if(!old||period>old.period||period===old.period&&manual&&!old.manual)
   data.set(id,{volume,period,manual});
 }
 for(const report of history){
  for(const e of report?.opportunities?.entries||[])record(e.keyword,e.volume,e.period,true);
  for(const row of report?.demand?.keywords||[]){
   const metric=row.metrics?.baiduMarketing;
   if(metric&&(!metric.keyword||spelling(metric.keyword)===spelling(row.keyword))){
    const time=Date.parse(metric.queriedAt);
    record(row.keyword,metric.volume,Number.isFinite(time)?new Date(time+8*3600000).toISOString().slice(0,7):'');
   }
  }
 }
 return term=>data.get(spelling(term));
}

export function evaluateCandidate({topic,word,brand,product,observation,reader,linked,derived}){
 const category=researchCategory(word,brand);
 const brandOnly=isBrandTerm(word,brand);
 const productOnly=category==='品牌相关词'&&!brandMatch(word,brand);
 const comparison=comparisonReason(topic,word,brand);
 const industry=category==='行业大热词';
 const direct=linked&&!roleIssue(topic,word)&&!brandOnly&&!industry&&(!comparison||productOnly);
 const volume=observation?.volume;
 const verifiedDemand=volume!=null;
 const low=volume==='<5'||verifiedDemand&&volume<5;
 const question=writingQuestion(word);
 const compound=!!brandMatch(word,brand)&&!brandOnly;
 const qualified=/(?:收款|付款|支付|订阅|开通|申请|换汇|直采|认证|开户|打款)(?:方式|流程|条件|费用|指南|时间|条款|币种|手续|教程|成本)/.test(key(word));
 const long=key(word).replace(/[a-z0-9]+/g,'a').length>9;
 const dimensions={
  topic:direct?35:linked?26:18,
  expression:question?8:long?14:compound?18:qualified?20:25,
  demand:!verifiedDemand?null:low?0:volume>=500?20:volume>=100?16:volume>=30?12:6,
  audience:reader?10:0,
  business:productOnly||product&&!brandOnly&&!industry?10:category==='业务场景词'?5:0
 };
 const score=Object.values(dimensions).reduce((sum,n)=>sum+(n??0),0);
 // Missing evidence cannot earn the demand bonus. A direct, natural term
 // still qualifies on topic, wording and business relevance alone.
 const priority=direct&&!low&&score>=65&&(!compound||verifiedDemand)&&(!question||volume>=30);
 const reason=volume===0?'历史月均搜索量为0，可按需复查。':low?'历史月均搜索量不足5，可按需复查。':
  comparison|| (compound&&!verifiedDemand?'品牌和产品可分别查量，再比较组合表达。':
   question?'有独立需求记录，建议核对具体问题。':
   derived?'从同一需求拆分或拓展，单独核对搜索量。':
   direct?'直接对应本簇的读者需求。':'关联上下游需求，先核对实际搜索意图。');
 return {keyword:word,category,label:priority?'优先研究':'建议研究',score,verifiedDemand,lowDemand:low,reason,
  ...(verifiedDemand?{historyVolume:volume,historyPeriod:observation.period}:{})};
}
