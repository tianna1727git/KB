// Split only at entity or intent boundaries. A suggested search gets its own
// metrics; none of these strings are aliases for joining provider responses.
const normalize=value=>String(value??'').normalize('NFKC').replace(/[\s\p{Cf}]/gu,'');
const id=value=>normalize(value).toLowerCase();
// Display and query the full entity, including internal English spaces.
const readable=value=>String(value??'').normalize('NFKC').replace(/\p{Cf}/gu,'').trim()
 .replace(/\s+/g,' ').replace(/(?<=\p{Script=Han}) | (?=\p{Script=Han})/gu,'');
const payo=['派安盈','Payoneer','Payo'];
function brandNames(brand){
 const names=[brand?.localName,brand?.name].map(readable).filter(s=>id(s).length>1);
 const aliases=String(brand?.aliases||'').split(/[,，、]/).map(readable)
  .filter(n=>id(n).length>=2&&id(n)!=='p卡');
 const base=!names.length||names.some(n=>payo.some(p=>id(n)===id(p)))?[...names,...payo]:names;
 return [...new Set([...base,...aliases])].sort((a,b)=>id(b).length-id(a).length);
}
export const isBrandTerm=(word,brand)=>brandNames(brand).some(b=>id(word)===id(b));
// Match literal brand aliases, not prefixes such as "Payo" in "Payout".
export function entityHit(text,name){
 name=readable(name);
 if(!name)return null;
 const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ',' ?');
 const left=/^[a-z0-9]/i.test(name)?'(?<![a-z0-9])':'';
 const right=/[a-z0-9]$/i.test(name)?'(?![a-z0-9])':'';
 return new RegExp(left+escaped+right,'i').exec(text);
}
export const brandMatch=(word,brand)=>brandNames(brand).find(name=>entityHit(readable(word),name));
const marketplace=/(?<![a-z0-9])(1688|亚马逊|Amazon|阿里巴巴|速卖通|AliExpress|Shopify|Shopee|虾皮|Lazada|eBay|Temu|TikTok ?Shop|TikTok|沃尔玛|Walmart)(?![a-z0-9])/i;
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
 const text=readable(word);
 if(!text||text.length>80||/https?:|[\n\r,，、]/i.test(word))return [];
 const parts=new Map();
 const add=value=>{
  const k=id(value);
  if(k.length>=2&&k!==id(text)&&!parts.has(k)&&!question.test(k))parts.set(k,value);
 };
 const own=brandNames(brand).find(b=>entityHit(text,b)?.index===0);
 const body=own?text.slice(entityHit(text,own)[0].length).trim():text;
 if(own)add(own);
 if(own&&/^随心付/.test(body)){
  add('随心付');
  return [...parts.values()];
 }
 const platform=marketplace.exec(body)?.[0];
 if(platform&&body.startsWith(platform)){
  add(platform);
  const task=body.slice(platform.length);
  if(/^采购(?:怎么|如何|怎样)?(?:付款|支付)/.test(task)){
   add(platform+'采购');
   add(platform+task.match(/付款|支付/)[0]);
  }
 }
 const direct=body.replace(/怎么|如何|怎样/,'').replace(/[？?]$/,'');
 const api=/^([a-z][a-z0-9-]{1,25}(?: [a-z0-9-]{1,25}){0,3}) ?api(?:充值|计费|扣款|付费|费用|付款|支付)/i.exec(direct);
 if(api)add(api[1]+' API');
 const head=action.exec(body)?.[1]||action.exec(direct)?.[1];
 if(head)add(head);
 if(!head&&own&&direct.length>2&&direct.length<=24&&direct===body&&
    !/^(?:解决方案|手续费|服务费|支付方式|付款方式|付款流程|账户|账号|手续费率|企业账户)$/.test(direct))add(direct);
 if(!head&&direct!==body&&/^.{2,12}(?:订阅|充值|付款|收款|收汇|支付|提现|打款|回款|换汇|注册|开户|采购)$/.test(direct)&&
    !/(?:订阅|付款|收款|充值).+(?:订阅|付款|收款|充值)/.test(direct))add(direct);
 return [...parts.values()];
}

