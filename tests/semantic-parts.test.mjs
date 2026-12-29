import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverParts,researchParts,separateTasks} from '../lib/studio/keyword-parts.mjs';
import {expandClusterTerms,selectClusters} from '../lib/studio/cluster-selection.mjs';
import {recommendClusters} from '../lib/studio/research-clusters.mjs';

test('a method that qualifies a task must not introduce a different transaction',()=>{
 for(const [source,cut] of [
  ['支持多付款方式收款','支持多付款'],
  ['商家支持多种支付方式收款','商家支持多种支付'],
  ['海外信用卡付款方式收单','海外信用卡付款'],
  ['Amazon付款方式收款','Amazon付款'],
  ['独立站收款支持多种付款方式','独立站收款支持多种付款'],
  ['供应商收款方式付款','供应商收款'],
  ['企业采购流程对账','企业采购'],
  ['海外招聘流程入职','海外招聘']
 ]){
  for(const split of [discoverParts,researchParts])
   assert.ok(!split(source).includes(cut),source+' → '+cut);
 }
 assert.deepEqual(discoverParts('Amazon付款方式收款'),['Amazon']);
 assert.deepEqual(discoverParts('支持多付款方式收款'),[]);
});

test('shortening and coordinated queries retain the object of a quantity modifier',()=>{
 for(const term of ['支持多种收款方式','多种付款方式','海外多种招聘方式','独立站支持多种支付方式']){
  const fragment=term.replace(/方式$/,'');
  assert.ok(!discoverParts(term).includes(fragment),term);
  assert.ok(!separateTasks(term+'与供应商付款').includes(fragment),term);
 }
 for(const [term,valid] of [
  ['多币种付款方式','多币种付款'],['跨境批量付款流程','跨境批量付款'],
  ['商户多渠道收款方式','商户多渠道收款'],['海外供应商付款方式对比','海外供应商付款'],
  ['TikTok Shop收款方式','TikTok Shop收款'],['全球员工招聘流程','全球招聘']
 ])assert.ok(discoverParts(term).includes(valid),term);
});

test('automatic and editor paths never turn a dangling modifier into a selected keyword',()=>{
 const topic='企业跨境收付款',name='多支付方式满足客户付款偏好';
 const valid='支持多付款方式收款',fragment='支持多付款';
 const filtered=[];
 const rows=recommendClusters({topic,ideas:[{name,terms:[valid,'企业收款多渠道',fragment]}],
  filtered,history:[{opportunities:{entries:[{keyword:fragment,volume:9999}]}}]});
 assert.ok(rows.some(row=>row.terms.includes(valid)));
 assert.ok(filtered.some(row=>row.keyword===fragment));
 assert.ok(!rows.some(row=>row.terms.includes(fragment)));
 assert.ok(!expandClusterTerms([valid],topic,name).includes(fragment));
 assert.throws(()=>selectClusters([{name,terms:[fragment]}],topic),/缺少独立搜索需求/);
});
