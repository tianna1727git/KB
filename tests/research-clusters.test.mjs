import test from 'node:test';
import assert from 'node:assert/strict';
import {flowOf,flowConflict,recommendClusters} from '../lib/studio/research-clusters.mjs';
import {isBrandTerm,researchParts} from '../lib/studio/keyword-parts.mjs';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';
import {coverage} from '../lib/studio/sourcing-editorial.mjs';
import {DEFAULT_PERSONAS as readers} from '../lib/studio/persona-defaults.mjs';

const campaign='派安盈AI平台刷卡机会';
const options={brand:defaults,index:brandIndex(defaults,[],[]),readers};
const suggest=(topic,extra={})=>recommendClusters({...options,topic,...extra});

test('splits independently measurable entities, not individual words inside a search',()=>{
 assert.deepEqual(researchParts('派安盈随心付'),['派安盈','随心付']);
 assert.deepEqual(researchParts('Payoneer 本地收款账户'),['Payoneer','本地收款账户']);
 const brand={name:'ContentPay',localName:'内容云'};
 assert.deepEqual(researchParts('内容云全球付款手续费',brand),['内容云','全球付款']);
 assert.equal(isBrandTerm('派安盈',brand),false);
 assert.equal(isBrandTerm('P卡',defaults),false);
 assert.deepEqual(researchParts('OpenAI API充值'),['OpenAI API']);
 assert.deepEqual(researchParts('1688采购付款'),['1688','1688采购','1688付款']);
 for(const word of ['ChatGPT订阅','AI订阅','店铺收款','供应商付款','Payout充值'])
  assert.deepEqual(researchParts(word),[],word);
});

test('keeps brand, product and platform demand separate across payment and collection campaigns',()=>{
 for(const [topic,reference,anchor] of [
  [campaign,'随心付','派安盈随心付'],[campaign,'OpenAI API','OpenAI API充值'],
  ['1688跨境直采','1688','1688付款'],['亚马逊跨境收款','亚马逊','亚马逊收款'],
  ['Shopee跨境收款','Shopee','Shopee收款'],['跨境电商收款','派安盈','本地收款账户'],
  ['海外供应商付款','派安盈','供应商付款']
 ]){
  const rows=suggest(topic);
  const pool=rows.flatMap(r=>r.terms);
  const {seeds}=selectClusters(rows.filter(r=>r.terms.includes(anchor)),topic,defaults);
  assert.ok(pool.includes(reference),reference);
  assert.ok(!seeds.includes(reference),reference);
  assert.ok(seeds.includes(anchor),anchor);
 }
});

test('company-wide popularity cannot boost a specific product or mark a topic as covered',()=>{
 const history=[{opportunities:{entries:[{keyword:'派安盈',volume:11973},{keyword:'随心付',volume:95}]}}];
 const getCard=rows=>rows.find(r=>r.product==='随心付解决方案');
 const card=getCard(suggest(campaign,{history,titles:['派安盈官网','随心付']}));
 assert.equal(card.terms[0],'随心付');
 assert.deepEqual(new Set(card.terms),new Set(['派安盈随心付','派安盈','随心付','Payoneer']));
 const brandOnly=[{opportunities:{entries:[{keyword:'派安盈',volume:11973}]}}];
 assert.equal(getCard(suggest(campaign,{history:brandOnly})).score,getCard(suggest(campaign)).score);
 assert.equal(card.keywords.find(t=>t.keyword==='派安盈随心付').verifiedDemand,false);
 assert.equal(card.coveredTitle,undefined);
});

test('classifies from the business perspective; refunds are not platform earnings',()=>{
 for(const word of ['AI平台刷卡回款周期','商户收单','亚马逊收款','电商店铺提现','平台打款','请求付款']){
  assert.ok(flowConflict(campaign,word),word);
 }
 for(const word of ['AI工具绑卡','AI订阅账单','向供应商付款','1688采购退款到账','向平台打款','供应商付款多久到账']){
  assert.equal(flowOf(word),'outbound',word);
  assert.ok(flowConflict('海外收款',word),word);
 }
 assert.equal(flowOf('海外回款用于1688采购'),'mixed');
 assert.equal(flowOf('采购换汇成本'),'exchange');
 assert.ok(!flowConflict('海外回款用于1688采购','平台回款'));
 assert.ok(!flowConflict('跨境电商','全球付款'));
 assert.ok(!flowConflict(campaign,'退款多久到账'));
});

test('AI card campaign produces distinct buyer jobs with grounded products and relevant readers',()=>{
 const ideas=[
  {name:'AI平台刷卡回款周期',terms:['AI平台支付到账','AI平台收款时间']},
  {name:'AI续费核算',scenario:'商家收款',terms:['AI平台费用','AI订阅费用']},
  {name:'AI续费支付',terms:[campaign,'派安盈ＡＩ平台刷卡机会','AI平台刷卡回款周期','AI工具收款']},
 ];
 const rows=suggest(campaign,{ideas});
 assert.ok(rows.length>=8&&rows.length<=12);
 assert.ok(rows.every(r=>r.flow==='outbound'&&r.url.startsWith(defaults.sites[0])&&r.reason&&r.scenario));
 const terms=rows.flatMap(r=>r.terms);
 assert.ok(terms.length>=30&&terms.length<=60&&new Set(terms).size===terms.length);
 const {seeds}=selectClusters(rows,campaign);
 assert.equal(seeds.length,12);
 assert.ok(rows.every(c=>c.terms.some(t=>seeds.includes(t))));
 for(const t of ['AI订阅','随心付','ChatGPT订阅','Claude订阅','Cursor订阅','AI API','取消订阅','AI设计工具','OpenRouter充值'])
  assert.ok(terms.includes(t),t);
 assert.ok(rows.every(r=>!r.terms.includes(r.name)&&!r.terms.includes(campaign)));
 assert.deepEqual(rows.find(r=>r.name.includes('财务')).readerIds,['finance-lead']);
 assert.ok(rows.some(r=>r.product==='随心付解决方案'));
 const withoutIndex=suggest(campaign,{index:[]});
 assert.ok(withoutIndex.some(r=>r.terms.includes('ChatGPT订阅')));
 assert.ok(withoutIndex.every(r=>!r.url&&!r.product));
 assert.ok(!suggest('AI平台卖家收款').some(r=>r.flow==='outbound'));
});

