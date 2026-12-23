import test from 'node:test';
import assert from 'node:assert/strict';
import {official,seed,match,siteReview,pageIssue,forecast,issue,arrange} from '../lib/studio/seo-board.ts';

const config={start:'2026-12-30',interval:'3',factor:'0.2',depth:'2'};
const plan={items:['采购','付款','已有'].map((title,i)=>({title,id:String(i),included:true,keywords:title+'、共同',priority:i===1?'高':'中'}))};
const items=seed(plan,[]);
items[0].mode='新增';
Object.assign(items[1],{mode:'优化',url:'https://payoneer.cn/pay'});
Object.assign(items[2],{mode:'保留',url:'https://www.payoneer.cn/old'});

test('cn scope, match ranking and duplicate page protection',()=>{
  assert.equal(official('https://www.payoneer.com.cn/blog'),'');
  assert.equal(official('https://payoneer.cn.example.net'),'');
  assert.equal(official('https://payoneer.cn/x?utm_source=a#intro'),'https://payoneer.cn/x');
  assert.equal(match(plan.items[0],[{url:'https://payoneer.cn/a',title:'其他',excerpt:'采购'},{url:'https://payoneer.cn/b',title:'采购',excerpt:''}])[0].title,'采购');
  assert.match(issue([...items,{...items[1]}],config,false),/一次/);
  assert.match(issue([...items,{...items[1],url:'https://www.payoneer.cn/pay/?utm_source=a'}],config,false),/一次/);
});

test('a comparable 1688 article is not necessarily a duplicate',()=>{
  const task={title:'1688直采：离岸人民币换汇与批量付款全流程实操指南',keywords:'1688批量付款、离岸人民币',included:true};
  const currency={...task,title:'离岸人民币（CNH）是什么？1688采购结算时如何区分CNH和CNY？'};
  assert.equal(siteReview(task,[]).status,'similar');
  const matched=siteReview(currency,[]);
  assert.equal(matched.status,'covered');
  assert.match(matched.page.url,/offshore-rmb-cnh/);
  assert.deepEqual(seed({items:[task,currency]},[]).map(x=>x.url),['',matched.page.url]);
  const original={url:'https://www.payoneer.cn/blogs/real/',title:currency.title+'｜Payoneer派安盈',excerpt:''};
  assert.equal(siteReview(currency,[original]).page.url,original.url);
  assert.equal(siteReview({...currency,title:'CNH与CNY有什么区别？'},[],'1688跨境直采').status,'covered');
  assert.match(pageIssue([{mode:'新增',article:currency}],[],'1688'),/优化或保留/);
  assert.equal(pageIssue([{mode:'优化',article:currency},{mode:'新增',article:task}],[],'1688'),'');
});

test('only a trustworthy .cn page on the same question can prefill the target',()=>{
  const article={title:'派安盈香港企业账户开户需要哪些材料？',keywords:'派安盈、企业账户开户',included:true};
  const page={title:'派安盈香港企业账户开户需要准备哪些材料',url:'https://payoneer.cn/guide?utm_source=a#faq',excerpt:''};
  const other={...page,title:'派安盈香港企业账户开户需要多久？',url:'https://payoneer.cn/processing-time'};
  assert.equal(siteReview(article,[{...page,title:article.title,url:'https://payoneer.cn.example.net/'}]).status,'none');
  assert.equal(siteReview(article,[{...page,title:'国际收款',excerpt:'企业账户开户'}]).status,'similar');
  assert.equal(siteReview(article,[other]).status,'similar');
  assert.equal(seed({items:[article]},[other,page])[0].url,'https://payoneer.cn/guide');
});
test('priority, year boundary and retained page',()=>{
  const queue=arrange(items,config);
  assert.deepEqual(queue.map(w=>w.date),['2027-01-02','2026-12-30','']);
  assert.equal(issue(queue,config,true),'');
  assert.ok(issue(items,config,true));
  assert.ok(issue([{...queue[0],published:'2025-01-01',live:'https://payoneer.cn/x',pv:'3',uv:'6'}],config,true));
});
test('calibration requires explicit inputs, zeros survive and shared demand is counted once',()=>{
  const report={keywordClusters:[{keywordData:[
    {keyword:'共同',pcEstimate:30,mobileEstimate:70},
    {keyword:'付款',pcEstimate:0,mobileEstimate:0},
    {keyword:'采购',pcEstimate:50}
  ]}]};
  const result=forecast(items,report,config);
  assert.equal(result.pv,20);assert.equal(result.uv,10);
  assert.equal(result.rows[1].pv,0);assert.equal(result.rows[2].pv,null);
  assert.equal(result.missing,2);
  assert.equal(forecast(items,report,{...config,factor:''}).pv,null);
});

test('legacy planned quotes do not affect business traffic estimates',()=>{
 const quote='美元兑离岸人民币汇率';
 const report={campaign:{topic:'1688跨境直采'},keywordClusters:[{keywordData:[
  {keyword:quote,pcEstimate:20000,mobileEstimate:8000},
  {keyword:'采购换汇成本',pcEstimate:80,mobileEstimate:20}
 ]}]};
 const result=forecast([{article:{keywords:quote+'、采购换汇成本'}}],report,config);
 assert.equal(result.total,1);
 assert.equal(result.pv,20);
 assert.equal(result.uv,10);
 assert.equal(forecast([{article:{keywords:quote}}],report,config).pv,null);
 assert.equal(forecast([{article:{keywords:'美元离岸人民币、1688官网'}}],report,config).total,0);
});

import {preparePlan,planError} from '../lib/studio/content-plan.ts';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {schedule} from '../lib/studio/schedule.ts';
import {holidays} from '../lib/studio/publication-days.mjs';

test('planning choices survive saving, reopening and scheduling over New Year',()=>{
 const campaign='1688跨境直采';
 const report={planning:{brand:defaults,products:brandIndex(defaults,[],[]),pages:[]}};
 const template={groups:[-1],kind:'主题指南',priority:'高',included:true,reason:''};
 const input={groups:[-1],current:'a',items:[
   {...template,id:'a',title:'1688直采：离岸人民币换汇与批量付款全流程实操指南',keywords:'1688批量付款'},
   {...template,id:'b',title:'离岸人民币（CNH）是什么？1688采购结算时如何区分CNH和CNY？',keywords:'1688采购结算币种'}
 ]};
 const saved=JSON.parse(JSON.stringify(preparePlan(input,campaign,report)));
 assert.equal(planError(saved,0,campaign,report),'');
 assert.match(saved.items[1].placement.url,/offshore-rmb-cnh/);
 const rule={start:'2026-12-25',frequency:'weekly',weekdays:[5],order:'original',interval:7,holidays};
 const slots=()=>schedule(seed(saved,[],campaign),rule);
 assert.deepEqual(slots().map(w=>[w.mode,w.date]),[['新增','2026-12-25'],['优化','2027-01-08']]);
 saved.items[1].placement.mode='保留';
 assert.deepEqual(slots().map(w=>w.date),['2026-12-25','']);
 saved.items[1].placement={mode:'新增',url:''};
 assert.match(planError(saved,0,campaign,report),/官网已有/);
});
