import test from 'node:test';
import assert from 'node:assert/strict';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {syncSelectedGroups} from '../lib/studio/seo-measures.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {propose,planError} from '../lib/studio/content-plan.ts';
import {planFit,coreDemand} from '../lib/studio/plan-fit.mjs';
import {forecast} from '../lib/studio/seo-board.ts';
import {runResearchAgent} from '../lib/studio/research-runtime.mjs';

const index=brandIndex(defaults,[],[]);
const topic='派安盈AI平台刷卡机会';
const brand='派安盈',product='随心付',active='ChatGPT订阅',removed='Claude订阅';
function fixture(){
 const terms=[brand,product,active,removed];
 return {
  campaign:{topic,seeds:terms,clusters:[
   {name:'企业卡支付',terms:[brand,product],product:'随心付解决方案',flow:'outbound'},
   {name:'对话式AI订阅付款',terms:[active,removed],product:'AI平台支付',flow:'outbound'}
  ]},
  demand:{keywords:terms.map(keyword=>({keyword,fit:{grade:'A'},
   metrics:{longkeyword:{keyword,pcSearchVolume:keyword===active?7:9000,mobileSearchVolume:3}}}))},
  opportunities:{snapshots:[{keyword:brand,rank:1,state:'ranked',url:'https://www.payoneer.cn/'}],
   entries:terms.map(keyword=>({keyword,selected:keyword!==removed,
   volume:keyword===active?100:9000,currentUV:0,averageRank:15,period:'2026-12'}))},
  keywordClusters:[{name:brand,coreKeyword:brand,relatedKeywords:[product],seeds:[brand,product]},
   {name:product,coreKeyword:product,relatedKeywords:[active,removed],seeds:terms,topicIndices:[0,1]}],
  topics:[{title:'如何选择企业卡？',recommendedKeyword:product},{title:'ChatGPT订阅如何核对支付记录？',recommendedKeyword:active}],
  planning:{products:JSON.parse(JSON.stringify(index)),pages:[]}
 };
}

test('saved mixed intents keep only selected business demand from research through scheduling',()=>{
 const report=fixture();
 syncSelectedGroups(report,index);
 const rows=opportunityRows(report);
 assert.deepEqual(new Set(rows.filter(r=>r.selected).map(r=>r.keyword)),new Set([brand,product,active]));
 const ranked=rankIntents(report);
 assert.equal(ranked.find(r=>r.index===0).skipped,true);
 const intent=ranked.find(r=>r.index===1);
 assert.equal(intent.group.coreKeyword,active);
 assert.equal(intent.pc,7);
 assert.equal(intent.mobile,3);
 assert.deepEqual(intent.evidence.filter(e=>!e.ignored).map(e=>e.keyword),[active]);
 const plan=propose(report,topic,[0,1]);
 assert.deepEqual(plan.items.map(a=>a.keywords),[active]);
 const article=plan.items[0];
 article.placement={mode:'新增',url:''};
 assert.equal(planError(plan,2,topic,report),'');
 const old={...article,keywords:[brand,product,active,removed].join('、')};
 const fit=planFit(old,topic,report);
 assert.equal(fit.verified,false);
 assert.equal(fit.metric,undefined);
 assert.equal(fit.site.achieved,false);
 assert.equal(coreDemand(old,report).pc,-1);
 const stats=forecast([{article:old}],report,{factor:'1',depth:'1'});
 assert.deepEqual([stats.total,stats.pv],[1,10]);
 assert.match(planError({...plan,items:[{...article,keywords:active+'、'+brand}]},2,topic,report),/仅供研究/);
 report.opportunities={entries:report.opportunities.entries.map(r=>({...r,selected:r.keyword===brand}))};
 syncSelectedGroups(report,index);
 assert.ok(rankIntents(report).every(r=>r.skipped));
 assert.equal(propose(report,topic,[0,1]).items.length,0);
 assert.equal(forecast([{article}],report,{factor:'1',depth:'1'}).pv,null);
});

test('a regeneration never lends metrics or standalone topics to explicitly removed or research-only terms',async t=>{
 const {campaign,demand,opportunities}=fixture();
 const words=campaign.seeds;
 t.mock.method(globalThis,'fetch',async(_,request)=>{
  const prompt=JSON.parse(JSON.parse(request.body).messages[1].content);
  assert.deepEqual(prompt.campaign.seeds,[active]);
  assert.deepEqual(prompt.baiduKeywordDemand.keywords.map(r=>r.keyword),[active]);
  return Response.json({choices:[{message:{content:JSON.stringify({
   topics:words.slice(1).map(recommendedKeyword=>({recommendedKeyword,title:recommendedKeyword+'如何核对支付费用？',
    angle:'订阅',reason:'核对费用',evidence:['baidu.keyword']})),
   keywordClusters:words.map(coreKeyword=>({coreKeyword,evidence:['baidu.keyword']}))
  })}}]});
 });
 const report=await runResearchAgent({AI_URL:'https://model.test',AI_MODEL:'test'},
  {keyword:topic,clusters:campaign.clusters,demand:{...demand,seeds:words},savedOpportunities:opportunities,articles:[]});
 assert.equal(report.demand.keywords.length,words.length);
 assert.deepEqual(report.keywordClusters.map(g=>g.coreKeyword),[active]);
 assert.deepEqual(report.topics.map(t=>t.recommendedKeyword),[active]);
});

test('platform demand cannot create a procurement intent or inflate the eligible payment forecast',()=>{
 const terms=['1688','1688批量付款'];
 const report={campaign:{topic:'1688跨境直采',seeds:terms,clusters:[
   {name:'采购订单付款',flow:'outbound',terms,product:'1688跨境直采'}
  ]},opportunities:{entries:terms.map(keyword=>({keyword,selected:true}))},
  demand:{keywords:terms.map((keyword,i)=>({keyword,fit:{grade:'A'},
   metrics:{longkeyword:{pcSearchVolume:i?20:100000,mobileSearchVolume:0}}}))}};
 syncSelectedGroups(report,index);
 assert.deepEqual(report.keywordClusters.map(g=>g.coreKeyword),[terms[1]]);
 const [intent]=rankIntents(report);
 assert.equal(intent.pc,20);
 assert.equal(forecast([{article:{keywords:terms.join('、')}}],report,{factor:'1',depth:'2'}).uv,10);
});
