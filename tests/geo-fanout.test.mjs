import test from 'node:test';
import assert from 'node:assert/strict';
import {fanoutMessages,generateFanout,parseFanout,selectFanout} from '../lib/studio/geo-fanout.mjs';

const url='https://example.org/news',product='全球收款账户';
const guide='https://www.payoneer.cn/guide';
const prompt='新增公司主体后，卖家如何安排海外店铺收款？';
const ctx={
 audience:'跨境卖家',stage:'采用',
 study:{prompt,rows:[{status:'已完成',code:'DB',queries:['店铺绑定'],answer:'示例回答',refs:[{url,title:'卖家指引'}]}],
  analysis:{samples:[{mode:'原文节选',url,text:'仅学习写法'}],channels:[{channel:'example.org'}],learning:'按流程区分步骤'}},
 evidence:[{id:'chunk',title:product,excerpt:'核对账户信息。'}],
 existing:[{title:'卖家收款条件',state:'已发布',url:guide,excerpt:'不同主体的开户条件。',verified:true}]
};
const row={cluster:'开通条件',question:'需要提交哪些主体信息？',relation:'并列',dependsOn:[],priority:'中',
 fact:'注册主体类型',coverage:'本次未发现',basis:'原文仅介绍开户条件。',originalURL:'X1',relevance:2,
 action:'单独成稿',type:'产品实操',title:'店铺开通前需要提供哪些资料？',channel:'官网',reason:'引用中的条件未涉及材料。',
 product,bridge:'核对开通条件',evidenceIds:['E1'],urls:['R1'],verify:'核实文件清单'};
const direct={...row,id:'Q1',relation:'直答',title:'新增主体后，卖家如何核对收款安排？',priority:'低'};
const docs={...row,id:'Q2'};
const binding={...row,id:'Q3',question:'开通后怎么绑定店铺？',relation:'依赖',dependsOn:['Q2'],title:'卖家绑定店铺前先检查的几项信息',priority:'高'};
const draft=(...items)=>({items,judgment:'确定收款安排',anchors:'新公司',hypotheses:['店铺绑定','收款人条件']});
const edit=({id,title,channel})=>({id,title,channel});

test('uses the original prompt and citation learning, never reports inferred searches as measured',()=>{
 const data=JSON.parse(fanoutMessages(ctx)[1].content);
 assert.equal(data.prompt,prompt);
 assert.equal(data.learning,ctx.study.analysis.learning);
 assert.equal(data.samples[0].text,'仅学习写法');
 assert.deepEqual(data.measured[0].queries,['店铺绑定']);
 const p=parseFanout(draft(binding,docs,direct),ctx);
 assert.deepEqual(p.hypotheses,['收款人条件']);
 assert.equal(p.items[0].question,prompt);
 assert.deepEqual(p.items.map(t=>t.score),[null,4,4]);
 assert.deepEqual(p.items[1].urls,[url]);
 assert.deepEqual(p.items[1].evidenceIds,['chunk']);
 assert.equal(p.items[1].product,product);
 assert.deepEqual(selectFanout(p,p.items.map(edit).reverse()).map(t=>t.id),['Q1','Q2','Q3']);
 assert.throws(()=>selectFanout(p,[edit(binding)]),/前置/);
 assert.throws(()=>parseFanout(draft(direct,binding,{...docs,relation:'依赖',dependsOn:['Q3']}),ctx),/循环/);
});

test('an unread page cannot justify full coverage, a gap score or automatic scheduling',()=>{
 const tentative={...ctx,existing:ctx.existing.map(e=>({...e,verified:false}))};
 const p=parseFanout(draft({...direct,coverage:'完整',action:'复用'},docs),tentative);
 assert.equal(p.directCoverage,'待核');
 assert.equal(p.skipped[0].action,'待补证');
 assert.equal(p.items[0].gap,null);
 assert.equal(p.items[0].score,null);
 assert.throws(()=>selectFanout(p,[edit(docs)]),/核对/);
 assert.equal(selectFanout(p,[{...edit(docs),reviewed:true}])[0].score,null);
});

test('reuse and updates need verified sources; non-production rows cannot consume calendar slots',()=>{
 const p=parseFanout(draft({...direct,coverage:'部分' ,action:'补进原稿'},
  {...docs,coverage:'完整'},binding,{...docs,id:'Q4',relevance:0,question:'广告怎么付？'}),ctx);
 assert.deepEqual(p.skipped.map(r=>[r.action,r.title]),[['复用',''],['淘汰','']]);
 assert.equal(p.items[0].originalURL,guide);
 assert.equal(p.items[0].action,'补进原稿');
 assert.equal(selectFanout(p,[edit(binding)])[0].id,'Q3');
 assert.throws(()=>selectFanout(p,[edit(docs)]));
});

