import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';

test('campaignSeeds applies saved discovery preferences without querying search providers',async t=>{
 const rule=['关键词拓展','特别关注不同国家入职流程'];
 const DB={prepare:()=>({bind:id=>({
  first:async()=>id==='research-rules:u'?{revision:9,payload:JSON.stringify({rules:[rule]})}:null,
  all:async()=>({results:[]})
 })})};
 const calls=[];
 let content=JSON.stringify({ideas:[{name:'海外雇佣模式',scenario:'招聘海外员工',terms:['海外用工','海外招聘','游戏充值']}]});
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  calls.push({url,body:JSON.parse(body)});
  return Response.json({choices:[{message:{content}}]});
 });
 const run=()=>insightsAPI(new Request('https://test.invalid/campaignSeeds',{
  method:'POST',body:JSON.stringify({keyword:'海外雇佣增长机会',audience:'人力资源负责人',mode:'clusters'})
 }),{DB,AI_URL:'https://model.test',AI_MODEL:'test'},{
  uid:'u',get:async()=>({sources:[]}),list:async()=>[],researchKnowledge:async()=>[],fail:assert.fail,json:v=>v
 });
 const result=await run();
 assert.equal(result.ruleRevision,9);
 assert.ok(JSON.parse(calls[0].body.messages[1].content).discoveryPreferences.some(([,detail])=>detail===rule[1]));
 assert.ok(result.clusters.flatMap(c=>c.keywords).some(k=>k.keyword==='海外用工'&&k.category==='业务场景词'&&!k.verifiedDemand));
 assert.ok(result.filtered.some(k=>k.keyword==='游戏充值'&&k.reason));
 content=JSON.stringify({ideas:[
  {name:'海外雇佣招聘',terms:['公司海外招聘','全球发薪']},
  {name:'海外薪酬管理',terms:['海外工资']},
  {name:'供应商货款',terms:['海外用工','供应商货款支付']}
 ]});
 const routed=await run();
 assert.ok(routed.reassigned.some(r=>r.keyword==='全球发薪'&&r.to==='海外薪酬管理'));
 assert.ok(routed.filtered.some(r=>r.keyword==='供应商货款支付'&&!r.targets?.length));
 assert.ok(Array.isArray(routed.pending));
 content='not json';
 assert.ok(Array.isArray((await run()).clusters));
 assert.deepEqual(calls.map(c=>new URL(c.url).hostname),['model.test','model.test','model.test']);
});
