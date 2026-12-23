// A market quote is useful for a rate look-up, but its traffic is not evidence
// of a need to pay a supplier, choose a currency or calculate procurement costs.
const clean=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s\-_/]/g,'');
const business=/1688|直采|采购|进货|批发|备货|供应商|货款|卖家|外贸|跨境|支付|收付|收款|付款|结算|汇损|汇兑损|换汇|结汇|提现|电商|回款|资金管理/;
const decision=/是什么|什么意思|含义|成本|汇损|汇兑损|费用|点差|手续费|节省|降低|(?:怎么|如何)(?:选|用|算|换|兑)|计算|锁汇|核算|影响|风险|区别|对账|开通|操作|流程|采购|供应商|货款|支付|付款|收款|结算|提现|回款|结汇/;
const currency=/人民币|美元|美金|港币|港元|欧元|日元|英镑|澳元|cnh|cny|rmb|usd|hkd|eur|gbp|jpy|aud/g;
const live=/实时|最新|即时|今日|今天|现在|行情|走势|趋势图|k线|分时图|历史曲线|牌价|报价|查询|中间价|收盘价|开盘价|多少|预测/;

export const quoteReason='仅查询汇率或行情，未体现采购、换汇成本或支付需求。';
export function isQuoteOnly(term,topic){
 const s=clean(term),scope=clean(topic);
 if(!business.test(scope)||decision.test(s))return false;
 const n=s.match(currency)?.length||0;
 return (live.test(s)&&(/汇率|外汇/.test(s)||n>=2||(n>0&&/行情|走势|k线|牌价|报价|中间价/.test(s))))||
   (n>=2&&/汇率|离岸价|兑换价|兑|对|usdcnh|usdcny|cnhusd|cnyusd/.test(s))||
   (n===1&&/^(?:离岸|在岸)?汇率$/.test(s.replace(currency,'')));
}

export function screenCampaignRows(rows,topic){
 return rows.map(row=>isQuoteOnly(row.keyword,topic)
  ?{...row,fit:{grade:'D',reason:quoteReason,audienceMatch:false}}:row);
}
