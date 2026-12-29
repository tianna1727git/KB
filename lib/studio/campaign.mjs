import {isQuoteOnly,quoteReason} from './campaign-intent.mjs';
import {aiPayments} from './brands.mjs';
import {sourcing} from './sourcing-editorial.mjs';
export const key=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
// If the model omits a term, don't assign every article the first search.
export function seedForTopic(seeds,title){
 if(seeds.length===1)return seeds[0];
 const text=key(title);
 return seeds.filter(s=>text.includes(key(s))).sort((a,b)=>key(b).length-key(a).length)[0];
}
// Keep research data intact. A platform lookup, merchant setting or a bare
// currency pair is not a buyer task, even when it has a high traffic estimate.
export function coreRejection(word,topic){
 const term=key(word).replace(/[\u200b-\u200d\ufeff]/g,'');
 if(!/[a-z0-9\u3400-\u9fff]/.test(term))return '缺少有效关键词';
 if((/招聘/.test(term)&&!/招聘|雇佣|用工|人力资源|员工|人才/.test(key(topic)))||/登录|登陆入口|官网入口|官方网站|下载|网址|https?:\/\/|^(?:阿里巴巴)?批发网(?:官网)?$/.test(term))return '导航或下载';
 if(/^1688(?:批发|货源)$/.test(term))return '泛采购场景';
 if(/^(?:阿里巴巴)?1688(?:\.com|阿里巴巴)?(?:(?:采购|批发|采购批发|货源)?(?:网|平台|网站|市场|官网|首页|入口|app|下载))?$/.test(term))return '平台泛词';
 if(/起批量|起订量|起批数|起订数|最低起批|最小起订/.test(term))return '平台起批设置';
 if(isQuoteOnly(term,topic)||/^(?:实时|最新|今日|即时)?(?:汇率|外汇行情|汇率走势|汇率查询|汇率走势图)$/.test(term))return '汇率行情';
 const pair=term.replace(/人民币|美元|美金|港币|港元|欧元|日元|英镑|澳元|cnh|cny|rmb|usd|hkd|eur|gbp|jpy|aud/g,'#');
 return /^(?:最新|实时|今日)?(?:(?:离岸|在岸)?#(?:\([a-z#]+\))?(?:兑|对|兑换|换|转|[-/_])?){2}(?:汇率|离岸价|牌价|中间价|走势|行情|实时|今日|最新|查询|图|k线)*$/.test(pair)?'汇率行情':'';
}
export const invalidCore=(word,topic)=>!!coreRejection(word,topic);
export function screenCoreRows(rows,topic){
 return rows.map(row=>{
  const reason=coreRejection(row.keyword,topic);
  if(!reason)return row;
  return {...row,fit:{...row.fit,grade:'D',audienceMatch:false,
   reason:reason==='汇率行情'?quoteReason:reason+'，不作为品牌业务需求的依据。'}};
 });
}
export function validateSeeds(raw,limit=6){
 if(!Array.isArray(raw)||!raw.length||raw.length>limit||raw.some(s=>typeof s!=='string'||!key(s)||s.length>80||/[\n\r、，,]/.test(s)))return null;
 return new Set(raw.map(key)).size===raw.length?raw.map(s=>s.trim()):null;
}
// Keep complete personas on the saved campaign, but limit the model's input
// to the fields that distinguish readers' search and purchase decisions.
export function readerHints(readers){
 return readers.map(({id,name,title,goals,challenges,decisionCriteria})=>({
  id,name,title,goals:goals?.slice(0,160),challenges:challenges?.slice(0,160),decisionCriteria:decisionCriteria?.slice(0,160)
 }));
}
// A broad campaign may not contain a product's exact name. These describe
// reader tasks only; the term must still match the site's own product index.
const tasks=[
 [/收款|回款|收汇/,'核对收款渠道、账户选择和回款条件。'],
 [/跨境付[款费]|跨境支付|采购|货款|供应商|批量付|全球付款/,'区分平台订单支付和供应商付款，核对适用的付款方式。'],
 [/换汇|汇损|汇兑|结汇|币种转换|货币兑换|外币兑换|优汇/,'核对兑换币种、时间和费用对实际到账金额的影响。'],
 [/出口退税|退税服务/,'核对退税适用条件和所需材料。'],
 [/vat|增值税/,'核对税款支付场景和所需凭证。']
];
export function recommend({topic,brand,index,history,titles,ideas,published=[],readers=[]}){
 const metrics=new Map();
 for(const report of history)for(const row of report?.demand?.keywords||[]){
  const k=key(row.keyword);
  if(metrics.has(k))continue;
  const read=f=>{
   const v=row.metrics?.baidutrafficwords?.[f]??row.metrics?.longkeyword?.[f];
   return v!=null&&String(v).trim()&&Number.isFinite(+v)&&+v>=0?+v:null;
  };
  metrics.set(k,{pc:read('pcSearchVolume'),mobile:read('mobileSearchVolume')});
 }
 const pool=new Map(),scope=key(topic);
 const suggestions=Array.isArray(ideas)?ideas.slice(0,10):[];
 const names=[brand.name,brand.localName,...String(brand.aliases||'').split(/[,，、]/)].map(key).filter(Boolean);
 const direct='1688跨境直采',fx='优汇解决方案';
 const sourcingCampaign=sourcing(scope)&&names.some(n=>n==='payoneer'||n==='派安盈')&&index.some(p=>p.title===direct);
 const verified=p=>!!p&&(p.priority===0&&!!p.url||!!p.source);
 function inScope(p,k,task){
  if(sourcingCampaign){
   if(p.title===direct)return sourcing(k)||k.includes('直采');
   if(p.title===fx)return /1688|直采|采购|汇损|汇兑损失/.test(k);
   return p.match(scope);
  }
  // Card-use topics may omit the product name. Still require the term to
  // match an indexed card product and never infer platform acceptance.
  if(/刷卡|绑卡|卡支付|卡付款/.test(scope)&&/随心付|payoneercards?/.test(key(p.title))&&verified(p))return true;
  return !!task||names.includes(scope)||p.match(scope)||scope.includes(key(p.title))||scope.length>=2&&k.includes(scope);
 }
 // A service name proposed by the model is not evidence. Use the configured
 // site's term matcher or a brand knowledge source, not the model's label.
 function add(word,reason,{service,secondary=false,reader=false}={}){
  if(!validateSeeds([word])||invalidCore(word,topic))return;
  const k=key(word);
  // A campaign name describes scope. It is never an implicit search query,
  // even when a model echoes the name or it matches a product.
  if(k===scope||pool.has(k))return;
  const task=tasks.find(([pattern])=>pattern.test(scope)&&pattern.test(k));
  const matches=index.filter(p=>service?p.title===service:p.match(k)&&inScope(p,k,task));
  const product=matches.find(verified)||matches[0];
  if(!product)return;
  const hit=titles.find(t=>key(t).includes(k));
  const subject=!hit&&published.find(entry=>entry.pattern.test(k));
  const coveredTitle=hit||(subject?'官网专题：'+subject.question:undefined);
  const qualified=verified(product);
  if(!qualified)reason='仅在补充站点找到关联，需核实目标市场是否适用。';
  else if(!reason)reason=task?.[1]||'围绕「'+word+'」核对'+product.title+'的使用场景和操作要求。';
  if(hit)reason+='官网已有相近标题，建议先核对原文。';
  else if(subject)reason+='官网专题涉及「'+subject.name+'」，建议先核对原文。';
  // One term can serve several roles. Union validated IDs across suggestions,
  // including matches against the built-in catalogue, without multiplying points.
  const related=suggestions.filter(idea=>key(idea?.word)===k);
  const readerIds=readers.filter(r=>related.some(idea=>Array.isArray(idea?.readerIds)&&idea.readerIds.includes(r.id))).map(r=>r.id);
  const fits=readers.length?readerIds.length>0:reader;
  const points=qualified?(secondary?25:35)+(service?25:20)+(fits?10:0):0;
  pool.set(k,{word:word.trim(),reason,...(readers.length?{readerIds}:{}),product:product?.title,url:product?.url,source:product?.source,coveredTitle,coveredURL:subject?.url,
   points,label:!qualified?'待验证':secondary?'相关':'优先推荐',pc:null,mobile:null,...metrics.get(k)});
 }
 const purchase='核对跨境卖家如何用海外回款支付 1688 采购订单。';
 if(sourcingCampaign){
  add(direct,purchase,{service:direct});
  add('1688采购付款','比较直接支付订单与向供应商银行账户付款的区别。',{service:direct});
  add('1688批量付款','多笔采购订单如何集中支付，付款前要核对哪些信息？',{service:direct});
  add('1688采购换汇','核算采购前将外币换为离岸人民币的成本，比较不同换汇安排。',{service:fx});
  add(brand.localName+'1688直采','核对香港企业账户的开通条件和采购付款流程。',{service:direct});
  add('汇兑损失','可拓展为采购换汇成本问题，需结合订单和币种。',{service:fx,secondary:true});
  add('离岸人民币','可作为采购结算币种的辅助词，需结合 1688 付款场景。',{service:direct,secondary:true});
 }
 for(const idea of suggestions){
  add(idea?.word,'',{reader:idea?.readerFit===true});
 }
 // Keep distinct reader tasks available when none of the suggested searches
 // survive screening. These are research questions, not claims of acceptance.
 if(![...pool.values()].some(r=>r.label==='优先推荐')&&aiPayments.test(scope)&&
    index.some(p=>verified(p)&&key(p.title)==='ai平台支付'&&p.match(scope))){
  add('AI工具订阅支付','比较订阅付款方式，核对绑卡和续费条件。');
  add('AI订阅扣款失败','了解订阅扣款失败时应先检查哪些设置。');
  add('AI订阅账单核对','核对团队席位、用量和实际扣款金额。');
 }
 const rows=[...pool.values()],eligible=r=>r.label==='优先推荐';
 const peak=Math.max(1,...rows.filter(eligible).map(r=>r.pc||0));
 for(const r of rows)r.score=Math.round(r.points+(eligible(r)?30*Math.log1p(r.pc||0)/Math.log1p(peak):0));
 return rows.sort((a,b)=>b.score-a.score);
}

export async function collectSeeds(seeds,query){
 const batches=[];
 for(let i=0;i<seeds.length;i+=2){
  const pair=await Promise.allSettled(seeds.slice(i,i+2).map(s=>query(s)));
  for(const r of pair)batches.push(r.status==='fulfilled'?r.value:{failures:['查询失败']});
 }
 return mergeSeedBatches(seeds,batches);
}

export function mergeSeedBatches(seeds,batches){
 const merged=new Map(),serps=new Map(),failures=[];
 const coverage=batches.map((batch,i)=>{
  const seed=seeds[i];
  for(const row of batch.keywords||[]){
   const k=key(row.keyword);
   const old=merged.get(k);
   merged.set(k,{keyword:old?.keyword||row.keyword,metrics:{...row.metrics,...old?.metrics},
    sources:[...new Set([...(old?.sources||[]),...row.sources])],seeds:[...new Set([...(old?.seeds||[]),seed])]});
  }
  for(const result of batch.serp?.results||[])serps.set(key(result.keyword),result);
  for(const msg of batch.failures||[])failures.push(seed+'：'+msg);
  return {seed,count:batch.keywords?.length||0,partial:!!batch.failures?.length};
 });
 const results=[...serps.values()].sort((a,b)=>Number(seeds.includes(b.keyword))-Number(seeds.includes(a.keyword)));
 return {state:merged.size?'available':'unavailable',estimated:true,keywords:[...merged.values()],coverage,failures,
  queriedAt:new Date().toISOString(),serp:{state:results.length?'available':'unavailable',queryCount:batches.reduce((n,b)=>n+(b.serp?.queryCount||0),0),results,failures}};
}

export function balanced(rows,seeds){
 if(!seeds?.length)return rows;
 const buckets=seeds.map(seed=>rows.filter(r=>r.seeds?.includes(seed)));
 const ordered=new Set();
 for(let i=0;i<32;i++)for(const bucket of buckets)if(bucket[i])ordered.add(bucket[i]);
 return [...new Set([...ordered,...rows])];
}
