import test from 'node:test';
import assert from 'node:assert/strict';
import {isQuoteOnly,screenCampaignRows} from '../lib/studio/campaign-intent.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {defaults,matchBrand,brandIndex} from '../lib/studio/brands.mjs';

const topic='1688跨境直采';
const quotes=['离岸人民币对美元汇率','美元人民币离岸价实时汇率','离岸人民币美元汇率实时行情',
 '香港离岸人民币兑美元实时汇率','离岸人民币汇率美元走势图k线','美元兑离岸人民币汇率'];
const purchase='1688采购如何核算换汇成本';
function fixture(words){
 const keywordData=words.map(keyword=>({keyword,pcEstimate:keyword===purchase?25:9999,mobileEstimate:keyword===purchase?0:8888}));
 const report={keyword:topic,demand:{keywords:words.map(keyword=>({keyword,fit:{grade:'A'}}))},
  keywordClusters:[{name:'离岸人民币与汇兑损失',coreKeyword:words[0],relatedKeywords:words.slice(1),keywordData}]};
 matchBrand(report,brandIndex(defaults,[],[]));
 return report;
}

test('retains rate lookups for review without promoting them in a purchasing campaign',()=>{
 const input=fixture(quotes), raw=input.demand.keywords;
 const screened=screenCampaignRows(raw,topic);
 assert.equal(screened.length,quotes.length);
 assert.ok(screened.every(row=>row.fit.grade==='D'&&row.fit.reason.includes('行情')));
 assert.ok(raw.every(row=>row.fit.grade==='A'));
 const [group]=rankIntents(input);
 assert.equal(group.excluded,true);
 assert.equal(group.score,null);
 assert.equal(group.pc,null);
 assert.equal(group.mobile,null);
 assert.ok(group.evidence.every(row=>row.ignored&&row.pc===9999));
 assert.match(group.reason,/行情/);
});

test('rescoring an old mixed cluster uses only purchasing demand and verified product terms',()=>{
 const [group]=rankIntents(fixture([...quotes,purchase]));
 assert.equal(group.qualified,true);
 assert.equal(group.pc,25);
 assert.equal(group.mobile,0);
 assert.deepEqual(group.match.terms,[purchase]);
});

test('protects purchasing decisions and leaves a dedicated market-rate campaign untouched',()=>{
 for(const term of [purchase,'美元兑离岸人民币汇率变化如何影响采购成本','换汇手续费是多少','供应商付款实时汇率怎么算',
  '离岸人民币','离岸人民币与在岸人民币的区别','汇兑损失','美元兑人民币汇率风险管理']){
  assert.equal(isQuoteOnly(term,topic),false,term);
 }
 assert.equal(isQuoteOnly('今日美元换汇实时汇率',topic),true);
 assert.equal(isQuoteOnly('离岸人民币兑美元汇率是什么',topic),false);
 assert.equal(isQuoteOnly('ＵＳＤ／ＣＮＨ Ｋ线',topic),true);
 assert.equal(isQuoteOnly('美元人民币实时汇率','美元人民币行情'),false);
});
