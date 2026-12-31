import {qualityFixture} from './editorial-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEditorial, normalizeSeoReview, canApproveSeo} from '../lib/studio/seo-editorial.mjs';

const title='怎样区分广告点击与展示？';
const location='假设一条广告展示三次、点击一次，展示次数和点击次数分别是三和一。';
const claim={promise:'举例区分点击和展示',location,status:'已兑现',evidence:'推演：按假设分别统计展示和点击。'};
const author={genre:'概念解释',promises:[claim]};
function evaluate(writingBrief) {
  const task={id:'lesson',draftVersion:1,writingBrief,title,markdown:'# '+title+'\n\n'+location};
  task.editorial=normalizeEditorial({editorial:author},task);
  const result=normalizeSeoReview({summary:'示例能区分两类指标。',issues:[],missing:[],editorial:{
    draftVersion:1,genre:'概念解释',genrePassed:true,genreReview:'按示例复核得三次展示和一次点击。',
    factsVerified:true,specialReview:false,quality:qualityFixture(),rechecks:[],
    promises:[{...claim,id:'P1',reason:'正文分别列明两项计数。'}],
    dimensions:['专业性','深度','可读性','合规性'].map(name=>({name,status:'符合',reason:'示例注明假设，两个指标分别解释。'}))
  }},task);
  return {...task,seoReview:result.editorial,seoMissing:result.missing,issues:result.issues};
}

test('agreement between writer and checker cannot override the confirmed genre',()=>{
  const record=evaluate({genre:'概念解释'});
  assert.equal(canApproveSeo(record),true);
  const changed={genre:'操作教程'};
  assert.equal(canApproveSeo({...record,writingBrief:changed}),false);
  const conflict=evaluate(changed);
  assert.equal(conflict.seoReview.blocked,true);
  assert.ok(conflict.seoMissing.some(issue=>issue.includes(changed.genre)));
});

test('an educational article needs no payment fields; genre hints and legacy labels stay advisory',()=>{
  for (const brief of [undefined,{genre:'学院旧栏目'},{editorialTask:{suggestedGenre:'操作教程'}}]) {
    assert.equal(canApproveSeo(evaluate(brief)),true);
  }
});
