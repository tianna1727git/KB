import test from 'node:test';import assert from 'node:assert/strict';
import {INSIGHT_DAYS,insightDays,withInsightPolicy,configuredSource,channelSources} from '../lib/studio/insights-policy.mjs';
import {suggestedChannels,insightURLAllowed,seoLearning} from '../lib/studio/source-scope.mjs';
import {withArticleURLs} from '../lib/studio/insights-policy.mjs';
import {scopedTask} from '../lib/studio/editorial-workflow.mjs';
import {matchInsights,collectSource} from '../lib/studio/insights.mjs';
import {resolvePublicEvidence,validatePublicReferences} from '../lib/studio/public-evidence.mjs';
import {articleMarkdown} from '../lib/studio/article-output.mjs';
test('six windows and legacy settings migration; reference eligibility has no recency cutoff',()=>{assert.deepEqual(INSIGHT_DAYS,[7,15,30,60,90,180]);assert.equal(insightDays(14),15);const a={id:'a',sourceId:'s',url:'https://example.com/a',title:'收款',content:'收款条件说明',publishedAt:new Date(Date.now()-100*86400000).toISOString()};for(const days of INSIGHT_DAYS)assert.equal(matchInsights('收款',[a],days).length,days>=100?1:0);assert.equal(withInsightPolicy(a,[{id:'s',enabled:true,canCite:true,citationPriority:1}]).canCite,true);assert.equal(withInsightPolicy(a,[{id:'s',enabled:true}]).canCite,false);assert.equal(withInsightPolicy(a,[{id:'s',enabled:false,canCite:true}]).canCite,false);});
test('unchecked Insight cannot become a public citation through a handoff proposal',async()=>{const a=withInsightPolicy({id:'a',sourceId:'s',url:'https://example.com/a',content:'abcdefghijklmnopqrst'},[{id:'s',enabled:true,canCite:false}]);const r=await validatePublicReferences([a],[{url:a.url,quote:a.body,materialIds:['a'],authorityReason:'public'}],{allowAlternativePublicSources:true},{fetcher:()=>{throw Error('must not fetch');},libraryReferences:[a]});assert.equal(r.evidence.length,0);});
test('eligible references sorted by priority while endnotes retain first-use ordering',async()=>{const old=globalThis.fetch,quote='The same applicable public fact and conditions.';const sources=[{id:'low',body:quote,referenceURL:'https://example.com/low',usageScope:'reference',canCite:true,citationPriority:9},{id:'high',body:quote,referenceURL:'https://example.com/high',usageScope:'reference',canCite:true,citationPriority:1}];let catalog;
globalThis.fetch=async(url,options)=>{if(url==='https://model.test'){catalog=JSON.parse(JSON.parse(options.body).messages[1].content).publicSources;return Response.json({choices:[{message:{content:JSON.stringify({references:sources.map(s=>({referenceId:s.id,url:s.referenceURL,quote,materialIds:['m'],authorityReason:'same fact'}))})}}]});}return new Response('<title>Public</title><p>'+quote+'</p>',{headers:{'content-type':'text/html'}});};try{const r=await resolvePublicEvidence([{id:'m',usageScope:'writing',body:quote}],sources,{allowAlternativePublicSources:true},{AI_URL:'https://model.test',AI_MODEL:'fixture'});assert.deepEqual(catalog.map(s=>s.id),['high','low']);assert.deepEqual(r.evidence.map(s=>s.id),['high','low']);const output=articleMarkdown({title:'Test',markdown:'First[S2], then[S1].',evidence:r.evidence});assert.ok(output.includes('First[1], then[2]'));assert.ok(output.indexOf('(https://example.com/low)')<output.indexOf('(https://example.com/high)'));}finally{globalThis.fetch=old;}});

test('undated FAQ reads its own page and stays outside recent results',async()=>{const result=await collectSource({type:'faq',url:'https://example.com/faq'},{fetcher:async()=>new Response('<title>收款FAQ</title><main><h2>如何核对收款条件？</h2><p>请根据所在地区、平台和账户条件进行核对，不能概括所有账户。</p></main>',{headers:{'content-type':'text/html'}})});assert.equal(result.items.length,1);assert.match(result.items[0].content,/所在地区/);assert.equal(matchInsights('收款',result.items,180).length,0);});
test('related source results require passage evidence for platform and purchasing, excluding promotion and URL matches',()=>{
 const items=[
  ['tax','跨境电商报税',''],['amazon','亚马逊开店','跨境卖家经验'],['different','1688 平台公告','海外采购操作步骤'],
  ['link','行业简讯','<a href="https://example.org/1688">1688跨境直采</a>'],
  ['url','海外采购指南','海外采购参考 https://example.org/1688'],
  ['related','海外买家如何在1688进货','<p>海外买家在1688平台采购商品。</p>'],
  ['literal','1688跨境直采指南','操作流程']
 ].map(([id,title,content])=>({id,title,content,publishedAt:'2026-12-01'}));
 const now=Date.parse('2026-12-03');
 const found=matchInsights('1688跨境直采',items,7,now);
 assert.deepEqual(found.map(a=>a.id),['literal','related']);
 assert.ok(found[1].matched.includes('进货'));
 assert.equal(found[1].matchEvidence,items[5].title);
 assert.equal(found[1].content,'海外买家在1688平台采购商品。');
 assert.equal(matchInsights('',items,7,now).length,items.length);
});

