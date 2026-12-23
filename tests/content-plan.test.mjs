import test from 'node:test';
import assert from 'node:assert/strict';
import {propose,planError,combine,titleReview} from '../lib/studio/content-plan.ts';

test('shared topics count once; related questions stay separate',()=>{
  const report={keywordClusters:[
    {coreKeyword:'采购',topicIndices:[0,1]},
    {coreKeyword:'付款',topicIndices:[2]}
  ],topics:[{title:'采购流程'},{title:'采购常见问题'},{title:'采购流程？'}]};
  const plan=propose(report,'1688',[0,1]);
  assert.equal(plan.items.length,2);
  assert.deepEqual(plan.items[0].groups,[0,1]);
  assert.equal(plan.items[0].keywords,'采购、付款');
  assert.equal(plan.items[1].kind,'常见问题');
  assert.equal(planError(plan,2),'');
  plan.items[1].title='采购流程';
  assert.match(planError(plan,2),/重复/);
  plan.items=[combine(plan.items)];
  assert.equal(planError(plan,2),'');
  assert.ok(planError(plan,1));
  plan.items[0].included=false;
  assert.ok(planError(plan,2));
});

test('older research with no groups keeps a usable seed',()=>{
  const plan=propose({},'1688跨境',[-1]);
  assert.notEqual(plan.items[0].title,'1688跨境');
  assert.match(plan.items[0].title,/1688/);
  assert.equal(planError(plan,0),'');
  assert.ok(planError({...plan,current:'missing'},0));
});

test('cluster labels never become publishable titles, including older saved reports',()=>{
 const name='离岸人民币与汇兑损失',topic='1688跨境直采';
 const report={keywordClusters:[{name,coreKeyword:'汇兑损失',relatedKeywords:['离岸人民币']}]};
 const plan=propose(report,topic,[0]);
 const article=plan.items[0];
 assert.match(article.title,/1688.*汇兑损失.*怎么算/);
 assert.equal(planError(plan,1,topic,report),'');
 article.title=name;
 assert.match(planError(plan,1,topic,report),/分组名/);
 const review=titleReview(article,plan.items,topic,report);
 assert.ok(review.suggestion);
 article.title=review.suggestion;
 assert.equal(planError(plan,1,topic,report),'');
});
test('similar site pages are advisory, and valid titles are preserved',()=>{
 const title='跨境卖家在1688采购如何比较付款成本？';
 const report={siteTitles:[title],topics:[{title,recommendedKeyword:'1688采购'}]};
 const plan=propose(report,'1688跨境直采',[-1]);
 assert.equal(plan.items[0].title,title);
 assert.ok(titleReview(plan.items[0],[], '1688跨境直采', report).tips.some(t=>t.includes('官网')));
 assert.equal(planError(plan,0,'1688跨境直采',report),'');
});

test('combining keeps the first spelling and the selected groups; edits survive a JSON round trip',()=>{
 const [a,b]=propose({topics:[{title:'1688换汇流程'},{title:'1688采购支付流程'}]},'1688',[-1]).items;
 a.keywords='采购、ＣＮＨ';a.groups=[0];
 b.keywords='cnh、付款、采购';b.groups=[0,1];
 const merged=combine([a,b]);
 assert.equal(merged.keywords,'采购、ＣＮＨ、付款');
 assert.deepEqual(merged.groups,[0,1]);
 assert.equal(b.keywords,'cnh、付款、采购');
 merged.intent='如何为采购订单核算付款成本？';
 const plan=JSON.parse(JSON.stringify({items:[merged],current:a.id,groups:[0,1]}));
 assert.equal(planError(plan,2,'1688'),'');
 plan.items[0].intent=' ';
 assert.match(planError(plan,2,'1688'),/搜索意图/);
});
test('nearby topics are suggested for review without automatically joining different articles',()=>{
 const plan=propose({topics:[
  {title:'跨境采购的汇兑损失怎么算？',recommendedKeyword:'汇兑损失'},
  {title:'如何计算1688订单的汇兑损失？',recommendedKeyword:'汇兑损失'}
 ]},'1688',[-1]);
 const [a,b]=plan.items;
 assert.equal(titleReview(a,plan.items,'1688',{}).nearId,b.id);
 b.included=false;
 assert.equal(titleReview(a,plan.items,'1688',{}).nearId,undefined);
});
test('an outdated procurement cluster cannot inject quote traffic into article suggestions',()=>{
 const topic='1688跨境直采',quote='离岸人民币对美元汇率';
 const group={name:'离岸人民币与汇兑损失',coreKeyword:quote,relatedKeywords:['美元人民币离岸价实时汇率'],topicIndices:[0]};
 const report={keywordClusters:[group],topics:[{title:'离岸人民币美元汇率实时行情',recommendedKeyword:quote}]};
 assert.equal(propose(report,topic,[0]).items.length,0);
 group.relatedKeywords.push('汇兑损失','离岸人民币');
 const plan=propose(report,topic,[0]);
 assert.equal(plan.items[0].keywords,'汇兑损失、离岸人民币');
 assert.match(plan.items[0].title,/汇兑损失/);
 assert.equal(planError(plan,1,topic,report),'');
 plan.items[0].keywords+='、'+quote;
 assert.match(planError(plan,1,topic,report),/行情/);
});
