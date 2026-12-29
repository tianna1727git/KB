import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverParts} from '../lib/studio/keyword-parts.mjs';
import {pastDemand} from '../lib/studio/discovery.mjs';

test('shortens qualified tasks before one-hop expansion without adding unrelated jobs',()=>{
 for(const [phrase,expected] of [
  ['企业海外员工薪酬管理成本',['海外薪酬管理','薪酬管理','海外用工']],
  ['企业换汇成本核算',['换汇成本','汇兑损失','汇损']],
  ['跨境物流成本',['跨境物流','国际物流','跨境运输']],
  ['跨境广告投放成本',['跨境广告投放','海外广告投放']],
  ['如何降低广告账户充值手续费',['广告账户充值','广告费支付']]
 ]){
  const words=discoverParts(phrase);
  for(const term of expected)assert.ok(words.includes(term),term);
  assert.ok(!words.some(t=>/派安盈|付款|收款|订阅|如何/.test(t)),phrase);
 }
 const collection=discoverParts('跨境收款手续费');
 assert.ok(collection.includes('跨境收款')&&collection.includes('电商收款'));
 assert.ok(!collection.includes('店铺收款'),'avoid chaining neighbours of 电商收款');
});

test('preserves the payer when shortening requests for payment and supplier transfers',()=>{
 const payouts=discoverParts('如何给海外供应商付款');
 assert.ok(payouts.includes('供应商付款')&&payouts.includes('海外供应商付款'));
 assert.ok(discoverParts('企业如何向境外供应商打款手续费').includes('供应商打款'));
 assert.deepEqual(discoverParts('向海外客户付款方式'),['向海外客户付款']);
 assert.deepEqual(discoverParts('向平台打款手续费'),['向平台打款']);
 assert.ok(discoverParts('海外客户付款方式').includes('外贸收款'));
 assert.ok(!discoverParts('海外客户付款与提现').includes('海外客户提现'));
});

test('pairs only explicitly shared actions and preserves independent entity measurements',()=>{
 const words=discoverParts('TikTok Shop与Shopee跨境店铺收款手续费');
 assert.deepEqual(new Set(words),new Set(['TikTok Shop','Shopee','TikTok Shop收款','Shopee收款']));
 const demand=pastDemand([{opportunities:{entries:[
  {keyword:'TikTok Shop',volume:320},{keyword:'Shopee收款',volume:'<5'}
 ]}}]);
 assert.deepEqual(Object.fromEntries(words.map(w=>[w,demand(w)?.volume])),{
  'TikTok Shop':320,'Shopee':undefined,'TikTok Shop收款':undefined,'Shopee收款':'<5'
 });
 assert.deepEqual(new Set(discoverParts('亚马逊和Lazada收款账户绑定')),
  new Set(['亚马逊','Lazada','亚马逊收款账户','Lazada收款账户']));
 assert.deepEqual(new Set(discoverParts('Acme Cloud和Beta Suite订阅')),
  new Set(['Acme Cloud','Beta Suite','Acme Cloud订阅','Beta Suite订阅']));
 assert.deepEqual(new Set(discoverParts('亚马逊回款和供应商付款手续费')),
  new Set(['亚马逊','亚马逊回款','供应商付款']));
 assert.deepEqual(discoverParts('海外招聘与入职'),['海外招聘','海外入职']);
});
