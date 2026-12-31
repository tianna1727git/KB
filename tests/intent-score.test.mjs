import test from 'node:test';
import assert from 'node:assert/strict';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';

test('score disclosure uses the peak of verified groups and the highest volume per group, without inventing model scores',()=>{
 const words=['OpenAI API充值','ChatGPT订阅','AI订阅','海外软件'];
 const report={
  keyword:'派安盈AI平台刷卡机会',
  demand:{provider:'manual',keywords:words.map(keyword=>({keyword}))},
  opportunities:{entries:words.map((keyword,i)=>({keyword,volume:[46,2055,8,53500][i]}))},
  keywordClusters:[words[0],words[1],words[3]].map((coreKeyword,i)=>({
    coreKeyword,relatedKeywords:i===0?[words[2]]:[],
    brandMatch:{priority:0,title:'AI平台支付',terms:[coreKeyword,words[2]]}
  }))
 };
 const groups=rankIntents(report);
 const row=groups.find(g=>g.index===0);
 assert.equal(row.monthly,46);
 assert.equal(row.trafficPeak,2055);
 assert.deepEqual(row.scoreBasis,{keyword:words[0],grade:'B',editorial:false});
 assert.deepEqual(row.breakdown,{business:28,traffic:15.1,conversion:null,persona:null,seo:null});
 assert.equal(row.score,43.1);
 assert.equal(row.label,'建议布局');
 assert.equal(groups.find(g=>g.index===2).score,null);
 report.opportunities.entries[1].selected=false;
 const after=rankIntents(report).find(g=>g.index===0);
 assert.equal(after.trafficPeak,46);
 assert.equal(after.score,58);
});

test('PC scoring distinguishes a missing value from zero, ignores mobile traffic and gates SEO points on organic evidence',()=>{
 const keyword='跨境付款';
 const metric={keyword,mobileEstimate:5000};
 const report={keyword,demand:{provider:'chinaz',keywords:[{keyword,fit:{grade:'A'}}]},
  keywordClusters:[{coreKeyword:keyword,keywordData:[metric],topicIndices:[0],
    brandMatch:{priority:0,title:'全球付款',terms:[keyword]}}],
  topics:[{recommendedKeyword:keyword,intentAssessment:{conversion:0,persona:0,opportunity:2,gap:'缺少指引'}}],
  searchResults:[{keyword,results:[{title:'支付指南',isAd:true}]}]};
 const [missing]=rankIntents(report);
 assert.deepEqual(missing.breakdown,{business:35,traffic:null,conversion:0,persona:0,seo:null});
 metric.pcEstimate=0;
 const [zero]=rankIntents(report);
 assert.equal(zero.trafficPeak,0);
 assert.equal(zero.breakdown.traffic,0);
 metric.pcEstimate=10;
 assert.equal(rankIntents(report)[0].score,65);
 report.searchResults[0].results[0].isAd=false;
 const [qualified]=rankIntents(report);
 assert.equal(qualified.score,75);
 assert.equal(qualified.label,'优先推荐');
});
