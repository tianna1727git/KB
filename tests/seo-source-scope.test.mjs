import test from 'node:test';
import assert from 'node:assert/strict';
import {insightsAPI} from '../lib/studio/insights-api.mjs';
import {runResearchAgent} from '../lib/studio/research-runtime.mjs';
import {brandSite,isSocialSource,seoLearning,sourceBrandSite} from '../lib/studio/source-scope.mjs';
import {insightArticles} from '../lib/studio/insights-policy.mjs';
import {planningRules} from '../lib/studio/research-guide.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';

const keyword='海外供应商付款';
test('source ownership follows the configured website, path and actual feed article, not a checkbox or display name',()=>{
 const sites=['https://brand.test/cn/','https://global.test/help/'];
 const feed={id:'rss',type:'rss',feedURL:'https://BRAND.test/cn/feed.xml',enabled:true,isOwned:false,canCite:false};
 const outside={...feed,id:'outside',name:'品牌官网',feedURL:'https://news.test/feed',isOwned:true,canCite:true};
 assert.equal(sourceBrandSite(feed,sites),0);
 assert.equal(sourceBrandSite({...feed,type:'social'},sites),-1);
 assert.equal(sourceBrandSite({type:'faq',url:'https://global.test/help?a=1'},sites),1);
 for(const url of ['https://brand.test/cn-fake','https://brand.test.evil.test/cn','https://brand.test@evil.test/cn',
  'https://brand.test/cn/../outside','https://brand.test:444/cn/','https://news.test/?url=https://brand.test/cn/','']){
  assert.equal(sourceBrandSite({type:'website',url,isOwned:true},sites),-1);
 }
 const items=insightArticles([
  {sourceId:'rss',url:'https://brand.test/cn/product',isOwned:false},
  {sourceId:'rss',url:'https://external.test/page',isOwned:true},
  {sourceId:'outside',url:'https://brand.test/cn/product',isOwned:true}
 ],[feed,outside],'seo',sites);
 assert.deepEqual(items.map(a=>[a.isOwned,a.canCite]),[[true,false],[false,false],[false,true]]);
});

const sources=[
 {id:'chat',name:'微信',type:'wechat',enabled:true},
 {id:'feed',name:'行业动态',type:'rss',enabled:true,feedURL:'https://news.example.com/feed'},
 {id:'primary',name:'本地站',type:'website',enabled:true,url:'https://www.payoneer.cn/'},
 {id:'other',name:'其他地区',type:'website',enabled:true,url:'https://www.payoneer.com/zh-hans/'}
];
const articles=[
 ['chat','https://news.example.com/chat'],
 ['feed','https://mp.weixin.qq.com/s/1234'],
 ['feed','https://news.example.com/articles/1'],
 ['other','https://www.payoneer.com/zh-hans/product'],
 ['primary','https://www.payoneer.cn/product']
].map(([sourceId,url],id)=>({sourceId,url,id:String(id),title:keyword,content:'正文'+id,publishedAt:new Date().toISOString()}));

