import test from 'node:test';
import assert from 'node:assert/strict';
import {propose,planError,combine} from '../lib/studio/content-plan.ts';

test('shared topics count once; related questions stay separate',()=>{
  const report={keywordClusters:[
    {coreKeyword:'采购',topicIndices:[0,1]},
    {coreKeyword:'付款',topicIndices:[2]}
  ],topics:[{title:'采购流程'},{title:'采购常见问题'},{title:'采购流程？'}]};
  const plan=propose(report,'1688',[0,1]);
  assert.equal(plan.items.length,2);
  assert.deepEqual(plan.items[0].groups,[0,1]);
  assert.equal(plan.items[0].keywords,'采购、付款');
  assert.equal(plan.items[1].kind,'常见问题');
  assert.equal(planError(plan,2),'');
  plan.items[1].title='采购流程';
  assert.match(planError(plan,2),/重复/);
  plan.items=[combine(plan.items)];
  assert.equal(planError(plan,2),'');
  assert.ok(planError(plan,1));
  plan.items[0].included=false;
  assert.ok(planError(plan,2));
});

test('older research with no groups keeps a usable seed',()=>{
  const plan=propose({},'1688跨境',[-1]);
  assert.equal(plan.items[0].title,'1688跨境');
  assert.equal(planError(plan,0),'');
  assert.ok(planError({...plan,current:'missing'},0));
});
