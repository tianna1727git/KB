import test from 'node:test';
import assert from 'node:assert/strict';
import {propose,planError,combine,titleReview,preparePlan,seriesOptions} from '../lib/studio/content-plan.ts';

const readers=[
 {id:'operator',name:'Chloe',title:'独立站品牌运营负责人'},
 {id:'finance',name:'Grace',title:'出海企业财务负责人'}
];
test('campaign readers do not multiply topics, and each selected article has a valid editable reader',()=>{
 const keyword='AI 平台刷卡';
 const report={campaign:{readers},topics:[
  {title:'AI 订阅如何核对账单？',readerId:'finance'},
  {title:'AI 订阅如何核对账单？',readerId:'operator'},
  {title:'海外 AI 工具扣款失败怎么办？',readerId:'unknown'},
  {title:'团队订阅费用如何分摊？',readerProblem:'财务如何核对不同部门的订阅支出？'}
 ]};
 const plan=propose(report,keyword,[-1]);
 assert.deepEqual(plan.items.map(a=>a.readerId),['finance','operator','finance']);
 assert.equal(planError(plan,0,keyword,report),'');
 const joined=combine(plan.items);
 assert.equal(joined.readerId,'finance');
 joined.readerId='operator';
 const saved=JSON.parse(JSON.stringify(preparePlan({...plan,items:[joined]},keyword,report)));
 assert.equal(saved.items[0].readerId,'operator');
 assert.equal(planError(saved,0,keyword,report),'');
 saved.items[0].readerId='another-campaign';
 assert.match(planError(saved,0,keyword,report),/主读者/);
 delete saved.items[0].readerId;
 assert.match(planError(saved,0,keyword,report),/主读者/);
 assert.equal(planError(saved,0,keyword,{campaign:{readers:[readers[0]]}}),'');
});

test('extra sourcing topics inherit a campaign reader while legacy articles need no assignment',()=>{
 const legacy=propose({},'1688',[-1]).items;
 assert.equal(legacy[0].readerId,undefined);
 const suggested=seriesOptions('1688跨境直采',legacy,readers);
 assert.ok(suggested.length);
 assert.ok(suggested.every(a=>readers.some(r=>r.id===a.readerId)));
});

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

import {planFit} from '../lib/studio/plan-fit.mjs';
import {defaults,brandIndex} from '../lib/studio/brands.mjs';
import {coverage} from '../lib/studio/sourcing-editorial.mjs';
const campaign='1688跨境直采';
const inventory=(brand=defaults,chunks=[])=>({brand,pages:[],products:JSON.parse(JSON.stringify(brandIndex(brand,[],chunks)))});
const batch='1688直采：离岸人民币换汇与批量付款全流程实操指南';
const currency='离岸人民币（CNH）是什么？1688采购结算时如何区分CNH和CNY？';
const row=(keyword,pc,grade='A')=>({keyword,metrics:{longkeyword:{pcSearchVolume:pc}},fit:{grade}});

test('the product and reader task gate selection before traffic is compared',()=>{
 const bad='1688采购平台怎么设置起批量付款';
 const report={planning:inventory(),keywordClusters:[{name:'采购付款',coreKeyword:bad,
   relatedKeywords:['1688采购换汇','1688批量付款','1688批发网'],topicIndices:[0]}],
   topics:[{title:batch,recommendedKeyword:bad}],demand:{keywords:[row(bad,30000),row('1688批量付款',29),row('1688采购换汇',9000)]}};
 const plan=propose(report,campaign,[0]);
 const item=plan.items[0];
 assert.equal(item.keywords,'1688批量付款');
 assert.equal(item.included,true);
 const fit=planFit(item,campaign,report);
 assert.match(fit.product.url,/product\/1688\/$/);
 assert.match(fit.reason,/多笔采购订单/);
 assert.equal(planError(plan,1,campaign,report),'');
 for(const keywords of [bad,'美元离岸人民币','1688采购换汇','、1688批量付款']){
   assert.ok(planError({...plan,items:[{...item,keywords}]},1,campaign,report));
 }
 assert.equal(report.demand.keywords[0].metrics.longkeyword.pcSearchVolume,30000);
});
test('editorial corrections do not inherit unrelated traffic; same CNH question is an update, not a new page',()=>{
 const report={planning:inventory(),topics:[{title:currency,recommendedKeyword:'美元离岸人民币'}],
  demand:{keywords:[row('美元离岸人民币',88888)]}};
 const plan=propose(report,campaign,[-1]),item=plan.items[0];
 const review=planFit(item,campaign,report);
 assert.equal(review.core,'1688采购结算币种');
 assert.equal(item.included,false);
 assert.equal(review.measured,false);
 assert.equal(review.site.status,'covered');
 assert.equal(review.site.page.url,coverage.find(x=>x.name==='结算币种').url);
 item.included=true;plan.current=item.id;
 assert.equal(planError(plan,0,campaign,report),'');
 plan.items.push({...item,id:'other',title:'1688采购如何区分离岸人民币与在岸人民币？'});
 assert.match(planError(plan,0,campaign,report),/同一篇官网/);
});
test('re-evaluate edits against the current brand sources; neither a product suggestion nor a secondary site is proof',()=>{
 const title='跨境采购换汇成本怎么算？';
 const article={title,keywords:'采购换汇',product:'伪造产品',verified:true};
 const report={planning:inventory({...defaults,sites:[...defaults.sites].reverse()})};
 assert.equal(planFit(article,'采购换汇',report).verified,false);
 report.planning=inventory();
 report.planning.pages.push({url:'https://www.payoneer.cn/blogs/fx-article/',title,excerpt:''});
 const fx=planFit(article,'采购换汇',report);
 assert.equal(fx.product.title,'优汇解决方案');
 assert.equal(fx.site.status,'covered');
 assert.equal(planFit({...article,keywords:'出口退税'},'采购换汇',report).verified,false);
 const card={title:'随心付如何核对账单？',keywords:'随心付'};
 assert.equal(planFit(card,'随心付',report).verified,false);
 report.planning=inventory(defaults,[{title:'Payoneer 随心付使用说明'}]);
 assert.equal(planFit(card,'随心付',report).product.source,'Payoneer 随心付使用说明');
});
