import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';
import {recommendClusters,queryIntentKey} from '../lib/studio/research-clusters.mjs';
import {selectClusters,clusterScope} from '../lib/studio/cluster-selection.mjs';
import {parseManualVolumes} from '../lib/studio/manual-volumes.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {planningTerm} from '../lib/studio/plan-fit.mjs';

// Feed a sparse or misleading model answer through the same validation,
// manual volume import and planning gates used after editing a selection.
function run(topic,ideas,brand=defaults){
 const audit={reassigned:[],filtered:[],pending:[]};
 const rows=recommendClusters({topic,ideas,brand,index:brandIndex(brand,[],[]),...audit});
 const terms=rows.flatMap(row=>row.terms);
 assert.ok(terms.length&&terms.length<=60,topic);
 assert.equal(new Set(terms.map(queryIntentKey)).size,terms.length);
 const campaign={topic,...selectClusters(rows,topic,brand)};
 const scope=clusterScope(topic,campaign.clusters);
 const input=terms.map((t,i)=>t+'\t'+(100+i)).reverse().join('\n');
 const {entries,errors,missing}=parseManualVolumes(input,terms);
 assert.deepEqual([...errors,...missing],[]);
 const report={campaign,demand:{provider:'manual',state:'available',seeds:campaign.seeds,keywords:terms.map(keyword=>({keyword}))},
  opportunities:{entries:entries.map(e=>({...e,selected:true}))}};
 const measured=opportunityRows(report);
 for(const {keyword} of [...audit.filtered,...audit.pending])assert.ok(!terms.includes(keyword),keyword);
 for(const {keyword,to} of audit.reassigned)assert.ok(rows.some(r=>r.name===to&&r.terms.includes(keyword)),keyword);
 for(const row of rows){
  assert.equal(campaign.clusters.find(c=>c.name===row.name).flow,row.flow,row.name);
  for(const keyword of row.terms){
   assert.ok(scope.names({keyword}).includes(row.name),keyword+' lost its owner '+row.name);
   assert.equal(measured.find(m=>m.keyword===keyword)?.volume,100+terms.indexOf(keyword),keyword);
  }
 }
 return {rows,terms,...audit,canPlan:t=>planningTerm(report,t),owner:t=>rows.find(r=>r.terms.includes(t))};
}

test('a narrow model result does not erase distinct market tasks; the explicit buyer scope still applies',()=>{
 const ideas=[{name:'AI平台刷卡结算',terms:['AI平台刷卡支付','AI平台信用卡付款','AI平台收款']}];
 const r=run('派安盈AI平台刷卡机会',ideas);
 for(const t of ['ChatGPT订阅','Claude订阅','Cursor订阅','OpenAI API充值','AI平台刷卡支付']){
  assert.equal(r.owner(t)?.flow,'outbound',t);
 }
 assert.ok(!r.owner('AI平台收款'));
 assert.ok(r.canPlan('ChatGPT订阅')&&!r.canPlan('派安盈'));
 const narrow=run('海外AI编程工具订阅',[{name:'开发团队席位订阅',terms:['Cursor订阅']}]);
 assert.ok(narrow.owner('GitHub Copilot订阅'));
 assert.ok(!narrow.owner('ChatGPT订阅'));
 const peer=run('企业AI订阅',[{name:'ChatGPT付款',terms:['ChatGPT订阅']}]);
 assert.equal(peer.owner('ChatGPT订阅')?.name,'ChatGPT付款');
 assert.equal(peer.owner('Claude订阅')?.name,'对话式AI订阅付款');
 const coding=run('编程工具订阅',[]);
 assert.ok(coding.owner('Cursor订阅')&&!coding.owner('Claude订阅'));
});

