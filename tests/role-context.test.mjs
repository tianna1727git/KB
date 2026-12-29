import test from 'node:test';
import assert from 'node:assert/strict';
import {flowOf,clusterFlow,clusterFlowConflict,roleIssue} from '../lib/studio/transaction-role.mjs';

test('a payment method used for collection does not create a second transaction',()=>{
 for(const word of ['支持多付款方式收款','商户支持多种付款方式收款','通过多种支付渠道进行收款',
  '收款方式','收款方案','收款方如何收款','独立站收款支持多种支付方式','独立站收款支持信用卡支付','付款方式用于收款',
  '多支付方式满足客户付款偏好','买家向卖家付款','客户向商户信用卡支付','海外客户信用卡付款']){
  assert.equal(flowOf(word),'inbound',word);
  assert.equal(roleIssue('企业对外付款',word),'conflict',word);
 }
 for(const word of ['企业向海外客户付款','给境外买家打款','企业向供应商付款','支付给收款方','供应商付款方式']){
  assert.equal(flowOf(word),'outbound',word);
 }
 for(const word of ['平台回款后给供应商付款','企业付款方式与收款方式','客户付款与广告费支付']){
  assert.equal(flowOf(word),'mixed',word);
 }
 assert.equal(roleIssue('跨境收款','独立站信用卡支付'),'ambiguous');
});

test('marketplace disbursement depends on the sender, not the platform or checkout verb alone',()=>{
 for(const platform of ['Amazon','Amazon美国站','Shopee','Walmart','eBay','TikTok Shop UK','虾皮','电商平台']){
  for(const suffix of ['打款','卖家打款','向卖家打款','给商家结算打款','回款周期']){
   assert.equal(flowOf(platform+suffix),'inbound',platform+suffix);
  }
  for(const word of ['向'+platform+'打款','企业给'+platform+'卖家付款',platform+'卖家支付广告费']){
   assert.equal(flowOf(word),'outbound',word);
  }
 }
 for(const word of ['跨境平台收入到账','平台收入结算','平台向企业打款','亚马逊给公司打款','PayoneerAmazon打款']){
  assert.equal(flowOf(word),'inbound',word);
 }
 for(const word of ['企业向第三方平台打款','向供应商转账','企业在亚马逊向卖家付款','Walmart卖家打款给供应商','1688采购打款']){
  assert.equal(flowOf(word),'outbound',word);
 }
 assert.equal(flowOf('企业跨境收付款：平台向卖家打款、企业向供应商付款与独立站信用卡支付'),'mixed');
});

test('keyword evidence outranks a mixed heading and never depends on row order',()=>{
 const name='多支付方式满足客户付款偏好';
 for(const [terms,expected] of [
  [['跨境银行转账收款','PayPal企业收款','企业收款多渠道'],'inbound'],
  [['海外广告费支付','企业向供应商打款'],'outbound'],
  [['店铺回款','供应商付款'],'mixed'],
  [['1688','采购换汇成本'],'exchange']
 ]){
  for(const order of [terms,terms.toReversed()]){
   assert.equal(clusterFlow({name,terms:order},'企业跨境收付款'),expected);
  }
 }
 const merchant={name:'独立站收款及信用卡支付',terms:['Checkout接入','客户信用卡付款','DTC收款']};
 assert.equal(clusterFlow(merchant),'inbound');
 assert.ok(clusterFlowConflict(merchant,'供应商付款'));
 assert.ok(!clusterFlowConflict(merchant,'客户付款'));
 assert.equal(clusterFlow({name:'账单对比',scenario:'店铺收款',terms:['跨境对账']}),'inbound');
 assert.equal(clusterFlow({name:'用户培训',terms:['课程时间']}),'unknown');
});
