import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {writingAudience} from '../lib/studio/article-reader.mjs';
import {boardList,writingLinks,insertWritingTask} from '../lib/studio/board-tasks.mjs';

function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE studio_records(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,state TEXT,payload TEXT,revision INTEGER,created TEXT,updated TEXT)');
 const db={prepare:q=>({bind:(...args)=>({
  all:()=>({results:sql.prepare(q).all(...args)}),
  run:()=>({meta:sql.prepare(q).run(...args)})
 })})};
 const add=(id,kind,data,date,owner='a')=>sql.prepare('INSERT INTO studio_records VALUES(?,?,?,?,?,1,?,?)')
  .run(id,owner,kind,'waiting',JSON.stringify(data),date,date);
 const items=Array.from({length:6},(_,i)=>({article:{id:'0:'+i,title:'文章 '+(i+1)},mode:i?'新增':'优化',date:['2026-12-24','2026-12-31','2027-01-07','2027-01-14','2027-01-21','2027-01-28'][i]}));
 const campaign={keyword:'跨境直采',researchId:'r1',confirmed:true,items:[...items,{article:{id:'retain'},mode:'保留',date:''}]};
 return {sql,db,add,campaign};
}

test('only confirmed articles create events, stale previews stay out of the calendar, and dates reflect edits',async()=>{
 const {db,add,campaign,sql}=fixture();
 add('draft','seoBoard',{...campaign,confirmed:false},'2026-12-20');
 add('board','seoBoard',campaign,'2026-12-23');
 add('other','seoBoard',{...campaign,researchId:'r2',confirmed:false},'2026-12-22');
 add('private','seoBoard',campaign,'2026-12-23','b');
 const boards=await boardList(db,'a','2026-12-25');
 assert.deepEqual(boards.map(b=>[b.id,b.events.length]),[['board',6],['other',0]]);
 assert.equal(boards[0].events.filter(e=>e.overdue).length,1);
 assert.ok(boards[0].events.every(e=>e.status==='待生成 Brief'&&!e.taskId));
 sql.exec(`UPDATE studio_records SET payload=json_set(payload,'$.items[0].date','2027-01-01','$.items[1].brief',json('{}'),'$.items[2].published','2027-01-07') WHERE id='board'`);
 const [a,b,c]=(await boardList(db,'a','2027-01-07'))[0].events;
 assert.equal(a.date,'2027-01-01');
 assert.equal(b.status,'Brief 待确认');
 assert.ok(c.locked&&!c.overdue&&c.status==='已发布');
});

test('calendar and tasks distinguish legacy SEO, GEO and their per-article channels even with shared item ids',async()=>{
 const {db,add,campaign}=fixture();
 add('seo','seoBoard',campaign,'2026-12-22');
 const items=campaign.items.slice(0,2).map((w,i)=>({...w,article:{...w.article,geo:{channel:i?'官网':'www.amz123.com'}}}));
 add('geo','seoBoard',{...campaign,taskType:'GEO',researchId:'study',items},'2026-12-23');
 add('geo-task','task',{writingBrief:{boardId:'geo',boardItem:'0:0'},stage:'review'},'2026-12-24');
 const [geo,seo]=await boardList(db,'a','2026-12-24');
 assert.deepEqual([geo.taskType,seo.taskType],['GEO','SEO']);
 assert.deepEqual(geo.events.map(e=>[e.taskType,e.channel,e.taskId]),[['GEO','www.amz123.com','geo-task'],['GEO','官网',undefined]]);
 assert.equal(seo.events[0].channel,'官网');
 assert.equal(seo.events[0].taskId,undefined);
});

test('reanalysis retires a GEO preview without hiding a confirmed series',async()=>{
 const {db,sql,add,campaign}=fixture();
 const content={...campaign,taskType:'GEO',researchId:'study',planVersion:'f1'};
 add('study','geoStudy',{fanout:{id:'f1'}},'2026-12-20');
 add('confirmed','seoBoard',content,'2026-12-21');
 add('draft','seoBoard',{...content,confirmed:false},'2026-12-22');
 const visible=async()=>(await boardList(db,'a','2026-12-24')).map(b=>b.id);
 assert.deepEqual(await visible(),['draft','confirmed']);
 sql.exec("UPDATE studio_records SET payload=json_set(payload,'$.fanout.id','f2') WHERE id='study'");
 assert.deepEqual(await visible(),['confirmed']);
});

test('an owner-scoped revision check claims exactly one root task; generated child manuscripts update its status',async()=>{
 const {db,sql,add,campaign}=fixture();
 add('board','seoBoard',campaign,'2026-12-23');
 const payload={writingBrief:{boardId:'board',boardItem:'0:0'},stage:'batch'};
 const start=(id,owner='a',revision=1)=>insertWritingTask(db,owner,id,payload,revision,'2026-12-24').meta.changes;
 assert.equal(start('foreign','b'),0);
 assert.equal(start('stale','a',2),0);
 assert.equal(start('task'),1);
 assert.equal(start('duplicate'),0);
 add('child','task',{...payload,stage:'review',parentTaskId:'task'},'2026-12-25');
 const [link]=await writingLinks(db,'a','board');
 assert.equal(link.id,'task');
 assert.equal(link.status,'待审核');
 const [board]=await boardList(db,'a','2026-12-24');
 assert.equal(board.events[0].taskId,'task');
 assert.equal(board.events[0].status,link.status);
 const tasks=sql.prepare("SELECT * FROM studio_records WHERE kind='task' ORDER BY created DESC").all().map(row=>({...row,...JSON.parse(row.payload)}));
 assert.deepEqual((await boardList(db,'a','2026-12-24',tasks))[0].events,board.events);
 sql.exec("UPDATE studio_records SET kind='deleted-task' WHERE kind='task'");
 assert.equal(start('replacement'),1);
});

test('a scheduled article and its writing brief use only its own saved reader',async()=>{
 const {db,add,campaign}=fixture();
 const readers=[
  {id:'ops',name:'Chloe',title:'运营负责人',goals:'处理订阅扣款问题'},
  {id:'fin',name:'Grace',title:'财务负责人',goals:'核对团队账单'}
 ];
 const saved={...campaign,report:{campaign:{topic:campaign.keyword,readers}},audience:'运营和财务',
  items:campaign.items.slice(0,2).map((w,i)=>({...w,article:{...w.article,readerId:readers[1-i].id}}))};
 add('board','seoBoard',saved,'2026-12-23');
 const [row]=await boardList(db,'a','2026-12-23');
 assert.deepEqual(row.events.map(e=>e.audience),['Grace｜财务负责人','Chloe｜运营负责人']);
 assert.ok(!JSON.stringify(row).includes('核对团队账单'));
 const focus=writingAudience(saved,saved.items[0].article);
 assert.equal(focus.audience,row.events[0].audience);
 assert.deepEqual(focus.campaign.readers,[readers[1]]);
 assert.equal(focus.persona.goals,'核对团队账单');
 assert.equal(saved.report.campaign.readers.length,2);
 assert.throws(()=>writingAudience(saved,{readerId:'other'}),/主读者/);
 assert.throws(()=>writingAudience(saved,{}),/主读者/);
 assert.equal(writingAudience({report:{},audience:'原读者'},{}).audience,'原读者');
 assert.equal(writingAudience({report:{campaign:{readers:[readers[0]]}}},{}).persona.id,'ops');
});
