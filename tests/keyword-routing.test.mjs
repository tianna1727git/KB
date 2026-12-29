import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendClusters,flowOf,queryIntentKey} from '../lib/studio/research-clusters.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';

function run(topic,ideas,history=[]){
 const audit={pending:[],reassigned:[],filtered:[]};
 const rows=recommendClusters({topic,brand:defaults,index:brandIndex(defaults,[],[]),ideas,history,...audit});
 const terms=rows.flatMap(r=>r.terms);
 assert.equal(new Set(terms.map(queryIntentKey)).size,terms.length);
 for(const t of [...audit.pending,...audit.filtered])assert.ok(!terms.includes(t.keyword),t.keyword);
 for(const entry of audit.reassigned)assert.ok(rows.some(r=>r.name===entry.to&&r.terms.includes(entry.keyword)));
 const {seeds}=selectClusters(rows,topic,defaults);
 return {...audit,rows,terms,seeds};
}

test('a misleading collection proposal cannot discard sound purchase queries or promote an unrelated namesake',()=>{
 const topic='派安盈AI平台刷卡机会';
 const valid=['AI平台刷卡支付','AI平台信用卡支付','AI平台刷卡手续费'];
 const invalid=['AI平台收款','富友随心付','随心付POS机代理','游戏充值'];
 const bad={name:'AI平台收款',terms:[...valid,...invalid],readerIds:['bogus'],url:'https://fake.invalid'};
 const good={name:'AI平台订阅付款',terms:['AI订阅']};
 for(const ideas of [[bad],[bad,good],[good,bad,bad]]){
  const {filtered,reassigned,rows,pending}=run(topic,ideas,[{opportunities:{entries:[
   {keyword:valid[0],volume:150},{keyword:invalid[0],volume:5000}
  ]}}]);
  assert.deepEqual(reassigned.map(r=>r.keyword).sort(),[...valid].sort());
  assert.ok(reassigned.every(e=>e.from===bad.name&&e.to.includes('付款')));
  assert.ok(invalid.every(t=>filtered.some(f=>f.keyword===t&&f.reason&&!f.targets?.length)));
  assert.equal(pending.length,0);
  const words=rows.flatMap(r=>r.keywords);
  assert.equal(words.find(k=>k.keyword===valid[0]).historyVolume,150);
  assert.equal(words.find(k=>k.keyword===valid[1]).historyVolume,undefined);
 }
});

test('route by specific business task or platform even when all source words were swapped',()=>{
 for(const [topic,one,a,two,b] of [
  ['跨境电商收款','亚马逊回款','亚马逊收款账户','虾皮店铺回款','Shopee店铺收款'],
  ['全球员工管理','海外员工招聘','海外招聘','海外薪酬管理','全球发薪'],
  ['1688跨境直采','1688采购退款','1688退款','1688换汇成本','1688采购换汇']
 ]){
  const pair=[{name:one,terms:[b]},{name:two,terms:[a]}];
  for(const ideas of [pair,[...pair].reverse()]){
   const {reassigned}=run(topic,ideas);
   assert.deepEqual(Object.fromEntries(reassigned.map(r=>[r.keyword,r.to])),{[a]:one,[b]:two},topic);
  }
 }
});

test('keep ambiguous keywords out of the default lookup list and expose only eligible destinations',()=>{
 const topic='跨境电商收款';
 const {rows,pending,seeds,filtered}=run(topic,[
  {name:'海外广告付款',terms:['跨境收款手续费','供应商付款']},
  {name:'美国店铺收款',terms:['美国店铺收款账户','店铺收款要什么材料']},
  {name:'欧洲店铺收款',terms:['欧洲店铺收款账户']}
 ]);
 assert.equal(pending.length,1);
 assert.equal(pending[0].keyword,'跨境收款手续费');
 assert.deepEqual(new Set(pending[0].targets),new Set(rows.map(r=>r.name)));
 assert.ok(!seeds.includes(pending[0].keyword));
 assert.ok(!filtered.find(f=>f.keyword==='供应商付款').targets);
 const soft=filtered.find(f=>f.keyword==='店铺收款要什么材料');
 assert.ok(soft.targets.length);
 for(const entry of [pending[0],soft]){
  for(const name of entry.targets){
   const row=rows.find(r=>r.name===name);
   selectClusters([{...row,terms:[...row.terms,entry.keyword]}],topic,defaults);
  }
 }
});

test('separate neutral and repeated cluster names by direction, independently of order or popularity',()=>{
 assert.equal(flowOf('跨境收款手续费'),'inbound');
 assert.equal(flowOf('订阅续费'),'outbound');
 assert.equal(flowOf('采购退款到账'),'outbound');
 const topic='企业跨境收付款',name='业务结算';
 for(const ideas of [
  [{name,terms:['店铺收款','供应商付款']}],
  [{name,terms:['供应商付款','店铺收款']}],
  [{name:'业务收付款',terms:['店铺收款与供应商付款手续费']}],
  [{name,scenario:'商家收款',terms:['店铺收款']},{name,scenario:'对外付款',terms:['供应商付款']}]
 ]){
  const {rows}=run(topic,ideas,[{opportunities:{entries:[{keyword:'店铺收款',volume:9000}]}}]);
  assert.ok(rows.some(r=>r.flow==='outbound'&&r.terms.includes('供应商付款')));
  assert.ok(rows.some(r=>r.flow==='inbound'&&r.terms.includes('店铺收款')));
 }
 const repeated=run('跨境收款',[{name,scenario:'电商收款',terms:['店铺收款']},
  {name,scenario:'电商收款',terms:['海外收款','供应商付款']}]);
 assert.ok(repeated.terms.includes('海外收款'));
 assert.ok(!repeated.terms.includes('供应商付款'));
});
