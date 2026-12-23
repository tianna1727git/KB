import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSeeds,recommend,collectSeeds,balanced,invalidCore,screenCoreRows} from '../lib/studio/campaign.mjs';
import {brandIndex,defaults,matchBrand} from '../lib/studio/brands.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {coverage} from '../lib/studio/sourcing-editorial.mjs';

test('Campaign preserves distinct business angles and does not invent traffic',()=>{
 const rows=recommend({topic:'1688跨境直采',brand:defaults,index:brandIndex(defaults,[],[]),titles:[],ideas:[],
  history:[{demand:{keywords:[{keyword:'汇兑损失',metrics:{longkeyword:{pcSearchVolume:0}}}]}}]});
 const fx=rows.find(r=>r.word==='汇兑损失');
 assert.equal(fx.product,'优汇解决方案');
 assert.equal(fx.pc,0);
 assert.equal(fx.mobile,null);
 assert.ok(rows.some(r=>r.word==='离岸人民币'));
 assert.equal(validateSeeds(['ＣＮＨ','cnh']),null);
 assert.equal(validateSeeds(Array(7).fill('a').map((s,i)=>s+i)),null);
});
test('keeps payment tasks but excludes platform settings, lookups and currency tickers as headline queries',()=>{
 for(const word of ['1688','1688采购平台怎么设置起批量付款','1688最低起订量','1688阿里巴巴批发网',
  '1688官网','美元离岸人民币','ＵＳＤ／ＣＮＨ','人民币汇率走势图','离岸人民币美元实时汇率']){
  assert.ok(invalidCore(word,'1688跨境直采'),word);
 }
 for(const word of ['1688批量付款','1688采购','派安盈','Payoneer','离岸人民币','采购换汇成本',
  '美元兑离岸人民币汇率变化如何影响采购成本'])assert.equal(invalidCore(word,'1688跨境直采'),false,word);
});
test('a generic 1688 campaign gets verified business seeds, not navigation, inflated traffic or off-topic suggestions',()=>{
 const rejected=['美元离岸人民币','1688采购平台怎么设置起批量付款','1688登录','亚马逊收款','国内服装批发价格'];
 const rows=recommend({topic:'1688',brand:defaults,index:brandIndex(defaults,[],[]),titles:['如何降低1688采购换汇成本？'],
  history:[{demand:{keywords:['汇兑损失',...rejected].map(keyword=>({keyword,metrics:{longkeyword:{pcSearchVolume:999999}}}))}}],
  ideas:rejected.map(word=>({word,service:'1688跨境直采',readerFit:true,reason:'虚构的关联'}))});
 assert.ok(!rows.some(r=>rejected.includes(r.word)||r.word==='1688'));
 const selected=rows.filter(r=>r.label==='优先推荐');
 assert.ok(selected.every(r=>r.url?.startsWith('https://www.payoneer.cn/product/')&&r.reason&&r.product));
 assert.ok(selected.some(r=>r.word==='1688批量付款'&&r.product==='1688跨境直采'));
 assert.ok(selected.some(r=>r.word==='派安盈1688直采'));
 const fx=selected.find(r=>r.word==='1688采购换汇');
 assert.equal(fx.product,'优汇解决方案');
 assert.equal(fx.coveredTitle,'如何降低1688采购换汇成本？');
 assert.match(fx.reason,/核对原文/);
 assert.equal(rows.find(r=>r.word==='汇兑损失').label,'相关');
});
test('respects site priority and can use an independent knowledge source when the primary site has no match',()=>{
 const brand={...defaults,sites:[...defaults.sites].reverse()};
 const rows=chunks=>recommend({topic:'1688直采',brand,index:brandIndex(brand,[],chunks),titles:[],ideas:[],history:[]});
 assert.ok(!rows([]).some(r=>r.label==='优先推荐'));
 const chunk={title:'派安盈1688跨境直采'};
 const seeded=rows([chunk]).find(r=>r.word==='1688采购付款');
 assert.equal(seeded.source,chunk.title);
 assert.equal(seeded.label,'优先推荐');
 assert.ok(!seeded.url);
});
test('editorial coverage warns about the existing question without passing it off as an imported title',()=>{
 const rows=recommend({topic:'1688直采',brand:defaults,index:brandIndex(defaults,[],[]),titles:[],history:[],ideas:[],published:coverage});
 const fx=rows.find(r=>r.word==='1688采购换汇');
 assert.match(fx.coveredTitle,/^官网专题：/);
 assert.match(fx.reason,/换汇成本.*核对原文/);
 assert.equal(rows.find(r=>r.word==='1688批量付款').coveredTitle,undefined);
});
test('legacy high-grade matches cannot inflate an intent, but the original data remains available for inspection',()=>{
 const topic='1688直采',terms=['1688批量付款','1688采购平台怎么设置起批量付款','美元离岸人民币'];
 const keywords=terms.map((keyword,i)=>({keyword,fit:{grade:'A'},metrics:{longkeyword:{pcSearchVolume:i?999999:15}}}));
 const screened=screenCoreRows(keywords,topic);
 assert.deepEqual(screened.map(row=>row.fit.grade),['A','D','D']);
 assert.equal(screened[1].metrics.longkeyword.pcSearchVolume,999999);
 const report={keyword:topic,demand:{keywords},keywordClusters:[
  {name:'1688批量付款',coreKeyword:terms[0],relatedKeywords:terms.slice(1)},
  {name:'1688批量付款',coreKeyword:terms[1]}
 ]};
 matchBrand(report,brandIndex(defaults,[],[]));
 const [mixed,filtered]=rankIntents(report);
 assert.equal(mixed.pc,15);
 assert.deepEqual(mixed.match.terms,[terms[0]]);
 assert.ok(filtered.excluded);
 assert.equal(filtered.pc,null);
 assert.deepEqual(keywords.map(row=>row.fit.grade),['A','A','A']);
});
test('a broader task can find a product without trusting a mismatched model label',()=>{
 const rows=recommend({topic:'跨境收款',brand:defaults,index:brandIndex(defaults,[],[]),titles:[],history:[],
  ideas:['电商收款','供应商付款','无关业务'].map(word=>({word,service:'全球付款',reason:'未经核实的推荐理由'}))});
 const selected=rows.filter(r=>r.label==='优先推荐');
 assert.deepEqual(selected.map(r=>r.word),['电商收款']);
 assert.equal(selected[0].product,'本地收款账户');
 assert.ok(!selected[0].reason.includes('未经核实'));
});
test('partial failure retains shared terms, both origins and distinct metrics',async()=>{
 const d=await collectSeeds(['付款','汇兑','失败'],async seed=>{
  if(seed==='失败')throw Error();
  const source=seed==='付款'?'longkeyword':'baidutrafficwords';
  return {keywords:[{keyword:seed==='付款'?'CNH':'ＣＮＨ',sources:[source],metrics:{[source]:{pcSearchVolume:10}}}]};
 });
 assert.equal(d.keywords.length,1);
 assert.deepEqual(d.keywords[0].seeds,['付款','汇兑']);
 assert.equal(d.keywords[0].sources.length,2);
 assert.equal(d.coverage[2].partial,true);
 assert.equal(d.state,'available');
});
test('large first seed does not crowd out a smaller seed in model evidence',()=>{
 const rows=Array.from({length:60},(_,i)=>({seeds:[i===59?'B':'A']}));
 assert.equal(balanced(rows,['A','B'])[1],rows[59]);
});
