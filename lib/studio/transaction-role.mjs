import {key} from './campaign.mjs';
import {aiPayments} from './brands.mjs';
import {marketplace,marketText} from './keyword-parts.mjs';

const incoming=/回款|收款|收汇|收单|收钱|收取货款|入账|到账|入金|提现|结算款|货款回收|请款|商户结算|平台收入结算|checkout|receiv(?:e|ing)payments?|paymentrequest/;
const outgoing=/发薪|发放工资|工资发放|支付薪酬|刷卡|绑卡|扣款|付费|支付|付款|订阅|采购|直采|续费|充值|汇出|付给|支出|打款|缴费|还款|随心付|p卡|paybycard|subscription/;
const exchange=/换汇|结汇|汇损|汇兑|汇率|优汇|币种转换|货币兑换|外币兑换/;
const generalPayments=/^(?:企业|全球|国际|跨境|海外|境外|外贸|跨境电商|出海)*(?:支付)(?:业务|服务|方案|平台|工具|机会)?$/;
export const twoWayPayments=text=>generalPayments.test(key(text).replace(/^(?:派安盈|payoneer|payo)/,''));
const merchant=/独立站|网站|商店|网店|店铺|商户|商家|卖家|电商网站|商城|收银|支付插件/;
const cardMethod=/刷卡|信用卡|银行卡|支付/;
const expense=/对外|采购|订阅|续费|充值|广告|投放|付给|支出|绑卡|缴费|付费|账单|购买|扣款|随心付/;
// Normalize a marketplace only in a transfer clause. Keep English word
// boundaries until after matching a marketplace and its optional locale.
const payoutPlatform=new RegExp('(?:'+marketplace.source+')(?:\\s+[a-z]{2,3})?\\s*(?:[\\u4e00-\\u9fff]{0,4}站点?)?(?:平台)?(?=商家|商户|卖家|向|给|打款|放款|结算打款|转账|汇款|支付|付款)','gi');
// In a sourcing marketplace the reader is usually buying from the vendor.
const platformRole=text=>/^(?:1688|阿里巴巴(?!国际站))/.test(text)?text:'平台';

