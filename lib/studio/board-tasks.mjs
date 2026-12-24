import {safeEventChannel} from './geo-channels.mjs';

// The calendar owns planned dates. A scheduled article stays a lightweight
// projection until the editor explicitly confirms a Brief and starts writing.
const taskFields=`
 SELECT id,state,created,updated,
  json_extract(payload,'$.parentTaskId') AS parent,
  json_extract(payload,'$.stage') AS stage,
  json_extract(payload,'$.writingBrief.boardId') AS board,
  json_extract(payload,'$.writingBrief.boardItem') AS item
 FROM studio_records WHERE owner=? AND kind='task' AND json_extract(payload,'$.writingBrief.boardId') IS NOT NULL`;

export async function writingLinks(db,owner,board=''){
 const q=db.prepare(taskFields+(board?" AND json_extract(payload,'$.writingBrief.boardId')=?":'')+' ORDER BY created DESC,id DESC');
 const {results}=await q.bind(owner,...(board?[board]:[])).all();
 return selectLinks(results);
}

// A generated title batch has a parent task and one or more manuscripts.
// Keep the parent as the entry point; its children still drive the displayed state.
export function selectLinks(rows){
 const links=new Map();
 for(const row of rows){
  if(!row.board||!row.item)continue;
  const key=row.board+':'+row.item;
  if(!links.has(key))links.set(key,[]);
  links.get(key).push(row);
 }
 return Array.from(links.values(),group=>{
  const root=group.find(t=>!t.parent)||group[0];
  const children=group.filter(t=>t.parent===root.id);
  const current=children.find(t=>t.state==='failed')||children.find(t=>!['review','done'].includes(t.stage))||
   children.find(t=>t.stage==='review')||children[0]||root;
  const status=current.state==='failed'?'需处理':current.stage==='done'?'待发布':current.stage==='review'?'待审核':'写作中';
  return {...root,status,updated:group.reduce((date,t)=>date>t.updated?date:t.updated,root.updated)};
 });
}

export async function boardList(db,owner,today,existingTasks){
 const q=`
 SELECT id,updated,created,revision,json_extract(payload,'$.researchId') AS researchId,
  CASE WHEN json_extract(payload,'$.taskType')='GEO' THEN 'GEO' ELSE 'SEO' END AS taskType,
  json_extract(payload,'$.keyword') AS keyword,json_extract(payload,'$.audience') AS audience,
  json_array_length(payload,'$.items') AS total,json_extract(payload,'$.confirmed') AS confirmed,
  (SELECT json_group_object(json_extract(x.value,'$.article.id'),json_extract(x.value,'$.url'))
   FROM json_each(studio_records.payload,'$.items') x WHERE json_extract(x.value,'$.mode')='保留') AS retained,
  CASE WHEN json_extract(payload,'$.confirmed')=1 THEN (
   SELECT json_group_array(json_object(
    'id',json_extract(i.value,'$.article.id'),'title',json_extract(i.value,'$.article.title'),
    'date',json_extract(i.value,'$.date'),'mode',json_extract(i.value,'$.mode'),
    'reviews',json_extract(i.value,'$.reviews'),'uv',json_extract(i.value,'$.uv'),
    'links',json_extract(i.value,'$.article.strategy.links'),'live',json_extract(i.value,'$.live'),'url',json_extract(i.value,'$.url'),
    'channel',json_extract(i.value,'$.article.geo.channel'),
    'audience',(SELECT json_extract(p.value,'$.name')||'｜'||json_extract(p.value,'$.title')
      FROM json_each(studio_records.payload,'$.report.campaign.readers') p
      WHERE json_extract(p.value,'$.id')=json_extract(i.value,'$.article.readerId') LIMIT 1),
    'published',json_extract(i.value,'$.published'),'hasBrief',json_type(i.value,'$.brief')='object'))
   FROM json_each(studio_records.payload,'$.items') i
   WHERE json_extract(i.value,'$.mode') IN ('新增','优化') AND json_extract(i.value,'$.date')<>''
  ) END AS events
 FROM studio_records WHERE owner=? AND kind='seoBoard'
 AND (coalesce(json_extract(payload,'$.taskType'),'SEO')<>'GEO' OR json_extract(payload,'$.confirmed')=1 OR EXISTS (
   SELECT 1 FROM studio_records AS study
   WHERE study.id=json_extract(studio_records.payload,'$.researchId') AND study.owner=studio_records.owner
     AND study.kind='geoStudy' AND json_extract(study.payload,'$.fanout.id')=json_extract(studio_records.payload,'$.planVersion')
 ))
 ORDER BY created DESC,id DESC`;
 const {results}=await db.prepare(q).bind(owner).all();
 const links=existingTasks?selectLinks(existingTasks.map(t=>({
  id:t.id,state:t.state,stage:t.stage,parent:t.parentTaskId,updated:t.updated,
  board:t.writingBrief?.boardId,item:t.writingBrief?.boardItem
 }))):await writingLinks(db,owner);
 const byItem=new Map(links.map(t=>[t.board+':'+t.item,t]));
 const seen=new Set();
 return results.filter(row=>{
  // Older drafts remain intact, but must not resurface after confirmation.
  if(!row.researchId)return true;
  const key=row.taskType+':'+row.researchId;
  const stale=seen.has(key);
  seen.add(key);
  return !!row.confirmed||!stale;
 }).map(row=>({...row,retained:JSON.parse(row.retained||'{}'),events:JSON.parse(row.events||'[]').map(e=>{
  const t=byItem.get(row.id+':'+e.id);
  const status=e.published?'已发布':t?.status||(e.hasBrief?'Brief 待确认':'待生成 Brief');
  return {...e,taskType:row.taskType,channel:row.taskType==='GEO'&&!e.published?safeEventChannel(e.channel):e.channel||'官网',status,locked:!!e.published,overdue:!e.published&&e.date<today,hasBrief:!!e.hasBrief,
    taskId:t?.id,taskState:t?.state,stage:t?.stage,updated:t?.updated>row.updated?t.updated:row.updated};
 })})).sort((a,b)=>b.updated.localeCompare(a.updated));
}

// Compare the board revision and claim its article in the same SQL statement.
// A retry cannot create a second live task, even from a different browser tab.
// Deleted task records do not block a later restart from a saved Brief.
export function insertWritingTask(db,owner,id,payload,revision,stamp){
 const {boardId,boardItem}=payload.writingBrief;
 return db.prepare(`INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated)
 SELECT ?,'task',?,'waiting',1,?,?,?
 WHERE EXISTS (SELECT 1 FROM studio_records WHERE id=? AND kind='seoBoard' AND owner=? AND revision=? AND json_extract(payload,'$.confirmed')=1)
 AND NOT EXISTS (SELECT 1 FROM studio_records WHERE owner=? AND kind='task' AND
  json_extract(payload,'$.writingBrief.boardId')=? AND json_extract(payload,'$.writingBrief.boardItem')=?)`)
  .bind(id,owner,JSON.stringify(payload),stamp,stamp,boardId,owner,revision,owner,boardId,boardItem).run();
}
