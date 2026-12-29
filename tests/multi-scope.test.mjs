import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';
import {recommendClusters} from '../lib/studio/research-clusters.mjs';
import {selectClusters,clusterScope} from '../lib/studio/cluster-selection.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {relates,taskFit} from '../lib/studio/discovery.mjs';

const topic='企业跨境收付款：平台向卖家打款、企业向供应商付款与独立站信用卡支付';
const platform='平台打款到卖家账户',site='独立站收款及信用卡支付',supplier='企业向供应商付款';
const payouts=['Amazon打款','eBay回款周期','跨境平台收入到账','Shopee收款流程'];
function run(topic,ideas){
 const audit={filtered:[],pending:[],reassigned:[]};
 const rows=recommendClusters({topic,ideas,brand:defaults,index:brandIndex(defaults,[],[]),...audit});
 const campaign={topic,...selectClusters(rows,topic,defaults)};
 return {...audit,rows,campaign,scope:clusterScope(topic,campaign.clusters)};
}

test('coordinated merchant, platform and supplier tasks survive discovery and selection independently',()=>{
 const ideas=[{name:platform,terms:[...payouts,'独立站信用卡收款','游戏充值']},
  {name:site,terms:['独立站收单','Lazada卖家收款','供应商付款']},
  {name:supplier,terms:['支付货款']}];
 for(const order of [ideas,[...ideas].reverse()]){
  const {rows,filtered,scope}=run(topic,order);
  for(const [name,terms] of [[platform,[...payouts,'Lazada卖家收款']],[site,['独立站信用卡收款']],[supplier,['供应商付款']]]){
   for(const keyword of terms){
    assert.ok(rows.some(row=>row.name===name&&row.terms.includes(keyword)),keyword);
    assert.deepEqual(scope.names({keyword}),[name],keyword);
    assert.ok(scope.canExpand({keyword}),keyword);
   }
  }
  assert.ok(filtered.some(v=>v.keyword==='游戏充值'));
 }
});

test('a generic marketplace task can discover additional platforms, but explicit markets remain closed',()=>{
 const ideas=[{name:'电商平台回款核对',terms:['Amazon打款']},{name:'独立站订单收款',terms:['独立站收单']}];
 for(const campaignName of ['电商平台与独立站收款','Shopify独立站与多平台回款','企业跨境收付款']){
  const campaign={topic:campaignName,...selectClusters(ideas,campaignName)};
  const keyword='eBay回款周期';
  const report={campaign,importedKeywords:[{keyword}],opportunities:{entries:[{keyword,volume:135,selected:true}]}};
  const rows=opportunityRows(report),entry=rows.find(r=>r.keyword===keyword);
  assert.deepEqual(entry.clusters,[ideas[0].name],campaignName);
  assert.ok(entry.planningEligible&&entry.volume===135);
  assert.equal(rows.find(r=>r.keyword==='Amazon打款').volume,null);
 }
 for(const name of ['亚马逊与独立站收款','Amazon和Shopee平台回款','独立站收款','Shopify独立站收款']){
  assert.throws(()=>selectClusters([{name:'卖家店铺回款',terms:['eBay回款周期']}],name),name);
 }
 assert.throws(()=>selectClusters([{name:'平台打款与到账',terms:['向平台打款']}],'电商平台回款'),/资金流向/);
});

test('a site payment gateway or non-commerce platform is not a marketplace payout scope',()=>{
 for(const name of ['独立站支付平台收款','独立站收款平台','全球员工管理','AI平台刷卡','海外供应商付款']){
  for(const term of ['Amazon打款','eBay回款周期','跨境平台收入到账']){
   assert.throws(()=>selectClusters([{name:platform,terms:[term]}],name),name+':'+term);
  }
 }
});

test('an explicitly coordinated pair of tools admits both and rejects an unlisted tool even in a combined phrase',()=>{
 for(const topic of ['ChatGPT与Claude订阅付款','Claude和ChatGPT订阅付款']){
  const name='对话式AI订阅';
  const {scope,campaign,filtered}=run(topic,[{name,terms:['Claude订阅','ChatGPT订阅','Gemini订阅','Cursor订阅']}]);
  for(const keyword of ['Claude订阅','ChatGPT订阅']){
   assert.ok(campaign.seeds.includes(keyword),keyword);
   assert.deepEqual(scope.names({keyword}),[name]);
   assert.ok(scope.canPlan({keyword}));
  }
  for(const keyword of ['Gemini订阅','Cursor订阅']){
   assert.ok(filtered.some(v=>v.keyword===keyword));
   assert.ok(scope.rejected({keyword}));
  }
  assert.ok(scope.rejected({keyword:'ChatGPT与Gemini订阅支付'}));
 }
});

test('coding tools do not acquire dialogue subscriptions; two named uses can receive disjoint expansions',()=>{
 const coding='编程工具订阅付款',design='绘图工具订阅付款';
 const suggestions=[{name:coding,terms:['Cursor订阅','ChatGPT订阅','Claude Code订阅','Midjourney订阅']},
  {name:design,terms:['Lovart订阅','GitHub Copilot订阅']}];
 for(const topic of ['编程工具订阅','AI编程工具订阅']){
  const {scope,campaign}=run(topic,suggestions);
  for(const keyword of ['Cursor订阅','Claude Code订阅'])assert.ok(campaign.seeds.includes(keyword),topic+keyword);
  for(const keyword of ['ChatGPT订阅','Claude订阅','Midjourney订阅','OpenAI API充值']){
   assert.ok(scope.rejected({keyword}),topic+keyword);
   assert.ok(!campaign.seeds.includes(keyword),topic+keyword);
  }
 }
 const {scope}=run('AI编程与设计工具订阅',suggestions);
 for(const [keyword,name] of [['Midjourney订阅',design],['GitHub Copilot订阅',coding],['Windsurf续费',coding]]){
  assert.deepEqual(scope.names({keyword}),[name],keyword);
 }
});

test('shared payment language does not displace the procurement or advertising task',()=>{
 assert.ok(relates('跨境收款与付款','海外付款'));
 assert.ok(relates('采购订单付款','1688批量付款'));
 assert.ok(relates('企业跨境收付款','跨境平台收入到账'));
 assert.equal(taskFit('广告费支付',{name:'采购结算'}),-1);
 assert.ok(taskFit('广告费支付',{name:'广告采购结算'})>=0);
});
