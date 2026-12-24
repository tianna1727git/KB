import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchChinazResearchData} from '../lib/studio/insights-api.mjs';
import {measuresAPI} from '../lib/studio/seo-measures.mjs';
import {parseOpportunityImport} from '../lib/studio/seo-opportunity-sheet.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {clusterScope,selectClusters} from '../lib/studio/cluster-selection.mjs';
import {normalizeOpportunities,opportunityRows} from '../lib/studio/seo-opportunities.mjs';

const topic='派安盈AI平台刷卡机会';
const clusters=[
 {name:'派安盈随心付与AI订阅',terms:['随心付','派安盈随心付'],product:'随心付解决方案',flow:'outbound'},
 {name:'对话式AI订阅付款',terms:['ChatGPT订阅','Claude订阅'],product:'AI平台支付',flow:'outbound'},
 {name:'订阅管理与付款异常',terms:['取消订阅','自动续费'],product:'AI平台支付',flow:'outbound'}
];
const campaign={topic,clusters,seeds:['随心付','ChatGPT订阅','取消订阅']};
const falseHits=[
 '最新的连连随心付跨境电商资讯','随心付费率是多少','随心付pos机合伙人骗局',
 '富友随心付还能用吗','随心付支持刷什么','趣拿随心付要付钱吗','随心付用不了啦',
 '随心付竞品公司信息','随心付黑龙江商户','随心付客服电话人工','随心付商务版手续费','随心付北京'
];

test('campaign fit overrides an old product classification, high volume, and saved selection',()=>{
 const report={
  campaign,
  demand:{keywords:falseHits.map(keyword=>({keyword,seeds:['随心付'],fit:{grade:'A',audienceMatch:true}}))},
  opportunities:{entries:falseHits.map(keyword=>({keyword,category:'product',selected:true,
   volume:5000,currentUV:0,averageRank:12,source:'百度',period:'2026-12'}))}
 };
 const rows=opportunityRows(report).filter(r=>falseHits.includes(r.keyword));
 assert.deepEqual(rows.filter(r=>r.filtered).map(r=>r.keyword).sort(),[...falseHits].sort());
 assert.ok(rows.every(r=>!r.selected&&!r.recommended&&!r.product&&r.gain===null));
 report.keywordClusters=[{name:'旧分组',coreKeyword:falseHits[0],brandMatch:{title:'随心付',terms:[falseHits[0]],priority:0}}];
 assert.ok(rankIntents(report)[0].skipped);
 const saved=normalizeOpportunities({entries:report.opportunities.entries},report);
 assert.ok(saved.entries.every(e=>e.selected===false));
});

test('shared origin, AI vocabulary or payment vocabulary alone do not establish campaign fit',()=>{
 const scope=clusterScope(topic,clusters);
 const candidates=[
  {keyword:'AI平台跨境支付政策',seeds:['随心付']},
  {keyword:'AI课程订阅费用',seeds:['ChatGPT订阅']},
  {keyword:'Cursor订阅',seeds:['ChatGPT订阅']},
  {keyword:'腾讯视频取消订阅',seeds:['取消订阅']},
  {keyword:'爱奇艺会员自动续费',expandedFrom:'自动续费'},
  {keyword:'ChatGPT写论文教程',seeds:['ChatGPT订阅']},
  {keyword:'富友随心付订阅ChatGPT',seeds:['随心付']},
  {keyword:'跨境电商物流付款',seeds:['随心付','ChatGPT订阅']},
  {keyword:'随心付ＰＯＳ机代理',seeds:['随心付']}
 ];
 const screened=scope.screen(candidates.map(row=>({...row,fit:{grade:'A'}})));
 assert.deepEqual(screened.filter(r=>!['D','E'].includes(r.fit.grade)).map(r=>r.keyword),[]);
 for(const row of candidates)assert.ok(scope.rejected(row),row.keyword);
});

test('preserve natural vendor, brand and payment variants without forcing a literal seed substring',()=>{
 const rows=opportunityRows({campaign,demand:{keywords:[
  {keyword:'派安盈随心付如何订阅AI工具',seeds:['随心付']},
  {keyword:'ChatGPT Plus订阅付款失败',seeds:['ChatGPT订阅']},
  {keyword:'Claude订阅怎么付款',seeds:['Claude订阅']},
  {keyword:'如何取消ChatGPT订阅',seeds:['取消订阅']}
 ]}});
 assert.deepEqual(rows.filter(r=>r.filtered).map(r=>r.keyword),[]);
 assert.equal(rows.filter(r=>r.expanded).length,4);
});