// Normalize actions, not isolated nouns. "Customer pays" and "pay customer"
// describe opposite transactions. Keep other actions in a mixed request.
function classify(text){
 const s=key(marketText(text).replace(payoutPlatform,platformRole))
  .replace(/手续费/g,'费用')
  .replace(/(?:退款|退回|退费)(?:多久|何时|什么时候|如何)?(?:到账|入账)|收款方(?!式|案|法|向)|收款人/g,'')
  // A payment method offered to a buyer is part of the merchant's receipt.
  // Don't consume coordinated actions such as 付款方式与收款方式.
  .replace(/(?:支付|付款)(?:方式|渠道|手段)(?:进行|实现|完成|用于|来|的)?(?:收款|收单|收钱)/g,'收款')
  .replace(/(?:收款|收单)(?:流程|平台|工具|系统)?(?:支持|可选|提供)(?:多种?|不同)?(?:信用卡|银行卡|刷卡|在线)?(?:支付|付款)(?:方式|渠道|手段)?/g,'收款')
  .replace(/(?:支付|付款)(?:方式|渠道|手段)(?:满足|适应|适配|匹配|支持)(?=(?:海外|境外)?(?:客户|顾客|买家|消费者|用户)(?:支付|付款))/g,'')
  .replace(/(?:向|给)(?:海外|境外|国外|国内|国际)?(?:客户|买家)(?:发起)?(?:付款请求|请求付款)/g,'请款')
  // "The marketplace pays the merchant" and "pay a merchant on the
  // marketplace" use the same nouns but transfer money in opposite directions.
  .replace(/(?<!在|通过|从|用)(?:平台|电商|商城)(?:给|向)(?:商户|卖家|商家|企业|公司)(?:结算打款|打款|放款|付款|支付|转账|汇款)/g,'收款')
  .replace(/(?:客户|顾客|消费者|买家|用户)(?:给|向)(?:我方?|企业|商家|卖家|商户|公司)/g,'客户')
  .replace(/(?:给|向)(?:海外|境外|国外|国内|国际)?(?:客户|(?:第三方|电商)?平台(?:站点?|卖家|商家|商户)?|供应商|卖家|商家|商户|员工|服务商|买家)(?:用|使用)?(?:信用卡|银行卡|刷卡)?(?:打款|支付|付款|转账|汇款)|向(?:海外|境外)?供应商采购/g,'对外付款')
  .replace(/(?:平台|电商|商城)(?:商户|卖家|商家)?(?:结算打款|打款|放款)(?!给(?:海外|境外)?(?:供应商|服务商|员工))/g,'收款')
  .replace(/(?:客户|顾客|消费者|买家|用户)(?:通过|使用|用)?(?:信用卡|银行卡|刷卡|在线)?(?:支付|付款|打款|转账|汇款)(?:订阅费|服务费|广告费|货款)?|(?:客户|顾客|消费者|买家)刷卡/g,'收款')
  .replace(/(?:接受|接收|接入)(?:在线|海外|国际)?(?:信用卡|银行卡|刷卡|卡)?(?:支付|付款|收款)(?:网关|接口)?|开通(?:信用卡|银行卡)?支付(?:网关|接口)/g,'收款')
  .replace(/(?:刷卡|信用卡|银行卡|订阅|支付)(?:支付)?(?:收款|收单|收入|回款|入账)|收取(?:软件|服务)?订阅费|支付网关|收银台|(?:收款请求|请款|收款)(?:的)?(?:支付|付款)(?:方式)?|请求付款|付款请求/g,'收款');
 if(/收付一体|收付款|收支管理|收付(?:业务|服务|方案|机会)?$/.test(s)||twoWayPayments(s))return 'mixed';
 const pay=outgoing.test(s),receive=incoming.test(pay?s.replace(/到账|入账/g,''):s);
 if(receive&&pay)return 'mixed';
 if(receive)return 'inbound';
 if(exchange.test(s)&&!/支付|付款|扣款|刷卡|订阅|绑卡/.test(s))return 'exchange';
 if(merchant.test(s)&&cardMethod.test(s)&&!expense.test(s))return 'ambiguous';
 return pay||aiPayments.test(s)?'outbound':'unknown';
}
export function flowOf(text){
 const role=classify(text);
 return role==='ambiguous'?'unknown':role;
}
// A cluster is a collection of searches, not a sentence. Combining its
// fields before classifying can attach the payer of one task to another.
export function clusterFlow({terms=[],name,scenario},topic=''){
 const roles=new Set(terms.map(flowOf));
 if(roles.has('mixed')||roles.has('inbound')&&roles.has('outbound'))return 'mixed';
 for(const role of ['inbound','outbound','exchange'])if(roles.has(role))return role;
 for(const text of [scenario,name]){
  const role=flowOf(text);
  if(role!=='unknown')return role;
 }
 // A hiring or onboarding job must not inherit the direction of payroll.
 // A neutral, non-financial task has no party sending or receiving money.
 if(/招聘|入职|离职|雇佣|劳动合同|报考|培训|注册|选型|部署|仓储|物流/.test([name,scenario,...terms].join('、')))return 'unknown';
 const overall=flowOf(topic);
 return overall==='mixed'?'unknown':overall;
}
export function clusterFlowConflict(cluster,word){
 return opposite(clusterFlow(cluster),flowOf(word));
}
function opposite(a,b){
 if(a==='outbound')return b==='inbound'||b==='mixed';
 if(a==='inbound')return b==='outbound'||b==='mixed';
 return false;
}
export function flowConflict(scope,term){
 return opposite(flowOf(scope),flowOf(term));
}
export function roleIssue(topic,word){
 const role=classify(word);
 if(role==='ambiguous')return 'ambiguous';
 return opposite(flowOf(topic),role)?'conflict':'';
}
