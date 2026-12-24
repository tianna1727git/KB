import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunityRows,normalizeOpportunities,categoryLabels} from '../lib/studio/seo-opportunities.mjs';
import {opportunitySheet,parseOpportunityImport} from '../lib/studio/seo-opportunity-sheet.mjs';
import {selectClusters,expandClusterTerms,clusterScope} from '../lib/studio/cluster-selection.mjs';
import {reviewTargets} from '../lib/studio/seo-review.mjs';
import {writingReferences} from '../lib/studio/seo-execution.mjs';
import {syncSelectedGroups} from '../lib/studio/seo-measures.mjs';

test('legacy single-string research recovers independent rows, not invented rankings or volumes',async()=>{
 const topic='派安盈AI平台刷卡机会',name='订阅与用卡',keyword='派安盈随心付';
 const campaign={topic,seeds:[keyword],clusters:[{name,terms:[keyword],product:'随心付解决方案'}]};
 const report={campaign,demand:{keywords:[{keyword:'派安盈',fit:{grade:'D'}}]},
  opportunities:{snapshots:[{keyword,rank:42,state:'ranked'}]}};
 const read=()=>Object.fromEntries(opportunityRows(report).map(r=>[r.keyword,r]));
 const initial=read();
 for(const word of ['派安盈','随心付']){
  assert.equal(initial[word].core,true);
  assert.equal(initial[word].volume,null);
  assert.equal(initial[word].rank,null);
  assert.equal(initial[word].filtered,false);
 }
 const file=new File(['关键词,月均搜索量,数据月份\n派安盈,11973,2026-12\n随心付,95,2026-12\n派安盈随心付,<5,2026-12'],'百度.csv');
 const {entries}=await parseOpportunityImport(file,report);
 Object.assign(report.opportunities,normalizeOpportunities({entries:entries.map(entry=>({...entry,selected:true,averageRank:2,currentUV:1}))},report));
 const rows=read();
 assert.equal(rows.派安盈.volume,11973);
 assert.equal(rows.随心付.volume,95);
 assert.equal(rows.随心付.category,'product');
 assert.equal(rows.派安盈.category,'brand');
 assert.equal(rows[keyword].belowFive,true);
 assert.equal(rows[keyword].parentKeyword,'随心付');
 assert.equal(rows[keyword].rank,42);
 for(const r of Object.values(rows)){
  assert.ok(r.selected&&!r.recommended);
  assert.equal(r.gain,null);
  assert.equal(r.forecastUV,null);
 }
 assert.equal(rows.派安盈.achieved,false);
 assert.equal(rows.随心付.achieved,false);
 const [target]=reviewTargets([{keywords:'派安盈、随心付'}],Object.values(rows));
 assert.equal(target.matched,0);
 for(const format of ['csv','xlsx']){
  const output=new File([opportunitySheet(Object.values(rows),format)],'研究.'+format);
  const result=await parseOpportunityImport(output,{campaign});
  assert.deepEqual(Object.fromEntries(result.entries.map(v=>[v.keyword,v.volume])),{派安盈:11973,随心付:95,派安盈随心付:'<5'});
 }
 assert.deepEqual(campaign.clusters[0].terms,[keyword]);
});

test('manual preview is opt-in and does not restore a deleted part or override brand identity',()=>{
 const topic='海外供应商付款',name='跨境货款核对',brand={name:'ContentPay',localName:'内容云',aliases:'云付'};
 const terms=['内容云全球付款手续费'];
 assert.deepEqual(expandClusterTerms(terms,topic,name,'',brand),['内容云','全球付款']);
 const confirmed=selectClusters([{name,terms}],topic,brand);
 assert.deepEqual(opportunityRows({campaign:{topic,...confirmed}}).map(r=>r.keyword),terms);
 const chosen=selectClusters([{name,terms:['内容云','云付','全球付款']}],topic,brand);
 assert.deepEqual(chosen.seeds,['全球付款']);
 const report={campaign:{topic,...chosen},opportunities:{entries:[
  {keyword:'内容云',category:'scenario',volume:20000,selected:true},{keyword:'云付',selected:true},
  {keyword:'全球付款',selected:true}
 ]}};
 syncSelectedGroups(report,[]);
 assert.deepEqual(report.keywordClusters.map(g=>g.coreKeyword),['全球付款']);
 assert.deepEqual(Object.keys(categoryLabels).sort(),['brand','industry','other','product','scenario']);
});

test('do not derive candidate terms from a competitor, navigation or reverse flow',()=>{
 const topic='跨境电商收款',name='店铺结算',terms=['派安盈本地收款账户'];
 assert.deepEqual(expandClusterTerms(['派安盈登录','派安盈全球付款','富友随心付'],topic,name),[]);
 const {clusters}=selectClusters([{name,terms:[...terms,'派安盈','本地收款账户']}],topic);
 const scope=clusterScope(topic,clusters);
 for(const keyword of ['派安盈招聘','派安盈会员','派安盈随心付','本地收款账户登录']){
  assert.equal(scope.canExpand({keyword,seeds:['派安盈']}),false,keyword);
 }
 assert.equal(scope.canPlan({keyword:'本地收款账户'}),true);
 assert.equal(scope.canPlan({keyword:'派安盈'}),false);
});

test('a platform-specific collection campaign rejects other markets but recognises translated names',()=>{
 const topic='Shopee店铺收款',name='店铺收款设置',terms=['Shopee收款','Shopee'];
 const selected=selectClusters([{name,terms}],topic);
 const scope=clusterScope(topic,selected.clusters);
 assert.equal(scope.canExpand({keyword:'虾皮店铺收款方式'}),true);
 assert.equal(scope.canExpand({keyword:'Shopee收款周期'}),true);
 for(const keyword of ['亚马逊店铺收款','TikTok店铺收款','Shopee店铺如何开店','拉卡拉跨境电商收款'])
  assert.equal(scope.canExpand({keyword,seeds:['Shopee收款']}),false,keyword);
 assert.throws(()=>selectClusters([{name,terms:['亚马逊收款']}],topic),/业务平台/);
 assert.deepEqual(opportunityRows({campaign:{topic,...selected}}).map(r=>[r.keyword,r.planningEligible]),
  [['Shopee收款',true],['Shopee',false]]);
});

test('selected reader questions can inform writing, never create their own plan or transfer traffic',()=>{
 const topic='AI工具订阅支付',terms=['ChatGPT订阅','Claude订阅'];
 const campaign={topic,...selectClusters([{name:'对话工具订阅',terms}],topic)};
 const questions=['ChatGPT订阅需要什么银行卡','如何取消ChatGPT订阅','Claude订阅怎么付款'];
 const report={campaign,demand:{keywords:questions.map(keyword=>({keyword,seeds:terms}))},
  opportunities:{entries:[...terms,...questions].map(keyword=>({keyword,selected:keyword!==questions[1],volume:400,averageRank:9}))}};
 assert.ok(opportunityRows(report).filter(r=>questions.includes(r.keyword)).every(r=>!r.planningEligible&&r.forecastUV===null));
 assert.deepEqual(writingReferences(report,[terms[0]]),[questions[0]]);
 assert.deepEqual(writingReferences(report,[terms[1]]),[questions[2]]);
 syncSelectedGroups(report,[]);
 assert.deepEqual(report.keywordClusters.flatMap(g=>[g.coreKeyword,...g.relatedKeywords]).sort(),terms.sort());
});
