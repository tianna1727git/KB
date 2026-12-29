import test from 'node:test';
import assert from 'node:assert/strict';
import {clusterScope,selectClusters,researchSeeds} from '../lib/studio/cluster-selection.mjs';
import {campaignCandidates} from '../lib/studio/browser-candidates.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {planningTerm} from '../lib/studio/plan-fit.mjs';
import {runResearchAgent} from '../lib/studio/research-runtime.mjs';

const topic='派安盈AI平台刷卡机会',ambiguous='独立站支持AI刷卡',conflict='商家接入信用卡支付';
const task={name:'派安盈随心付与AI订阅',terms:['派安盈随心付']};

test('import, provider attribution and saved approval cannot settle an unknown transaction role',()=>{
 const {clusters,seeds}=selectClusters([task],topic);
 const forwarded=[ambiguous,conflict].map(keyword=>({keyword,seeds,sources:['baiduExpansion']}));
 const scope=clusterScope(topic,clusters);
 assert.deepEqual(campaignCandidates({scope,seeds,rows:forwarded}).words,task.terms);
 for(const source of [{importedKeywords:forwarded},{demand:{keywords:forwarded}}]){
  const report={campaign:{topic,clusters,seeds},...source,
   opportunities:{entries:forwarded.map(({keyword})=>({keyword,volume:9999,selected:true,category:'product'}))}};
  const rows=opportunityRows(report);
  for(const {keyword} of forwarded){
   const row=rows.find(r=>r.keyword===keyword);
   assert.equal(row.recommended,false);
   assert.equal(row.targetUV,null);
   assert.equal(planningTerm(report,keyword),false);
   assert.deepEqual(row.clusters,[]);
  }
 }
});

test('manual comparison keeps the exact measurement but cannot trigger automatic expansion or a forecast',()=>{
 const {clusters,seeds}=selectClusters([{...task,terms:[...task.terms,ambiguous]}],topic);
 assert.deepEqual(seeds,task.terms);
 const report={campaign:{topic,clusters,seeds},opportunities:{entries:[{keyword:ambiguous,volume:800,selected:true}]}};
 const row=opportunityRows(report).find(r=>r.keyword===ambiguous);
 assert.ok(row.selected&&row.reviewOnly&&!row.filtered);
 assert.equal(row.volume,800);
 assert.equal(row.forecastUV,null);
 assert.equal(row.planningEligible,false);
 const stale=[{...clusters[0],terms:[...clusters[0].terms,conflict]}];
 const scope=clusterScope(topic,stale);
 assert.deepEqual(researchSeeds(stale,topic),task.terms);
 assert.deepEqual(new Set(campaignCandidates({scope,seeds,rows:[]}).words),new Set([...task.terms,ambiguous]));
 assert.throws(()=>selectClusters(stale,topic),/资金流向/);
});

test('saved v3 terms follow the best platform and task independently of stale ownership',()=>{
 for(const [campaign,a,x,b,y] of [
  ['全球员工管理','海外员工招聘','海外招聘','海外薪酬管理','全球发薪'],
  ['1688跨境直采','1688采购退款','1688退款','1688换汇成本','1688采购换汇'],
  ['跨境电商收款','亚马逊回款','亚马逊收款账户','虾皮店铺回款','Shopee店铺收款']
 ]){
  const stale=[{name:a,terms:[y],researchVersion:3},{name:b,terms:[x],researchVersion:3}];
  for(const order of [stale,[...stale].reverse()]){
   const scope=clusterScope(campaign,order);
   assert.deepEqual(scope.names({keyword:x}),[a]);
   assert.deepEqual(scope.names({keyword:y}),[b]);
  }
 }
});

test('an unrelated cluster name cannot confer campaign relevance on its own terms',()=>{
 for(const [campaign,name,keyword] of [
  ['跨境电商收款','欧洲店铺收款','奶粉'],
  ['海外供应商付款','足球直播','足球直播赛事'],
  ['全球员工管理','广告费用管理','广告费支付']
 ]){
  const bad={name,terms:[keyword],researchVersion:3};
  assert.throws(()=>selectClusters([bad],campaign),/无关/);
  assert.equal(clusterScope(campaign,[bad]).rejected({keyword}),true);
 }
});

