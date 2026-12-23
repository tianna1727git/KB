import {publicReferenceURL} from './usage-scope.mjs';

// A linked task and its board item represent a single manuscript. Never send
// draft text, unpublished briefs or unrelated task payloads to the model.
const manuscriptSQL=`
 SELECT json_extract(i.value,'$.article.title') AS title,
  json_extract(i.value,'$.article.geo.question') AS question,
  json_extract(i.value,'$.live') AS live,
  CASE WHEN json_extract(i.value,'$.published')<>'' THEN '已发布' ELSE '已排期' END AS state
 FROM studio_records b, json_each(b.payload,'$.items') i
 WHERE b.owner=? AND b.kind='seoBoard' AND json_extract(b.payload,'$.confirmed')=1
  AND coalesce(json_extract(b.payload,'$.researchId'),'')<>?
  AND json_extract(i.value,'$.mode') IN ('新增','优化')
 UNION ALL
 SELECT coalesce(json_extract(payload,'$.selectedTitle.title'),json_extract(payload,'$.title'),
   json_extract(payload,'$.writingBrief.title'),json_extract(payload,'$.topic')),
  json_extract(payload,'$.writingBrief.plannedArticle.geo.question'),NULL,'已规划'
 FROM studio_records WHERE owner=? AND kind='task'
  AND json_extract(payload,'$.writingBrief.boardId') IS NULL
  AND coalesce(json_extract(payload,'$.geoResearchId'),'')<>?
  AND coalesce(json_extract(payload,'$.stage'),'')<>'batch'`;

const text=v=>typeof v==='string'?v.replace(/\s+/g,' ').trim():'';
const norm=v=>text(v).normalize('NFKC').toLowerCase();
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null;
function link(value){
 try{
  const u=new URL(publicReferenceURL(value));
  for(const k of [...u.searchParams.keys()])if(/^utm_|^(gclid|fbclid)$/i.test(k))u.searchParams.delete(k);
  return u.href;
 }catch{return '';}
}
const urlKey=url=>url.replace(/\/(?=\?|$)/,'');

// Term overlap is only a retrieval signal. Coverage still needs an explicit
// judgment against the actual excerpt, never a title or a similarity score.
function ranker(prompt,brand){
 const skip=new Set(['怎么','如何','哪些','什么','可以','需要','多久','是否','为什么',
  norm(brand.name),norm(brand.localName),...norm(brand.aliases).split(/[,、]/)]);
 const query=norm(prompt);
 const parts=segmenter?[...segmenter.segment(query)].filter(s=>s.isWordLike).map(s=>s.segment):
  Array.from(query.matchAll(/[a-z0-9]+|(?=([\u3400-\u9fff]{2}))/g),m=>m[1]||m[0]);
 const terms=[...new Set(parts.filter(t=>t.length>1&&!skip.has(t)))];
 function overlap(s){
  const key=norm(s);
  return terms.reduce((sum,t)=>sum+Number(key.includes(t)),0);
 }
 return row=>{
  let score=-1,excerpt='';
  for(let i=0;i<row.body.length;i+=320){
   const part=row.body.slice(i,i+450);
   const value=overlap(part);
   if(value>score){score=value;excerpt=part;}
   if(score===terms.length||i+450>=row.body.length)break;
  }
  return {...row,excerpt,rank:2*overlap(row.title+' '+row.question)+Math.max(0,score)};
 };
}

export async function geoInventory(db,uid,study,brand,pages){
 if(!uid||!study.id||study.owner&&study.owner!==uid)throw Error('请重新打开本次研究。');
 const {results}=await db.prepare(manuscriptSQL).bind(uid,study.id,uid,study.id).all();
 const rows=new Map();
 for(const item of results){
  const title=text(item.title).replace(/写作任务$/,'');
  if(!title)continue;
  const url=link(item.live),key=url?urlKey(url):'title:'+norm(title);
  const prev=rows.get(key);
  if(!prev||item.state==='已发布')rows.set(key,{title,url,question:text(item.question)||prev?.question||'',state:item.state,body:''});
 }
 const refs=study.refs||study.rows?.flatMap(row=>row.refs||[])||[];
 function officialPage(page,body){
  const url=link(page.url);
  if(!url||!brand.sites.some(s=>url.startsWith(s))||page.owner&&page.owner!==uid)return;
  const key=urlKey(url),prev=rows.get(key);
  const title=text(page.title)||prev?.title||url;
  rows.set(key,{title,url,question:prev?.question||'',state:'已发布',
   body:(prev?.body.length||0)>body.length?prev.body:body});
 }
 for(const page of pages)officialPage(page,text(page.content));
 for(const sample of study.analysis?.samples||[]){
  if(!text(sample.text)||sample.mode!=='原文节选')continue;
  const ref=refs.find(r=>r.url===sample.url);
  officialPage({...sample,url:sample.resolvedURL||sample.url,title:sample.title||ref?.title},text(sample.text));
 }
 let bodies=0;
 const existing=[...rows.values()].map(ranker(study.prompt,brand))
  .sort((a,b)=>b.rank-a.rank||Number(!!b.excerpt)-Number(!!a.excerpt)).slice(0,120)
  .map(({title,url,question,state,excerpt})=>{
   const verified=!!excerpt&&bodies++<24;
   return {title,url,question,state,verified,excerpt:verified?excerpt:''};
  });
 const published=existing.filter(r=>r.state==='已发布').length;
 return {existing,inventory:{planned:existing.length-published,published}};
}
