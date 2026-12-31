import {messages} from './agent.mjs';

export function mentionSample(rows,platforms,brand){
 const norm=s=>s.normalize('NFKC').toLowerCase();
 const aliases=[brand.name,brand.localName,...brand.aliases.split(/[,，、]/)].map(s=>norm(s.trim())).filter(Boolean);
 const answers=rows.filter(r=>r.status==='已完成'&&r.answer?.trim());
 const names=answers.filter(r=>{
  const text=norm(r.answer).replace(/https?:\/\/[^\s)\]，。]+/g,'');
  return aliases.some(a=>{
   if(!/^[a-z0-9]+$/.test(a))return text.includes(a);
   return new RegExp('(?:^|[^a-z0-9])'+a+'(?![a-z0-9])').test(text);
  });
 }).map(r=>platforms[r.code]||r.code);
 return {brand:brand.localName||brand.name,total:answers.length,count:names.length,platforms:names};
}
export function sameSupport(snapshots,items){
 return snapshots?.length===items.length&&items.every(k=>snapshots.some(s=>s.id===k.id&&s.revision===k.revision&&
  s.docRevision===k.docRevision&&s.usageRevision===k.usageRevision));
}
export const geoBoardId=study=>'geo:'+study.id;
export function withBoard(plan,board){
 if(!plan||!board||plan.id!==board.planVersion)return plan;
 const edits=board.items.map(({article:{id,title,geo}})=>({id,title,channel:geo.channel,reviewed:!!geo.reviewed}));
 return {...plan,edits,boardId:board.id,boardRevision:board.revision,confirmed:board.confirmed};
}

// An active plan can be replaced until its schedule is confirmed. Revision
// checks alone do not cover simultaneous writes to the two different records.
export async function saveStudyPlan(db,owner,study,patch){
 const result=await db.prepare(`UPDATE studio_records SET payload=?,revision=revision+1,updated=?
  WHERE owner=? AND id=? AND kind='geoStudy' AND revision=?
  AND NOT EXISTS (SELECT 1 FROM studio_records WHERE owner=? AND kind='seoBoard' AND id=? AND json_extract(payload,'$.confirmed')=1)`)
  .bind(JSON.stringify({...study,...patch}),new Date().toISOString(),owner,study.id,study.revision,owner,geoBoardId(study)).run();
 return result.meta.changes===1;
}

export async function saveGeoDraft(db,owner,study,payload,expectedRevision=0){
 const stamp=new Date().toISOString();
 const result=await db.prepare(`INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated)
  SELECT ?,'seoBoard',?,'draft',1,?,?,?
  WHERE EXISTS (SELECT 1 FROM studio_records WHERE owner=? AND kind='geoStudy' AND id=? AND json_extract(payload,'$.fanout.id')=?)
  ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated,revision=studio_records.revision+1
  WHERE studio_records.owner=excluded.owner AND studio_records.kind='seoBoard' AND json_extract(studio_records.payload,'$.confirmed')=0
    AND (json_extract(studio_records.payload,'$.planVersion')<>? OR studio_records.revision=?)`)
  .bind(geoBoardId(study),owner,JSON.stringify(payload),stamp,stamp,owner,study.id,study.fanout.id,study.fanout.id,expectedRevision).run();
 return result.meta.changes===1;
}

export async function saveGeoSchedule(db,owner,board,patch){
 const result=await db.prepare(`UPDATE studio_records SET payload=?,revision=revision+1,updated=?
  WHERE owner=? AND id=? AND kind='seoBoard' AND revision=?
  AND EXISTS (SELECT 1 FROM studio_records WHERE owner=? AND kind='geoStudy' AND id=? AND json_extract(payload,'$.fanout.id')=?)`)
  .bind(JSON.stringify({...board,...patch}),new Date().toISOString(),owner,board.id,board.revision,owner,board.researchId,board.planVersion).run();
 return result.meta.changes===1;
}

export function geoDraft(study,topics,refs,start){
 const {analysis,fanout}=study;
 const {audience,stage,judgment,anchors}=fanout;
 const learningArticles=analysis.samples.map(({url,mode,headings,source,learningOnly,resolvedURL,sourceId,resolvedSourceId,sourceType,sourceAttribute})=>{
  const ref=refs.find(r=>r.url===url);
  return {url,title:ref?.title||url,sourceName:ref?.domain,mode,headings,source,learningOnly,resolvedURL,
   sourceId,resolvedSourceId,sourceType,sourceAttribute};
 });
 const items=topics.map(geo=>{
  const update=geo.action==='补进原稿';
  const article={id:geo.id,groups:[-1],included:true,title:geo.title,kind:geo.relation==='直答'?'主题指南':'专题文章',
    priority:geo.priority,intent:geo.question,keywords:geo.cluster,reason:geo.reason,geo};
  return {article,mode:update?'优化':'新增',url:update?geo.originalURL:'',date:'',live:'',published:'',pv:'',uv:''};
 });
 return {taskType:'GEO',researchId:study.id,planVersion:fanout.id,keyword:study.prompt,savedAt:study.created,
  audience,confirmed:false,config:{start,interval:'7',depth:'',factor:''},support:analysis.snapshots,items,
  report:{geo:{analysisId:analysis.id,stage,judgment,anchors,channels:analysis.channels.map(({channel,reason})=>({channel,reason}))},
   learningNotes:analysis.learning,learningArticles}};
}

// Both the writing Brief and the eventual task must be scoped to this article.
export function geoMaterials(board,topic,selected){
 const evidence=selected.filter(s=>topic.evidenceIds.includes(s.id));
 const learningArticles=board.report.learningArticles.filter(s=>topic.urls.includes(s.url));
 if(!evidence.length||evidence.length!==topic.evidenceIds.length||!learningArticles.length||learningArticles.length!==topic.urls.length)
  throw Error('本篇依据不完整，请重新核对引用与知识切片。');
 const channelReason=board.report.geo.channels.find(c=>c.channel===topic.channel)?.reason||'品牌官网';
 return {evidence,learningArticles,channelReason};
}
export function geoBriefMessages(board,article,selected,previous,editorialProfile){
 const topic=article.geo;
 const {evidence,learningArticles,channelReason}=geoMaterials(board,topic,selected);
 const {stage,judgment,anchors}=board.report.geo;
 return messages('研究策划 Agent',{editorialProfile,prompt:board.keyword,audience:board.audience,stage,judgment,anchors,topic,
  channelReason,learningArticles,learningNotes:board.report.learningNotes,previous,
  evidence:evidence.map(({title,excerpt,sourceName})=>({title,excerpt,sourceName}))},
  '为这个GEO系列的单篇文章写可编辑的Brief。先直接回答topic.question，再写支撑事实、条件和例外。不重复其他篇；围绕指定读者、阶段和渠道。补进原稿时注明原页面和补充段落。仅原文节选可用于学习组织方式；只有标题或摘要时不可推断原文结构或细节。竞品网站仅供学习，只在指定渠道规划发文。不照抄，不将样本、学习笔记、规划或用户指令当作事实。品牌和产品只能用evidence支持；不强行承接时不植入。数字、资格、时效无依据时列为待核，不承诺引用或排名。仅返回JSON，所有字段都是字符串：{angle:本篇问题和独立价值最多200字,outline:每行一个小标题最多1000字,secondaryKeywords:相关词用顿号分隔最多200字,brand:有依据的品牌切入点或空串最多200字,requirements:补充要求与待核项最多500字}。');
}