test('a saved product label and mismatched measurement do not become evidence for every term',()=>{
 const keyword='收款请求',topic='企业跨境收款';
 const campaign={topic,...selectClusters([{name:'收款方式对比',terms:['本地收款账户',keyword]}],topic)};
 campaign.clusters[0].product='本地收款账户';
 const demand={keywords:[{keyword,metrics:{baiduMarketing:{keyword:'本地收款账户',volume:9900}}}]};
 const row=opportunityRows({campaign,demand}).find(r=>r.keyword===keyword);
 assert.equal(row.product,undefined);
 assert.equal(row.volume,null);
 assert.equal(row.recommended,false);
 assert.equal(demand.keywords[0].metrics.baiduMarketing.volume,9900);
});

test('manual planning excludes unmeasured imports and never counts another platform as evidence',async t=>{
 const keyword='企业跨境收付款',a='亚马逊收款',b='Shopee收款',extra='亚马逊回款周期';
 const {clusters,seeds}=selectClusters([{name:'亚马逊回款核对',terms:[a]},{name:'Shopee回款核对',terms:[b]}],keyword);
 const demand={state:'available',provider:'manual',seeds,keywords:seeds.map(keyword=>({keyword}))};
 const savedOpportunities={entries:seeds.map(keyword=>({keyword,volume:900,selected:true}))};
 let prompt;
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
  prompt=JSON.parse(JSON.parse(opts.body).messages[1].content);
  const common={recommendedKeyword:a,angle:'步骤',reason:'依据',evidence:['baidu.keyword']};
  const topics=[{...common,title:'亚马逊收款流程',relatedKeywords:[b]},
   {...common,title:'Shopee收款流程'},
   {...common,title:extra+'核对',recommendedKeyword:extra,evidence:['keyword.import']}];
  const keywordClusters=[{coreKeyword:a,relatedKeywords:[b,extra],name:'亚马逊回款',evidence:['baidu.keyword']}];
  return Response.json({choices:[{message:{content:JSON.stringify({topics,keywordClusters})}}]});
 });
 const result=await runResearchAgent({AI_URL:'https://model.test',AI_MODEL:'mock'},
  {keyword,clusters,demand,articles:[],importedKeywords:[{keyword:extra}],savedOpportunities});
 assert.ok(!JSON.stringify(prompt).includes(extra));
 assert.deepEqual(result.topics.map(t=>t.title),['亚马逊收款流程']);
 assert.deepEqual(result.topics[0].evidenceDetails[0].keywords.map(k=>k.keyword),[a]);
 assert.deepEqual(result.keywordClusters[0].relatedKeywords,[]);
});

test('sheet, snapshot and manual inputs cannot lend demand to a different spelling',async()=>{
 const {normalizeOpportunities}=await import('../lib/studio/seo-opportunities.mjs');
 const {parseOpportunityImport}=await import('../lib/studio/seo-opportunity-sheet.mjs');
 const keyword='ChatGPT订阅',other='Chat GPT订阅';
 const campaign={topic,...selectClusters([{name:'对话工具订阅',terms:[keyword]}],topic)};
 const wrong={keyword:other,volume:984,source:'编辑',period:'2026-11'};
 const report={campaign,opportunities:{entries:[wrong],snapshots:[{keyword:other,state:'ranked',rank:4}]}};
 const [row]=opportunityRows(report);
 assert.equal(row.volume,null);
 assert.equal(row.rank,null);
 assert.throws(()=>normalizeOpportunities({entries:[wrong]},report),/写法/);
 const sheet=word=>new File(['关键词,月均搜索量,数据月份\n'+word+',888,2026-11'],'words.csv');
 await assert.rejects(()=>parseOpportunityImport(sheet(other),{campaign}),/未匹配/);
 const {entries}=await parseOpportunityImport(sheet('Ｃhatgpt订阅'),{campaign});
 assert.equal(entries[0].keyword,keyword);
 assert.equal(entries[0].volume,888);
});
