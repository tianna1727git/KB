import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverParts,platformKeys,separateTasks} from '../lib/studio/keyword-parts.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';
import {businessTask,researchCategory} from '../lib/studio/research-category.mjs';

test('platform scope survives region qualifiers and Chinese/English boundaries',()=>{
 for(const [word,id] of [['Amazon US收款','amazon'],['亚马逊EU回款','amazon'],
  ['TikTok Shop UK收款','tiktok'],['阿里巴巴国际站收款','alibaba.com']]){
  assert.deepEqual([...platformKeys(word)],[id]);
  assert.throws(()=>selectClusters([{name:'店铺回款',terms:[word]}],'Shopee跨境收款'),/平台/);
 }
 assert.equal(platformKeys('Amazonian软件').size,0);
 assert.deepEqual([...platformKeys('阿里巴巴1688与Alibaba.com')],['1688','alibaba.com']);
});

test('do not transfer a shared action across platforms, API products or actors',()=>{
 for(const phrase of ['亚马逊与ChatGPT订阅费用','ChatGPT与Shopee店铺收款',
  'OpenAI API与ChatGPT订阅','向海外客户收款与提现','供应商付款与收款手续费']){
  assert.deepEqual(separateTasks(phrase),[],phrase);
  assert.deepEqual(discoverParts(phrase),[],phrase);
 }
 assert.deepEqual(separateTasks('跨境收款与付款费用'),['跨境收款','跨境付款']);
 assert.deepEqual(separateTasks('海外招聘与入职费用'),['海外招聘','海外入职']);
 assert.deepEqual(separateTasks('店铺收款与供应商付款手续费'),['店铺收款','供应商付款']);
 assert.deepEqual(separateTasks('跨境电商收款与回款手续费'),['跨境电商收款','跨境电商回款']);
});

test('shortening preserves which party pays and what the reader is asking for',()=>{
 for(const [source,expected,spurious] of [
  ['亚马逊平台打款手续费','亚马逊平台打款','亚马逊打款'],
  ['亚马逊卖家付款手续费','亚马逊卖家付款','亚马逊付款'],
  ['Shopify付款请求费用','Shopify付款请求','Shopify付款'],
  ['海外客户付款请求费用','海外客户付款请求','海外客户付款'],
  ['1688采购付款请求费用','1688采购付款请求','1688付款']
 ]){
  const terms=discoverParts(source);
  assert.ok(terms.includes(expected)&&!terms.includes(spurious),source);
 }
 assert.ok(discoverParts('AI平台刷卡手续费').includes('AI平台刷卡'));
});

test('participants and market statistics do not imply transaction demand',()=>{
 for(const [source,spurious] of [['Amazon收款人设置','Amazon收款'],
  ['Shopify付款方信息','Shopify付款'],['ChatGPT订阅收入','ChatGPT订阅']]){
  assert.ok(!discoverParts(source).includes(spurious));
  assert.equal(businessTask(source),false);
 }
 assert.ok(businessTask('付款方式'));
 assert.ok(businessTask('收款人开户'));
 const brand={name:'Payoneer',products:['随心付解决方案']};
 assert.equal(researchCategory('随心付款',brand),'业务场景词');
 assert.equal(researchCategory('随心付手续费',brand),'品牌相关词');
 assert.ok(!discoverParts('随心付款',brand).includes('随心付'));
});
