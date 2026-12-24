import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewEvents,parseReviewId,reviewIssue,reviewTargets,reviewWindows,reviewOutcome,hasReviewData} from '../lib/studio/seo-review.mjs';

const release = {
  mode:'新增', article:{id:'3:4',title:'AI 订阅费用如何核对？',keywords:'账单、AI 订阅'},
  published:'2026-12-24',live:'https://www.payoneer.cn/blogs/ai/', date:'2026-12-06',uv:'',pv:''
};
const board = {id:'board',confirmed:true,keyword:'AI订阅',items:[release]};
test('calendar reminders use actual release, three non-overlapping windows and legacy UV=0',()=>{
  const windows=reviewWindows({...release,pv:'0',uv:'0'},'2027-02-22');
  assert.deepEqual(windows.map(w=>[w.start,w.end,w.date,w.status]),[
    ['2026-12-24','2027-01-22','2027-01-23','已复盘'],
    ['2027-01-23','2027-02-21','2027-02-22','待复盘'],
    ['2027-02-22','2027-03-23','2027-03-24','待统计']
  ]);
  const projected=reviewEvents(board,'2027-01-24');
  assert.equal(projected.length,3);
  assert.ok(projected[0].overdue&&projected.every(e=>e.locked));
  assert.deepEqual(parseReviewId(projected[1].id),{id:'3:4',period:60});
  assert.equal(parseReviewId('3:4'),null);
  assert.deepEqual(reviewEvents({...board,taskType:'GEO'},'2027-02-22'),[]);
  assert.deepEqual(reviewEvents({...board,confirmed:false},'2027-02-22'),[]);
  assert.deepEqual(reviewEvents({...board,items:[{...release,published:''},{...release,mode:'保留'}]},'2027-02-22'),[]);
});

test('only published or existing eligible destinations create backlinks; close once checked',()=>{
  const links=[{targetId:'b',reverse:true},{url:'https://example.com/fake/',reverse:true},{url:'https://www.payoneer.cn/other/',reverse:false}];
  const a={...release,article:{...release.article,strategy:{links}}};
  const b={...release,article:{id:'b',title:'后篇'},live:'https://www.payoneer.cn/new/',published:''};
  const project=(work,target)=>reviewEvents({...board,items:[work,target]},'2027-02-22').filter(e=>e.mode==='内链');
  assert.deepEqual(project(a,b),[]);
  b.published='2027-02-01';
  const [event]=project(a,b);
  assert.equal(event.date,'2027-02-02');
  assert.deepEqual(parseReviewId(event.id),{id:'3:4',period:0});
  assert.deepEqual(project({...a,reviews:{links:{0:'1'}}},b),[]);
  const [projected]=reviewEvents({...board,items:undefined,events:[{...release,...a.article,links}],retained:{b:'https://www.payoneer.cn/retained/'}},'2027-01-05');
  assert.equal(projected.mode,'内链');
  assert.equal(projected.date,'2026-12-25');
});

test('cannot save bogus metrics, early windows, or unknown link keys',()=>{
  const check=reviews=>reviewIssue({...release,reviews},'2027-02-22');
  for(const invalid of [null,[],{75:{}},{60:{rank:'0'}},{60:{uv:3}},{30:{uv:'2',pv:'1'}},{90:{clicks:'0'}},{links:{2:'1'}},{60:{uv:'1',source:'fake'}}])
    assert.ok(check(invalid),JSON.stringify(invalid));
  assert.equal(check({60:{uv:'0',rank:'9.25',conversions:'0'}}),'');
  assert.ok(hasReviewData({...release,reviews:{60:{uv:'0'}}}));
  assert.equal(hasReviewData({...release,reviews:{links:{}}}),false);
});

test('primary keyword wins shared demand; missing baseline stays unknown',()=>{
  const targets=reviewTargets([release,{keywords:'AI订阅、ai订阅、未分配词'}, {keywords:'账单',included:false}],[
    {keyword:'AI订阅',selected:true,target:'4–10',targetUV:70,forecastUV:35,forecastClicks:50},
    {keyword:'账单',selected:true,target:'1–3',targetUV:40,forecastUV:20,forecastClicks:25,gain:0},
    {keyword:'未分配词',selected:false,targetUV:100}
  ]);
  assert.equal(targets[0].shared,1);
  assert.equal(targets[0].forecastUV,20);
  assert.equal(targets[0].gain,0);
  assert.equal(targets[1].gain,null);
  assert.equal(targets[1].missing,1);
  assert.equal(targets[1].forecastUV,35);
  assert.equal(targets[2].forecastUV,null);
  const actual=reviewOutcome(targets[0],{rank:'2.4',uv:'30',clicks:'40',conversions:'3'});
  assert.equal(actual.rankMet,true);
  assert.equal(actual.delta,10);
  assert.equal(actual.completion,75);
  assert.equal(actual.visitors,75);
  assert.equal(actual.conversion,10);
  assert.equal(reviewOutcome(targets[1],{uv:'10'}).completion,null);
  assert.equal(reviewOutcome(targets[1],{uv:''}).delta,null);
});

test('SQLite calendar and detailed board agree on retained targets, linked tasks and completed periods',async()=>{
  const {DatabaseSync}=await import('node:sqlite');
  const {boardList}=await import('../lib/studio/board-tasks.mjs');
  const sql=new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE studio_records(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,payload TEXT,created TEXT,updated TEXT,revision INTEGER)');
  const db={prepare:q=>({bind:(...args)=>({all:()=>({results:sql.prepare(q).all(...args)})})})};
  const item={...release,article:{...release.article,strategy:{links:[{targetId:'existing',reverse:true}]}},reviews:{30:{uv:'0'}}};
  const full={...board,updated:'2027-02-22',items:[item,{mode:'保留',article:{id:'existing'},url:'https://www.payoneer.cn/retained/'}]};
  sql.prepare("INSERT INTO studio_records VALUES('board','me','seoBoard',?,'2027-02-22','2027-02-22',1)").run(JSON.stringify(full));
  const [list]=await boardList(db,'me','2027-02-22',[]);
  assert.equal(list.events.length,1);
  const events=reviewEvents(list,'2027-02-22');
  assert.deepEqual(events,reviewEvents(full,'2027-02-22'));
  assert.equal(events[0].mode,'内链');
  assert.equal(events[1].completed,true);
  sql.close();
});

test('calibration weights by clicks, excludes mixed, duplicate, missing and immature windows',async()=>{
  const {reviewCalibration}=await import('../lib/studio/seo-review.mjs');
  const a={...release,reviews:{30:{uv:'20',clicks:'50'},60:{uv:'80',clicks:'100'}}};
  const b={...release,reviews:{30:{uv:'0',clicks:'10'}}};
  const target={category:'scenario',uvRate:85};
  const data=reviewCalibration([a,b,a,a,a,a],[target,target,{...target,shared:1},{...target,missing:1},
    {...target,category:null},{category:'product'}],'2027-02-22');
  assert.equal(data.length,1);
  assert.deepEqual(data[0],{category:'scenario',expected:85,visitors:100,clicks:160,pages:2,count:3,rate:62.5});
  assert.deepEqual(reviewCalibration([a],[target],'2027-01-10'),[]);
});