test('1688 procurement keeps payment terms and excludes unrelated same-direction payments',()=>{
 const seed='1688付款';
 const rows=opportunityRows({campaign:{topic:'1688跨境直采',seeds:[seed],
  clusters:[{name:'1688采购付款方式',terms:[seed],flow:'outbound'}]},
  demand:{keywords:['1688采购怎么付款','ChatGPT订阅付款'].map(keyword=>({keyword,seeds:[seed]}))}});
 assert.deepEqual(rows.filter(r=>r.filtered).map(r=>r.keyword),['ChatGPT订阅付款']);
});

test('a legacy report without campaign clusters retains its explicit selections',()=>{
 const keyword='海外供应商付款方式';
 const report={keyword,campaign:{seeds:[keyword]},opportunities:{entries:[{keyword,selected:true}]}};
 const [row]=opportunityRows(report);
 assert.equal(row.filtered,false);
 assert.equal(row.selected,true);
});

test('ambiguous product and generic subscription terms stay visible but do not seed paid discovery',()=>{
 const result=selectClusters(clusters,topic);
 assert.deepEqual(result.seeds,['派安盈随心付','ChatGPT订阅','Claude订阅']);
 assert.deepEqual(selectClusters([clusters[2]],topic).seeds,[]);
 assert.throws(()=>selectClusters([{...clusters[0],terms:['连连随心付订阅AI']}],topic),/其他品牌/);
 const review=opportunityRows({campaign}).filter(r=>r.reviewOnly);
 assert.deepEqual(new Set(review.map(r=>r.keyword)),new Set(['派安盈','随心付','取消订阅','自动续费']));
 assert.ok(review.every(r=>!r.recommended&&!r.selected&&!r.product));
});

test('off-topic traffic cannot displace relevant terms in the limited provider ranking requests',async t=>{
 const ranks=[],seed='派安盈随心付',valid='派安盈随心付怎么订阅AI工具';
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.pathname.endsWith('baidupc_keywordtop50')){
   ranks.push(url.searchParams.get('keyword'));
   return Response.json({Result:{Ranks:[{Title:'订阅付款',RankStr:'1-1'}]}});
  }
  const List=[...falseHits,'随心付','AI平台跨境支付政策',valid].map(Keyword=>({Keyword,PcSearchVolume:Keyword===valid?1:9000}));
  return Response.json({Result:{List}});
 });
 const result=await fetchChinazResearchData({longkeyword:'mock',baidutrafficwords:'mock',baidupc_keywordtop50:'mock'},
  seed,'',topic,clusterScope(topic,clusters));
 assert.deepEqual(ranks,[seed,valid]);
 assert.ok(result.keywords.some(k=>k.keyword===falseHits[0]));
});

test('a filtered keyword cannot be reintroduced via CSV or a direct ranking request',async()=>{
 const report={campaign,demand:{keywords:[{keyword:falseHits[0],seeds:['随心付']}]},opportunities:{settings:{}}};
 const file=new File(['关键词,月均搜索量,数据月份\n'+falseHits[0]+',8000,2026-12\nClaude订阅,380,2026-12'],'月度.csv');
 const result=await parseOpportunityImport(file,report);
 assert.equal(result.skipped,1);
 assert.deepEqual(result.entries.map(e=>e.keyword),['Claude订阅']);
 await assert.rejects(measuresAPI({url:'https://studio.test/seoRanks',method:'POST',
  json:async()=>({version:0,savedAt:'test',keywords:[falseHits[0]]})},{},{
  get:async()=>({report,savedAt:'test'}),fail:msg=>{throw Error(msg)},loadRank:()=>assert.fail('must not call provider')
 }),/核对关键词/);
});

test('spaced English campaign names and explicit platform constraints survive normalization',()=>{
 const scope=clusterScope('Payoneer AI平台刷卡机会',clusters);
 assert.ok(scope.rejected({keyword:'随心付北京',seeds:['随心付']}));
 assert.ok(scope.canExpand({keyword:'Claude Pro订阅',seeds:['Claude订阅']}));
 const narrow=clusterScope('ChatGPT订阅支付',clusters);
 assert.ok(narrow.rejected({keyword:'Claude Pro订阅',seeds:['ChatGPT订阅']}));
 assert.ok(narrow.canExpand({keyword:'ChatGPT Plus续费',seeds:['ChatGPT订阅']}));
});
