import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';
import {DEFAULT_PERSONAS} from '../lib/studio/persona-defaults.mjs';

const keyword='派安盈AI平台刷卡机会',seeds=['随心付订阅费用'];
const finance=DEFAULT_PERSONAS.find(p=>p.id==='finance-lead');
const studio=DEFAULT_PERSONAS.find(p=>p.id==='freelancer-studio-owner');
const personaIds=[finance.id,studio.id];
const topic=readerId=>({readerId,title:'如何核对订阅费用？',recommendedKeyword:seeds[0],
 angle:'订阅付款',reason:'核对账单',evidence:['keyword.input'],intentAssessment:{persona:2}});

function setup(t){
 const state={calls:[],personas:null,knowledge:[{title:'Payoneer 随心付 产品介绍'}]};
 const env={AI_URL:'https://model.test',AI_MODEL:'test',DB:{prepare(sql){
  return {bind(...args){return {
   first:async()=>sql.includes("kind='insightsResearchSaved'")?state.record:null,
   all:async()=>({results:[]}),
   run:async()=>{
    state.record={revision:1,payload:sql.startsWith('INSERT')?args[2]:args[0]};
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
  get:async()=>({defaultDays:15,sources:[]}),researchKnowledge:async()=>state.knowledge,
  list:async kind=>kind==='personaSettings'&&state.personas?[{personas:state.personas}]:[]
 });
 return state;
}

test('one campaign query unifies reader matches and requires evidence for card terms',async t=>{
 const state=setup(t);
 state.output={ideas:[{word:seeds[0],readerIds:[studio.id,'unknown']},{word:'随心付 订阅费用',readerIds:[finance.id,finance.id]}]};
 const {rows}=await state.request('campaignSeeds',{personaIds});
 assert.equal(state.calls.length,1);
 assert.deepEqual(state.calls[0].readers.map(r=>r.id),personaIds);
 assert.equal(rows.filter(row=>row.product==='Payoneer 随心付').length,1);
 const match=rows.find(row=>row.word===seeds[0]);
 assert.deepEqual(match.readerIds,personaIds);
 state.output.ideas.pop();
 const single=await state.request('campaignSeeds',{personaIds});
 assert.equal(single.rows.find(row=>row.word===seeds[0]).score,match.score);
 state.knowledge=[];
 assert.equal((await state.request('campaignSeeds',{personaIds})).rows.some(row=>row.word===seeds[0]),false);
});

test('a campaign name echoed by the model is never a suggested search, even when it matches an official service',async t=>{
 const state=setup(t);
 state.output={ideas:[{word:keyword},{word:'派安盈 ＡＩ 平台刷卡机会'},{word:'无关业务'}]};
 const {rows}=await state.request('campaignSeeds',{personaIds});
 assert.equal(state.calls.length,1);
 assert.equal(state.record,undefined);
 assert.ok(rows.length>=2);
 assert.ok(rows.every(row=>!row.word.includes('机会')&&row.url?.endsWith('/commercial-card/subscribe-ai/')&&row.reason));
 const empty=await state.request('campaignSeeds',{personaIds,keyword:'无关业务'});
 assert.deepEqual(empty.rows,[]);
 assert.equal(empty.fallback,true);
});

test('research saves trusted snapshots and uses them for feedback even after settings change',async t=>{
 const state=setup(t);
 state.personas=[{...finance,name:'陈砚'},{...studio,title:'工作室主理人'}];
 state.output={topics:[{...topic(studio.id),recommendedKeyword:keyword},topic('unknown')]};
 const report=await state.request('insightsResearch',{seeds,personaIds,audience:'不可信名称'});
 const saved=JSON.parse(state.record.payload);
 assert.equal(saved.audience,'Grace Liu｜'+finance.title+'、Daniel Wu｜工作室主理人');
 assert.deepEqual(saved.report.campaign.readers,[finance,state.personas[1]]);
 assert.deepEqual(state.calls[0].campaign.seeds,seeds);
 assert.equal(state.calls[0].keyword,seeds[0]);
 assert.equal(report.topics[0].recommendedKeyword,seeds[0]);
 assert.ok(report.topics[0].evidence[0].includes(seeds[0]));
 assert.ok(!report.topics[0].evidenceDetails[0].text.includes(keyword));
 assert.equal(report.topics[0].readerId,studio.id);
 assert.equal(report.topics[1].readerId,undefined);
 assert.equal(report.topics[1].intentAssessment.persona,null);
 state.personas=[];
 const next=await state.request('insightsResearch',{seeds,feedback:'优先核对费用',savedId:report.savedId,savedAt:report.savedAt});
 assert.deepEqual(next.campaign.readers,report.campaign.readers);
 assert.deepEqual(state.calls[1].readers,state.calls[0].readers);
});

test('invalid or disabled readers fail before model use; legacy audience-only inputs still work',async t=>{
 const state=setup(t);
 state.personas=[finance,{...studio,enabled:false}];
 for(const personaIds of [[],[studio.id],[finance.id,finance.id],['unknown'],[null],finance.id]){
  await assert.rejects(state.request('campaignSeeds',{personaIds,audience:'override'}),/目标读者/);
  await assert.rejects(state.request('insightsResearch',{seeds,personaIds,audience:'override'}),/目标读者/);
 }
 assert.equal(state.calls.length,0);
 state.output={topics:[topic('unknown')]};
 const report=await state.request('insightsResearch',{seeds,audience:'财务负责人'});
 assert.deepEqual(report.campaign,{topic:keyword,seeds});
 assert.equal(report.topics[0].readerId,undefined);
 assert.equal(JSON.parse(state.record.payload).audience,'财务负责人');
});
