import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreQuality,SEO_QUALITY} from '../lib/studio/seo-quality.mjs';
import {canApproveSeo,writerFormat,reviewInstructions} from '../lib/studio/seo-editorial.mjs';
import {draftPatch,reviewInput,reviewPatch} from '../lib/studio/editorial-workflow.mjs';
import {deliverWriting} from '../lib/studio/writer-delivery.mjs';
import {articleMarkdown} from '../lib/studio/article-output.mjs';
import {editorialFixture,qualityFixture} from './editorial-fixture.mjs';

const sentence='先检查统计周期，再比较两组广告点击量。';
const {author,review}=editorialFixture(sentence);
const title='广告点击量如何比较？';
const original={title,markdown:'# '+title+'\n\n## 比较步骤\n\n'+sentence+'[M1]',metaDescription:sentence,
  slug:'compare-ad-clicks',editorial:author,missing:[]};
const t={id:'lesson',title,selectedTitle:{title},keyword:'广告点击量',taskType:'SEO',materials:[{body:sentence,materialRef:'M1'}],
  writingBrief:{section:'官网博客',genre:'操作教程'},faqPolicyVersion:2,evidence:[],revision:2};
const profile={revision:1};
const current={...t,...draftPatch(t,original,{...original,seoTitle:title,draftVersion:2},profile)};
function scored(output,task=current){
  return {...task,...reviewPatch(task,output,profile)};
}

test('thresholds, stable row ids and weights are server owned, not suggested by a reviewer',()=>{
  assert.deepEqual(SEO_QUALITY.map(d=>d.max),[20,20,15,15,10,10,5,5]);
  for(const [total,label] of [[100,'优质样本'],[95,'优质样本'],[94,'可交人工终审'],[90,'可交人工终审'],
    [89,'写作优化'],[85,'写作优化'],[84,'针对性重写'],[75,'针对性重写'],[74,'重新研究与组织'],[0,'重新研究与组织']]){
    const out=review(current);
    const q=out.editorial.quality;
    let deficit=100-total;
    for(const row of q.rows){
      const loss=Math.min(deficit,row.score);
      row.score-=loss;deficit-=loss;
      row.max=1000;
    }
    q.rows.reverse();q.total=100;q.label='通过';
    const record=scored(out),result=record.seoReview.quality;
    assert.equal(result.total,total);
    assert.equal(result.label,label);
    assert.equal(result.rows[0].max,20);
    assert.equal(canApproveSeo(record),total>=90);
    assert.equal(record.seoReview.blocked,total<90);
    assert.equal(result.blockers.length>0,total<90);
  }
});
test('missing, duplicate, foreign, unreasoned or out-of-range assessments cannot pass as complete',()=>{
  for(const change of [
    rows=>rows.pop(), rows=>rows.push({...rows[7]}),rows=>rows[0].id=rows[1].id,rows=>rows[0].id='unknown',
    rows=>rows[0].reason=' ',rows=>rows[6].score=6,rows=>rows[7].score=-1,rows=>rows[1].score='17',
    rows=>rows[7].score=4.9, rows=>rows[0]=null
  ]){
    const out=review(current);
    change(out.editorial.quality.rows);
    const task=scored(out);
    assert.equal(task.seoReview.quality.total,null);
    assert.equal(task.seoReview.blocked,true);
    assert.equal(canApproveSeo(task),false);
  }
  const good=scored(review(current));
  assert.equal(canApproveSeo(good),true);
  good.seoReview.quality.rows[0].score=0;
  assert.equal(canApproveSeo(good),false);
  delete good.seoReview.quality;
  assert.equal(canApproveSeo(good),false);
  assert.equal(scoreQuality({rows:qualityFixture().rows.slice(1)}).total,null);
});
test('hard blockers override even 100 points; edits require fresh review',()=>{
  for(const change of [r=>r.factsVerified=false,r=>r.specialReview=true,r=>r.genrePassed=false,
    r=>r.promises[0].status='部分兑现',r=>r.dimensions[3].status='需修订']){
    const out=review(current);
    change(out.editorial);
    const record=scored(out);
    assert.equal(record.seoReview.quality.total,100);
    assert.ok(record.seoReview.quality.blockers.length);
    assert.equal(canApproveSeo(record),false);
  }
  const revision=scored(review(current));
  revision.draftVersion++;
  assert.equal(canApproveSeo(revision),false);
});

test('writer corrects before review; review sees the deliverables but no writer ratings, fixes or prior scores',async()=>{
  const bad={...original,metaDescription:'',editorial:{...author,selfCheck:{rows:[]}}};
  const revised=structuredClone(original);
  revised.editorial.selfCheck.rows[4]={id:'page',status:'已修正',action:'内部记录：补写页面摘要'};
  let calls=0;
  const {draft,output}=await deliverWriting(t,bad,[],async ({draft,fixes})=>{
    calls++;
    assert.equal(draft,bad);
    assert.ok(fixes.some(f=>f.includes('摘要')));
    return revised;
  });
  assert.equal(calls,1);
  const task={...t,...draftPatch(t,output,{...draft,draftVersion:2},profile),seoReview:{quality:{total:93}}};
  assert.equal(task.metaDescription,sentence);
  assert.equal(task.editorial.selfCheck.corrected,true);
  assert.equal(task.editorial.selfCheck.rows.length,8);
  assert.doesNotMatch(articleMarkdown(task),/内部记录|自检|修改意见/);
  const input=reviewInput(task);
  assert.deepEqual(input.authorPromises,[{id:'P1',promise:author.promises[0].promise}]);
  assert.doesNotMatch(JSON.stringify(input),/内部记录|selfCheck|"total":93/);
  assert.equal(input.markdown,draft.markdown);
  for(const {name} of SEO_QUALITY){
    assert.ok(writerFormat().includes(name));
    assert.ok(reviewInstructions().includes(name));
  }
});

test('no second call for optional FAQ, missing links, low density or GEO; invalid repair never replaces usable text',async()=>{
  const never=()=>assert.fail('unexpected repair');
  const normal=await deliverWriting(t,original,[],never);
  assert.deepEqual(normal.draft.missing,[]);
  assert.equal(normal.draft.markdown,original.markdown);
  const geo=await deliverWriting({...t,taskType:'GEO',faqPolicyVersion:undefined},original,[],never);
  assert.equal(geo.draft.markdown,original.markdown);
  let calls=0;
  const fallback=await deliverWriting(t,{...original,metaDescription:''},[],async()=>{
    calls++;return {...original,markdown:'虚构出处[S99]'};
  });
  assert.equal(calls,1);
  assert.equal(fallback.draft.markdown,original.markdown);
  assert.match(fallback.draft.missing[0],/自动修正未通过/);
  const unsafe=await deliverWriting(t,{...original,metaDescription:''},[],async()=>{
    return {...original,markdown:original.markdown+'\n\n服务费为2%。'};
  });
  assert.equal(unsafe.draft.markdown,original.markdown);
  assert.match(unsafe.detail,/已保留初稿/);
});