test('legacy sites and social accounts keep their original permissions without sharing edits',()=>{
 const website=configuredSource({id:'site',url:'https://www.company.com',type:'website',enabled:true,canCite:true,citationPriority:2});
 const social=configuredSource({id:'wx',url:'https://mp.weixin.qq.com/s/article',type:'wechat',enabled:true,canCite:false});
 assert.deepEqual(Object.keys(website.channels),['seo','geo']);
 assert.deepEqual(Object.keys(social.channels),['geo','smo']);
 website.channels.seo.canCite=false;
 assert.equal(channelSources([website,social],'seo').length,1);
 assert.equal(channelSources([website,social],'geo')[0].canCite,true);
 assert.equal(channelSources([website,social],'geo')[0].citationPriority,2);
 assert.equal(channelSources([website,social],'smo')[0].canCite,false);
 const moved=configuredSource({...website,url:'https://another.company.com'},website);
 assert.notEqual(moved.id,website.id);
 assert.ok(Object.values(moved.channels).every(rule=>!rule.canCite));
});

test('attributes suggest permissions for new sources but do not grant rights on a saved source',()=>{
 const source={id:'one',type:'website',url:'https://publisher.com/',attribute:'competitor'};
 const channels=suggestedChannels(source);
 assert.deepEqual(Object.keys(channels),['seo','geo','smo']);
 assert.ok(Object.values(channels).every(c=>c.enabled&&!c.canCite));
 assert.equal(suggestedChannels(source,[source.url]).seo.canCite,true);
 assert.deepEqual(Object.keys(suggestedChannels({...source,type:'wechat'})),['geo','smo']);
 const prior=configuredSource({...source,channels});
 const saved=configuredSource({...prior,attribute:'platform'},prior);
 assert.deepEqual(saved.channels,channels);
 assert.throws(()=>configuredSource({...prior,attribute:'owned'},prior));
});

test('registered feed permissions also apply to pasted links and saved excerpts, not the whole publishing host',()=>{
 const url='https://news.company.com/story?id=1';
 const sources=withArticleURLs([{id:'feed',type:'rss',url:'https://publisher.com/feed',
  channels:{seo:{enabled:true,canCite:false},smo:{enabled:true,canCite:true}}}], [{sourceId:'feed',url}]);
 const page={id:'p',sourceId:'feed',url:url+'&utm_campaign=test#quote'};
 assert.equal(insightURLAllowed(page.url,sources,'seo',true),false);
 assert.equal(insightURLAllowed(page.url,sources,'smo',true),true);
 assert.equal(insightURLAllowed(page.url,sources,'geo'),false);
 assert.equal(insightURLAllowed('https://news.company.com/story?id=2',sources,'seo',true),true);
 const brief={learningNotes:'原有思路',learningArticles:[page],learnedIds:['p'],sourceReferences:[page]};
 assert.equal(scopedTask({writingBrief:brief},sources).writingBrief.learningNotes,'原有思路');
 sources[0].paused=true;
 assert.equal(seoLearning(brief,sources).learningNotes,'');
 assert.throws(()=>scopedTask({writingBrief:brief},sources),{code:409});
 assert.throws(()=>scopedTask({writingBrief:{evidenceDetails:[{type:'article',url}]}},sources),{code:409});
 assert.equal(insightURLAllowed(page.url,sources,'smo',true),false);
});

test('registered sites enforce permissions for alternative URLs, redirects and excluded paths',async()=>{
 const quote='This article covers the conditions for a transfer.';
 const configuredSources=[{type:'website',url:'https://publisher.com/',excludePaths:'/private',
  channels:{seo:{enabled:true,canCite:false},geo:{enabled:true,canCite:true}}}];
 const check=async(seo,url)=>{
  const calls=[];
  const fetcher=async target=>{
   calls.push(target);
   if(target==='https://external.com/redirect')return new Response(null,{status:302,headers:{location:'https://publisher.com/guide'}});
   return new Response(quote);
  };
  const result=await validatePublicReferences([{id:'doc',usageScope:'writing'}],
   [{url,quote,materialIds:['doc'],authorityReason:'公开原文'}],{allowAlternativePublicSources:true},
   {fetcher,seo,configuredSources});
  return [calls.length,result.evidence.length];
 };
 assert.deepEqual(await check(true,'https://publisher.com/guide'),[0,0]);
 assert.deepEqual(await check(true,'https://external.com/redirect'),[1,0]);
 assert.deepEqual(await check(false,'https://publisher.com/guide'),[1,1]);
 assert.deepEqual(await check(false,'https://publisher.com/private/doc'),[0,0]);
});
