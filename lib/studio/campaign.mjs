import {isQuoteOnly} from './campaign-intent.mjs';
export const key=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
export function validateSeeds(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>6||raw.some(s=>typeof s!=='string'||!key(s)||s.length>80||/[\n\r、，,]/.test(s)))return null;
 return new Set(raw.map(key)).size===raw.length?raw.map(s=>s.trim()):null;
}
export function recommend({topic,brand,index,history,titles,ideas}){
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
 const pool=new Map();
 function add(word,reason,association='',fit=0){
  if(!validateSeeds([word])||isQuoteOnly(word,topic)||!key(word).match(/[a-z0-9\u3400-\u9fff]/i))return;
  const k=key(word),product=index.find(p=>p.match(k))||index.find(p=>association&&p.title===association);
  const direct=product?.match(k);
  const relevance=key(topic).includes(k)?25:association?22:16;
  const opportunity=titles.length&&!titles.some(t=>key(t).includes(k))?10:0;
  const points=(direct?35:product?25:0)+relevance+fit+opportunity;
  if(pool.has(k)&&pool.get(k).points>=points)return;
  pool.set(k,{word:word.trim(),reason,product:product?.title,url:product?.url,points,pc:null,mobile:null,...metrics.get(k)});
 }
 add(topic,'沿用输入主题，核对完整表达的搜索需求。');
 if(/1688/.test(topic)&&index.some(p=>p.title==='1688跨境直采')){
  add('1688','覆盖平台入口词，需筛除登录、导航等泛需求。','1688跨境直采');
  add('汇兑损失','了解跨币种采购中的换汇成本。','优汇解决方案');
  add('离岸人民币','核对采购结算币种与换汇需求。','优汇解决方案');
  add('供应商付款','从采购方角度研究货款支付方式。','全球付款');
  add(brand.localName,'了解品牌与采购场景的关联。','1688跨境直采');
 }
 for(const idea of Array.isArray(ideas)?ideas.slice(0,10):[]){
  if(typeof idea?.reason==='string'&&idea.reason.trim())add(idea.word,idea.reason.trim().slice(0,68),index.some(p=>p.title===idea.service)?idea.service:'',idea.readerFit===true?10:0);
 }
 const rows=[...pool.values()],peak=Math.max(1,...rows.map(r=>r.pc||0));
 for(const r of rows){
  r.score=Math.round(r.points+20*Math.log1p(r.pc||0)/Math.log1p(peak));
  r.label=!r.product?'待验证':r.score>=60?'优先推荐':'相关';
 }
 return rows.sort((a,b)=>Number(!!b.product)-Number(!!a.product)||b.score-a.score);
}

export async function collectSeeds(seeds,query){
 const batches=[];
 for(let i=0;i<seeds.length;i+=2){
  const pair=await Promise.allSettled(seeds.slice(i,i+2).map(s=>query(s)));
  for(const r of pair)batches.push(r.status==='fulfilled'?r.value:{failures:['查询失败']});
 }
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
