import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {collectSeeds} from '../lib/studio/campaign.mjs';
import {syncSelectedGroups} from '../lib/studio/seo-measures.mjs';
import {normalizeOpportunities,opportunityRows} from '../lib/studio/seo-opportunities.mjs';

const keyword='派安盈AI平台刷卡机会',personaIds=['finance-lead','freelancer-studio-owner'];
const echo='派安盈 ＡＩ 平台刷卡机会',reverse='AI平台刷卡回款周期';
const forged={url:'https://fake.test/',product:'虚构产品',source:'伪造证据',flow:'inbound'};
const clusters=[
 {name:'海外AI订阅开通',scenario:'首次购买',terms:['AI工具订阅支付']},
 {name:'自动续费异常',terms:['ＡＩ 工具订阅支付','AI订阅扣款失败']},
 {name:'团队费用核对',terms:['AI订阅手续费','AI工具账单','AI订阅对账']},
 {name:'开发项目支出',terms:['AI接口充值','OpenAI API付费','AI接口计费','AI接口用量账单']}
];
const seeds=['AI工具订阅支付','AI订阅扣款失败',...clusters[2].terms,...clusters[3].terms];
const scope=rows=>rows.map(({name,terms,flow,scenario})=>({name,terms,flow,scenario}));
const allTerms=groups=>groups.flatMap(g=>[g.coreKeyword,...g.relatedKeywords]);

function setup(t){
 const state={calls:[]};
 const env={AI_URL:'https://model.test',AI_MODEL:'test',DB:{prepare(sql){
  return {bind(...args){return {
   first:async()=>sql.includes("kind='insightsResearchSaved'")?state.record:null,
   all:async()=>({results:[]}),
   run:async()=>{
    state.record={revision:(state.record?.revision||0)+1,payload:sql.startsWith('INSERT')?args[2]:args[0]};
    return {meta:{changes:1}};
   }
  }}};
 }}};
 t.mock.method(globalThis,'fetch',async(_,request)=>{
  const {messages}=JSON.parse(request.body);
  state.calls.push(JSON.parse(messages[1].content));
  return Response.json({choices:[{message:{content:JSON.stringify(state.output)}}]});
 });
 state.request=(action,body)=>insightsAPI({method:'POST',url:'https://studio.test/'+action,json:async()=>({keyword,...body})},env,{
  uid:'user',json:data=>data,fail:(msg,code=400)=>{throw Object.assign(Error(msg),{code})},
  get:async()=>({defaultDays:15,sources:[]}),researchKnowledge:async()=>[],list:async()=>[]
 });
 return state;
}

test('campaign suggests grounded buyer tasks, not the Campaign itself or merchant collections',async t=>{
 const state=setup(t);
 state.output={ideas:[{...clusters[0],...forged},{name:echo,terms:[seeds[1]]},
  {name:'AI平台收款',terms:[reverse]},{name:'AI工具支付',terms:[echo]}]};
 const result=await state.request('campaignSeeds',{mode:'clusters',personaIds});
 assert.equal(state.calls.length,1);
 assert.equal(state.calls[0].flow,'outbound');
 assert.deepEqual(state.calls[0].readers.map(r=>r.id),personaIds);
 assert.equal(state.record,undefined);
 assert.ok(result.clusters.length>1);
 for(const c of result.clusters){
  assert.equal(c.flow,'outbound');
  assert.ok(c.url.startsWith(defaults.sites[0])&&c.product!==forged.product);
  assert.ok(c.terms.length>=1&&c.terms.length<=10);
  assert.doesNotMatch([c.name,...c.terms].join('、'),/机会|回款|收款/);
 }
 const chosen=result.clusters.slice(0,2);
 state.output={topics:[]};
 const report=await state.request('insightsResearch',{clusters:chosen,personaIds});
 assert.deepEqual(scope(report.campaign.clusters),scope(chosen));
 assert.deepEqual(report.campaign.seeds,['AI订阅','AI付费','ChatGPT订阅','Claude订阅','Gemini订阅','Perplexity订阅']);
 assert.ok(report.campaign.clusters.some(c=>c.terms.includes('海外软件')));
});

