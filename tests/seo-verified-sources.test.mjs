import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePublicEvidence,validatePublicReferences} from '../lib/studio/public-evidence.mjs';

const text='仅限已完成验证的账户查看订单明细，退款记录以订单页为准。';
const url='https://docs.example.com/orders';
const source={id:'official',title:'订单明细',body:text,referenceURL:url,usageScope:'reference',canCite:true};
const writing={id:'internal',title:'内部文件名',body:text,usageScope:'writing'};
const policy={allowAlternativePublicSources:true};
const env={AI_URL:'https://model.test',AI_MODEL:'fixture'};
const suggestion={referenceId:source.id,url,quote:text,materialIds:[writing.id],authorityReason:'官方文档明确了所需验证条件'};
const model=references=>Response.json({choices:[{message:{content:JSON.stringify({references})}}]});
const page=body=>new Response('<title>公开说明</title><article>'+body+'</article>',{headers:{'content-type':'text/html'}});

test('SEO skips broken model rows independently, without relaxing the manual handoff validator',async t=>{
 const broken={...suggestion,materialIds:['missing']};
 const calls=[];
 t.mock.method(globalThis,'fetch',async address=>{
  calls.push(address);
  return address===env.AI_URL?model([broken,null,{...suggestion,quote:'不存在的内容'},suggestion]):page(text);
 });
 const result=await resolvePublicEvidence([writing],[source],policy,env);
 assert.deepEqual(result.evidence.map(s=>[s.ref,s.body,s.id]),[['S1',text,source.id]]);
 assert.deepEqual(result.mappings.map(m=>m.materialId),[writing.id]);
 assert.deepEqual(calls,[env.AI_URL,url]);
 assert.equal(result.diagnostics,undefined);
 await assert.rejects(validatePublicReferences([writing],[broken],policy,{seo:true}),/不存在的写作素材/);
});

test('SEO keeps a directly verified source even if the model or a different public site fails',async t=>{
 const down={...source,id:'down',referenceURL:url+'-down'};
 t.mock.method(globalThis,'fetch',async address=>address===url?page(text):new Response(null,{status:503}));
 const result=await resolvePublicEvidence([writing,down,source],[source,down],policy,env);
 assert.deepEqual(result.evidence.map(s=>s.id),[source.id]);
 assert.deepEqual(result.unreferenced.map(s=>s.id),[writing.id,down.id]);
 assert.equal(result.diagnostics,undefined);
});

test('ambiguous associations and repeated material IDs do not invalidate an independent source',async t=>{
 const duplicated={...source,id:'duplicate',referenceURL:url+'-duplicate'};
 const calls=[];
 t.mock.method(globalThis,'fetch',async address=>{calls.push(address);return page(text);});
 const result=await resolvePublicEvidence([duplicated,duplicated,source],[source,duplicated],policy,env);
 assert.deepEqual(result.evidence.map(e=>e.id),[source.id]);
 assert.deepEqual(calls,[url]);
});

test('long SEO sources use a live-verified complete passage, never a clipped prefix or a stitched quote',async t=>{
 const other='平台后台还提供近一段时间的报表，便于下载和复核。';
 const body=['页面导览及操作说明。'.repeat(950),'**'+text+'**',other].join('\n\n');
 const long={...source,body};
 let chosen=text;
 const calls=[];
 t.mock.method(globalThis,'fetch',async address=>{
  calls.push(address);
  if(address===env.AI_URL)return model([{...suggestion,quote:chosen,materialIds:[source.id]}]);
  return page(text+'<p>页面中间还有其他内容。</p>'+other);
 });
 const run=()=>resolvePublicEvidence([long],[long],policy,env);
 const result=await run();
 assert.deepEqual(result.evidence.map(e=>e.body),[text]);
 assert.deepEqual(calls,[env.AI_URL,url]);
 for(const quote of [text.slice(4),text.slice(0,-4),text+'\n\n'+other]){
  chosen=quote;
  const rejected=await run();
  assert.equal(rejected.evidence.length,0);
  assert.ok(rejected.diagnostics.note);
 }
});

test('the SEO matcher cannot discard neighboring restrictions or promote a learning-only URL via redirects',async t=>{
 const restricted={...source,body:'适用范围仅限已通过审核的账户。\n\n'+text};
 const seen=[];
 t.mock.method(globalThis,'fetch',async address=>{
  seen.push(address);
  if(address===env.AI_URL)return model([suggestion]);
  return new Response(null,{status:302,headers:{location:'https://learn.example.com/only'}});
 });
 const missing=await resolvePublicEvidence([writing],[restricted],policy,env);
 assert.equal(missing.evidence.length,0);
 assert.match(missing.diagnostics.note,/未找到/);
 assert.deepEqual(seen,[env.AI_URL]);
 const sites=[{id:'learn',type:'website',url:'https://learn.example.com/',channels:{seo:{enabled:true,canCite:false}}}];
 const failed=await resolvePublicEvidence([source],[source],policy,env,undefined,sites);
 assert.equal(failed.evidence.length,0);
 assert.match(failed.diagnostics.note,/无法读取/);
 assert.deepEqual(seen,[env.AI_URL,url]);
});

test('diagnostics distinguish permissions, matching and verification without disclosing materials; GEO keeps its response',async t=>{
 const learned={...source,usageScope:'writing',canCite:false};
 const unmatched={...source,title:'habitat',body:'Deep ocean temperature observations.'};
 const calls=[];
 t.mock.method(globalThis,'fetch',async address=>{calls.push(address);return page('无对应原文');});
 const run=catalog=>resolvePublicEvidence([writing],catalog,policy,env);
 const denied=await run([learned]),missing=await run([unmatched]);
 const mismatch=await resolvePublicEvidence([source],[source],policy,env);
 const geo=await resolvePublicEvidence([writing],[learned],policy,env,{channel:'geo'});
 assert.match(denied.diagnostics.note,/引用权限/);
 assert.match(missing.diagnostics.note,/未找到/);
 assert.match(mismatch.diagnostics.note,/不一致/);
 assert.equal(geo.diagnostics,undefined);
 for(const result of [denied,missing,mismatch]){
  assert.equal(result.evidence.length,0);
  assert.doesNotMatch(result.diagnostics.note,/内部文件名|订单明细|example\.com/);
 }
 assert.deepEqual(calls,[url]);
});
