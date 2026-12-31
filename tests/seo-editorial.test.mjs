import {qualityFixture} from './editorial-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEO_RUBRICS, SEO_EDITORIAL_VERSION, SEO_PROMISE_STATES, writerFormat,
  reviewInstructions, reviewContext, normalizeEditorial, normalizeSeoReview, canApproveSeo
} from '../lib/studio/seo-editorial.mjs';

const title='海外客户付款后如何核对到账差额？';
const original='假设发票合计1500美元，实际到账1480美元，差额为20美元。';
const anchor='先核对付款分配明细，再查扣款记录，不要据此直接认定是手续费。';
const task={
  id:'invoice',draftVersion:1,title,seoTitle:title,selectedTitle:{title},
  markdown:'# '+title+'\n\n## 复算差额\n'+original+'\n\n## 排查顺序\n'+anchor+'[S1]',
  evidence:[{ref:'S1',body:anchor,referenceURL:'https://docs.example.com/fees',usageScope:'reference',canCite:true}]
};
const author={genre:'成本测算',promises:[
  {promise:'给出可复算的例子',location:original,evidence:'推演：1500−1480＝20',status:'已兑现'},
  {promise:'给出差额排查路径',location:anchor,evidence:'[S1]扣款记录核对顺序',status:'已兑现'}
]};
task.editorial=normalizeEditorial({editorial:author},task);
const sampleIssue={severity:'medium',quote:'',location:'标题承诺：真实案例；正文案例段缺失',
  reason:'欠缺经授权的客户记录',suggestion:'补充授权案例，或改题为假设演算。',owner:'策划',recheck:'核实证据授权与标题范围'};

function feedback() {
  return {
    summary:'完成复算，核对步骤可操作。',missing:[],issues:[],
    editorial:{
      draftVersion:1,genre:'成本测算',genrePassed:true,genreReview:'复算1500−1480＝20，未将差额归因于手续费。',
      factsVerified:true,specialReview:false,quality:qualityFixture(),
      dimensions:['专业性','深度','可读性','合规性'].map(name=>({name,status:'符合',reason:'已核实假设、算例和操作边界。'})),
      promises:task.editorial.promises.map(p=>({...p,reason:'核对原文与算例。'})),rechecks:[]
    }
  };
}

function evaluate(output,t=task) {
  const r=normalizeSeoReview(output,t);
  const record={...t,seoReview:r.editorial,seoMissing:r.missing,issues:r.issues};
  assert.equal(canApproveSeo(record),!r.editorial.blocked,'审核与人工确认入口必须一致');
  return {...r,record};
}

test('both prompts share the same eight genres; general use does not inject brand standards',()=>{
  assert.equal(new Set(SEO_RUBRICS.map(r=>r.genre)).size,8);
  for (const format of [writerFormat,reviewInstructions]) {
    const generic=format(),brand=format({payo:true});
    assert.ok(generic.includes(SEO_EDITORIAL_VERSION));
    for (const {genre,general,brand:extra} of SEO_RUBRICS) {
      assert.ok(generic.includes(genre+'：'+general));
      assert.ok(brand.includes(extra) && !generic.includes(extra));
    }
    for (const state of SEO_PROMISE_STATES) assert.ok(brand.includes(state));
  }
});

test('reviewer receives obligations without scores and can disagree with the writer on the very same row',()=>{
  const ctx=reviewContext(task);
  assert.ok(ctx.authorPromises.every(p=>!('status' in p)));
  const out=feedback();
  out.editorial.promises[1].status='部分兑现';
  out.editorial.promises.reverse();
  const {editorial}=evaluate(out);
  assert.equal(editorial.decision,'退回修订');
  assert.equal(editorial.promises[1].status,'部分兑现');
  assert.equal(editorial.promises[1].authorStatus,'已兑现');
});

test('only P2 suggestions allow a verified, current version to enter human review',()=>{
  const out=feedback();
  out.issues=[{...sampleIssue,severity:'low',owner:'写作',quote:anchor,location:'排查顺序',reason:'句子可更短。'}];
  const r=evaluate(out);
  assert.equal(r.editorial.decision,'可交人工终审');
  for (const change of [{draftVersion:2},{title:'标题已修改'},{id:'another'},{markdown:'已删除核算段落'},
    {evidence:[]},{issues:[sampleIssue]},{seoMissing:['需补证']},{seoReview:null}]) {
    assert.equal(canApproveSeo({...r.record,...change}),false);
  }
});

