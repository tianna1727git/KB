import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,brandIndex,matchBrand,brandSettings} from '../lib/studio/brands.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
function rank(keyword,grade,brand=defaults,pages=[],chunks=[]){
 const report={keywordClusters:[{name:'1688采购成本与换汇流程',coreKeyword:keyword,keywordData:[{keyword,pcEstimate:964}]}],demand:{keywords:[{keyword,fit:{grade}}]}};
 matchBrand(report,brandIndex(brand,pages,chunks));
 return rankIntents(report)[0];
}
test('intent title identifies FX but does not convert generic traffic',()=>{
 const result=rank('1688批发','C');
 assert.equal(result.match.url,'https://www.payoneer.cn/product/currency-exchange/');
 assert.equal(result.label,'待验证');
 assert.equal(result.score,null);
 assert.equal(result.pc,null);
 assert.equal(rank('1688阿里巴巴批发网','C').product,'');
});
test('primary site qualifies only with a relevant term; supplemental site alone cannot',()=>{
 assert.equal(rank('采购换汇','A').score,65);
 const swapped={...defaults,sites:[...defaults.sites].reverse()};
 assert.equal(rank('采购换汇','A',swapped).score,null);
 const only={...defaults,sites:[defaults.sites[1]]};
 const pages=['https://www.payoneer.com/en/product/fx/','https://www.payoneer.com/zh-hans-evil/product/fx/','https://www.payoneer.com.evil/zh-hans/product/fx/'].map(url=>({url,title:'采购换汇'}));
 assert.equal(rank('采购换汇','A',only,pages).product,'');
 assert.equal(rank('采购换汇','A',only,[],[{title:'派安盈优汇解决方案'}]).match.source,'派安盈优汇解决方案');
 assert.equal(rank('采购换汇','A',only,[{url:only.sites[0]+'product/fx/',title:'采购换汇'}]).qualified,true);
});
test('reject duplicate or non-HTTPS site scopes before saving',async()=>{
 for(const sites of [['https://example.org','https://example.org/'],['http://example.org']]){
  await assert.rejects(brandSettings({method:'POST',json:()=>({...defaults,sites})},null,{fail:m=>{throw Error(m)}}),/重复|HTTPS/);
 }
});

test('product-specific traffic excludes unrelated A terms and navigation even with a generic core',()=>{
 const terms=['1688官网','1688跨境直采','跨境换汇','外币兑换'];
 const report={keywordClusters:[{name:'采购换汇',coreKeyword:terms[0],relatedKeywords:terms.slice(1),
  keywordData:terms.map((keyword,i)=>({keyword,pcEstimate:[229064,3100,28,12][i]}))}],
  demand:{keywords:terms.map(keyword=>({keyword,fit:{grade:'A'}}))}};
 matchBrand(report,brandIndex(defaults,[],[]));
 const result=rankIntents(report)[0];
 assert.equal(result.product,'优汇解决方案');
 assert.equal(result.pc,40);
 assert.deepEqual(result.evidence.map(x=>x.ignored),[true,true,false,false]);
 report.keywordClusters[0].relatedKeywords=[terms[1]];
 matchBrand(report,brandIndex(defaults,[],[]));
 assert.equal(rankIntents(report)[0].product,'1688跨境直采');
});
