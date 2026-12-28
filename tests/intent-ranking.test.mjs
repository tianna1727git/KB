import test from 'node:test';
import assert from 'node:assert/strict';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
function fixture(){
 const keywords=['1688阿里巴巴批发网','1688一件代发跨境电商','1688跨境支付','海外卖家采购'];
 return {
  demand:{keywords:keywords.map((keyword,i)=>({keyword,fit:{grade:['C','B','A','B'][i]}})),serp:{results:[{keyword:keywords[2],results:[{title:'样例'}]}]}},
  keywordClusters:keywords.map((coreKeyword,i)=>({coreKeyword,topicIndices:[i],relatedKeywords:i===1?[keywords[0],coreKeyword]:[],
    keywordData:keywords.map((keyword,j)=>({keyword,pcEstimate:[229064,314,314,99999][j],mobileEstimate:j===1?582:0}))})),
  topics:keywords.map((recommendedKeyword,i)=>({recommendedKeyword,knowledgeIds:i===3?[]:['k'],productSource:{id:'k',title:'1688跨境直采说明'},businessBrief:{product:'1688跨境直采',grade:i===2?'A':'B'},intentAssessment:{conversion:2,persona:2,opportunity:2,gap:'缺少操作清单'}}))
 };
}
test('verified product and exact SERP evidence gate scores; preserve original indices',()=>{
 const ranked=rankIntents(fixture());
 assert.deepEqual(ranked.map(r=>r.index),[2,1,3,0]);
 assert.deepEqual(ranked[0].breakdown,{business:35,traffic:30,conversion:15,persona:10,seo:10});
 assert.equal(ranked[0].score,100);
 assert.equal(ranked[1].breakdown.seo,null);
 assert.equal(ranked[1].pc,314);
 assert.equal(ranked[1].mobile,582);
 assert.equal(ranked[2].product,'');
 assert.equal(ranked[2].score,null);
 assert.equal(ranked[3].excluded,true);
});
test('missing and zero are distinct; mobile alone does not change rank',()=>{
 const input=fixture();
 input.keywordClusters[1].keywordData[1].pcEstimate=0;
 input.keywordClusters[2].keywordData[2].pcEstimate=null;
 const ranked=rankIntents(input);
 assert.equal(ranked[0].pc,null);
 assert.equal(ranked[1].pc,0);
 assert.equal(ranked[1].breakdown.traffic,0);
 assert.equal(ranked[0].breakdown.traffic,null);
});

test('a generic knowledge reference alone cannot earn product or traffic points',()=>{
 const input=fixture();
 input.topics[2].productSource=null;
 const results=rankIntents(input);
 assert.equal(results[0].index,1);
 const pending=results.find(r=>r.index===2);
 assert.equal(pending.score,null);
 assert.equal(pending.pc,null);
 assert.equal(pending.label,'待验证');
});

test('monthly demand uses the strongest qualified search, not a sum of smart matches or a PC estimate',()=>{
 const data=fixture();
 data.opportunities={};
 data.demand.provider='baidu-marketing';
 data.demand.keywords.forEach((row,i)=>{
  row.metrics={baiduMarketing:{keyword:row.keyword,volume:[9000,120,300,10000][i]}};
 });
 data.keywordClusters[2].relatedKeywords=data.demand.keywords.map(r=>r.keyword);
 data.keywordClusters[2].topicIndices=[0,1,2,3];
 const ranked=rankIntents(data);
 assert.equal(ranked[0].monthly,300);
 assert.equal(ranked[0].breakdown.traffic,30);
 assert.equal(ranked[1].monthly,120);
 assert.ok(ranked[1].breakdown.traffic<30);
});

test('manual planning scores current measurements, not stale PC estimates or research-only terms',()=>{
 const data=fixture();
 data.demand.provider='manual';
 data.opportunities={entries:data.demand.keywords.map(({keyword},i)=>({
  keyword,volume:[99999,400,'<5',9000][i],period:'2026-12',selected:true
 }))};
 const groups=rankIntents(data);
 assert.equal(groups[0].index,1);
 assert.equal(groups[0].monthly,400);
 assert.equal(groups[0].breakdown.traffic,30);
 assert.equal(groups[0].forecastUV,null);
 assert.equal(groups.find(r=>r.index===2).breakdown.traffic,null);
 data.opportunities.entries[2].volume=0;
 assert.equal(rankIntents(data).find(r=>r.index===2).breakdown.traffic,0);
});
