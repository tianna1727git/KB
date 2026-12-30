import {brandMatch,entityHit,isBrandTerm} from './keyword-parts.mjs';

// What the user searched for, independent of term length, demand or eligibility
// for a content plan. The existing five forecast profiles remain separate.
export const researchLabels={brand:'品牌相关词',scenario:'业务场景词',industry:'行业大热词'};
const transaction=/订阅|续订|退订|续费|扣费|充值|计费|付费|付款|收款|扣款|支付|刷卡|绑卡|结算|换汇|汇兑|汇损|退税|缴税|直采|提现|回款|对账|收单|转账|收汇|结汇|采购|货款|汇款|收付|入账|到账|开户|开通|转出|报销|账单|请款|退款|退费|打款|换卡|缴费|银行卡|信用卡|商业卡|入金|手续费|费用|广告费/;
const task=/注册|认证|申请|绑定|成本|配送|报关|发薪|薪酬|用工|雇佣|招聘|入职|离职|报税|开店|选型|价格|购买|续签|合规|办理|托管|管理|审批|签约|报考|报名|考试|培训|交付|部署|集成|选购|对比|替代|迁移|排查|失败|开票|入驻|投放|推广/;
const englishTask=/\b(?:subscriptions?|renewals?|billing|payments?|payouts?|purchasing|payroll|hiring|recruitment|onboarding|pricing|refunds?|withdrawals?|fees?|invoicing|registration|procurement|receiving accounts?|currency exchange|hire|subscribe|renew|checkout)\b/i;
const genericProduct=/平台|系统|工具|软件|账户|账号|信用卡|商业卡|API|接口|门户|管理|服务|解决方案|(?:^|\s)(?:card|accounts?|checkout|solutions?|software|platform|tools?|services?)$/i;
const audience=/企业|公司|团队|商户|卖家|买家|跨境电商|零售商|开发者|供应商|外贸|工作室|自由职业者|独立站/;
const norm=value=>String(value??'').normalize('NFKC').replace(/\p{Cf}/gu,'').trim().replace(/\s+/g,' ');
const hasTask=text=>transaction.test(text)||task.test(text)||englishTask.test(text);

// Financial and workforce operations retain their own evidence checks.
export function businessTask(keyword){
  // A participant, subscriber statistic or fee label does not, by itself,
  // describe a transaction. Retain any other explicit action in the phrase.
  const text=norm(keyword).replace(/(?:收款|付款)(?:人|方(?!式))|订阅(?:人数|用户数|量|收入|号)/g,'');
  return transaction.test(text.replace(/手续费|费用|广告费/g,''))||
    /发薪|薪酬|用工|雇佣|招聘|入职|离职|报税|营运资金/.test(text)||
    /\b(?:payroll|hiring|onboarding|payouts?|payments?|subscriptions?|invoicing|procurement|receiving accounts?|currency exchange|checkout)\b/i.test(text);
}

// A section can answer a reader's task without recommending a product.
// A bare platform, industry or action is still only a comparison term.
const editorialJobs=[
 /开店|入驻|卖家注册/,/选品|上架/,/物流|配送|履约|仓储/,
 /投放|推广|营销|转化率|点击率|转化跟踪|广告|受众分析|效果分析/,
 /市场规模|市场分析|行业分析|趋势|前瞻|市场洞察|行业洞察/
];
const editorialAction=/开店|入驻|卖家注册|选品|上架|运营|物流|配送|履约|仓储|投放|推广|营销|转化率|点击率|转化跟踪|广告优化|受众分析|效果分析|市场规模|市场分析|行业分析|趋势|前瞻|市场洞察|行业洞察|入门|教程|案例分析|复盘/;
// A shared marketplace or reader alone cannot make distinct decisions interchangeable.
export function editorialScope(scope,word){
  const jobs=editorialJobs.filter(re=>re.test(scope));
  return !jobs.length||jobs.some(re=>re.test(word))||!editorialJobs.some(re=>re.test(word));
}
export function editorialTask(keyword){
  const text=norm(keyword).replaceAll(' ','');
  return !businessTask(text)&&!transaction.test(text)&&!/汇率|贷款|金融|资金|费率|融资|借款|账户|薪资|税务|工资/.test(text)&&
    editorialAction.test(text)&&text.replace(editorialAction,'').length>=2;
}

// A matching service may be named after its use case (e.g. 全球付款).
// Such a match is not proof of a branded search. Use only distinctive names
// from the configured workspace, retaining Payoneer aliases for older reports.
function proprietary(keyword,brand,products){
  if(isBrandTerm('Payoneer',brand)&&/(?:随心付(?!款)|速盈收|优汇解决方案|(?:^|[^a-z0-9])p卡)/i.test(keyword))return true;
  return products.some(value=>{
    const name=norm(value).replace(/(?:解决方案|服务)$/,'');
    if(name==='随心付'&&keyword.includes('随心付款'))return false;
    return name.length>=2&&!genericProduct.test(name)&&!hasTask(name)&&
      (name.length>2||keyword===name||keyword.startsWith(name)&&hasTask(keyword.slice(name.length)))&&
      !!entityHit(keyword,name);
  });
}

export function researchKind(keyword,brand,products=brand?.products||[]){
  const text=norm(keyword),word=text.replaceAll(' ','');
  if(brandMatch(text,brand)||proprietary(text,brand,products))return 'brand';
  if(hasTask(text)||editorialTask(text)||
     audience.test(word)&&/(工具|方案|软件|系统|平台)$/.test(word)&&!/^(?:跨境电商|外贸)平台$/.test(word))return 'scenario';
  return 'industry';
}

export function researchCategory(keyword,brand,products){
  return researchLabels[researchKind(keyword,brand,products)];
}
