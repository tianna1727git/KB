import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeGuide,guideStorageKey,guideTarget,restoreGuide} from '../lib/studio/inna-guide.mjs';

const nav=['home','files','chunks','calendar','settings'];
const start=name=>changeGuide(restoreGuide(null),name,'start');
const reload=state=>restoreGuide(JSON.stringify(state));

// Present only the controls rendered on this page, as the guide overlay does.
function point(state,view,controls=[],type=''){
  const {active,records}=state;
  return guideTarget(active,records[active]?.step,view,type,[...nav,...controls]);
}

function visit(state,view,target,controls=[target],type=''){
  const tip=point(state,view,controls,type);
  assert.equal(tip?.target,target,state.active+' on '+view);
  assert.ok(tip.text);
  return changeGuide(state,state.active,'visit',tip.step);
}

function finish(state,step){
  const name=state.active;
  const complete=reload(changeGuide(state,name,'finish',step));
  assert.equal(complete.active,'');
  assert.deepEqual(complete.records[name],{step,status:'done'});
  return complete;
}

test('Welcome is contextual; the intro ends only after returning to the workspace',()=>{
  const first=restoreGuide(null);
  assert.equal(point(first,'library'),null);
  assert.equal(point(first,'content',['launch']).target,'launch');
  let state=visit(start('intro'),'content','files',['launch']);
  state=visit(state,'library','chunks');
  state=visit(state,'knowledge','calendar');
  state=visit(state,'calendar','home');
  assert.equal(changeGuide(state,'intro','finish','home'),state);
  state=visit(state,'content','launch');
  assert.equal(point(reload(state),'content',['launch']).step,'intro-done');
  finish(state,'intro-done');
});

test('Knowledge: upload, check extraction evidence, confirm chunks and verify admission',()=>{
  let state=visit(start('knowledge'),'content','files',['launch']);
  state=visit(state,'library','kb-upload',['kb-upload','kb-find']);
  state=visit(state,'library','kb-source');
  state=visit(state,'library','kb-submit');
  state=visit(state,'library','kb-open',['kb-upload','kb-find','kb-open']);
  state=visit(state,'library','kb-organize');
  state=visit(state,'ingestion','kb-run');
  state=visit(state,'ingestion','kb-evidence');
  state=visit(state,'document','kb-review');
  state=visit(state,'document','kb-ready');
  finish(state,'kb-ready');
});

test('Knowledge: after reload, help find the existing file instead of uploading it twice',()=>{
  const state=visit(start('knowledge'),'ingestion','kb-evidence');
  const resumed=reload(state);
  assert.equal(point(resumed,'content',['launch']).target,'files');
  const back=point(resumed,'library',['kb-upload','kb-find']);
  assert.equal(back.target,'kb-find');
  assert.equal(back.step,'');
  const reopened=visit(resumed,'library','kb-organize');
  assert.equal(reopened.records.knowledge.step,'kb-evidence');
});

test('SEO: manual volume import, backtracking to keywords and resuming saved research',()=>{
  let state=visit(start('seo'),'content','launch');
  state=visit(state,'content','seo-type',['launch','seo-type','geo-type']);
  assert.equal(point(state,'content',['launch','busy']),null);
  for(const field of ['seo-campaign','seo-clusters','seo-volume','seo-keywords','seo-intent'])
    state=visit(state,'content',field,['launch',field]);
  const back=visit(state,'content','seo-keywords');
  assert.equal(back.records.seo.step,'seo-intent');
  const paused=reload(changeGuide(back,'seo','pause'));
  assert.equal(paused.active,'');
  assert.equal(point(paused,'content',['launch']),null);
  assert.equal(changeGuide(paused,'seo','visit','seo-plan'),paused);
  state=changeGuide(paused,'seo','resume');
  assert.match(point(state,'content',['launch']).text,/Saved Insights/);
  state=visit(state,'content','seo-sources');
  state=visit(state,'content','seo-plan');
  state=visit(state,'content','seo-schedule');
  state=visit(state,'calendar','seo-brief');
  assert.equal(point(reload(state),'content',['launch']).target,'calendar');
  state=visit(state,'task','article-write',undefined,'SEO');
  state=visit(state,'task','article-review',undefined,'SEO');
  state=visit(state,'task','article-done',undefined,'SEO');
  finish(state,'article-done');
});

test('GEO: inspect answers, plan a series and reach manual review without entering SEO',()=>{
  let state=visit(start('geo'),'content','launch');
  state=visit(state,'content','geo-type',['launch','seo-type','geo-type']);
  for(const field of ['geo-question','geo-results','geo-sources','geo-series','geo-topics'])
    state=visit(state,'content',field,['launch',field]);
  state=visit(state,'content','geo-schedule');
  state=visit(state,'calendar','geo-brief');
  state=visit(state,'task','article-write',undefined,'geo');
  state=visit(state,'task','article-review',undefined,'geo');
  state=visit(state,'task','article-done',undefined,'geo');
  const completed=finish(state,'article-done');
  assert.equal(changeGuide(completed,'geo','start').records.geo.step,'launch');
});

test('Shared article controls cannot complete a guide for a different or unknown task type',()=>{
  for(const [name,other] of [['geo','SEO'],['seo','GEO']]){
    for(const type of [other,'',null,undefined]){
      const tip=guideTarget(name,'article-review','task',type,[...nav,'article-done']);
      assert.ok(!tip?.step);
      assert.notEqual(tip?.target,'article-done');
    }
  }
});

test('Skipping survives refresh; restarting does not clear another guide or another account',()=>{
  let state=visit(start('geo'),'content','geo-results');
  state=changeGuide(state,'geo','pause');
  state=changeGuide(state,'seo','start');
  state=visit(state,'content','seo-keywords');
  state=changeGuide(state,'seo','skip');
  const saved=new Map([[guideStorageKey('team/a'),JSON.stringify(state)]]);
  const second=restoreGuide(saved.get(guideStorageKey('team%2Fa')));
  assert.deepEqual(second.records,{});
  const first=restoreGuide(saved.get(guideStorageKey('team/a')));
  assert.equal(first.active,'');
  assert.equal(first.records.seo.status,'skipped');
  const restarted=changeGuide(first,'seo','start');
  assert.equal(restarted.records.seo.step,'launch');
  assert.equal(restarted.records.geo.step,'geo-results');
  assert.equal(changeGuide(restarted,'geo','visit','geo-topics'),restarted);
});

test('Malformed and obsolete records cannot reactivate stale steps or retain draft data',()=>{
  assert.deepEqual(restoreGuide('{"active":'),restoreGuide(null));
  const restored=reload({active:'seo',records:{
    seo:{step:'removed-step',status:'paused'},
    geo:{step:'geo-topics',status:'paused',prompt:'draft text'},
    intro:{step:'files',status:'old-status'},
    knowledge:{step:'seo-volume',status:'paused'},
    oldGuide:{step:'home',status:'paused'},
  }});
  assert.deepEqual(restored,{active:'',records:{geo:{step:'geo-topics',status:'paused'}}});
});