test('do not assign invented products, references or channels, even on resubmission',()=>{
 const p=parseFanout(draft(direct,{...docs,product:'未证实服务',bridge:'无需核对'}),ctx);
 assert.equal(p.items[1].product,'不强行承接');
 assert.doesNotMatch(p.items[1].bridge,/无需核对/);
 assert.throws(()=>parseFanout(draft(direct,{...docs,urls:['https://not-selected.invalid']}),ctx),/引用/);
 assert.throws(()=>parseFanout(draft(direct,{...docs,evidenceIds:['never-checked']}),ctx),/切片/);
 assert.throws(()=>selectFanout(p,[{...edit(docs),channel:'other.org'}]),/渠道/);
 const [selected]=selectFanout(p,[{...edit(docs),product:'伪造',evidenceIds:['changed']}]);
 assert.deepEqual(selected.evidenceIds,['chunk']);
 assert.equal(selected.product,'不强行承接');
});

test('merge variant questions and recheck edited titles against the latest inventory',()=>{
 const p=parseFanout(draft(direct,docs,binding,{...binding,id:'Q4',question:'开通后如何绑定店铺',title:'另一种标题'}),ctx);
 assert.equal(p.items.length,3);
 assert.equal(p.skipped[0].action,'淘汰');
 assert.throws(()=>selectFanout(p,[edit(direct),{...edit(docs),title:direct.title.replace('？','!')}]),/重复/);
 assert.throws(()=>selectFanout(p,[edit(docs)],[{title:docs.title,state:'已排期'}]),/已有/);
 assert.throws(()=>selectFanout(p,[edit(docs),edit(docs)]),/重复/);
});

test('missing sources and unresolved dependencies cannot produce a schedule',()=>{
 assert.throws(()=>fanoutMessages({...ctx,evidence:[]}),/知识切片/);
 assert.throws(()=>parseFanout(draft(direct,{...docs,evidenceIds:'E1'}),ctx),/列表/);
 const plan=parseFanout(draft({...direct,originalURL:'https://unknown.invalid'}, {...docs,urls:[]},binding),ctx);
 assert.equal(plan.directCoverage,'待核');
 assert.equal(plan.items[0].originalURL,'');
 assert.deepEqual(plan.skipped.map(r=>r.action),['待补证','待补证']);
 assert.throws(()=>selectFanout(plan,[edit(binding)]),/无效/);
});

test('common formatting variants need no extra model call; an exact unlabelled prompt can be recovered',async()=>{
 let calls=0;
 const p=await generateFanout(ctx,async()=>{
  calls++;
  return {judgement:' 确定收款安排 ',anchors:['新公司','海外店铺'],items:[
   {...docs,relation:' 并列 ',priority:' 中 ',relevance:' 2 ',urls:[' R1 '],evidenceIds:[' E1 ']},
   {...direct,relation:' 主问题直答 ',action:' 单独成稿 ',type:' 产品实操 '},
   {...binding,dependsOn:[' Q2 ']}
  ]};
 });
 assert.equal(calls,1);
 assert.equal(p.judgment,'确定收款安排');
 assert.equal(p.anchors,'新公司、海外店铺');
 assert.deepEqual(p.items.map(r=>r.id),['Q1','Q2','Q3']);
 assert.deepEqual(p.items[1].urls,[url]);
 assert.deepEqual(p.items[1].evidenceIds,['chunk']);
 assert.deepEqual(p.items[2].dependsOn,['Q2']);
 const recovered=parseFanout(draft(docs,{...direct,relation:'',question:prompt.replace('？','?')}),ctx);
 assert.equal(recovered.items[0].relation,'直答');
 assert.equal(recovered.items[0].question,prompt);
 assert.equal(parseFanout({...draft(direct),anchors:{entities:['新公司'],conditions:'海外店铺'}},ctx).anchors,'新公司、海外店铺');
 assert.throws(()=>parseFanout(draft(docs),ctx),/唯一/);
});

