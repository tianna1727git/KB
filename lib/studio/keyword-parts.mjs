// Split only at entity or intent boundaries. A suggested search gets its own
// metrics; none of these strings are aliases for joining provider responses.
const normalize=value=>String(value??'').normalize('NFKC').replace(/[\s\p{Cf}]/gu,'');
const id=value=>normalize(value).toLowerCase();
const payo=['派安盈','Payoneer','Payo'];
function brandNames(brand){
 const names=[brand?.localName,brand?.name].filter(s=>id(s).length>1);
 const aliases=String(brand?.aliases||'').split(/[,，、]/).map(v=>v.trim())
  .filter(n=>id(n).length>=2&&id(n)!=='p卡');
 const base=!names.length||names.some(n=>payo.some(p=>id(n)===id(p)))?payo:names;
 return [...new Set([...base,...aliases])];
}
export const isBrandTerm=(word,brand)=>brandNames(brand).some(b=>id(word)===id(b));
const marketplace=/(?<![a-z0-9])(1688|亚马逊|Amazon|阿里巴巴|速卖通|AliExpress|Shopify|Shopee|虾皮|Lazada|eBay|Temu|TikTokShop|TikTok|沃尔玛|Walmart)(?![a-z0-9])/i;
export const platformName=word=>marketplace.exec(normalize(word))?.[0];
export const isPlatformTerm=word=>platformName(word)===normalize(word);
// Match platform aliases for relevance only. Metrics always use the search string.
const aliases=new Map([['亚马逊','amazon'],['速卖通','aliexpress'],['虾皮','shopee'],
 ['沃尔玛','walmart'],['阿里巴巴','1688'],['tiktokshop','tiktok']]);
export function platformKeys(value){
 const names=normalize(value).match(new RegExp(marketplace.source,'gi'))||[];
 return new Set(names.map(name=>aliases.get(id(name))||id(name)));
}
export function outsidePlatforms(allowed,value){
 if(!allowed.size)return false;
 for(const p of platformKeys(value))if(!allowed.has(p))return true;
 return false;
}

// A payment verb or a suffix alone is not a meaningful query. Preserve a
// complete entity + action phrase such as ChatGPT订阅 or 供应商付款.
const action=/^(.{2,24}?(?:订阅|绑卡|续费|充值|收款账户|收款请求|收款|付款|支付|打款|回款|收汇|直采|采购|换汇|提现|对账|账户互转|开通|开户|注册))(?:手续费|费用|条件|申请|支持币种|入账限制|到账时间|流程|方式|方法|步骤|多少钱|失败|条款|币种|时间|限制|指南|攻略|绑定|开通|怎么|如何|怎样|需要|可以|是否|能否)/;
const question=/怎么|如何|怎样|什么|哪些|哪个|多少|多久|是否|能否|[吗呢么？?]$/;
export function researchParts(word,brand){
 const text=normalize(word);
 if(!text||text.length>80||/https?:|[\n\r,，、]/i.test(word))return [];
 const parts=new Map();
 const add=value=>{
  const k=id(value);
  if(k.length>=2&&k!==id(text)&&!parts.has(k)&&!question.test(k))parts.set(k,value);
 };
 const own=brandNames(brand).sort((a,b)=>id(b).length-id(a).length)
  .find(b=>id(text).startsWith(id(b))&&(!/[a-z]$/i.test(b)||!/^[a-z]/i.test(text.slice(id(b).length))||
    String(word).trim().toLowerCase().startsWith(b.toLowerCase()+' ')));
 const body=own?text.slice(id(own).length):text;
 if(own)add(own);
 if(own&&/^随心付/.test(body)){
  add('随心付');
  return [...parts.values()];
 }
 const platform=platformName(body);
 if(platform&&body.startsWith(platform)){
  add(platform);
  const task=body.slice(platform.length);
  if(/^采购(?:怎么|如何|怎样)?(?:付款|支付)/.test(task)){
   add(platform+'采购');
   add(platform+task.match(/付款|支付/)[0]);
  }
 }
 const direct=body.replace(/怎么|如何|怎样/,'').replace(/[？?]$/,'');
 const api=/^([a-z][a-z0-9-]{1,25})api(?:充值|计费|扣款|付费|费用|付款|支付)/i.exec(direct);
 if(api)add(api[1]+' API');
 const head=action.exec(body)?.[1]||action.exec(direct)?.[1];
 if(head)add(head);
 if(!head&&own&&direct.length>2&&direct.length<=24&&direct===body&&
    !/^(?:解决方案|手续费|服务费|支付方式|付款方式|付款流程|账户|账号|手续费率|企业账户)$/.test(direct))add(direct);
 if(!head&&direct!==body&&/^.{2,12}(?:订阅|充值|付款|收款|收汇|支付|提现|打款|回款|换汇|注册|开户|采购)$/.test(direct)&&
    !/(?:订阅|付款|收款|充值).+(?:订阅|付款|收款|充值)/.test(direct))add(direct);
 return [...parts.values()];
}
