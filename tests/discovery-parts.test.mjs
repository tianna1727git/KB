import test from 'node:test';
import assert from 'node:assert/strict';
import {brandMatch,discoverParts,researchParts} from '../lib/studio/keyword-parts.mjs';

test('preserves brand boundaries and extracts configured products without splitting a name',()=>{
 const brand={name:'Acme Pay',localName:'内容云',aliases:'云钱包、AC+'};
 const terms=discoverParts('Acme Pay Flow Card注册费用',brand,{products:['Flow Card','Flow','其他产品']});
 for(const word of ['Flow Card','Acme Pay','内容云','云钱包','AC+'])assert.ok(terms.includes(word),word);
 for(const word of ['Flow','Card','Pay','其他产品','派安盈','Acme Pay Flow Card注册费用'])assert.ok(!terms.includes(word),word);
 assert.equal(brandMatch('如何使用AC+开通',brand),'AC+');
 assert.equal(brandMatch('Acme Payout',brand),undefined);
 assert.equal(brandMatch('Payout充值'),undefined);
 assert.deepEqual(discoverParts('派安盈随心付'),['派安盈','随心付','Payoneer']);
});

test('keeps multi-word entities and derives an action without inventing tooling or payment support',()=>{
 assert.deepEqual(new Set(discoverParts('ChatGPT Plus订阅服务')),new Set(['ChatGPT','ChatGPT Plus','ChatGPT订阅']));
 assert.deepEqual(discoverParts('GitHub   Copilot 订阅费用'),['GitHub Copilot订阅','GitHub Copilot']);
 assert.deepEqual(discoverParts('OpenAI API充值'),['OpenAI API']);
 assert.deepEqual(discoverParts('TikTok Shop收款'),['TikTok Shop']);
 assert.deepEqual(researchParts('ChatGPT订阅'),[],'do not alter legacy metric parentage');
 assert.deepEqual(discoverParts('如何报名PMP'),['PMP','PMP报名']);
 assert.ok(discoverParts('PMP认证费用').includes('PMP认证'));
});

test('separates collection, supplier and marketplace demand and limits neighbours to one hop',()=>{
 const income=discoverParts('外贸企业海外客户付款方式');
 assert.ok(income.includes('海外客户付款')&&income.includes('外贸收款'));
 assert.ok(!income.some(t=>/供应商|跨境付款|对外支付/.test(t)));
 const costs=discoverParts('供应商付款');
 assert.ok(costs.includes('支付货款')&&!costs.some(t=>t.includes('收款')));
 const sales=discoverParts('亚马逊跨境电商收款');
 for(const word of ['亚马逊','亚马逊收款','跨境电商收款','跨境收款'])assert.ok(sales.includes(word),word);
 const parent=discoverParts('跨境收款');
 assert.ok(parent.includes('海外收款')&&parent.includes('电商收款')&&!parent.includes('店铺收款'));
});

test('explores non-payment tasks without inserting arbitrary brands or short fragments',()=>{
 const team=discoverParts('海外员工薪酬管理');
 for(const word of ['海外用工','薪酬管理','海外薪酬管理'])assert.ok(team.includes(word),word);
 assert.ok(!team.some(t=>/付款|收款|派安盈/.test(t)));
 assert.deepEqual(discoverParts('海外招聘与跨境用工'),['海外招聘','跨境用工']);
 const tools=discoverParts('企业如何降低海外软件订阅成本');
 assert.ok(tools.includes('海外软件')&&tools.includes('软件订阅'));
 for(const term of ['','https://example.org/收款','供应商付款，跨境收款','采购\n订阅','付款','API',null])
  assert.deepEqual(discoverParts(term),[]);
});

test('separates the market, business role and coordinated tasks without changing the payer',()=>{
 assert.deepEqual(new Set(discoverParts('外贸B2B收款')),new Set(['B2B收款','外贸收款']));
 assert.deepEqual(discoverParts('海外软件采购与订阅'),['海外软件采购','海外软件订阅']);
 assert.ok(discoverParts('跨境电商平台采购').includes('跨境采购'));
 assert.ok(discoverParts('跨境电商出口退税').includes('出口退税'));
 assert.ok(discoverParts('企业海外员工管理').includes('海外用工'));
 assert.ok(discoverParts('全球用工').includes('跨境用工'));
 assert.ok(!discoverParts('跨境客户付款').includes('跨境付款'));
 assert.ok(!discoverParts('向海外客户付款').includes('外贸收款'));
});