test('keeps distinct search needs without padding or counting paraphrases',()=>{
 const ideas=[
  {name:'境外供应商支付',terms:['供应商如何付款','供应商怎么付款','供应商付款方式','供应商付款费用','供应商付款币种','供应商付款到账时间','供应商付款条款']},
  {name:'境外供应商付款异常',terms:['供应商付款失败','供应商付款失败？','商家回款']}
 ];
 const rows=suggest('全球付款',{ideas});
 assert.equal(rows.length,2);
 const terms=rows.find(r=>r.name===ideas[0].name).terms;
 for(const word of ['供应商付款','供应商付款方式','供应商付款费用','供应商付款币种','供应商付款到账时间','供应商付款条款'])
  assert.ok(terms.includes(word),word);
 assert.ok(!terms.some(t=>/如何|怎么/.test(t)));
 assert.deepEqual(rows.find(r=>r.name===ideas[1].name).terms,['供应商付款失败']);
});

test('merges reader IDs, screens invalid queries, and ignores forged product evidence',()=>{
 const valid={name:'跨境电商店铺收款',scenario:'绑定店铺',product:'虚构',url:'https://fake.test',terms:[
  '跨境电商店铺收款','电商收款'+'费'.repeat(41),'电商收款条件','电商 收款条件','店铺收款费用'
 ]};
 const rows=suggest('跨境收款',{ideas:[{...valid,readerIds:['finance-lead','fake']},
  {...valid,readerIds:['trade-business-owner']},{name:'供应商付款',terms:['供应商付款方式','全球付款手续费']}]});
 const row=rows.find(r=>r.name===valid.name);
 assert.deepEqual(new Set(row.terms),new Set(['电商收款','店铺收款','电商收款条件','店铺收款费用']));
 assert.equal(row.terms.length,4);
 assert.equal(row.product,'本地收款账户');
 assert.deepEqual(row.readerIds,['finance-lead','trade-business-owner']);
 assert.ok(rows.every(r=>r.flow==='inbound'));
 const payouts=suggest('全球付款');
 assert.ok(payouts.length&&payouts.every(r=>r.flow==='outbound'));
 const requests=suggest('海外客户回款',{ideas:[{name:'向客户请款',terms:['收款请求申请','收款请求支付方式']}]});
 assert.equal(requests[0].product,'快速收款请求');
});

test('respects primary site and previous editorial coverage while ranking by distinct reader task',()=>{
 const topic='1688跨境直采',brand={...defaults,sites:[...defaults.sites].reverse()};
 const fallback=suggest(topic,{brand,index:brandIndex(brand,[],[])});
 assert.ok(fallback.length&&fallback.every(r=>!r.url&&!r.product));
 const unmeasured=suggest(topic,{history:[{demand:{keywords:[
  {keyword:'1688采购换汇',metrics:{longkeyword:{pcSearchVolume:200}}}
 ]}}]});
 assert.ok(unmeasured.flatMap(c=>c.keywords).every(t=>!t.verifiedDemand));
 const rows=suggest(topic,{published:coverage,history:[{opportunities:{entries:[
  {keyword:'1688采购换汇',volume:200}
 ]}}]});
 assert.equal(rows[0].flow,'exchange');
 assert.equal(rows[0].product,'优汇解决方案');
 assert.match(rows[0].coveredTitle,/官网专题/);
 assert.ok(rows[0].coveredURL.startsWith(defaults.sites[0]));
 assert.ok(rows.some(r=>r.terms.includes('1688采购退款到账')));
});

test('a broad mixed campaign offers separate receiving and spending directions without padding',()=>{
 const topic='企业跨境收付款';
 const {clusters,seeds}=selectClusters(suggest(topic),topic);
 assert.deepEqual(new Set(clusters.map(c=>c.flow)),new Set(['outbound','inbound']));
 assert.ok(seeds.length<=12);
 for(const c of clusters)assert.ok(c.terms.every(word=>!flowConflict(c.name,word)));
});

test('history promotes measured platform searches over unverified and sub-five variants',()=>{
 const rows=suggest(campaign,{ideas:[{name:'对话式AI订阅付款',terms:['Gemini付款','Claude订阅']}],
  history:[{opportunities:{entries:[{keyword:'Claude订阅',volume:380},{keyword:'ChatGPT订阅',volume:'<5'}]}}]});
 const dialogue=rows.find(r=>r.name==='对话式AI订阅付款');
 assert.equal(dialogue.terms[0],'Claude订阅');
 assert.equal(dialogue.terms.at(-1),'ChatGPT订阅');
 assert.ok(dialogue.terms.includes('Gemini付款'));
});
