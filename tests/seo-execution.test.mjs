import test from 'node:test';
import assert from 'node:assert/strict';
import {executionPlan,briefInstructions} from '../lib/studio/seo-execution.mjs';
import {withHistory} from '../lib/studio/seo-measures.mjs';

test('brief uses the article term and only includes known destinations available at generation time',()=>{
 const main='https://www.payoneer.cn/blogs/fees/',product='https://www.payoneer.cn/product/commercial-card/';
 const work={mode:'优化',url:main,article:{id:'a',keywords:'订阅支付、跨境支付',strategy:{links:[
   {url:main},{url:product},{url:'https://www.payoneer.cn/blogs/missing/'},{url:'https://other.example/'},
   {url:'',targetId:'b',anchor:'订阅账单'}
 ]}}};
 const next={mode:'新增',article:{id:'b'}};
 const board={keyword:'AI 平台',report:{},items:[work,next]};
 const inventory={pages:[{url:main,excerpt:'原文摘要'}],products:[{priority:0,url:product}]};
 const before=executionPlan(board,work,inventory);
 assert.equal(before.coreKeyword,'订阅支付');
 assert.equal(before.original.excerpt,'原文摘要');
 assert.deepEqual(before.links.map(l=>l.url),[product]);
 assert.ok(before.pending.some(l=>l.anchor==='订阅账单'));
 assert.match(briefInstructions(before),/保留原 URL/);
 next.published='2026-12-01';
 next.live='https://www.payoneer.cn/blogs/bills/';
 const after=executionPlan(board,work,inventory);
 assert.deepEqual(after.links.map(l=>l.url),[product,next.live]);
 assert.match(briefInstructions({...after,mode:'新增'}),/新稿/);
});

test('ranking history follows Shanghai days, preserving the last success after a failed retry',()=>{
 const sample=(queriedAt,state='ranked')=>({keyword:'随心付',queriedAt,state});
 const previous=[sample('2026-12-01T15:59:58Z'),sample('2026-12-01T16:00:00Z')];
 const latest=sample('2026-12-02T04:00:00Z');
 assert.deepEqual(withHistory(previous,[latest]),[latest,previous[0]]);
 const failed=sample('2026-12-02T05:00:00Z','failed');
 assert.deepEqual(withHistory(previous,[latest,failed]),[failed,latest,previous[0]]);
});