const db={prepare:()=>({bind:()=>({first:async()=>null,all:async()=>({results:[]})})})};
function api(path,body,inventory=articles,catalog=sources){
 const req=new Request('https://test.invalid/'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
 return insightsAPI(req,{DB:db,AI_MODEL:'test',AI_URL:'https://model.test'},{
  uid:'user',get:async(id,kind)=>kind==='insightsSettings'?{sources:catalog}:kind==='insightArticle'?inventory.find(a=>a.id===id):{id,savedAt:'v1',keyword,report:{}},
  list:async kind=>kind==='insightArticle'?inventory:[],fail:message=>{throw Error(message);},json:v=>v
 });
}

test('SEO browser prioritizes the target site, excludes social pages behind RSS and preserves the shared catalog',async()=>{
 assert.deepEqual((await api('insightsSourceList')).sources.map(s=>s.id),['primary','other','feed']);
 assert.deepEqual((await api('insights?view=seo-browser')).items.map(a=>a.id),['4','3','2']);
 assert.equal((await api('insights?view=seo-browser&sourceId=chat')).total,0);
 assert.equal((await api('insights')).total,5);
 for(const action of ['insightsLearn','insightsLearnSave'])for(const id of ['0','1']){
  await assert.rejects(()=>api(action,{savedId:'report',savedAt:'v1',ids:[id]}),/SEO学习/);
 }
});

test('SEO source filters form a union only within enabled SEO sources and never widen a stale selection',async()=>{
 const catalog=[...sources,{...sources[1],id:'geo',channels:{geo:{enabled:true,canCite:true}}},{...sources[1],id:'paused',paused:true}];
 const rows=[...articles,...['geo','paused'].map(id=>({...articles[2],id,sourceId:id,url:'https://news.example.com/'+id}))];
 const search=async path=>(await api('insights?'+path,undefined,rows,catalog)).items.map(a=>a.id);
 const view='view=seo-browser&sourceId=';
 assert.deepEqual(await search(view+'feed&sourceId=primary&sourceId=feed&sourceId=geo&sourceId=paused&sourceId=chat'),['4','2']);
 assert.deepEqual(await search(view+'feed'),['2']);
 assert.deepEqual(await search(view+'&sourceId=unknown&sourceId=geo&sourceId=paused'),[]);
 assert.deepEqual(await search('channel=seo&sourceId=other&sourceId=feed'),['3']);
});

test('SEO browser merges matching articles globally before paging and retains the chosen source policy',async()=>{
 const catalog=sources.map(s=>({...s,canCite:s.id==='feed'}));
 const primary=articles[4],feed=articles[2];
 const rows=[
  {...feed,id:'copy',url:primary.url+'?utm_source=rss#footer'},
  {...feed,id:'variant',url:primary.url+'?product=2'},
  {...feed,id:'old',url:feed.url+'/archive',publishedAt:new Date(Date.now()-30*86400000).toISOString()},
  {...feed,id:'unrelated',url:feed.url+'/extra',title:'客服',content:'在线客服'},
  ...Array.from({length:19},(_,i)=>({...feed,id:'news-'+i,url:feed.url+'/'+i})),
  primary,articles[3]
 ];
 const query='insights?view=seo-browser&sourceId=feed&sourceId=primary&days=7&q=新品推广&seed='+keyword;
 const [first,last]=await Promise.all([1,2].map(page=>api(query+'&page='+page,undefined,rows,catalog)));
 assert.deepEqual([first.total,first.pages,first.items.length,last.items.length],[21,2,20,1]);
 assert.equal(first.items[0].id,primary.id);
 assert.equal(first.items[0].canCite,false);
 const ids=[...first.items,...last.items].map(a=>a.id);
 assert.equal(new Set(ids).size,21);
 assert.ok(ids.includes('variant')&&ids.includes('news-18'));
 const single=await api(query.replace('&sourceId=primary',''),undefined,rows,catalog);
 assert.ok(single.items.some(a=>a.id==='copy'&&a.canCite));
});

test('keyword edits and volume backfills regroup saved research using only enabled SEO pages',async()=>{
 const terms=['ChatGPT订阅','AI平台跨境付款','Claude订阅'];
 const campaign={topic:'AI平台订阅与付款',seeds:terms,clusters:[
  {name:'AI工具订阅',terms,flow:'outbound',researchVersion:3}
 ]};
 const entries=terms.slice(0,2).map((keyword,i)=>({keyword,volume:i?2:2055,selected:!i,period:'2026-12',source:'百度'}));
 let report={campaign,opportunities:{version:0,entries}};
 const DB={prepare:()=>({bind:payload=>({first:async()=>null,run:async()=>{
  report=JSON.parse(payload);
  return {meta:{changes:1}};
 }})})};
 const sites=[...sources,{id:'off',type:'website',enabled:false}];
 const pages=sites.map(s=>({sourceId:s.id,title:terms[1],url:'https://www.payoneer.cn/product/'+s.id+'/'}));
 const post=(action,version,body)=>insightsAPI(new Request('https://test.invalid/'+action,{
  method:'POST',body:JSON.stringify({savedId:'report',savedAt:'v1',version,...body})
 }),{DB},{
  uid:'user',json:v=>v,fail:message=>{throw Error(message);},
  get:async(id,kind)=>kind==='insightsSettings'?{sources:sites}:{id,savedAt:'v1',report:structuredClone(report)},
  list:async kind=>kind==='insightArticle'?pages:[],researchKnowledge:async()=>[]
 });
 const select=(version,flags)=>post('seoMeasures',version,{changes:{
  entries:entries.map((entry,i)=>({...entry,selected:flags[i]}))
 }});
 const selected=()=>opportunityRows(report).filter(r=>r.selected).map(r=>r.keyword).sort();
 const patch=await select(0,[true,true]);
 assert.deepEqual(selected(),terms.slice(0,2).sort());
 assert.deepEqual(patch.keywordClusters,report.keywordClusters);
 const matches=patch.keywordClusters.flatMap(g=>g.brandMatches).filter(m=>m.title===terms[1]);
 assert.deepEqual(matches.map(m=>m.url),['https://www.payoneer.cn/product/primary/']);
 await assert.rejects(()=>select(0,[false,false]),/研究数据已变化/);
 await select(1,[false,false]);
 assert.deepEqual(selected(),[]);
 await post('seoVolumes',2,{keywords:[terms[2]],browserResearch:{expansions:[],volumes:[{keyword:terms[2],volume:329}]}});
 assert.equal(report.opportunities.version,3);
 const rows=opportunityRows(report);
 assert.deepEqual(terms.map(term=>rows.find(r=>r.keyword===term).volume),[2055,2,329]);
});

test('SEO learning accepts real website text in site order, never a social sample',async t=>{
 t.mock.method(globalThis,'fetch',async(_,options)=>{
  const payload=JSON.parse(JSON.parse(options.body).messages[1].content);
  assert.deepEqual(payload.articles.map(a=>[a.site,a.text]),[[0,'正文4'],[1,'正文3'],[-1,'正文2']]);
  const content=JSON.stringify({structure:'任务',keywords:'主词',style:'清晰',links:'帮助文档',gaps:'缺少反例',suggestions:'补充核对表'});
  return Response.json({choices:[{message:{content}}]});
 });
 const result=await api('insightsLearn',{savedId:'report',savedAt:'v1',ids:['2','3','4']});
 assert.match(result.notes,/补充核对表/);
});

test('legacy mixed learning notes never enter SEO; unchanged website notes and custom instructions remain available',()=>{
 const mixed={learningArticles:[articles[0],articles[4]],learnedIds:['0','4'],learningNotes:'混合素材'};
 const seo=seoLearning(mixed,sources);
 assert.equal(seo.learningNotes,'');
 assert.deepEqual(seo.learningArticles,[articles[4]]);
 assert.deepEqual(seo.learnedIds,[]);
 assert.equal(mixed.learningNotes,'混合素材');
 const clean={learningArticles:[articles[4]],learnedIds:['4'],learningNotes:'操作指南'};
 assert.equal(seoLearning(clean,sources).learningNotes,'操作指南');
 const custom=['只推荐有依据的方向','优先补充企业采购步骤'];
 assert.deepEqual(planningRules([custom])[0],custom);
 assert.ok(isSocialSource({sourceURL:'//mp.weixin.qq.com/s/x'}));
 assert.ok(!isSocialSource({url:'https://help.example.test/?q=mp.weixin.qq.com'}));
 const sites=['https://brand.test/cn/'];
 assert.equal(brandSite({url:'https://brand.test/cn-help'},sites),-1);
 assert.equal(brandSite({url:'https://brand.test.evil.test/cn/'},sites),-1);
 assert.equal(brandSite({url:'https://brand.test/cn/help'},sites),0);
});

test('SEO planning rejects social proof, unverified links and fabricated gap scores without altering original rank records',async t=>{
 const brand={sites:['https://www.payoneer.cn/','https://www.payoneer.com/zh-hans/']};
 const demand={state:'available',keywords:[{keyword}],serp:{results:[{keyword,results:[
  {rank:1,url:'https://www.zhihu.com/q',title:'问答',description:'内容'},
  {rank:2,url:'https://ads.test',title:'广告',sponsored:true}
 ]}]}};
 const profile={channel:'seo',role:'research',general:Array(8).fill('只分析网站'),brand:Array(8).fill('按企业需求规划')};
 let prompt,instructions;
 t.mock.method(globalThis,'fetch',async(_,options)=>{
  instructions=JSON.parse(options.body).messages[0].content;
  prompt=JSON.parse(JSON.parse(options.body).messages[1].content);
  const topics=[{recommendedKeyword:keyword,title:keyword+'步骤',angle:'操作',reason:'需求',
   evidence:['0','baidu.keyword','baidu.serp'],internalLinkArticleIds:['3','4','title'],
   knowledgeIds:['foreign'],sourceReferences:[{articleId:'0'}],intentAssessment:{opportunity:2,gap:'捏造缺口'}}];
  return Response.json({choices:[{message:{content:JSON.stringify({topics})}}]});
 });
 const report=await runResearchAgent({AI_MODEL:'mock',AI_URL:'https://model.test'},{
  keyword,brand,demand,articles:articles.slice(0,3),sourceSummary:sources,sourceCount:sources.length,policy:{profile},
  knowledge:[{id:'foreign',sourceType:'wechat'}],
  ownedPages:[...articles.slice(3).map(a=>({...a,readScope:'正文摘录',excerpt:a.content})),{id:'title',url:'https://www.payoneer.cn/other'}]
 });
 assert.match(instructions,/按企业需求规划/);
 assert.match(instructions,/只分析网站/);
 assert.deepEqual(prompt.availableKnowledge,[]);
 assert.deepEqual(prompt.recentSourceArticles.map(a=>a.id),['2']);
 assert.deepEqual(prompt.baiduKeywordDemand.serp.results,[]);
 assert.equal(report.demand.serp.results[0].results.length,2);
 const [topic]=report.topics;
 assert.deepEqual(topic.internalLinks.map(p=>p.id),['4']);
 assert.deepEqual(topic.sourceReferences,[]);
 assert.equal(topic.intentAssessment.opportunity,null);
 assert.deepEqual(topic.evidenceDetails.map(e=>e.type),['keywordMetrics']);
 // Raw data in an older saved report must not bypass the organic sample guard.
 topic.intentAssessment={opportunity:2,gap:'捏造缺口'};
 topic.knowledgeIds=['k']; topic.productSource={id:'k'}; topic.businessBrief.product='全球付款';
 report.keywordClusters=[{coreKeyword:keyword,topicIndices:[0]}];
 const [intent]=rankIntents(report);
 assert.equal(intent.qualified,true);
 assert.equal(intent.breakdown.seo,null);
});