test('edited clusters survive research and feedback with nine distinct searches and trusted services',async t=>{
 const state=setup(t);
 const topic={title:'AI工具订阅支付如何核对扣款记录？',angle:'订阅付款',reason:'核对账单',
  recommendedKeyword:seeds[0],evidence:['keyword.input']};
 state.output={topics:[topic,{...topic,title:reverse,recommendedKeyword:reverse}],expansionIdeas:[reverse,'富友随心付还能用吗','随心付POS机','随心付客服电话人工','AI平台跨境支付政策']};
 const report=await state.request('insightsResearch',{clusters:clusters.map(c=>({...c,...forged})),personaIds});
 const saved=JSON.parse(state.record.payload).report;
 assert.deepEqual(report.campaign,saved.campaign);
 assert.deepEqual(saved.campaign.seeds,seeds);
 assert.deepEqual(saved.campaign.readers.map(r=>r.id),personaIds);
 assert.deepEqual(saved.topics.map(t=>t.recommendedKeyword),[seeds[0]]);
 assert.deepEqual(saved.expansionIdeas,[]);
 assert.deepEqual(saved.campaign.clusters.map(c=>c.terms.length),[1,2,3,4]);
 assert.equal(saved.campaign.clusters[1].terms[0],seeds[0]);
 assert.equal(saved.campaign.clusters[0].url,'https://www.payoneer.cn/product/commercial-card/subscribe-ai/');
 assert.ok(saved.campaign.clusters.every(c=>c.flow==='outbound'));
 assert.doesNotMatch(JSON.stringify(saved.campaign),/fake\.test|虚构产品|伪造证据/);
 const revised=await state.request('insightsResearch',{seeds,feedback:'优先核对费用',savedId:report.savedId,savedAt:report.savedAt});
 assert.deepEqual(revised.campaign,saved.campaign);
 assert.deepEqual(JSON.parse(state.record.payload).report.campaign,saved.campaign);
 assert.equal(state.calls.length,2);
 for(const prompt of state.calls){
  assert.deepEqual(prompt.campaign.seeds,seeds);
  assert.deepEqual(scope(prompt.campaign.clusters),scope(saved.campaign.clusters));
  assert.doesNotMatch(JSON.stringify(prompt.campaign),/fake\.test|虚构产品|伪造证据/);
 }
 assert.ok(opportunityRows(saved).every(r=>!r.selected));
 saved.opportunities.entries=seeds.map(keyword=>({keyword,selected:true}));
 syncSelectedGroups(saved,brandIndex(defaults,[],[]));
 assert.deepEqual(allTerms(saved.keywordClusters).sort(),[...seeds].sort());
 assert.deepEqual(saved.keywordClusters.map(g=>g.name),clusters.map(c=>c.name));
});

test('research-only selection saves editable terms without purchasing discovery or generating topics',async t=>{
 const state=setup(t);
 const row={name:'产品需求核对',terms:['派安盈','随心付'],researchBrand:{name:'无关品牌'},...forged};
 const report=await state.request('insightsResearch',{clusters:[row],personaIds});
 assert.equal(state.calls.length,0);
 assert.deepEqual(report.campaign.seeds,[]);
 assert.equal(report.demand.state,'skipped');
 assert.equal(report.campaign.clusters[0].product,undefined);
 assert.equal(report.campaign.clusters[0].researchBrand.localName,defaults.localName);
 assert.deepEqual(report.keywordClusters,[]);
 assert.deepEqual(report.topics,[]);
 const saved=JSON.parse(state.record.payload).report;
 assert.deepEqual(opportunityRows(saved).map(r=>[r.keyword,r.core,r.planningEligible]),[
  ['派安盈',true,false],['随心付',true,false]
 ]);
});

test('invalid cluster payloads fail before any model calls or writes',async t=>{
 const state=setup(t);
 const row=clusters[0];
 for(const body of [
  {clusters:[row],seeds:[reverse]},
  {clusters:[{...row,name:echo}]},
  {clusters:[{...row,terms:[echo]}]},
  {clusters:[{...row,terms:[row.name]}]},
  {clusters:[{...row,terms:[seeds[0],reverse]}]},
  {clusters:[{...row,scenario:'商家收款'}]},
  {keyword:'企业跨境收付款',clusters:[{name:'海外付款',scenario:'平台收款',terms:['海外供应商付款流程']}]},
  {clusters:[{...row,terms:Array.from({length:11},(_,i)=>"AI订阅"+i)}]},
  {clusters:Array.from({length:7},(_,i)=>({name:'项目账单'+i,terms:Array.from({length:9},(_,j)=>'AI订阅'+i+j)}))}
 ])await assert.rejects(state.request('insightsResearch',{...body,personaIds}),{code:400},JSON.stringify(body));
 assert.equal(state.calls.length,0);
 assert.equal(state.record,undefined);
});

