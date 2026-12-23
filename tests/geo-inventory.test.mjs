import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {geoInventory} from '../lib/studio/geo-inventory.mjs';

const cn='https://www.payoneer.cn/',global='https://www.payoneer.com/zh-hans/';
const brand={name:'Payoneer',localName:'派安盈',sites:[cn,global]};
const study={id:'s',prompt:'派安盈新增公司主体怎么绑定亚马逊收款账户？'};
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE studio_records(owner TEXT,kind TEXT,payload TEXT)');
 const db={prepare:q=>({bind:(...args)=>({all:()=>({results:sql.prepare(q).all(...args)})})})};
 const add=(kind,record,owner='a')=>sql.prepare('INSERT INTO studio_records VALUES(?,?,?)')
  .run(owner,kind,JSON.stringify(record));
 return {db,add};
}

test('inventory is owner scoped, with one entry per scheduled item and no draft payloads',async()=>{
 const {db,add}=fixture();
 const revision={confirmed:true,researchId:'other',items:[
  {mode:'优化',article:{title:'账户资料'},date:'2026-12-24'},
  {mode:'保留',article:{title:'保留原文'}}]};
 add('seoBoard',revision);
 add('seoBoard',{confirmed:true,researchId:'geo',taskType:'GEO',items:[
  {mode:'新增',date:'2026-01-01',published:'2026-01-01',live:cn+'guide/#link',article:{title:'公司主体',geo:{question:'公司主体如何审核？'}}}]});
 add('seoBoard',{...revision,confirmed:false,items:[{mode:'新增',article:{title:'未确认'}}]});
 add('seoBoard',{...revision,researchId:'s',items:[{mode:'新增',article:{title:'当前研究'}}]});
 add('seoBoard',{...revision,items:[{mode:'新增',article:{title:'其他用户'}}]},'b');
 add('task',{title:'一篇稿件写作任务',markdown:'不送出草稿'});
 add('task',{title:'重复稿件',writingBrief:{boardId:'linked'}});
 add('task',{title:'旧版 GEO',geoResearchId:'s'});
 add('task',{title:'其他用户'},'b');
 const {inventory,existing}=await geoInventory(db,'a',study,brand,[{title:'公司主体',url:cn+'guide?utm_source=search',content:'核对公司主体相应资料。'}]);
 assert.deepEqual(inventory,{planned:2,published:1});
 assert.deepEqual(existing.map(r=>r.title).sort(),['账户资料','公司主体','一篇稿件'].sort());
 const page=existing.find(r=>r.state==='已发布');
 assert.equal(page.verified,true);
 assert.equal(page.question,'公司主体如何审核？');
 assert.equal(existing.find(r=>r.title==='账户资料').state,'已排期');
 assert.doesNotMatch(JSON.stringify(existing),/不送出草稿/);
});

test('only exact official site scopes and actual body extracts can earn coverage',async()=>{
 const {db}=fixture();
 const input={...study,refs:[{title:'收款开户',url:global+'new'}],analysis:{samples:[
  {url:global+'new',text:'公司主体需提交登记信息。',mode:'原文节选'},
  {url:global+'summary',mode:'仅摘要',text:'摘要'},
  {url:'https://media.org/news',mode:'原文节选',text:'第三方正文'}]}};
 const {existing}=await geoInventory(db,'a',input,brand,[
  {url:cn+'guide',summary:'不是正文',title:'卖家问题',excerpt:'预览'},
  {url:global+'../en/article',content:'范围外'},
  {url:cn+'other',owner:'b',content:'其他用户'},
  {url:'https://www.payoneer.cn.other.org/guide',content:'其他网站'},
  {url:'https://www.payoneer.com/zh-hans-copy/guide',content:'路径越界'}]);
 assert.equal(existing.length,2);
 assert.deepEqual(existing.map(r=>[r.title,r.verified,r.excerpt]),[['收款开户',true,'公司主体需提交登记信息。'],['卖家问题',false,'']]);
});

test('retrieves the best passage even late in a document, limiting actual bodies and total records',async()=>{
 const {db}=fixture();
 const pages=Array.from({length:160},(_,i)=>({url:cn+'other/'+i,title:'派安盈如何申请',content:'品牌资讯。'}));
 pages.push({url:cn+'amazon',title:'收款设置',content:'其他介绍。'.repeat(300)+'新增公司主体后绑定亚马逊收款账户。'});
 const {existing,inventory}=await geoInventory(db,'a',study,brand,pages);
 assert.equal(existing[0].url,cn+'amazon');
 assert.match(existing[0].excerpt,/亚马逊/);
 assert.ok(existing.every(r=>r.excerpt.length<=450&&r.verified===!!r.excerpt));
 assert.equal(existing.filter(r=>r.verified).length,24);
 assert.deepEqual(inventory,{planned:0,published:120});
});
