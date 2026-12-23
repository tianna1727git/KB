import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSeeds,recommend,collectSeeds,balanced} from '../lib/studio/campaign.mjs';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';

test('Campaign preserves distinct business angles and does not invent traffic',()=>{
 const rows=recommend({topic:'1688跨境直采',brand:defaults,index:brandIndex(defaults,[],[]),titles:[],ideas:[],
  history:[{demand:{keywords:[{keyword:'汇兑损失',metrics:{longkeyword:{pcSearchVolume:0}}}]}}]});
 const fx=rows.find(r=>r.word==='汇兑损失');
 assert.equal(fx.product,'优汇解决方案');
 assert.equal(fx.pc,0);
 assert.equal(fx.mobile,null);
 assert.ok(rows.some(r=>r.word==='离岸人民币'));
 assert.equal(validateSeeds(['ＣＮＨ','cnh']),null);
 assert.equal(validateSeeds(Array(7).fill('a').map((s,i)=>s+i)),null);
});
test('partial failure retains shared terms, both origins and distinct metrics',async()=>{
 const d=await collectSeeds(['付款','汇兑','失败'],async seed=>{
  if(seed==='失败')throw Error();
  const source=seed==='付款'?'longkeyword':'baidutrafficwords';
  return {keywords:[{keyword:seed==='付款'?'CNH':'ＣＮＨ',sources:[source],metrics:{[source]:{pcSearchVolume:10}}}]};
 });
 assert.equal(d.keywords.length,1);
 assert.deepEqual(d.keywords[0].seeds,['付款','汇兑']);
 assert.equal(d.keywords[0].sources.length,2);
 assert.equal(d.coverage[2].partial,true);
 assert.equal(d.state,'available');
});
test('large first seed does not crowd out a smaller seed in model evidence',()=>{
 const rows=Array.from({length:60},(_,i)=>({seeds:[i===59?'B':'A']}));
 assert.equal(balanced(rows,['A','B'])[1],rows[59]);
});
