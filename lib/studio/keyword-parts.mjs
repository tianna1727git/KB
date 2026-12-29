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
// Keep word boundaries in “Amazon US”, without requiring a space between
// a Chinese platform name and an adjacent region or service abbreviation.
export const marketplace=/亚马逊|阿里巴巴国际站|阿里巴巴|速卖通|虾皮|沃尔玛|(?<![0-9])1688(?![0-9])|(?<![a-z0-9])(?:Amazon|Alibaba\.com|AliExpress|Shopify|Shopee|Lazada|eBay|Temu|TikTok ?Shop|TikTok|Walmart)(?![a-z0-9])/i;
// A workspace brand can be joined to an English marketplace in a
// Campaign title. Only open a boundary before a complete known name.
export function marketText(value){
 const text=readable(value);
 const prefix=payo.find(p=>text.toLowerCase().startsWith(p.toLowerCase())&&
  marketplace.exec(text.slice(p.length))?.index===0);
 return prefix?text.slice(prefix.length):text;
}
export const platformName=word=>marketplace.exec(marketText(word))?.[0];
export const isPlatformTerm=word=>!!word&&platformName(word)===readable(word);
// Match platform aliases for relevance only. Metrics always use the search string.
const aliases=new Map([['亚马逊','amazon'],['速卖通','aliexpress'],['虾皮','shopee'],
 ['沃尔玛','walmart'],['阿里巴巴','1688'],['阿里巴巴国际站','alibaba.com'],['tiktokshop','tiktok']]);
export function platformKeys(value){
 const names=marketText(value).match(new RegExp(marketplace.source,'gi'))||[];
 return new Set(names.map(name=>aliases.get(id(name))||id(name)));
}
export function outsidePlatforms(allowed,value){
 if(!allowed.size)return false;
 for(const p of platformKeys(value))if(!allowed.has(p))return true;
 return false;
}

// A payment verb or a suffix alone is not a meaningful query. Preserve a
// complete entity + action phrase such as ChatGPT订阅 or 供应商付款.
const action=/^(.{2,24}?(?:订阅|绑卡|刷卡|续费|充值|收款账户|收款请求|付款请求|收款|付款|支付|打款|回款|收汇|直采|采购|换汇|提现|对账|账户互转|开通|开户|注册))(?:手续费|费用|条件|申请|支持币种|入账限制|到账时间|流程|方式|方法|步骤|多少钱|失败|条款|币种|时间|限制|指南|攻略|绑定|开通|怎么|如何|怎样|需要|可以|是否|能否)/;
const question=/怎么|如何|怎样|什么|哪些|哪个|多少|多久|是否|能否|[吗呢么？?]$/;
// “多种付款方式” is a complete object; cutting off 方式 leaves a dangling
// quantifier. Currency, channel and batch qualifiers such as 多币种 and
// 多笔 are complete in their own right. Don't treat names like 拼多多 as 多.
const taskVerb=/(?:收款账户|收款请求|付款请求|请求付款|收款|回款|收汇|提现|订阅|续费|采购|充值|付款|打款|支付|对账|换汇|招聘|入职|用工|雇佣|发薪|员工管理|薪酬管理|报税|退税|考试|报考|培训|选型|部署|开店|入驻|物流|仓储|运输|投放)/;
const dangling=/(?:多种|多个|多类|若干|各类|不同|(?:^|支持|提供|接受|可选|使用|允许|通过|开通|接入|实现|兼容|选择|采用|企业|商家|平台|商户|账单)多)(?:收款|付款|支付|打款|回款|收汇|换汇|订阅|充值|采购|招聘|入职|雇佣|用工|部署|报税|发薪)$/;
export const isIncompleteTask=value=>dangling.test(id(value));
// A method can qualify another task, e.g. “银行卡付款方式收款”.
// The method is not a separate expense. Keep named entities but don't
// truncate before the governing task or expand from that false head.
const embeddedMethod=new RegExp('(?:'+taskVerb.source+'|刷卡|绑卡|扣款)(?:方式|方法|流程|步骤|渠道|手段|模式|路径)'+
 '(?:的|来|进行|实现|完成|办理|用于)?(?:'+taskVerb.source+'|收单|收取|入账|接收款项|退款|发薪|开票)');