test('shared results count once, keep both origins and never promote reverse-flow searches',async()=>{
 const related='AI订阅付款记录',first=seeds[0],second=seeds[1];
 const demand=await collectSeeds([first,second],async seed=>({keywords:[
  {keyword:seed,sources:['longkeyword']},
  {keyword:related,sources:['longkeyword'],metrics:{longkeyword:{pcSearchVolume:250}}},
  {keyword:reverse,sources:['longkeyword']}
 ]}));
 const campaign={topic:keyword,seeds:[first,second],clusters:clusters.slice(0,2)};
 const group={name:'核对订阅支付',coreKeyword:first,relatedKeywords:[]};
 const report={campaign,demand,keywordClusters:[group],importedKeywords:[{keyword:echo}]};
 const rows=opportunityRows(report);
 assert.equal(rows.filter(r=>r.keyword===related).length,1);
 const shared=rows.find(r=>r.keyword===related);
 assert.equal(shared.seed,false);
 assert.deepEqual(new Set(shared.clusters),new Set(campaign.clusters.map(c=>c.name)));
 assert.equal(shared.metrics.longkeyword.pcSearchVolume,250);
 assert.equal(shared.volume,null);
 assert.ok(rows.find(r=>r.keyword===reverse).filtered);
 report.opportunities=normalizeOpportunities({entries:[related,reverse,echo,second].map(keyword=>({keyword,selected:true}))},report);
 assert.deepEqual(report.opportunities.entries.map(r=>r.selected),[true,false,false,true]);
 const index=brandIndex(defaults,[],[]);
 syncSelectedGroups(report,index);
 syncSelectedGroups(report,index);
 assert.equal(report.keywordClusters[0].name,'核对订阅支付');
 assert.deepEqual(report.keywordClusters[0].clusterNames,campaign.clusters.map(c=>c.name));
 assert.deepEqual(allTerms(report.keywordClusters).sort(),[first,second,related].sort());
});

test('mixed campaigns still screen expanded terms against their actual query origins',()=>{
 const pay='海外供应商付款流程',receive='海外店铺收款账户';
 const campaign={topic:'企业跨境收付款',seeds:[pay,receive],clusters:[
  {name:'供应商付款',terms:[pay],flow:'outbound'},
  {name:'店铺回款',terms:[receive],flow:'inbound'}
 ]};
 const report={campaign,demand:{keywords:[
  {keyword:'海外客户收款',seeds:[pay]},
  {keyword:'海外店铺收款费用',seeds:[pay,receive]}
 ]}};
 const rows=opportunityRows(report);
 assert.ok(rows.find(r=>r.keyword==='海外客户收款').filtered);
 const allowed=rows.find(r=>r.keyword==='海外店铺收款费用');
 assert.equal(allowed.filtered,false);
 assert.deepEqual(allowed.clusters,['店铺回款']);
});

test('discovery keeps unqueried candidates; measured traffic and product fit govern selection',async t=>{
 const state=setup(t);
 state.output={ideas:[]};
 const result=await state.request('campaignSeeds',{mode:'clusters',personaIds});
 state.output={topics:[]};
 const report=await state.request('insightsResearch',{clusters:result.clusters,personaIds});
 assert.equal(report.campaign.seeds.length,12);
 assert.deepEqual(state.calls.at(-1).campaign.seeds,report.campaign.seeds);
 const words=new Set(result.clusters.flatMap(c=>c.terms));
 assert.equal(opportunityRows(report).length,words.size);
 // Cost details are returned by discovery, not prescribed as initial searches.
 report.demand.keywords=['AI订阅手续费','AI工具订阅换汇成本'].map(keyword=>({keyword,seeds:['AI订阅']}));
 const volumes={'ChatGPT订阅':997,'Claude订阅':380,'Cursor订阅':215,'AI应用开发':715,'随心付':94,'派安盈随心付':94,
  'AI订阅手续费':'<5','AI工具订阅换汇成本':0,'GitHub Copilot订阅':12};
 report.opportunities=normalizeOpportunities({entries:Object.entries(volumes).map(([keyword,volume])=>({
  keyword,volume,source:'百度',period:'2026-12',currentUV:0,averageRank:15
 }))},report);
 const rows=opportunityRows(report);
 const by=word=>rows.find(r=>r.keyword===word);
 assert.deepEqual(new Set(rows.filter(r=>r.selected).map(r=>r.keyword)),new Set(['ChatGPT订阅','Claude订阅','Cursor订阅','派安盈随心付']));
 assert.equal(by('随心付').tier,'需复核');
 assert.equal(by('AI订阅手续费').gain,null);
 assert.equal(by('AI工具订阅换汇成本').volume,0);
 assert.equal(by('GitHub Copilot订阅').tier,'低搜索量');
 assert.equal(by('GitHub Copilot订阅').core,true);
 assert.equal(by('AI应用开发').tier,'需复核');
 const {opportunitySheet,parseOpportunityImport}=await import('../lib/studio/seo-opportunity-sheet.mjs');
 for(const ext of ['csv','xlsx']){
  const file=new File([opportunitySheet(rows,ext)],'metrics.'+ext);
  const {entries}=await parseOpportunityImport(file,{...report,opportunities:{}});
  assert.equal(entries.find(r=>r.keyword==='AI订阅手续费').volume,'<5');
 }
 by('ChatGPT订阅').entry.selected=false;
 assert.equal(opportunityRows(report).find(r=>r.keyword==='ChatGPT订阅').selected,false);
});
