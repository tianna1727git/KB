import test from 'node:test';
import assert from 'node:assert/strict';
import {coverage,related,editorial,sourcing} from '../lib/studio/sourcing-editorial.mjs';
import {match} from '../lib/studio/seo-board.ts';
import {propose} from '../lib/studio/content-plan.ts';

test('only 1688 research sees the six published decisions',()=>{
 assert.equal(new Set(coverage.map(x=>x.url)).size,6);
 assert.equal(editorial('１６８８跨境').published.length,6);
 assert.equal(editorial('跨境收款').published,undefined);
 assert.equal(sourcing('116880'),false);
 assert.equal(related('怎么买货','亚马逊现金流').length,0);
});
test('surface comparable pages without treating unrelated questions as exact matches',()=>{
 const page=coverage.find(p=>p.name==='备货周转');
 const a={title:'旺季备货如何安排资金周转',keywords:'1688跨境'};
 const rows=match(a,[{url:page.url.slice(0,-1),title:'已有文章',excerpt:''}]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].title,'已有文章');
 assert.match(rows[0].reason,/备货周转/);
 assert.equal(match({title:'1688部分退款如何逐笔对账',keywords:'1688退款'},[]).length,0);
});
test('preserve supported topics when there are no provider clusters',()=>{
 const report={topics:[{title:'1688采购对账',readerProblem:'如何核对订单？',newContentNeeded:'补充核对表'}]};
 const plan=propose(report,'1688',[-1]);
 assert.equal(plan.items.length,1);
 assert.match(plan.items[0].reason,/补充核对表/);
});