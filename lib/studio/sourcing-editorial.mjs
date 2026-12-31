import {editorialTask} from './research-category.mjs';
// Editorial inventory verified on the public .cn topic page. Never use as product evidence.
export const hub='https://www.payoneer.cn/blogs/1688/';
export const product='https://www.payoneer.cn/product/1688/';
// Preserve legacy procurement briefs; do not apply the payment catalogue
// solely because a tutorial or market analysis mentions the marketplace.
export const sourcing=value=>/(?:^|\D)1688(?!\d)/.test(String(value).normalize('NFKC'))&&!editorialTask(value);
export const coverage=[
 {name:'账户选型',question:'多平台回款要留多少用于采购，怎么选账户？',pattern:/收款账户|账户选型|收付一体|收款与采购|账户怎么选/,format:'画出资金去向，再列账户检查项',slug:'cross-border-payment-account-selection-1688-sourcing'},
 {name:'备货周转',question:'平台回款和工厂交期错开时怎么备货？',pattern:/现金流|资金链|周转|备货资金|补货节奏|回款周期/,format:'按卖家类型拆解周转断点和时间线',slug:'amazon-dtc-1688-sourcing-cashflow-guide'},
 {name:'结算币种',question:'CNH和CNY有什么区别，如何影响采购结算？',pattern:/离岸人民币|CNH|CNY|在岸人民币|结算币种/i,format:'先解释概念，再用采购场景说明差异',slug:'offshore-rmb-cnh-1688-sourcing-settlement'},
 {name:'换汇成本',question:'比较付款路径时，哪些费用容易漏算？',pattern:/汇损|换汇|汇兑|点差|汇率|优汇/,format:'同金额、同时间、同币种拆账，标注假设',slug:'cross-border-fx-loss-1688-sourcing-cost'},
 {name:'付款方式',question:'不同采购场景如何选付款路径？',pattern:/怎么付|如何付|付款方式|支付方式|付款路径|传统结汇|个人换汇/,format:'统一比较条件，再说明各路径的适用场景',slug:'1688-cross-border-payment-methods-comparison'},
 {name:'开通资格',question:'哪些企业适合开通，和全球付款如何区分？',pattern:/开通|资格|准入|适合|香港企业|全球付款|开户条件/,format:'先核对适用条件，再解释产品边界',slug:'payoneer-1688-direct-sourcing-eligibility-guide'}
].map(({slug,...row})=>({...row,url:hub.replace('/1688/','/'+slug+'/')}));
export function related(title,keywords=''){
 const input=title+' '+keywords;
 if(!sourcing(input))return [];
 const exact=coverage.filter(x=>x.pattern.test(title));
 return exact.length?exact:coverage.filter(x=>x.pattern.test(keywords));
}
export const gaps=[
 {pattern:/批量|多供应商|多笔|多订单|集中付/,title:'1688多笔订单集中付款，采购和财务如何核对待付清单？',reason:'补充操作清单：订单号、供应商、金额、付款状态和复核人。核验实际操作界面后再写。'},
 {pattern:/先采后付|账单|还款/,title:'1688先采后付账单到期前，财务应核对哪些订单和还款记录？',reason:'区分采购付款和账单还款，核验服务主体、可用条件及账单规则。'},
 {pattern:/对账|退款|退货|冲销|部分退/,title:'1688采购发生部分退款，如何核对订单、付款流水和退款记录？',reason:'用一笔拆单退款的示例说明核对顺序，退款路径和时效须有原始依据。'}
];
export function editorial(keyword){
 return {
  method:'按栏目定位和搜索意图识别读者要理解、完成或判断的事。相同读者问题合并，不按关键词变体拆篇。已有页能回答则说明原页可补什么，新增须明确独立任务及证据缺口。标题用读者会问的话，不堆叠品牌。教学用可验证的示例，分析说明资料口径与判断边界，案例还原过程与结果，比较给出取舍条件。按主稿型组织提纲，FAQ只补遗漏，内链承接下一步。不得照搬统计、比例、节省金额或承诺。',
  ...(sourcing(keyword)?{catalogDate:'2026-12-11',published:coverage.map(({name,question,format,url})=>({name,question,format,url})),
    opportunities:gaps.map(g=>g.title),boundary:'专题样本只用于查重和结构参考，候选缺口不是搜索数据。围绕采购方付款，不混写卖家收款。不要把跨境宝、全球付款和派安盈1688跨境直采混为同一产品。'}:{})
 };
}
