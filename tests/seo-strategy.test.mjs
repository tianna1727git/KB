import test from 'node:test';
import assert from 'node:assert/strict';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {assess} from '../lib/studio/research-fit.mjs';
import {planError,preparePlan,propose,placementDecisions} from '../lib/studio/content-plan.ts';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {strategyIssue} from '../lib/studio/seo-strategy.mjs';
import {pageType,siteReview} from '../lib/studio/site-review.mjs';

const topic='派安盈 AI 平台刷卡机会';
const seeds=['AI工具订阅支付','AI 订阅扣款失败','AI 订阅账单核对'];
const url='https://www.payoneer.cn/product/commercial-card/subscribe-ai/';
const titles=['海外 AI 工具订阅支付，团队如何选择付款方式？','AI 订阅扣款失败，如何核对扣款限额和支付设置？','AI 订阅账单核对：如何处理席位变动与按量计费？'];
function campaign(rank=12){
  return {campaign:{seeds},opportunities:{
    entries:seeds.map(keyword=>({keyword,volume:3000,currentUV:102,period:'2026-12',source:'百度'})),
    snapshots:[{keyword:seeds[0],queriedAt:'2026-12-01',state:'ranked',rank,url}]},
    planning:{pages:[{url,title:titles[0],excerpt:'适用范围和条件'}],products:brandIndex(defaults,[],[])},
    topics:titles.map((title,i)=>({title,recommendedKeyword:seeds[i]}))};
}

test('card and payment terms work without a brand prefix but require local product evidence',()=>{
  for(const word of ['P卡申请','p卡开通','Payo 账户'])assert.equal(assess(word).grade,'A');
  for(const word of ['vip卡开通','payout','email订阅'])assert.ok(!['A','B'].includes(assess(word).grade));
  const report=campaign();
  const article={title:'P卡申请有哪些条件？',keywords:'P卡申请'};
  assert.match(planFit(article,topic,report).product.url,/commercial-card\/$/);
  report.planning.products=brandIndex({...defaults,sites:[defaults.sites[1]]},[],[]);
  assert.equal(planFit(article,topic,report).verified,false);
  assert.deepEqual(['product','blogs','product-guides','faq'].map(path=>pageType('https://payoneer.cn/'+path+'/x/')),
    ['产品与专题','博客','产品指南','常见问题']);
});

test('a missing main term or a repeated campaign name falls back to a selected search, not the campaign label',()=>{
  const report=campaign();
  report.opportunities.entries[0].selected=false;
  for(const recommendedKeyword of ['',topic]){
    report.topics=[{title:titles[1],recommendedKeyword},{title:titles[2],recommendedKeyword}];
    const plan=propose(report,topic,[-1]);
    assert.deepEqual(plan.items.map(item=>item.keywords),seeds.slice(1));
  }
});

test('same-intent ranking page can be kept, but rank alone never decides intent',()=>{
  const report=campaign(2),plan=propose(report,topic,[-1]);
  const original=preparePlan(plan,topic,report);
  assert.equal(original.items[0].placement.mode,'保留');
  assert.deepEqual(original.items.slice(1).map(a=>a.placement.mode),['新增','新增']);
  assert.equal(planError(plan,0,topic,report),'');
  assert.equal(planError(original,0,topic,report),'');
  const review=siteReview(plan.items[1],[],topic,{url,achieved:true});
  assert.equal(review.status,'similar');
  assert.equal(review.achieved,false);
  assert.match(review.conflict,/已有排名页/);
  const other='https://www.payoneer.cn/faq/other/';
  report.planning.pages.push({url:other,title:titles[0]});
  const result=preparePlan(plan,topic,report);
  assert.equal(result.items[0].placement,undefined);
  assert.match(planError(result,0,topic,report),/多篇原文/);
  result.items[0].placement={mode:'优化',url};
  result.items[0].strategy={actions:'合并相同问题',links:[],mergeFrom:[other]};
  result.items[1].placement={mode:'新增',url:''};
  result.items[2].placement={mode:'新增',url:''};
  assert.equal(planError(result,0,topic,report),'');
  result.items[1].placement={mode:'优化',url:other};
  assert.match(planError(result,0,topic,report),/同一篇官网原文|不能重复分配/);
});

