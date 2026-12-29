import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';
import {flowOf,roleIssue} from '../lib/studio/transaction-role.mjs';
import {recommendClusters} from '../lib/studio/research-clusters.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';

const index=brandIndex(defaults,[],[]);
function run(topic,ideas=[],entries=[]){
 const audit={pending:[],reassigned:[],filtered:[]};
 const rows=recommendClusters({topic,ideas,brand:defaults,index,...audit,history:[{opportunities:{entries}}]});
 const terms=rows.flatMap(c=>c.terms);
 assert.ok(terms.length,topic);
 const {seeds}=selectClusters(rows,topic,defaults);
 for(const r of [...audit.pending,...audit.filtered])assert.ok(!terms.includes(r.keyword),r.keyword);
 return {terms,rows,seeds,...audit};
}

test('classify who pays whom before card type, account, fees or payment method',()=>{
 for(const word of ['客户向企业付款','海外客户信用卡付款','买家刷卡支付','平台向卖家打款','亚马逊给卖家打款',
  '客户使用信用卡支付订阅费','软件商店收取订阅费','商家接入信用卡支付','向客户发起付款请求',
  '收款请求支付方式','网站接受银行卡付款','开通支付网关','AI平台支持买家刷卡']){
  assert.equal(flowOf(word),'inbound',word);
  assert.equal(roleIssue('企业对外付款',word),'conflict',word);
 }
 for(const word of ['企业向海外客户付款','给供应商转账','向平台打款','向亚马逊打款','独立站卖家支付广告费',
  '独立站运营者购买AI订阅','供应商付款到账时间','采购退款到账','ChatGPT刷卡手续费']){
  assert.equal(flowOf(word),'outbound',word);
  assert.equal(roleIssue('企业跨境收款',word),'conflict',word);
 }
 assert.equal(flowOf('企业跨境支付'),'mixed');
 assert.equal(flowOf('收款后向供应商付款'),'mixed');
 assert.equal(flowOf('海外员工入职'),'unknown');
});

test('unresolved merchant role cannot inherit a product or priority, even with high volume',()=>{
 const topic='派安盈AI平台刷卡机会';
 const pending=['独立站支持AI刷卡','独立站AI支付插件','独立站AI信用卡支付'];
 const invalid=['独立站AI刷卡收款','AI平台接入信用卡支付','AI平台开通支付网关','AI平台支持买家刷卡'];
 const valid=['AI平台刷卡支付','AI平台信用卡支付','AI平台刷卡手续费'];
 const source={name:'独立站与AI平台集成刷卡收单',terms:[...pending,...invalid,...valid]};
 const correct={name:'AI平台订阅付款',terms:['AI订阅',...pending]};
 for(const ideas of [[source],[correct,source],[source,correct]]){
  const result=run(topic,ideas,pending.map(keyword=>({keyword,volume:9900})));
  assert.deepEqual(result.pending.map(t=>t.keyword).sort(),[...pending].sort());
  for(const row of result.pending){
   assert.ok(row.reason.includes('收款')&&!row.targets.length);
   assert.ok(!result.seeds.includes(row.keyword));
  }
  for(const t of invalid)assert.ok(result.filtered.some(f=>f.keyword===t&&!f.targets?.length),t);
  for(const t of valid)assert.ok(result.reassigned.some(f=>f.keyword===t&&f.to.includes('付款')),t);
 }
});

test('a merchant can accept payments on its own site without absorbing marketplace payouts',()=>{
 const terms=['独立站信用卡收款','买家刷卡支付','海外客户信用卡付款','商家接入信用卡支付',
 '网站接受银行卡付款','独立站支付网关','独立站店铺回款'];
 const wrong=['亚马逊收款','TikTok Shop UK回款','Amazon US收款','独立站广告费支付'];
 const result=run('独立站收款',[{name:'信用卡收单',terms:[...terms,...wrong]}]);
 for(const term of terms)assert.ok(result.terms.includes(term),term);
 for(const term of wrong)assert.ok(result.filtered.some(f=>f.keyword===term),term);
 assert.ok(!result.rows.some(row=>row.flow==='outbound'));
});

test('a repeated term with equally specific owners stays pending regardless of input order',()=>{
 const word='跨境收款手续费';
 const pair=['美国','欧洲'].map(region=>({name:region+'店铺收款',terms:[region+'店铺收款账户',word]}));
 for(const ideas of [pair,[...pair].reverse()]){
  const {pending,seeds}=run('跨境电商收款',ideas,[{keyword:word,volume:4000}]);
  assert.deepEqual(pending.map(t=>t.keyword),[word]);
  assert.deepEqual(new Set(pending[0].targets),new Set(pair.map(c=>c.name)));
  assert.ok(!seeds.includes(word));
 }
});

test('fall back to reader tasks even with a misleading label or joined brand and platform',()=>{
 const bad=run('海外供应商付款',[{name:'足球直播',terms:['供应商付款']}]);
 assert.ok(!bad.rows.some(r=>r.name==='足球直播'));
 assert.ok(bad.terms.includes('供应商付款'));
 for(const [topic,expected] of [['企业跨境支付','供应商付款'],['派安盈国际支付','电商收款'],
  ['外贸企业海外招聘','海外招聘'],['出海企业订阅续费','自动续费'],['Payoneer1688跨境直采','1688批量付款'],
  ['PayoneerChatGPT订阅','ChatGPT订阅'],['PayoneerTikTok Shop UK回款','TikTok Shop收款']]){
  assert.ok(run(topic).terms.includes(expected),topic);
 }
 const fees=run('海外AI工具刷卡',[{name:'付费成本',terms:['ChatGPT刷卡手续费']}]);
 assert.ok(!fees.terms.includes('ChatGPT订阅'));
});
