import {coverage,gaps,sourcing} from './sourcing-editorial.mjs';

export function official(value){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.port||u.password||u.username||!['payoneer.cn','www.payoneer.cn'].includes(u.hostname))return '';
    u.hash='';
    for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key))u.searchParams.delete(key);
    return u.href;
  }catch{return '';}
}
export const canonical=url=>url.replace('https://www.','https://').replace(/\/$/,'');
const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const headline=s=>clean(String(s||'').replace(/[|｜]\s*(?:payoneer|派安盈).*$/i,''));
const pairs=s=>new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2)));
// The same inventory is checked against every proposal and again after edits.
const indexed=new WeakMap();
function prepare(page){
  const {title,url,excerpt}=page;
  const prev=indexed.get(page);
  if(prev&&prev.title===title&&prev.url===url&&prev.excerpt===excerpt)return prev;
  const safe=official(url);
  if(!safe)return;
  const text=headline(title);
  const value={title,url,excerpt,safe,id:canonical(safe),text,grams:pairs(text),body:clean(excerpt)};
  indexed.set(page,value);
  return value;
}
function similarity(left,right){
  if(Math.min(left.size,right.size)<5)return 0;
  let common=0;
  for(const p of left)if(right.has(p))common++;
  return 2*common/(left.size+right.size);
}
// A shared product or currency alone does not imply a shared reader task.
const tasks=[/失败|异常|排查/,/对账|核对账单|核对.{0,6}记录/,/限额|上限|预算/,/注销|关闭/,/材料|资料|证件/,/多久|时效|时间/,/费用|成本|收费|手续费|汇损|汇兑损失/,
  /开通|开户|申请|注册/,/区别|区分|对比|怎么选|如何选/,/是什么|什么意思/,/步骤|操作|实操|流程/];
const task=title=>tasks.findIndex(re=>re.test(title));
const operation=title=>gaps.findIndex(g=>g.pattern.test(title));
const decisions={
  '账户选型':/怎么选|如何选|挑选|选型|选择|评估/,
  '备货周转':/备货|交期|补货|周转/,
  '结算币种':/是什么|区别|区分|差异|为什么|为何|对比/,
  '换汇成本':/成本|汇损|汇兑损失|节省|怎么省|费用|手续费/,
  '付款方式':/怎么付|如何付|怎么选|选择|对比|比较|适用场景/,
  '开通资格':/谁能|哪些(?:卖家|企业|账户)|条件|资格|适合|准入/
};

export function pageType(url){
  const path=official(url)&&new URL(url).pathname;
  if(/^\/(?:products?|solutions?|services?|marketplace)\//i.test(path))return '产品与专题';
  if(/^\/(?:product-guides?|guides?)\//i.test(path))return '产品指南';
  if(/^\/(?:faqs?|help|support)\//i.test(path))return '常见问题';
  if(/^\/(?:blogs?|articles?)\//i.test(path))return '博客';
  if(/^\/(?:customer-stories|cases?)\//i.test(path))return '客户案例';
  return '官网页面';
}

export function matchPages(article,pages,keyword='',opportunity=null){
  const title=headline(article.title),query=pairs(title),action=task(title),op=operation(title);
  const keys=[...new Set(article.keywords.split(/[、,，\n]/).map(clean))]
    .filter(k=>k.length>=3&&!/^(1688|派安盈|payoneer|跨境电商|供应商)$/.test(k));
  const known=new Map();
  if(sourcing([keyword,title,article.keywords].join(' '))){
    const direct=coverage.filter(x=>x.pattern.test(title));
    for(const x of direct.length?direct:coverage.filter(x=>x.pattern.test(article.keywords)))known.set(canonical(x.url),x);
  }
  const pool=new Map();
  for(const page of pages){
    const entry=prepare(page);
    if(entry&&!pool.has(entry.id))pool.set(entry.id,entry);
  }
  for(const [id,x] of known)if(!pool.has(id))pool.set(id,prepare({url:x.url,title:x.question,excerpt:''}));
  // A ranking URL suggests where to look; it does not prove that the page
  // answers the article's question. Never substitute the title of the draft.
  const ranked=canonical(official(opportunity?.url));
  const first=opportunity?.history?.[0];
  const fromRank=[...(first?.results||[]),{url:opportunity?.url}];
  const found=new Set();
  for(const row of fromRank){
    const url=official(row.url),id=canonical(url);
    if(!url)continue;
    found.add(id);
    if(!pool.has(id))pool.set(id,prepare({title:row.title||new URL(url).pathname,url,excerpt:''}));
  }
  const results=[];
  for(const [url,page] of pool){
    const t=page.text,exact=!!title&&title===t;
    const subject=known.get(url);
    const close=similarity(query,page.grams);
    const decision=subject?.pattern.test(title)&&op===-1&&decisions[subject.name]?.test(title);
    const same=exact||decision||close>=0.72&&action===task(t)&&op===operation(t);
    // A shared name, topical catalogue entry or body mention alone is not a collision.
    const differentTask=action>=0&&task(t)>=0&&action!==task(t)||op>=0&&operation(t)>=0&&op!==operation(t);
    const ambiguous=!same&&close>=0.5&&!differentTask;
    const hit=keys.find(k=>t.includes(k));
    const mention=keys.find(k=>page.body.includes(k));
    const rankedHere=found.has(url);
    if(!same&&!subject&&close<0.5&&!hit&&!mention&&!rankedHere)continue;
    const reason=exact?'标题一致':decision?'已覆盖「'+subject.name+'」问题':same?'标题和读者需求高度相近':
      rankedHere?'此页已出现在该词的搜索结果中':subject?'专题相关：'+subject.name:close>=0.5?'标题相近':hit?'标题包含「'+hit+'」':'正文提及「'+mention+'」';
    const score=(exact?1000:same?500+close:rankedHere?200:close>=0.5?100+close:subject?50:hit?10:1)+(ranked===url?50:0);
    results.push({url:page.safe,title:page.title,excerpt:page.excerpt,score,covered:same,ranked:rankedHere,ambiguous,
      reason});
  }
  return results.sort((a,b)=>b.score-a.score).slice(0,5);
}

export function siteReview(article,pages,keyword='',opportunity=null){
  const matches=matchPages(article,pages,keyword,opportunity);
  const result=matches[0];
  if(!result)return {status:'none',matches,achieved:false,conflict:'',
    reason:pages.length?'当前索引未找到同题原文':'暂无官网索引，暂按新增处理'};
  const {url,title,excerpt,covered,reason}=result;
  const achieved=!!(covered&&opportunity?.achieved&&canonical(official(opportunity.url))===canonical(url));
  const contenders=matches.filter(m=>m.covered||m.ranked);
  const conflict=contenders.length>1?'多篇原文可能重叠，请选择主页面':
    covered?'':result.ranked?'已有排名页，请核对是否同题':
    matches.some(m=>m.ambiguous)?'标题相近，请核对是否同题':'';
  const evidence=achieved?'同题原文排名已达标':covered?reason:
    conflict?reason:'仅有相关内容，未匹配到同题原文';
  return {status:covered?'covered':'similar',matches,page:{url,title,excerpt},achieved,conflict,reason:evidence};
}
