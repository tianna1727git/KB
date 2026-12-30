import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';
import {recommendClusters} from '../lib/studio/research-clusters.mjs';
import {defaults} from '../lib/studio/brands.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {propose,preparePlan,planError} from '../lib/studio/content-plan.ts';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {proposedStrategy} from '../lib/studio/seo-strategy.mjs';
import {planningRules} from '../lib/studio/research-guide.mjs';
import {editorial} from '../lib/studio/sourcing-editorial.mjs';

for(const [keyword,name,word,title] of [
 ['亚马逊新手开店','卖家入驻','亚马逊开店流程','亚马逊开店流程：首次入驻需要哪些材料？'],
 ['1688新手开店','卖家入驻','1688开店流程','1688开店流程：首次入驻需要哪些材料？'],
 ['海外广告效果分析','广告效果核算','Google广告转化率','如何分析Google广告转化率下降的原因？'],
 ['跨境电商选品','选品策略','亚马逊选品','新手在亚马逊如何选品？从竞争程度到验证需求'],
 ['拉美市场洞察','电商趋势','拉美电商趋势','拉美电商趋势：如何判断不同市场的增长空间？'],
 ['海外营销','广告投放效果','海外广告投放','海外广告投放：如何根据受众选择渠道？']
]){
 test('from campaign to editorial plan without a product: '+keyword,async t=>{
  const DB={prepare:()=>({bind:()=>({first:async()=>null,all:async()=>({results:[]}),run:async()=>({meta:{changes:1}})})})};
  const env={DB,AI_URL:'https://model.test',AI_MODEL:'test'};
  const post=(action,body)=>insightsAPI(new Request('https://studio.test/'+action,{
   method:'POST',body:JSON.stringify(body)
  }),env,{uid:'u',get:async()=>({sources:[]}),list:async()=>[],researchKnowledge:async()=>[],fail:assert.fail,json:v=>v});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(url,env.AI_URL);
   const context=JSON.parse(JSON.parse(options.body).messages[1].content);
   const result=context.campaign?{
    keywordClusters:[{name,coreKeyword:word,evidence:['baidu.keyword']}],
    topics:[{title,angle:'对比条件',reason:'明确操作依据',recommendedKeyword:word,evidence:['baidu.keyword']}]
   }:{ideas:[{name,scenario:name,terms:[word]}]};
   return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  });
  const audience='跨境电商经营负责人';
  const found=await post('campaignSeeds',{keyword,audience,mode:'clusters'});
  const cluster=found.clusters.find(c=>c.terms.includes(word));
  assert.ok(cluster);
  const report=await post('insightsResearch',{keyword,audience,days:15,
   clusters:[{name:cluster.name,scenario:cluster.scenario,terms:[word]}],
   keywordSource:'manual',manualVolumes:{period:'2026-12',entries:[{keyword:word,volume:200}]}});
  report.planning={pages:[],products:[]};
  const row=opportunityRows(report).find(r=>r.keyword===word);
  assert.ok(row.selected&&row.planningEligible&&row.recommended);
  assert.equal(row.product,undefined);
  const intent=rankIntents(report)[0];
  assert.ok(intent.qualified,intent.reason);
  assert.equal(intent.monthly,200);
  assert.equal(intent.product,'');
  const plan=preparePlan(propose(report,keyword,[intent.index]),keyword,report);
  assert.equal(plan.items[0].included,true);
  assert.equal(planError(plan,report.keywordClusters.length,keyword,report),'');
  for(const heading of ['其他领域的案例分析',word+'与企业卡付款条件']){
   assert.equal(planFit({...plan.items[0],title:heading},keyword,report).verified,false);
  }
 });
}

test('a platform name or adjacent educational task cannot validate a payout campaign',()=>{
 const topic='亚马逊平台收款',word='亚马逊开店流程';
 const campaign={topic,...selectClusters([{name:'卖家开店',scenario:'卖家开店',terms:[word,'亚马逊']}],topic,defaults)};
 const rows=opportunityRows({keyword:topic,campaign,
  opportunities:{entries:[{keyword:word,volume:200},{keyword:'亚马逊',volume:1000}]}});
 assert.equal(rows.length,2);
 assert.ok(rows.every(r=>!r.planningEligible&&!r.recommended));
});

test('shared platforms alone do not qualify a different reader task',()=>{
 const topic='亚马逊卖家开店',word='亚马逊选品方法';
 const campaign={topic,...selectClusters([{name:'选品策略',scenario:'选品策略',terms:[word]}],topic,defaults)};
 const [row]=opportunityRows({keyword:topic,campaign,opportunities:{entries:[{keyword:word,volume:500}]}});
 assert.ok(!row.planningEligible&&!row.recommended);
});

test('no-model discovery keeps editorial tasks independent of product templates',()=>{
 for(const topic of ['跨境电商选品','亚马逊新手开店','拉美市场洞察','海外广告投放']){
  const terms=recommendClusters({topic,brand:defaults}).flatMap(c=>c.terms);
  assert.ok(terms.some(term=>/选品|开店|趋势|投放/.test(term)),topic);
  assert.ok(!terms.some(term=>/付款|收款|充值|支付|广告费/.test(term)),topic);
 }
});

test('specific operational problems do not trigger an unrelated payment checklist',()=>{
 const suggest=title=>proposedStrategy({title,keywords:title,groups:[]},{core:title,site:{}},{mode:'新增'},[]).actions;
 for(const title of ['广告成本如何计算','广告预算分配','广告转化率异常排查','行业趋势分析','仓储成本怎么核算']){
  const actions=suggest(title);
  assert.doesNotMatch(actions,/汇率|支付流水|续费核对|账户状态/);
  if(title.startsWith('广告'))assert.match(actions,/归因/);
 }
 assert.match(suggest('订阅扣款失败如何排查'),/账户状态/);
 assert.match(suggest('跨境换汇成本测算'),/汇率/);
 assert.equal(editorial('1688新手开店').published,undefined);
 assert.ok(editorial('1688跨境直采').published.length);
});

test('only unchanged legacy defaults adopt the new research rules',()=>{
 const previous=['识别客户场景','区分买家付款、供应商收款与卖家回款。说明谁在何地遇到什么问题。未指定受众时标为假设。'];
 const custom=[previous[0],previous[1]+'指定目标客户。'];
 assert.match(planningRules([previous])[0][1],/涉及交易时/);
 assert.deepEqual(planningRules([custom])[0],custom);
});
