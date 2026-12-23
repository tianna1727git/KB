import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mentionSample,sameSupport,withBoard,geoDraft,geoMaterials,geoBriefMessages,saveGeoDraft,saveStudyPlan,saveGeoSchedule} from '../lib/studio/geo-series.mjs';
import {boardList} from '../lib/studio/board-tasks.mjs';
import {issue} from '../lib/studio/seo-board.ts';
import {schedule,moveDate} from '../lib/studio/schedule.ts';

const sources=[{id:'a',revision:3,docRevision:2,usageRevision:1},{id:'b',revision:1}];
const refs=['a','b'].map(key=>({url:'https://www.amz123.com/'+key,title:'样本'+key,domain:'www.amz123.com'}));
const study={id:'s',revision:1,prompt:'同一卖家新增主体需要哪些材料？',created:'2026-12-22',
 analysis:{id:'a1',snapshots:sources,channels:[{channel:'www.amz123.com',reason:'实操问答'}],samples:refs,learning:'先给结论'},
 fanout:{id:'v1',audience:'卖家',stage:'决策'}};
const topics=refs.map(({url},i)=>({id:'Q'+i,title:'选题'+i,question:'问题'+i,cluster:'资料',action:i?'补进原稿':'单独成稿',originalURL:i?'https://www.payoneer.cn/blogs/update/':'',
  relation:i?'依赖':'直答',dependsOn:i?['Q0']:[],channel:i?'官网':'www.amz123.com',urls:[url],evidenceIds:[sources[i].id]}));
const payload=geoDraft(study,topics,refs,'2026-12-24');
function store(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE studio_records(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,state TEXT,payload TEXT,revision INTEGER,created TEXT,updated TEXT)');
 sql.prepare("INSERT INTO studio_records VALUES('s','a','geoStudy','saved',?,1,'t','t')").run(JSON.stringify(study));
 const db={prepare:q=>({bind:(...args)=>({all:()=>({results:sql.prepare(q).all(...args)}),run:()=>({meta:sql.prepare(q).run(...args)})})})};
 const read=()=>{
  const {payload,id,revision}=sql.prepare("SELECT * FROM studio_records WHERE kind='seoBoard'").get();
  return {...JSON.parse(payload),id,revision};
 };
 return {db,read};
}
test('measure a mention once per non-empty completed answer, excluding links and partial aliases',()=>{
 const brand={localName:'派安盈',name:'Payoneer',aliases:'Payo、P卡'};
 const rows=['派安盈和PAYONEER','https://payoneer.com/','payout','P卡','  '].map((answer,i)=>({status:'已完成',answer,code:'p'+i}));
 rows.push({status:'处理中',answer:'派安盈'});
 assert.deepEqual(mentionSample(rows,{p0:'豆包',p3:'Kimi'},brand),{brand:'派安盈',count:2,total:4,platforms:['豆包','Kimi']});
});
test('per-article Brief receives only assigned evidence and references',()=>{
 assert.equal(sameSupport(sources,sources.toReversed()),true);
 assert.equal(sameSupport(sources,[{...sources[0],revision:4},sources[1]]),false);
 const args=JSON.parse(geoBriefMessages(payload,payload.items[0].article,sources.map(s=>({...s,title:"切片"+s.id})))[1].content);
 assert.equal(args.topic.question,'问题0');
 assert.equal(args.channelReason,'实操问答');
 assert.deepEqual(args.learningArticles.map(r=>r.url),[refs[0].url]);
 assert.deepEqual(args.evidence.map(r=>r.title),['切片a']);
 assert.throws(()=>geoMaterials(payload,topics[0],[sources[1]]),/依据不完整/);
});
test('one draft per study; confirming publishes the dates once and locks the plan',async()=>{
 const {db,read}=store();
 assert.equal(await saveGeoDraft(db,'b',study,payload),false);
 assert.equal(await saveGeoDraft(db,'a',study,payload),true);
 assert.equal(await saveGeoDraft(db,'a',study,payload),false);
 const before=read();
 assert.equal(withBoard(study.fanout,before).edits[0].channel,'www.amz123.com');
 assert.equal((await boardList(db,'a','2026-12-23'))[0].events.length,0);
 const items=payload.items.map((w,i)=>({...w,date:i?'2026-12-31':'2026-12-24'}));
 assert.equal(await saveGeoSchedule(db,'a',before,{items,confirmed:true}),true);
 assert.equal(await saveGeoDraft(db,'a',study,payload,read().revision),false);
 assert.equal(await saveStudyPlan(db,'a',study,{fanout:null}),false);
 const [board]=await boardList(db,'a','2026-12-23');
 assert.deepEqual(board.events.map(e=>[e.taskType,e.mode,e.channel,e.date]),[
  ['GEO','新增','www.amz123.com','2026-12-24'],['GEO','优化','官网','2026-12-31']]);
 assert.equal(withBoard(study.fanout,read()).confirmed,true);
});
test('replanning invalidates the old editor, including a simultaneous confirmation',async()=>{
 const {db,read}=store();
 await saveGeoDraft(db,'a',study,payload);
 const old=read(),fanout={id:'v2'};
 assert.equal(await saveStudyPlan(db,'a',study,{fanout}),true);
 assert.equal(await saveGeoSchedule(db,'a',old,{confirmed:true}),false);
 assert.equal(await saveGeoDraft(db,'a',study,payload,old.revision),false);
 assert.deepEqual(await boardList(db,'a','2026-12-23'),[]);
 assert.equal(await saveGeoDraft(db,'a',{...study,fanout},{...payload,planVersion:'v2'}),true);
 assert.equal(read().planVersion,'v2');
});

test('weekly GEO schedules keep dependent articles later, and only allow public publishing links',()=>{
 const rule={frequency:'weekly',start:'2026-12-23',weekdays:[4],interval:7,order:'original'};
 const items=schedule(payload.items,rule);
 assert.deepEqual(items.map(w=>w.date),['2026-12-24','2026-12-31']);
 assert.equal(issue(items,payload.config,true),'');
 assert.match(issue(moveDate(items,'Q1','2026-12-23'),payload.config,true),/先发布/);
 assert.equal(issue(moveDate(items,'Q1','2026-12-30'),payload.config,true),'');
 const setURL=live=>issue([{...items[0],live},items[1]],payload.config,true);
 assert.equal(setURL('https://www.amz123.com/story'),'');
 assert.match(setURL('http://localhost/story'),/HTTPS/);
});
