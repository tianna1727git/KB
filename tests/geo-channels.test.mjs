import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleChannels,safeAnalysis,safeFanout,safeGeoBoard} from '../lib/studio/geo-channels.mjs';
import {selectFanout} from '../lib/studio/geo-fanout.mjs';

const brand={sites:['https://www.payoneer.cn/']};
const competitor='www.worldfirst.com.cn',media='weekly.caixin.com';
const body=domain=>({url:'https://'+domain+'/article',mode:'原文节选',text:'公开正文'});
const channels=[competitor,media,'unknown.com'].map(channel=>({channel,reason:'推荐去万里汇投稿。'}));

test('only read articles on identified media qualify, regardless of the title, claimed host or redirects',()=>{
 const samples=[body(competitor),body('www.lianlianglobal.com'),body('other-provider.com'),
  {...body('www.payoneer.cn'),domain:media},body('weekly.caixin.com.fake.org'),
  {...body('www.36kr.com'),resolvedURL:body(competitor).url},
  {...body(competitor),resolvedURL:body('36kr.com').url},
  {...body('amz123.com'),source:'PDF 正文'},body(media),body(media)];
 assert.deepEqual(eligibleChannels(samples),['官网',media]);
 const a=safeAnalysis({samples,channels,learning:'按问题拆解。建议向竞品官网投稿。'},brand);
 assert.equal(a.samples[0].learningOnly,true);
 assert.equal(a.samples[3].learningOnly,false);
 assert.deepEqual(a.channels.map(c=>c.channel),['官网',media]);
 assert.equal(a.learning,'按问题拆解。');
 assert.doesNotMatch(JSON.stringify(a.channels),/万里汇/);
 assert.deepEqual(safeAnalysis(a,brand),a);
});

test('title-only legacy history cannot infer body structure or suggest a media channel',()=>{
 const samples=[{url:body(competitor).url,mode:'仅标题'},{url:body(media).url,mode:'仅摘要',snippet:'摘要'}];
 const analysis=safeAnalysis({samples,channels,learning:'详细说明了监管条款。'},brand);
 assert.deepEqual(analysis.channels.map(c=>c.channel),['官网']);
 assert.doesNotMatch(analysis.learning,/监管条款/);
 assert.match(analysis.learning,/暂未读到引用正文/);
 const topic={id:'Q1',channel:competitor,reason:'建议向万里汇投稿',action:'单独成稿',title:'材料如何准备？',question:'需要哪些材料？'};
 const plan=safeFanout({channels:[competitor],items:[topic],edits:[topic]},analysis);
 assert.deepEqual(plan.channels,['官网']);
 assert.equal(plan.items[0].channel,'官网');
 assert.equal(plan.edits[0].channel,'官网');
 assert.doesNotMatch(plan.items[0].reason,/万里汇/);
 assert.throws(()=>selectFanout(plan,[topic]),/可用的渠道/);
});

test('legacy drafts cannot send an unapproved channel to a new Brief; published history stays intact',()=>{
 const article={geo:{channel:competitor,reason:'向万里汇投稿'}};
 const board={taskType:'GEO',report:{geo:{channels},learningArticles:[]},items:[{article},{article,published:'2026-12-25'}]};
 const result=safeGeoBoard(board);
 assert.equal(result.items[0].article.geo.channel,'官网');
 assert.equal(result.items[1].article.geo.channel,competitor);
 assert.equal(board.items[0].article.geo.channel,competitor);
 assert.ok(!result.report.geo.channels.some(c=>c.channel===competitor));
 assert.equal(safeGeoBoard({taskType:'SEO',items:board.items}).items,board.items);
});
