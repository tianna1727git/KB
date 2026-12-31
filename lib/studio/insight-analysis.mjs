// Collection is shared. What counts as a useful observation depends on the
// reader's channel, not on whether this came from a website or a feed.
const perspectives={
 seo:{
  focus:'识别搜索意图、页面覆盖和内容缺口。',
  fields:['搜索意图','页面结构','可补充的答案'],
  instruction:'区分关键词、读者任务和页面类型。核对栏目定位、目标读者和主稿型，比较同一搜索意图下的内容覆盖与证据质量。区分教学示例、行业数据、个人观点和产品说明。对照目标官网判断缺口。没有目标站正文时只列待核对项，不推断排名或搜索量。'
 },
 geo:{
  focus:'梳理用户问法、回答结构和证据缺口。',
  fields:['用户问法','回答结构','待核实依据'],
  instruction:'提取可独立回答的问题、追问、适用条件和证据位置。区分真实问法和推测，不把样本视作已被AI引用的证明，不预测提及率。'
 },
 smo:{
  focus:'发现读者痛点、表达角度和互动话题。',
  fields:['读者痛点','切入角度','互动问题'],
  instruction:'从具体场景辨认受众困惑和情绪，用适合社交平台的原创开场及互动问题回应。区分已观察到的表达与建议，不虚构用户评论、热度、点赞或转发效果。'
 }
};

export function perspectiveFor(channel){
 if(!Object.hasOwn(perspectives,channel))throw Error('请选择SEO、GEO或SMO。');
 return perspectives[channel];
}
export function analysisGuidance(channel){
 const p=perspectiveFor(channel);
 return p.focus+p.instruction+
  '信源属性与引用权限分开判断。竞品仅能说明其自身情况，不能证明派安盈的产品能力；平台和监管原文须核对市场与生效时间，媒体、专业机构的观点须与一手依据区分。'+
  '含insightSourceId的素材、学习笔记和样本只提供写作思路。仅学习的资料不得作为事实依据、署名引用或外链。可引用也须先核对原文、时效和适用条件，正文只允许引用经核验的evidence。';
}
export function insightSample(article){
 return {
  id:article.id,title:String(article.title||'').slice(0,180),
  sourceName:article.sourceName,sourceType:article.sourceType,sourceAttribute:article.sourceAttribute,
  insightUsage:article.insightUsage,site:article.site,
  date:article.updatedAt||article.publishedAt||null,
  scope:article.sourceType==='rss'?'订阅源摘录':'已采集正文节选',
  text:String(article.content||article.body||'').trim().slice(0,3500)
 };
}
export function analysisNotes(output,channel,ids){
 const labels=perspectiveFor(channel).fields;
 if(!Array.isArray(output?.notes))return [];
 return labels.flatMap(label=>{
  const entry=output.notes.find(n=>n?.label===label);
  if(typeof entry?.text!=='string'||!entry.text.trim()||entry.text.length>260||/https?:\/\//i.test(entry.text))return [];
  if(!Array.isArray(entry.articleIds)||!entry.articleIds.length||entry.articleIds.some(id=>!ids.includes(id)))return [];
  return [{label,text:entry.text.trim(),articleIds:[...new Set(entry.articleIds)]}];
 });
}
