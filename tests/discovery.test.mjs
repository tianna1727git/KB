import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';
import {recommendClusters,flowOf} from '../lib/studio/research-clusters.mjs';
import {selectClusters,clusterScope} from '../lib/studio/cluster-selection.mjs';
import {pastDemand} from '../lib/studio/discovery.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {researchPolicy,discoveryPreferences,buildResearchPrompt} from '../lib/studio/research-guide.mjs';

function trial(topic,ideas=[],extra={}){
 const filtered=[];
 const rows=recommendClusters({topic,brand:defaults,index:brandIndex(defaults,[],[]),ideas,filtered,...extra});
 const {seeds,clusters}=selectClusters(rows,topic,extra.brand||defaults);
 const words=rows.flatMap(c=>c.keywords);
 const terms=words.map(k=>k.keyword);
 const report={campaign:{topic,seeds,clusters}};
 assert.equal(new Set(terms).size,terms.length);
 assert.deepEqual(opportunityRows(report).filter(r=>r.filtered).map(r=>r.keyword),[]);
 return {rows,words,terms,seeds,filtered,report};
}

test('use the audience and business task even without a matching product page',()=>{
 const topic='全球员工管理';
 const {rows,terms,filtered}=trial(topic,[{
  name:'跨境招聘与入职',terms:['海外用工','海外招聘','海外雇佣','员工入职','全球付款','篮球比赛','随心付','游戏充值'],
  readerIds:['hr','bogus'],url:'https://fake.test',product:'伪造产品'
 }],{readers:[{id:'hr',title:'人事负责人'}]});
 assert.equal(rows.length,1);
 assert.deepEqual(rows[0].readerIds,['hr']);
 assert.ok(!rows[0].url&&!rows[0].product);
 for(const term of ['海外用工','海外招聘','员工入职','海外雇佣'])assert.ok(terms.includes(term),term);
 for(const term of ['篮球比赛','游戏充值','随心付','全球付款'])
  assert.ok(filtered.some(k=>k.keyword===term&&k.reason),term);
});

test('preserve the specified platform and the business paying or receiving',()=>{
 const topic='亚马逊跨境收款';
 const {terms,filtered,report}=trial(topic,[{name:'店铺回款',terms:[
  '亚马逊收款','亚马逊收款账户','Shopee收款','独立站收款','亚马逊广告付款','向海外客户付款','亚马逊登录'
 ]}]);
 assert.ok(terms.includes('亚马逊')&&terms.includes('亚马逊收款'));
 for(const t of ['Shopee收款','独立站收款','亚马逊广告付款','向海外客户付款','亚马逊登录'])
  assert.ok(filtered.some(k=>k.keyword===t&&k.reason),t);
 assert.equal(flowOf('海外客户付款'),'inbound');
 assert.equal(flowOf('向海外客户付款'),'outbound');
 const scope=clusterScope(topic,report.campaign.clusters);
 for(const keyword of ['亚马逊游戏充值','亚马逊收款客服电话','Shopee收款','亚马逊付款'])
  assert.ok(scope.rejected({keyword,seeds:['亚马逊收款']}),keyword);
});

test('keep wider research visible, but never seed expansion or plan using company or platform totals',()=>{
 const topic='派安盈AI平台刷卡机会';
 const entries=[{keyword:'派安盈随心付',volume:'<5'},{keyword:'派安盈',volume:11973},
  {keyword:'随心付',volume:95},{keyword:'ChatGPT订阅',volume:997},{keyword:'Claude订阅',volume:0}];
 const {words,report,seeds}=trial(topic,[
  {name:'企业卡订阅付款',terms:['派安盈随心付','富友随心付','随心付POS机代理']},
  {name:'对话工具订阅',terms:['ChatGPT Plus订阅服务','Claude订阅','AI办公工具','海外软件']}
 ],{history:[{opportunities:{entries}}]});
 const word=t=>words.find(r=>r.keyword===t);
 assert.equal(word('随心付').historyVolume,95);
 assert.equal(word('派安盈随心付').historyVolume,'<5');
 assert.equal(word('Claude订阅').historyVolume,0);
 assert.equal(word('ChatGPT').historyVolume,undefined);
 assert.equal(word('ChatGPT订阅').label,'优先研究');
 assert.ok(!word('随心付POS机代理')&&!word('富友随心付'));
 assert.ok(seeds.includes('ChatGPT订阅'));
 report.opportunities={entries};
 const rows=opportunityRows(report);
 for(const term of ['派安盈','随心付','ChatGPT','海外软件','AI办公工具']){
  const row=rows.find(r=>r.keyword===term);
  assert.ok(row&&!row.filtered&&!row.planningEligible&&!seeds.includes(term),term);
  assert.equal(row.targetUV,null);
 }
});

test('latest manual, exact measurement prevails; traffic and variants do not fill gaps',()=>{
 const demand=pastDemand([{demand:{keywords:[
  {keyword:'Cloud Box',metrics:{baiduMarketing:{volume:34,queriedAt:'2026-11-30T18:00:00Z'}}},
  {keyword:'CloudBox',metrics:{longkeyword:{pcSearchVolume:3000}}},
  {keyword:'Flow',metrics:{baiduMarketing:{keyword:'Flow Card',volume:198}}}
 ]}},{opportunities:{entries:[
  {keyword:'Cloud Box',period:'2026-12',volume:'<5'},
  {keyword:'Cloud Box',period:'2026-10',volume:500}
 ]}}]);
 assert.equal(demand('cloud   box').volume,'<5');
 assert.equal(demand('CloudBox'),undefined);
 assert.equal(demand('Flow'),undefined);
});

test('starter suggestions preserve task scope and can cover non-card subjects without a model',()=>{
 for(const [topic,example] of [['全球用工','海外用工'],['外贸企业B2B收款','B2B收款'],
  ['海外广告付款','广告账户充值'],['企业跨境换汇','换汇成本'],['批量付款','批量支付'],
  ['海外软件采购与订阅','海外软件订阅'],['独立站收款','独立站收单']]){
  const {terms}=trial(topic);
  assert.ok(terms.includes(example)&&!terms.includes(topic),topic);
 }
 const {terms}=trial('AI编程工具订阅');
 assert.ok(terms.includes('Cursor订阅'));
 assert.ok(!terms.some(t=>/ChatGPT|Midjourney|HeyGen/.test(t)));
 const procurement=trial('1688采购换汇');
 assert.ok(procurement.rows.every(r=>r.flow==='exchange'));
});

test('do not let lookup priority override the planning rules or exceed lookup limits',()=>{
 const defaults=researchPolicy.validate(researchPolicy.defaults);
 assert.equal(discoveryPreferences(defaults).length,2);
 const rules=[['拆词与拓词','只研究本地化称呼'],...defaults.slice(2)];
 assert.equal(discoveryPreferences(rules).find(([name])=>name==='拆词与拓词')[1],'只研究本地化称呼');
 assert.ok(!buildResearchPrompt({rules,articles:[]}).constraints.some(r=>r.includes('只研究本地化称呼')));
 const ideas=Array.from({length:12},(_,i)=>({name:'跨境物流渠道'+i,terms:
  Array.from({length:10},(_,j)=>'物流渠道'+i+'方案'+j)}));
 const {rows,terms,seeds}=trial('跨境物流管理',ideas);
 assert.equal(rows.length,12);
 assert.equal(terms.length,60);
 assert.ok(rows.every(r=>r.terms.length>0&&r.terms.length<=10));
 assert.ok(seeds.length<=12);
});