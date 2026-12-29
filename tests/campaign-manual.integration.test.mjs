import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';
import {selectClusters} from '../lib/studio/cluster-selection.mjs';
import {parseManualVolumes} from '../lib/studio/manual-volumes.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {propose} from '../lib/studio/content-plan.ts';

const cases=[
 {
  keyword:'派安盈AI平台刷卡机会',audience:'跨境电商经营负责人',
  ideas:[{name:'AI订阅与支付',terms:['ChatGPT订阅','Claude订阅','独立站AI刷卡收款','派安盈随心付']}],
  target:'ChatGPT订阅',flow:'outbound',exclude:'独立站AI刷卡收款',
  extra:{'派安盈':11000,'随心付':95,'派安盈随心付':'<5','Claude订阅':0},researchOnly:'派安盈'
 },
 {
  keyword:'企业跨境收付款：平台向卖家打款、企业向供应商付款与独立站信用卡支付',audience:'企业财务负责人',
  ideas:[{name:'平台打款到卖家账户',terms:['Amazon打款','Shopee收款流程','独立站信用卡收款']},
   {name:'独立站收款及信用卡支付',terms:['支持多付款方式收款','买家刷卡支付','供应商付款']},
   {name:'向供应商支付货款',terms:['支付货款','游戏充值']}],
  target:'供应商付款',flow:'outbound',exclude:'游戏充值',
  extra:{'Amazon打款':21,'独立站信用卡收款':19,'支持多付款方式收款':'<5'},
  moved:{'独立站信用卡收款':'独立站收款及信用卡支付','供应商付款':'向供应商支付货款'}
 },
 {
  keyword:'外贸企业收款机会',audience:'外贸企业经营负责人',
  ideas:[{name:'外贸收款请求与方式',terms:['收款请求','海外客户信用卡付款','向供应商付款','外贸企业收款方式']}],
  target:'收款请求',flow:'inbound',exclude:'向供应商付款',
  extra:{'海外客户信用卡付款':14,'外贸企业收款方式':0}
 },
 {
  keyword:'1688跨境直采',audience:'跨境电商经营负责人',
  ideas:[{name:'采购订单付款',terms:['1688付款','1688采购付款','店铺收款','1688批量付款']}],
  target:'1688批量付款',flow:'outbound',exclude:'店铺收款',
  extra:{'1688付款':0,'1688采购付款':'<5','1688':12000},researchOnly:'1688'
 }
];

for(const {keyword,audience,ideas,target,flow,exclude,extra,researchOnly,moved} of cases){
 test('manual SEO discovery, research and planning: '+keyword,async t=>{
  const saved=new Map();
  const DB={prepare:sql=>({bind:(id,owner,payload)=>({
   first:async()=>null,all:async()=>({results:[]}),
   run:async()=>{
    assert.match(sql,/INSERT INTO studio_records.*insightsResearchSaved/);
    assert.equal(owner,'u');
    saved.set(id,JSON.parse(payload));
    return {meta:{changes:1}};
   }
  })})};
  const env={DB,AI_URL:'https://model.test',AI_MODEL:'test'};
  const post=(action,body)=>insightsAPI(new Request('https://studio.test/'+action,{
   method:'POST',body:JSON.stringify(body)
  }),env,{uid:'u',get:async()=>({sources:[]}),list:async()=>[],researchKnowledge:async()=>[],fail:assert.fail,json:v=>v});
  const calls=[];
  let prompt;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push(url);
   assert.equal(url,env.AI_URL);
   const context=JSON.parse(JSON.parse(options.body).messages[1].content);
   if(context.campaign)prompt=context;
   const result=context.campaign?{
    keywordClusters:[{name:target+'条件',coreKeyword:target,evidence:['baidu.keyword']}],
    topics:[target,exclude].map(term=>({title:term+'前需要核对哪些条件？',angle:'核对条件',
     reason:'确认准备材料',recommendedKeyword:term,evidence:['baidu.keyword']}))
   }:{ideas};
   return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  });
  const found=await post('campaignSeeds',{keyword,audience,mode:'clusters'});
  assert.ok(found.filtered.some(row=>row.keyword===exclude));
  for(const [word,to] of Object.entries(moved||{})){
   assert.ok(found.reassigned.some(row=>row.keyword===word&&row.to===to),word);
  }
  // Pick the complete clusters containing the searches of interest. The
  // manual copy list includes comparison terms outside the API seed budget.
  const volumes={[target]:1000,...extra};
  const picked=found.clusters.filter(row=>row.terms.some(w=>Object.hasOwn(volumes,w)))
   .map(({name,scenario,terms})=>({name,scenario,terms}));
  const {clusters}=selectClusters(picked,keyword,found.researchBrand);
  const words=[...new Set(clusters.flatMap(c=>c.terms))];
  assert.ok(!words.includes(exclude)&&!words.includes('支持多付款'));
  const pasted=['关键词\t月均搜索量',...Object.entries(volumes).reverse().map(pair=>pair.join('\t'))].join('\n');
  const {entries,missing,errors,unknown}=parseManualVolumes(pasted,words);
  assert.deepEqual([...errors,...unknown],[]);
  const report=await post('insightsResearch',{keyword,audience,days:15,clusters:picked,
   keywordSource:'manual',manualVolumes:{period:'2026-12',entries}});
  assert.deepEqual(calls,[env.AI_URL,env.AI_URL]);
  assert.equal(prompt.campaign.topic,keyword);
  const evidence=prompt.baiduKeywordDemand.keywords;
  assert.equal(evidence.find(r=>r.keyword===target)?.monthlySearchVolume,1000);
  assert.ok(evidence.every(r=>Object.hasOwn(volumes,r.keyword)&&r.keyword!==researchOnly));
  assert.deepEqual(saved.get(report.savedId).report.opportunities.entries,report.opportunities.entries);
  assert.equal(report.demand.provider,'manual');
  assert.equal(report.researchBasis.serpQueryCount,0);
  assert.equal(report.researchBasis.missingMetricKeywords,missing.length);
  const rows=new Map(opportunityRows(report).map(row=>[row.keyword,row]));
  for(const [word,value] of Object.entries(volumes)){
   const row=rows.get(word);
   assert.equal(row.belowFive?'<5':row.volume,value,word);
   assert.ok(row.clusters.includes(clusters.find(c=>c.terms.includes(word)).name),word);
  }
  for(const word of missing)assert.equal(rows.get(word).volume,null,word);
  const core=rows.get(target);
  assert.equal(core.targetUV,85); // scenario: 1,000 × 10% CTR × 85% UV
  assert.equal(core.forecastUV,null);
  assert.ok(core.selected&&core.planningEligible);
  assert.equal(report.campaign.clusters.find(c=>c.terms.includes(target)).flow,flow);
  if(researchOnly)assert.equal(rows.get(researchOnly).planningEligible,false);
  assert.deepEqual(report.topics.map(topic=>topic.recommendedKeyword),[target]);
  // Use the serialized first-party product index, as received by the editor.
  const planning={pages:[],products:JSON.parse(JSON.stringify(brandIndex(defaults,[],[])))};
  const plan=propose({...report,planning},keyword,report.keywordClusters.map((_,i)=>i));
  assert.deepEqual(plan.items.filter(item=>item.included).map(item=>item.keywords),[target]);
 });
}