export function researchParts(word,brand){
 const text=readable(word);
 if(!text||text.length>80||/https?:|[\n\r,，、]/i.test(word))return [];
 const parts=new Map();
 const add=value=>{
  const k=id(value);
  if(k.length>=2&&k!==id(text)&&!parts.has(k)&&!question.test(k)&&!dangling.test(k))parts.set(k,value);
 };
 const own=brandNames(brand).find(b=>entityHit(text,b)?.index===0);
 const body=own?text.slice(entityHit(text,own)[0].length).trim():text;
 if(own)add(own);
 if(own&&isBrandTerm('Payoneer',brand)&&/^随心付(?!款)/.test(body)){
  add('随心付');
  return [...parts.values()];
 }
 const platform=marketplace.exec(body)?.[0];
 if(embeddedMethod.test(body)){
  if(platform&&body.startsWith(platform))add(platform);
  const service=serviceAction.exec(body);
  if(service)add(service[1]);
  return [...parts.values()];
 }
 if(platform&&body.startsWith(platform)){
  add(platform);
  const task=body.slice(platform.length);
  if(/^采购(?:怎么|如何|怎样)?(?:付款|支付)(?!请求|人|方(?!式))/.test(task)){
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
 ['跨境物流',['国际物流','跨境运输']],
 ['跨境广告投放',['海外广告投放','出海广告投放']],
 ['广告账户充值',['广告充值','广告费支付']],
 ['换汇成本',['汇兑损失','汇损']],
 ['汇兑损失',['汇损','汇率风险']],
 ['海外软件',['软件采购','软件订阅']],
 ['软件订阅',['海外软件','订阅管理']],
 ['ai订阅',['软件订阅','AI工具订阅']],
 ['订阅续费',['自动续费','取消订阅','订阅管理']],
 ['全球员工管理',['海外用工','海外招聘','全球薪酬管理']],
 ['海外用工',['海外雇佣','海外招聘','跨境用工']],
 ['海外雇佣',['海外用工','跨境用工']],
 ['海外薪酬管理',['薪酬管理','海外用工']],
 ['海外招聘',['海外用工','跨国招聘']],
 ['海外入职',['海外员工入职','入职流程']],
 ['全球发薪',['海外发薪','跨境发薪']],
 ['海外发薪',['全球发薪','海外工资发放']],
 ['出口退税',['出口退税流程','出口退税申报','出口退税条件']]
]);
const bare=/^(?:订阅|续费|充值|采购|付款|支付|收款|回款|收汇|换汇|结汇|提现|直采|开通|开户|注册|绑卡|扣款|服务|方案|解决方案|平台|账户|账号|企业|公司|客户|员工|API|AI)$/i;
// A request to be paid is not a payment to the service. A payer/payee
// label or a subscriber count is not itself a transaction either.
const serviceAction=/^([a-z][a-z0-9.+#-]*(?: [a-z0-9.+#-]+){0,4})(订阅|续订|续费|充值|付费|采购|收款账户|付款请求|收款请求|请求付款|支付|收款|付款|注册|开户|绑卡|扣款|认证|报考|报名|考试|培训|选型|部署|迁移|集成|开店|入驻)(?=$|服务|手续费|扣费|自动续费|费用|成本|价格|条件|时间|流程|步骤|方式|失败|异常|绑定|教程|指南|多少钱|需要|支付方式|付款方式)/i;
const reversedAction=/^(注册|报名|报考|续费|订阅|购买)([a-z][a-z0-9.+#-]*(?: [a-z0-9.+#-]+){0,4})$/i;
const limitedPlan=/ (?:plus|pro|premium|team|enterprise)$/i;
const prefix=/^(?:使用|通过|取消|购买|开通|订阅(?!续费))+/;
const buyer=/^(?:外贸(?:企业)?|出口商|海外|境外|全球|国际|跨境)(?:海外|境外)?客户(?:付款|支付)(?!请求|人|方(?!式))/;
const qualifiedAction=/^(海外|境外|全球|跨境)(?:员工|团队|人员|电商)(薪酬管理|招聘|雇佣|用工)$/;
const marketJob=/^(外贸|海外|境外|跨境|国际|全球)(?:企业(?=B2[BC]))?(B2B|B2C|电商平台|电商|独立站|供应商|软件|企业|平台)(收款|付款|支付|回款|收汇|采购|出口退税|批量付款|雇佣|招聘|用工|打款)(?:方式|服务|平台|管理|成本|方案|机会|增长)?$/i;
const namedJob=/^(.{2,18}?)(收款账户|收款|回款|订阅|采购|发薪|员工管理|薪酬管理|招聘|用工|雇佣|入职|报税|退税|认证|报考|考试|选型|部署|入驻|开店)(?:服务|平台|条件|步骤|攻略|成本|换汇成本|费用|流程|方案|指南|方式|周期|如何|怎么|需要|$)/;
const shortObject=/^(?:海外软件|境外软件|企业软件|跨境电商|独立站|AI工具|AI软件|AI模型|AI平台|外贸企业|供应商|电商平台)$/i;

// Resolve only two explicit entities or two explicit tasks. Never cross-join
// every platform in the campaign with every action in a generated cluster.
const taskSuffix=/(?:手续费|费用|流程|周期|方式|成本|合规风险|风险|绑定)$/;
const taskParts=new RegExp('^(.{2,26}?)('+taskVerb.source+')$');
const entityName=s=>isPlatformTerm(s)||!bare.test(s)&&/^[a-z][a-z0-9.+#-]*(?: [a-z0-9.+#-]+){0,4}$/i.test(s);
const relatedVerbs=[
 ['收款账户','收款','回款','收汇','提现','对账'],['采购','订阅','续费'],
 ['招聘','用工','雇佣','入职','薪酬管理','发薪'],['报税','退税'],['报考','考试','培训'],['选型','部署'],['开店','入驻'],
 ['物流','仓储','运输']
];
function taskOf(text){
 // Remove 手续费 before matching 续费 so a fee never creates a renewal.
 // In “A与B订阅付款” the common action is 订阅, not 付款 on an entity
 // called “B订阅”. Keep fees, payment requests and other roles distinct.
 const match=taskParts.exec(text.replace(taskSuffix,'').replace(/订阅(?:支付|付款)$/,'订阅'));
 if(!match)return;
 const [,name,verb]=match;
 if(isIncompleteTask(match[0]))return match[0]===text?undefined:[name,text.slice(name.length)];
 const platform=marketplace.exec(name)?.[0];
 if(platform&&name.startsWith(platform)&&/^(?:收款账户|收款|回款|收汇)$/.test(verb)&&
    /^(?:跨境|海外|国际)?(?:电商|店铺|平台|卖家)?$/.test(name.slice(platform.length)))
  return [platform,verb];
 return [name,verb];
}
function pairedTasks(text){
 const pair=text.split(/[与和及]/);
 if(pair.length!==2)return;
 const [a,b]=pair,first=taskOf(a),second=taskOf(b),shared=b.replace(taskSuffix,'');
 // A shared subject only applies to compatible verbs, e.g. 采购与订阅.
 let tasks;
 if(first&&second)tasks=[first,second];
 else if(first&&!/^(?:向|给|从)|(?:客户|供应商|买家|卖家)$/.test(first[0])&&
    (relatedVerbs.some(group=>group.includes(first[1])&&group.includes(shared))||
     /^(?:跨境|海外|全球|外贸|企业|国际)$/.test(first[0])&&
     /^(?:收款|付款)$/.test(first[1])&&/^(?:收款|付款)$/.test(shared)))
  tasks=[first,[first[0],shared]];
 else if(!first&&second&&entityName(a)&&entityName(second[0])&&
    !!platformName(a)===!!platformName(second[0])&&
    /api$/i.test(a)===/api$/i.test(second[0]))tasks=[[a,second[1]],second];
 if(!tasks)return;
 return [...tasks.map(([name,verb])=>name.replace(limitedPlan,'')+verb),
  ...tasks.map(([name])=>name).filter(entityName)];
}

// Screen whole, explicit tasks separately when one proposal combines
// different entities or actions. Do not salvage fragments of invalid input.
export function separateTasks(word,brand){
 if(typeof word!=='string'||word.length>80||/[\n\r,，、;；<>]|https?:/i.test(word)||
    brandMatch(word,brand)||brand?.products?.some(p=>entityHit(readable(word),p)))return [];
 return pairedTasks(readable(word))?.slice(0,2)||[];
}

// A brief can list more than two independent jobs. Accept an explicit list
// only if each clause is itself complete. Never infer a Cartesian product.
export function campaignJobs(topic,brand){
 const brief=readable(topic).replace(/^.{1,40}[:：]/,'');
 if(!brief||brandMatch(brief,brand)||/[\n\r<>]|https?:/i.test(topic))return [];
 const pair=separateTasks(brief,brand);
 if(pair.length)return pair;
 const clauses=brief.split(/[、，,;；和与及]/).map(s=>s.trim());
 if(clauses.length<2||clauses.length>12||clauses.some(c=>!taskOf(c)))return [];
 return clauses;
}

// Strip a qualifier only from a complete task. For instance, fees qualify
// a supplier payment; "账户" in a named receiving account is not a qualifier.
function compactTask(text){
 if(/[和与及]/.test(text))return text;
 const exchange=/^(?:企业|公司|跨境|海外|境外)?(换汇成本|汇兑损失)(?:核算|计算|分析)?$/.exec(text);
 if(exchange)return exchange[1];
 const task=taskOf(text)?.join('')||text;
 // Keep 向/给 before 客户 and 平台: losing them can reverse the payer.
 return task.replace(/^(?:(?:外贸|跨境|海外|出口)?(?:企业|公司|卖家))?(?:向|给)(?=(?:海外|境外|国外|国内)?供应商(?:打款|付款|支付)$)/,'')
  .replace(/^企业(?=海外|境外|全球|跨境)/,'').replace(qualifiedAction,'$1$2');
}

export function discoverParts(word,brand,context={}){
 if(typeof word!=='string'||word.length>80||/https?:|[\n\r,，、;；]/i.test(word))return [];
 const text=readable(word);
 if(!text)return [];
 const result=new Map(),original=id(text);
 function add(value){
  const label=readable(value),k=id(label);
  if(k.length>=2&&k!==original&&!result.has(k)&&!bare.test(k)&&!question.test(k)&&!dangling.test(k)&&
     !/降低|减少|选择|办理|需要|使用|通过/.test(k))result.set(k,label);
 }
 const own=brandMatch(text,brand);
 const products=(context.products||brand?.products||[]).map(readable)
  .map(name=>name.replace(/解决方案$/,'')).filter(name=>id(name).length>=2&&!bare.test(name));
 const product=products.sort((a,b)=>b.length-a.length).find(p=>entityHit(text,p)&&
  !(p==='随心付'&&text.includes('随心付款')));
 if(own)add(own);
 if(product)add(product);
 const phrase=text.replace(/^(?:请问|怎么|如何|怎样)+/,'').replace(/[?？]$/,'');
 const body=phrase.replace(/^(?:(?:企业|公司|团队|卖家)(?:如何|怎么|怎样))?(?:降低|减少|选择|办理|开通|管理)/,'')
  .replace(prefix,'');
 // Match the complete entity and an actual action from this expression.
 // Preserve multi-word names (GitHub Copilot), token boundaries and acronyms.
 const company=own&&entityHit(body,own);
 const object=company?.index===0?body.slice(company[0].length).trim():body;
 const clean=object.replace(/怎么|如何|怎样/,'').replace(/取消订阅$/,'订阅');
 // A compound subject can express two complete, disjoint tasks. Do not
 // detach a shared verb or split the words within a configured entity.
 const pair=!product&&!own&&pairedTasks(clean);
 if(pair){
  pair.forEach(add);
  return [...result.values()];
 }
 if(!own&&!product&&/[与和]/.test(clean))return [];
 for(const part of researchParts(body,brand))add(part);
 if(own)for(const alias of brandNames(brand))if(id(alias)!=='payo')add(alias);
 if(embeddedMethod.test(clean))return [...result.values()];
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
  const job=/^(?:跨境|海外|国际)?(?:电商|店铺|平台|卖家)?(?:选择|办理)?(收款|回款|收汇)(?!请求|人|方(?!式))/.exec(rest)?.[1];
  if(job){
   add(platform+job);
   if(rest.startsWith('跨境'))add('跨境收款');
   if(rest.includes('电商'))add(rest.startsWith('跨境')?'跨境电商收款':'电商收款');
  }
 }
 // Money paid *by* an overseas client is collection by the reader.
 const compact=compactTask(clean);
 if(buyer.test(clean)){
  if(/海外|境外/.test(clean))add('海外客户付款');
  add('外贸收款');
  add('跨境收款');
 }else{
  const market=marketJob.exec(compact);
  if(market){
   const [,region,subject,verb]=market;
   add(subject+verb);
   if(/^(?:收款|付款|支付|回款|收汇|采购|用工)$/.test(verb))add(region+verb);
   if(verb==='出口退税')add(verb);
  }
 }
 // Drop a role qualifier only when the remaining task has an independent
 // meaning. Splitting by character count corrupts entity and product names.
 if(compact!==clean&&!limitedPlan.test(service?.[1]||''))add(compact);
 if(/^(海外|境外|全球|跨境)(?:员工管理|用工)$/.test(compact)){
  add('海外用工');add('跨境用工');
 }
 for(const term of adjacent.get(id(compact))||[])add(term);
 return [...result.values()];
}