test('a marketplace, an independent shop and a supplier can coexist without inheriting each other’s role',()=>{
 const topic='企业跨境收付款：平台向卖家打款、企业向供应商付款与独立站信用卡支付';
 const marketplace=['Amazon打款','Walmart卖家打款','eBay回款周期','Shopee收款流程','Lazada卖家收款','跨境平台收入到账'];
 const ideas=[{name:'平台打款到卖家账户',terms:[...marketplace,'供应商货款支付']},
  {name:'独立站收款及信用卡支付',terms:['独立站信用卡收款','支持多付款方式收款','买家刷卡支付']},
  {name:'向供应商支付货款',terms:['供应商付款','独立站支付网关']}];
 for(const order of [ideas,[...ideas].reverse()]){
  const r=run(topic,order);
  for(const t of marketplace)assert.equal(r.owner(t)?.name,ideas[0].name,t);
  assert.equal(r.owner('独立站支付网关')?.name,ideas[1].name);
  assert.equal(r.owner('供应商货款支付')?.flow,'outbound');
  assert.ok(!r.owner('支持多付款'));
  assert.equal(r.owner('独立站信用卡收款')?.flow,'inbound');
  assert.ok(r.canPlan('Amazon打款')&&r.canPlan('供应商付款'));
 }
});

for(const [topic,ideas,expected,excluded] of [
 ['全球用工管理：海外招聘、海外入职与全球发薪',
  [{name:'海外人才招聘',terms:['海外招聘','游戏充值']}],
  {'海外招聘':'unknown','海外入职':'unknown','全球发薪':'outbound'},'游戏充值'],
 ['国际物流与海外仓储',[{name:'物流运输',terms:['国际物流','国际物流费用','博彩充值']}],
  {'国际物流':'unknown','海外仓储':'unknown'},'博彩充值'],
 ['海外供应商付款与海外广告费支付',[{name:'供应商货款',terms:['供应商付款','店铺收款']}],
  {'供应商付款':'outbound','海外广告费支付':'outbound'},'店铺收款'],
 ['亚马逊与Shopee收款',[{name:'亚马逊卖家回款',terms:['亚马逊回款','eBay回款']}],
  {'亚马逊收款':'inbound','Shopee收款':'inbound'},'eBay回款'],
 ['1688跨境直采',[{name:'采购订单付款',terms:['1688付款','店铺收款']}],
  {'1688批量付款':'outbound','1688采购换汇':'exchange','1688采购退款到账':'outbound'},'店铺收款'],
 ['海外客户收款及全球员工发薪',[],{'海外客户收款':'inbound','全球员工发薪':'outbound'},'向海外客户付款'],
 ['企业向海外客户付款与海外客户付款',[],{'企业向海外客户付款':'outbound','海外客户付款':'inbound'},'电商收款'],
 ['亚马逊回款与1688采购付款',[],{'亚马逊回款':'inbound','1688采购付款':'outbound'},'Shopee收款'],
 ['AI工具订阅与跨境供应商付款',[],{'AI订阅':'outbound','供应商付款':'outbound'},'海外广告费支付'],
 ['跨境收款与付款',[],{'跨境收款':'inbound','跨境付款':'outbound'},'游戏充值'],
 ['ChatGPT与Claude订阅付款',[],{'ChatGPT订阅':'outbound','Claude订阅':'outbound'},'Gemini订阅'],
 ['ChatGPT订阅、Claude订阅及OpenAI API充值',[],{'ChatGPT订阅':'outbound','Claude订阅':'outbound','OpenAI API充值':'outbound'},'Cursor订阅'],
 ['ChatGPT与Claude订阅',[{name:'ChatGPT会员',terms:['ChatGPT订阅','Gemini订阅']}],
  {'ChatGPT订阅':'outbound','Claude订阅':'outbound'},'Gemini订阅']
]){
 test('sparse or missing proposals: '+topic,()=>{
  const r=run(topic,ideas);
  for(const [keyword,flow] of Object.entries(expected))assert.equal(r.owner(keyword)?.flow,flow,keyword);
  assert.ok(!r.owner(excluded),excluded);
  assert.equal(new Set(Object.keys(expected).map(t=>r.owner(t).name)).size,Object.keys(expected).length);
 });
}

test('a payment method alone cannot imply either merchant acceptance or corporate spend',()=>{
 const pending=[];
 const rows=recommendClusters({topic:'独立站信用卡支付',brand:defaults,pending});
 assert.deepEqual(rows,[]);
 assert.equal(pending.length,1);
 assert.deepEqual(pending[0].targets,[]);
 assert.match(pending[0].reason,/交易角色/);
});