test('quote-free omissions remain actionable, and special review takes priority over evidence and edits',()=>{
  const out=feedback();
  const omission={id:'',promise:'真实案例',status:'缺失',reason:sampleIssue.reason,location:'预期案例段',evidence:''};
  out.editorial.promises.push(omission);
  out.issues=[sampleIssue];
  let r=evaluate(out);
  assert.equal(r.editorial.decision,'待补证或改题');
  assert.equal(r.editorial.promises[2].supplemented,true);
  assert.equal(r.editorial.promises[2].authorStatus,'');
  assert.equal(r.issues[0].quote,'');
  assert.equal(r.issues[0].location,sampleIssue.location);
  out.issues.push({...sampleIssue,severity:'high',owner:'法务',reason:'客户授权尚未确认。'});
  r=evaluate(out);
  assert.equal(r.editorial.decision,'待专项审核');
  assert.equal(r.issues[0].severity,'high');
  assert.equal(r.issues.length,2);
});

test('unavailable evidence stays unverified rather than becoming a fifth rating or a fabricated failure',()=>{
  const out=feedback();
  out.editorial.promises[1].status='证据不适用';
  let r=evaluate(out);
  assert.equal(r.editorial.promises[1].status,'证据不适用');
  assert.equal(r.editorial.decision,'待补证或改题');
  out.editorial.promises[1].evidence='[S9]不可访问';
  r=evaluate(out);
  assert.equal(r.editorial.promises[1].status,'');
  assert.ok(r.missing.some(item=>item.includes('排查路径')));
});

test('malformed findings, hidden omissions, forged citations and unverified flags never fail open',()=>{
  for (const mutate of [
    o=>delete o.summary, o=>delete o.issues, o=>delete o.missing, o=>delete o.editorial,
    o=>o.editorial.promises.pop(),o=>o.editorial.promises.push(o.editorial.promises[0]),
    o=>o.editorial.promises[0].promise='换个任务',o=>o.editorial.promises[0].location=title,
    o=>o.editorial.promises[1].evidence='[S1]与[M17]',o=>o.editorial.promises[0].evidence='',
    o=>o.editorial.promises[1].reason='',o=>o.editorial.dimensions.pop(),
    o=>o.editorial.dimensions[1].status='待核实',o=>o.editorial.factsVerified='true',
    o=>delete o.editorial.specialReview,o=>o.editorial.genre='软件评测',o=>o.editorial.genrePassed=false,
    o=>o.editorial.draftVersion=0,o=>o.issues=[null],o=>o.issues=[{...sampleIssue,severity:'low',quote:'不存在的原句'}],
    o=>o.issues=[{...sampleIssue,severity:'low',location:''}]
  ]) {
    const out=feedback();
    mutate(out);
    assert.equal(evaluate(out).editorial.blocked,true,String(mutate));
  }
  assert.equal(evaluate(null).editorial.blocked,true);
  assert.equal(evaluate(feedback(),{...task,selectedTitle:{title:'原先确认的另一项任务'}}).editorial.blocked,true);
});

test('a legacy draft needs an independently reconstructed checklist, not a fictional writer score',()=>{
  const t={...task,editorial:undefined,draftVersion:undefined};
  assert.equal(canApproveSeo(t),false);
  assert.equal(reviewContext(t).draftVersion,0);
  const out=feedback();
  out.editorial.draftVersion=0;
  out.editorial.promises.forEach(p=>p.id='');
  const r=evaluate(out,t);
  assert.equal(r.editorial.blocked,false);
  assert.ok(r.editorial.promises.every(p=>p.supplemented && p.authorStatus===''));
});

test('revision must explicitly address prior P0/P1 and writing gaps with current text',()=>{
  const t={...task,draftVersion:2,previousSeoIssues:[{...sampleIssue,severity:'high',owner:'写作'}],missing:['请复算差额']};
  const ctx=reviewContext(t);
  assert.deepEqual(ctx.previousSeoIssues.map(i=>i.id),['R1','R2']);
  const out=feedback();
  out.editorial.draftVersion=2;
  const blocked=evaluate(out,t);
  assert.equal(blocked.editorial.blocked,true);
  assert.equal(blocked.issues[0].severity,'high');
  out.editorial.rechecks=ctx.previousSeoIssues.map(i=>({id:i.id,resolved:true,reason:'已核对算式和假设标识。',location:original}));
  const passed=evaluate(out,t);
  assert.equal(passed.editorial.blocked,false);
  assert.equal(passed.editorial.promises[0].authorStatus,'');
  out.editorial.rechecks[0].location='不存在的修订';
  assert.equal(evaluate(out,t).editorial.blocked,true);
});

test('non-financial training material can support a genuinely unrelated task without injecting payment constraints',()=>{
  const t={id:'learn',title:'如何提交培训作业？',markdown:'# 如何提交培训作业？\n在学习页提交后，核对已提交标记。',
    materials:[{materialRef:'M1',body:'在学习页提交后，核对已提交标记。'}],draftVersion:1};
  const out=feedback();
  out.editorial.genre='操作教程';
  out.editorial.promises=[{promise:'核对完成状态',location:'核对已提交标记',evidence:'[M1]培训步骤',status:'已兑现',reason:'读者可以核对完成状态。'}];
  out.editorial.genreReview='从学习页提交，核对完成标记。';
  assert.equal(evaluate(out,t).editorial.blocked,false);
});