// One hop only. These are candidate searches, not equivalent terms for joining
// metrics. Narrower searches belong to their parent demand, never to a vendor
// just because it occurs elsewhere in the same Campaign.
const adjacent=new Map([
 ['跨境收款',['海外收款','国际收款','外贸收款','电商收款']],
 ['跨境电商收款',['跨境收款','电商收款','跨境电商']],
 ['外贸收款',['海外收款','外贸收汇','国际收款']],
 ['电商收款',['店铺收款','电商平台收款']],
 ['供应商付款',['供应商打款','支付货款']],
 ['跨境付款',['海外付款','国际付款','跨境支付']],
 ['跨境采购',['海外采购','跨境直采']],
 ['换汇成本',['汇兑损失','汇损']],
 ['汇兑损失',['汇损','汇率风险']],
 ['海外软件',['软件采购','软件订阅']],
 ['软件订阅',['海外软件','订阅管理']],
 ['ai订阅',['软件订阅','AI工具订阅']],
 ['全球员工管理',['海外用工','海外招聘','全球薪酬管理']],
 ['海外用工',['海外雇佣','海外招聘','跨境用工']],
 ['海外雇佣',['海外用工','跨境用工']],
 ['海外薪酬管理',['薪酬管理','海外用工']],
 ['海外招聘',['海外用工','跨国招聘']]
]);
const bare=/^(?:订阅|续费|充值|采购|付款|支付|收款|回款|收汇|换汇|结汇|提现|直采|开通|开户|注册|绑卡|扣款|服务|方案|解决方案|平台|账户|账号|企业|公司|客户|员工|API|AI)$/i;
const serviceAction=/^([a-z][a-z0-9.+#-]*(?: [a-z0-9.+#-]+){0,4})(订阅|续订|续费|充值|付费|采购|支付|收款|付款|注册|开户|绑卡|扣款|认证|报考|报名|考试|培训|选型|部署|迁移|集成|开店|入驻)/i;
const reversedAction=/^(注册|报名|报考|续费|订阅|购买)([a-z][a-z0-9.+#-]*(?: [a-z0-9.+#-]+){0,4})$/i;
const limitedPlan=/ (?:plus|pro|premium|team|enterprise)$/i;
const prefix=/^(?:使用|通过|取消|购买|开通|订阅)+/;
const buyer=/^(?:外贸(?:企业)?|出口商|海外|境外|全球|国际|跨境)(?:海外|境外)?客户(?:付款|支付)/;
const qualifiedAction=/^(海外|境外|全球|跨境)(?:员工|团队|人员|电商)(薪酬管理|招聘|雇佣|用工)$/;
const marketJob=/^(外贸|海外|境外|跨境|国际|全球)(?:企业(?=B2[BC]))?(B2B|B2C|电商平台|电商|独立站|供应商|软件|企业|平台)(收款|付款|支付|回款|收汇|采购|出口退税|批量付款|雇佣|招聘|用工)(?:方式|服务|平台|管理|成本|方案|机会|增长)?$/i;
const namedJob=/^(.{2,18}?)(收款账户|收款|回款|订阅|采购|发薪|员工管理|薪酬管理|招聘|用工|雇佣|入职|报税|退税|认证|报考|考试|选型|部署|入驻|开店)(?:服务|平台|条件|步骤|攻略|成本|换汇成本|费用|流程|方案|指南|方式|周期|如何|怎么|需要|$)/;
const shortObject=/^(?:海外软件|境外软件|企业软件|跨境电商|独立站|AI工具|AI软件|AI模型|AI平台|外贸企业|供应商|电商平台)$/i;

export function discoverParts(word,brand,context={}){
 if(typeof word!=='string'||word.length>80||/https?:|[\n\r,，、;；]/i.test(word))return [];
 const text=readable(word);
 if(!text)return [];
 const result=new Map(),original=id(text);
 function add(value){
  const label=readable(value),k=id(label);
  if(k.length>=2&&k!==original&&!result.has(k)&&!bare.test(k)&&!question.test(k)&&
     !/降低|减少|选择|办理|需要|使用|通过/.test(k))result.set(k,label);
 }
 const own=brandMatch(text,brand);
 const products=(context.products||brand?.products||[]).map(readable)
  .map(name=>name.replace(/解决方案$/,'')).filter(name=>id(name).length>=2&&!bare.test(name));
 const product=products.sort((a,b)=>b.length-a.length).find(p=>entityHit(text,p));
 if(own)add(own);
 if(product)add(product);
 const phrase=text.replace(/^(?:请问|怎么|如何|怎样)+/,'').replace(/[?？]$/,'');
 const body=phrase.replace(/^(?:(?:企业|公司|团队|卖家)(?:如何|怎么|怎样))?(?:降低|减少|选择|办理|开通|管理)/,'')
  .replace(prefix,'');
 for(const part of researchParts(body,brand))add(part);
 if(own)for(const alias of brandNames(brand))if(id(alias)!=='payo')add(alias);
 // Match the complete entity and an actual action from this expression.
 // Preserve multi-word names (GitHub Copilot), token boundaries and acronyms.
 const company=own&&entityHit(body,own);
 const object=company?.index===0?body.slice(company[0].length).trim():body;
 const clean=object.replace(/怎么|如何|怎样/,'').replace(/取消订阅$/,'订阅');
 // A compound subject can express two complete, disjoint tasks. Do not
 // detach a shared verb or split the words within a configured entity.
 if(!product&&!own&&/[与和及]/.test(clean)){
  const halves=clean.split(/[与和及]/);
  if(halves.length===2){
   const [first,other]=halves,subject=namedJob.exec(first)?.[1];
   if(subject&&namedJob.test(other))halves.forEach(add);
   else if(subject&&/^(?:采购|订阅|续费|招聘|用工|雇佣|入职|报税|退税|考试|选型|部署)$/.test(other)){
    add(first);add(subject+other);
   }
  }
 }
 const reversed=reversedAction.exec(phrase);
 if(reversed){
  const [,verb,entity]=reversed;
  add(entity);
  add(entity.replace(limitedPlan,'')+verb);
 }
 const job=namedJob.exec(clean);
 if(job&&!/[与和及]/.test(job[1])){
  const [,objectName,operation]=job;
  if(shortObject.test(objectName)){
   add(objectName);
   if(/软件$/.test(objectName)&&['订阅','采购'].includes(operation))add('软件'+operation);
   if(/^AI/i.test(objectName)&&operation==='订阅')add('AI订阅');
  }
  if(!buyer.test(clean)&&!limitedPlan.test(objectName))add(objectName+operation);
 }
 const service=serviceAction.exec(clean);
 if(service){
  const [,entity,verb]=service;
  const base=entity.replace(limitedPlan,'');
  add(base+verb);
  add(entity);
  add(base);
  if(limitedPlan.test(entity))result.delete(id(entity+verb));
  if(verb==='订阅'&&text.includes('取消'))add('取消订阅');
 }

 const platform=marketplace.exec(clean)?.[0];
 if(platform&&clean.startsWith(platform)){
  const rest=clean.slice(platform.length);
  const job=/^(?:跨境|海外|国际)?(?:电商|店铺|平台|卖家)?(?:选择|办理)?(收款|回款|收汇)/.exec(rest)?.[1];
  if(job){
   add(platform+job);
   if(rest.startsWith('跨境'))add('跨境收款');
   if(rest.includes('电商'))add(rest.startsWith('跨境')?'跨境电商收款':'电商收款');
  }
 }
 // Money paid *by* an overseas client is collection by the reader.
 if(buyer.test(clean)){
  if(/海外|境外/.test(clean))add('海外客户付款');
  add('外贸收款');
  add('跨境收款');
 }else{
  const market=marketJob.exec(clean);
  if(market){
   const [,region,subject,verb]=market;
   add(subject+verb);
   if(/^(?:收款|付款|支付|回款|收汇|采购|用工)$/.test(verb))add(region+verb);
   if(verb==='出口退税')add(verb);
  }
 }
 // Drop a role qualifier only when the remaining task has an independent
 // meaning. Splitting by character count corrupts entity and product names.
 const compact=clean.replace(/^企业(?=海外|境外|全球|跨境)/,'').replace(qualifiedAction,'$1$2');
 if(compact!==clean)add(compact);
 if(/^(海外|境外|全球|跨境)(?:员工管理|用工)$/.test(compact)){
  add('海外用工');add('跨境用工');
 }
 for(const term of adjacent.get(id(compact))||[])add(term);
 return [...result.values()];
}
