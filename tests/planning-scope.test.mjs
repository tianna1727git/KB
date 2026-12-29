import test from 'node:test';
import assert from 'node:assert/strict';
import {clusterScope,selectClusters} from '../lib/studio/cluster-selection.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {planningTerm} from '../lib/studio/plan-fit.mjs';
import {runResearchAgent} from '../lib/studio/research-runtime.mjs';
import {syncSelectedGroups} from '../lib/studio/seo-measures.mjs';

const topic='企业跨境收付款';
const campaign={topic,...selectClusters([
 {name:'海外供应商付款',terms:['供应商付款']},
 {name:'亚马逊回款核对',terms:['亚马逊收款']},
 {name:'Shopee回款核对',terms:['Shopee收款']}
],topic)};

test('reassign provider expansions and imports by task without moving their measurements or provenance',()=>{
 const word='亚马逊回款周期',source={keyword:word,seeds:['供应商付款']};
 const report={campaign,demand:{keywords:[source]},importedKeywords:[{keyword:'虾皮回款周期'}],
  opportunities:{entries:[{keyword:word,volume:300,selected:true},{keyword:'供应商付款',volume:900}]}};
 const rows=opportunityRows(report),entry=w=>rows.find(r=>r.keyword===w);
 assert.deepEqual(entry(word).clusters,['亚马逊回款核对']);
 assert.deepEqual(entry('虾皮回款周期').clusters,['Shopee回款核对']);
 assert.ok(entry(word).planningEligible);
 assert.equal(entry(word).volume,300);
 assert.equal(entry('亚马逊收款').volume,null);
 syncSelectedGroups(report,[]);
 assert.equal(report.keywordClusters.find(g=>g.coreKeyword===word).name,'亚马逊回款核对');
 assert.deepEqual(source.seeds,['供应商付款']);
});

test('do not rescue explicit conflicts or assign an ambiguous search by provider order',()=>{
 const scope=clusterScope(topic,campaign.clusters);
 for(const keyword of ['亚马逊游戏充值','Shopee收款客服电话','海外物流付款','亚马逊付款']){
  assert.ok(scope.rejected({keyword,seeds:['供应商付款']}),keyword);
 }
 assert.throws(()=>selectClusters([{name:'亚马逊回款核对',terms:['Shopee收款']}],topic),/平台/);
 const ambiguous=selectClusters([
  {name:'供应商货款费用',terms:['支付货款']},{name:'供应商付款费用',terms:['供应商打款']}
 ],topic);
 const query={keyword:'供应商费用',seeds:['支付货款']};
 for(const order of [ambiguous.clusters,[...ambiguous.clusters].reverse()]){
  const s=clusterScope(topic,order);
  assert.deepEqual(s.names(query),[]);
  assert.equal(s.canPlan(query),false);
  assert.equal(s.canExpand(query),false);
 }
});

test('a cluster product supports only its matched keywords, not every adjacent task',()=>{
 const topic='企业跨境收款';
 const campaign={topic,...selectClusters([{name:'收款方式对比',terms:['本地收款账户','收款请求']}],topic)};
 Object.assign(campaign.clusters[0],{product:'本地收款账户',productTerms:['本地收款账户']});
 const rows=opportunityRows({campaign,opportunities:{entries:campaign.seeds.map(keyword=>({keyword,volume:900}))}});
 assert.equal(rows.find(r=>r.keyword==='本地收款账户').product.title,'本地收款账户');
 const other=rows.find(r=>r.keyword==='收款请求');
 assert.ok(other.planningEligible&&!other.product&&!other.recommended);
});

test('non-branded business tasks reach the planning model while selected adjacent demand stays measurable',async t=>{
 const keyword='跨境电商经营',terms=['跨境电商开店','批量打款','跨境电商','派安盈'];
 const {clusters,seeds}=selectClusters([
  {name:'跨境电商开店准备',terms:[terms[0],terms[2],terms[3]]},
  {name:'供应商批量付款',terms:[terms[1]]}
 ],keyword);
 const demand={state:'available',provider:'manual',seeds,keywords:terms.map(keyword=>({keyword}))};
 const opportunities={entries:terms.map(keyword=>({keyword,volume:keyword===terms[1]?100:9000,selected:true,category:'scenario'}))};
 const report={campaign:{topic:keyword,clusters,seeds},demand,opportunities};
 const rows=opportunityRows(report);
 assert.deepEqual(rows.filter(r=>r.planningEligible).map(r=>r.keyword),[terms[1]]);
 assert.ok(rows.every(r=>r.selected&&!r.filtered));
 for(const row of rows.filter(r=>r.keyword!==terms[1])){
  assert.equal(row.volume,9000);
  assert.equal(row.targetUV,null);
  assert.equal(planningTerm(report,row.keyword),false);
 }
 let prompt;
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
  prompt=JSON.parse(JSON.parse(opts.body).messages[1].content);
  const topics=terms.map(recommendedKeyword=>({recommendedKeyword,title:recommendedKeyword+'流程',
   angle:'步骤',reason:'依据',evidence:['baidu.keyword']}));
  return Response.json({choices:[{message:{content:JSON.stringify({topics})}}]});
 });
 const result=await runResearchAgent({AI_URL:'https://model.test',AI_MODEL:'mock'},
  {keyword,clusters,demand,articles:[],readers:[{id:'1'},{id:'2'}],savedOpportunities:opportunities});
 assert.deepEqual(prompt.campaign.seeds,[terms[1]]);
 assert.deepEqual(prompt.campaign.clusters.map(c=>c.name),['供应商批量付款']);
 assert.deepEqual(prompt.baiduKeywordDemand.keywords.map(k=>k.keyword),[terms[1]]);
 assert.deepEqual(result.topics.map(k=>k.recommendedKeyword),[terms[1]]);
 assert.equal(result.demand.keywords.length,terms.length);
});