test('collapse only equivalent direct answers, preserving downstream prerequisites',()=>{
 const p=parseFanout(draft(direct,{...direct,id:'Q2'},binding),ctx);
 assert.deepEqual(p.items.map(r=>r.id),['Q1','Q3']);
 assert.deepEqual(p.items[1].dependsOn,['Q1']);
 const mistaken=parseFanout(draft({...direct,question:prompt},{...docs,relation:'直答'},binding),ctx);
 assert.deepEqual(mistaken.items.map(r=>r.relation),['直答','并列','依赖']);
 assert.throws(()=>parseFanout(draft({...direct,question:prompt},{...docs,relation:'直答',relevance:null}),ctx),/唯一/);
 assert.throws(()=>parseFanout(draft({...direct,question:prompt},{...binding,relation:'直答'}),ctx),/前置/);
 assert.throws(()=>parseFanout(draft({...binding,question:prompt},docs),ctx),/唯一/);
 assert.throws(()=>parseFanout(draft(direct,{...direct,id:' Q1 '}),ctx),/编号重复/);
 assert.throws(()=>parseFanout(draft(direct,{...direct,id:''}),ctx),/有效编号/);
});

test('repair identifies the missing field, retains chosen sources and revalidates the full response',async()=>{
 const requests=[];
 const p=await generateFanout(ctx,async messages=>{
  requests.push(JSON.parse(messages[1].content));
  return requests.length===1?{...draft(direct,docs),judgment:''}:draft(direct,docs);
 });
 assert.equal(requests.length,2);
 assert.match(requests[1].repair.issue,/judgment/);
 assert.deepEqual(requests[1].repair.previous.items,[direct,docs]);
 assert.deepEqual(requests[1].samples,requests[0].samples);
 assert.deepEqual(requests[1].materials,requests[0].materials);
 assert.equal(p.items.length,2);
 for(const invalid of [{...draft(direct),anchors:[]},{...draft(direct),judgment:prompt},draft({...direct,evidenceIds:['E99']})]){
  let calls=0;
  await assert.rejects(generateFanout(ctx,async()=>{calls++;return invalid;}),{code:422,message:'系列规划生成失败，请重试。'});
  assert.equal(calls,2);
 }
});

test('repair malformed or truncated JSON once, never retry service errors or call with invalid inputs',async()=>{
 for(const failure of [new SyntaxError('Invalid JSON'),Error('模型输出被截断，请缩小单次处理范围。')]){
  let calls=0;
  const p=await generateFanout(ctx,async()=>{if(++calls===1)throw failure;return draft(direct);});
  assert.equal(calls,2);
  assert.equal(p.items[0].question,prompt);
 }
 for(const failure of [Error('模型服务返回 401，请检查配置和额度。'),Error('模型服务返回 429，请检查配置和额度。'),new TypeError('fetch failed')]){
  let calls=0;
  await assert.rejects(generateFanout(ctx,async()=>{calls++;throw failure;}),e=>e===failure);
  assert.equal(calls,1);
 }
 let calls=0;
 await assert.rejects(generateFanout({...ctx,evidence:[]},async()=>{calls++;}),/知识切片/);
 assert.equal(calls,0);
});

test('title-only samples contain no article claims; learning-only sources cannot override approved channels',()=>{
 const sample={mode:'仅标题',url,text:'伪正文',headings:['未获取章节'],learningOnly:true};
 const context={...ctx,study:{...ctx.study,analysis:{...ctx.study.analysis,
  channels:[{channel:'官网',reason:'官网适合解释开通条件。'}],
  samples:[sample,{...sample,url:'https://example.org/summary',mode:'仅摘要',snippet:'已获取摘要'}]}}};
 const {samples}=JSON.parse(fanoutMessages(context)[1].content);
 assert.equal(samples[0].learningOnly,true);
 assert.equal(samples[0].title,'卖家指引');
 assert.equal(samples[0].headings,undefined);
 assert.equal(samples[0].text,undefined);
 assert.equal(samples[1].snippet,'已获取摘要');
 assert.equal(samples[1].text,undefined);
 const reason='建议向 example.org 投稿';
 const p=parseFanout({...draft({...direct,channel:'example.org',reason},{...docs,reason}),summary:'先核对申请条件。'+reason},context);
 assert.deepEqual(p.channels,['官网']);
 assert.equal(p.summary,'先核对申请条件。');
 for(const item of p.items){
  assert.equal(item.channel,'官网');
  assert.equal(item.reason,'官网适合解释开通条件。');
  assert.deepEqual(item.urls,[url]);
 }
 assert.throws(()=>selectFanout(p,[{...edit(direct),channel:'example.org'}]),/渠道/);
});