test('manual volume plans need no extra confirmation for missing pages or incidental mentions',()=>{
  const report=campaign();
  report.opportunities.snapshots=[];
  report.planning.pages=[];
  const plan=propose(report,topic,[-1]);
  assert.equal(planError(plan,0,topic,report),'');
  const original=preparePlan(plan,topic,report);
  assert.deepEqual(original.items.map(a=>a.placement.mode),['新增','新增','新增']);
  assert.ok(plan.items.every(a=>!a.placement));
  report.planning.pages=[{url,title:'常见工具一览',excerpt:seeds.join('，')}];
  assert.equal(planError(plan,0,topic,report),'');
  assert.ok(preparePlan(plan,topic,report).items.every(a=>a.placement.mode==='新增'));
  report.planning.pages[0].title='海外AI工具订阅支付，企业如何核对信用卡付款方式？';
  assert.match(planError(plan,0,topic,report),/标题相近/);
  plan.items[0].placement={mode:'新增',url:''};
  assert.equal(planError(plan,0,topic,report),'');
  report.planning.pages[0].title=titles[0];
  assert.match(planError(plan,0,topic,report),/官网已有/);
  delete plan.items[0].placement;
  assert.deepEqual(preparePlan(plan,topic,report).items[0].placement,{mode:'优化',url});
});

test('a manual URL conflict blocks both page owners, never the rest of the batch',()=>{
  const report=campaign(2);
  const plan=propose(report,topic,[-1]);
  const [a,b,c]=plan.items;
  b.placement={mode:'保留',url:url.replace('www.','')+'?utm_source=x#intro'};
  const review=placementDecisions(plan.items,report,item=>planFit(item,topic,report));
  assert.ok(review.get(a.id).conflict&&review.get(b.id).conflict);
  assert.equal(review.get(c.id).conflict,'');
  assert.match(planError(plan,0,topic,report),/同一篇官网原文/);
  b.included=false;
  assert.equal(planError(plan,0,topic,report),'');
  assert.equal(preparePlan(plan,topic,report).items[0].placement.mode,'保留');
});

test('selected terms, existing optimisation, action guidance and internal link targets survive saving',()=>{
  const report=campaign(),plan=propose(report,topic,[-1]);
  assert.deepEqual(plan.items.map(a=>a.keywords),seeds);
  for(const a of plan.items.slice(1))a.placement={mode:'新增',url:''};
  const saved=JSON.parse(JSON.stringify(preparePlan(plan,topic,report)));
  assert.equal(planError(saved,0,topic,report),'');
  const [first,second]=saved.items;
  assert.deepEqual(first.placement,{mode:'优化',url});
  assert.match(first.strategy.actions,/第12名/);
  assert.ok(!first.strategy.links.some(l=>l.url===url));
  assert.ok(second.strategy.links.some(l=>l.url===url));
  assert.ok(second.strategy.links.some(l=>l.reverse&&l.targetId));
  second.keywords=seeds[0];
  assert.match(planError(saved,0,topic,report),/一个主页面/);
  const excluded=campaign();
  excluded.opportunities.entries[1].selected=false;
  assert.ok(!propose(excluded,topic,[-1]).items.some(a=>a.keywords.includes(seeds[1])));
});

test('strategy rejects oversized fields, dangling links, self-links, duplicates and other domains',()=>{
  const base={anchor:'账单',url:'https://payoneer.cn/faq/',position:'第二段',reverse:true};
  const issue=(links,actions='核对')=>strategyIssue({id:'a',strategy:{actions,links}},[],{mode:'优化',url});
  assert.equal(issue([base]),'');
  assert.ok(issue([base],'x'.repeat(1201)));
  assert.ok(issue([{...base,url:'',targetId:'deleted'}]));
  assert.ok(issue([{...base,url:url+'?utm_campaign=test'}]));
  assert.ok(issue([base,{...base,url:'https://www.payoneer.cn/faq'}]));
  assert.ok(issue([{...base,url:'https://payoneer.cn.example.com/'}]));
  assert.ok(issue([{...base,anchor:'x'.repeat(81)}]));
  assert.ok(issue(Array.from({length:9},(_,i)=>({...base,url:base.url+i}))));
});
