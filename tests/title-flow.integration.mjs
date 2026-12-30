import {Miniflare,createFetchMock} from 'miniflare';import {build} from 'esbuild';import {mkdirSync,readdirSync,readFileSync} from 'node:fs';import assert from 'node:assert/strict';
mkdirSync('.sites-runtime/tests',{recursive:true});await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'.sites-runtime/tests/title-flow.mjs'});const mock=createFetchMock();mock.disableNetConnect();const mf=new Miniflare({modules:true,scriptPath:'.sites-runtime/tests/title-flow.mjs',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{AI_URL:'https://model.test/v1/chat/completions',AI_MODEL:'fixture'},d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock});
async function req(action,body,owner='owner'){const r=await mf.dispatchFetch('https://studio.test/api/studio/'+action,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':owner,'oai-authenticated-user-email':'owner@example.com',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
const quote='亚马逊收款应先核对账户主体、收款地区和平台的适用条件，再按照账户页面操作。',markdown='# 亚马逊收款指南\n\n## 操作条件\n\n'+quote+'[M1]';
import {editorialFixture} from './editorial-fixture.mjs';
const {author,review}=editorialFixture(quote);
const modelReply=data=>mock.get('https://model.test').intercept({path:'/v1/chat/completions',method:'POST'}).reply(200,{choices:[{message:{content:JSON.stringify(data)}}]});
try{const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))await db.exec(readFileSync('drizzle/'+f,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));async function insert(id,kind,payload,state='ready'){await db.prepare('INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,?,?,?,1,?,?,?)').bind(id,kind,'owner',state,JSON.stringify(payload),new Date().toISOString(),new Date().toISOString()).run();}
await insert('internal-library','library',{name:'内部培训文件.md',sha256:'internal-hash',fileKey:'internal.md',libraryCategory:'Product Guide'},'stored');await insert('internal-doc','document',{name:'内部培训文件.md',libraryId:'internal-library',hash:'internal-hash',fileKey:'internal.md'});await insert('internal-chunk','chunk',{title:'亚马逊收款条件',body:quote,docId:'internal-doc',docRevision:1,purpose:'fact',risks:[],order:0},'approved');await (await mf.getR2Bucket('BUCKET')).put('internal.md',quote);
// An old saved delete policy cannot restore the superseded rule.
await insert('reference-settings:owner','referenceSettings',{allowAlternativePublicSources:false,unverifiedContent:'delete'},'saved');let policy=(await req('referenceSettings')).data;assert.equal(policy.unverifiedContent,'retain_as_writing');assert.equal(policy.allowAlternativePublicSources,false);
// Verify the same per-owner profile contract used by Settings, the model and manual handoffs.
const getProfile=async (channel,role,user='owner')=>{
 const reply=await req('editorialProfile?channel='+channel+'&role='+role,undefined,user);
 assert.equal(reply.status,200,JSON.stringify(reply));
 return reply.data;
};
const change=(profile,value)=>({...profile,general:[value,...profile.general.slice(1)]});
for(const channel of ['seo','geo'])for(const role of ['research','writer','checker']){
 const profile=await getProfile(channel,role);
 assert.equal(profile.dimensions.length,8);
 assert.equal(profile.general.length,8);
 assert.equal(profile.brand.length,8);
 assert.equal(profile.revision,0);
}
const writer=await getProfile('seo','writer');
assert.deepEqual(writer.rubrics,(await getProfile('seo','checker')).rubrics);
assert.equal((await req('editorialProfile',{...writer,brand:['不完整']})).status,400);
const edited=change(writer,'以运营负责人的问题组织步骤');
assert.equal((await req('editorialProfile',edited)).status,200);
assert.equal((await req('editorialProfile',edited)).status,409);
assert.equal((await getProfile('seo','writer','other')).revision,0);
assert.equal((await getProfile('geo','writer')).revision,0);
assert.equal((await getProfile('seo','research')).revision,0);
let t=(await req('createTask',{keyword:'亚马逊收款',platform:'官网',autoProduce:true,titleSelection:true})).data;t=(await req('prepareSources',{id:t.id,revision:t.revision})).data;assert.equal(t.sourceCandidates.length,1);t=(await req('confirmSources',{id:t.id,revision:t.revision,ids:t.sourceCandidates.map(s=>s.id),snapshots:t.sourceCandidates})).data;
const titles=(suffix='')=>({titles:[1,2,3].map(i=>({title:'亚马逊收款指南'+suffix+i,angle:'核对适用条件',materialRefs:['M1']}))});
modelReply({intent:'核对收款条件',queries:['亚马逊收款']});modelReply(titles());t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'titles',JSON.stringify(t));assert.equal(t.outline,'');assert.equal(t.titleOptions.length,3);assert.equal(t.evidence.length,0);assert.equal(t.materials[0].materialRef,'M1');
assert.equal((await req('selectTitles',{id:t.id,revision:t.revision,ids:['forged']})).status,400);
assert.equal((await req('selectTitles',{id:t.id,revision:t.revision,ids:[t.titleOptions[0].id]},'other')).status,404);
const kept=t.titleOptions[0];modelReply(titles('新'));t=(await req('run',{id:t.id,revision:t.revision,keepIds:[kept.id]})).data;assert.equal(t.titleOptions.length,4);assert.equal(t.titleOptions[0].id,kept.id);
const selection={id:t.id,revision:t.revision,ids:[kept.id,t.titleOptions[1].id]};const batch=(await req('selectTitles',selection)).data;assert.equal(batch.stage,'batch');assert.equal(batch.childTaskIds.length,2);assert.deepEqual((await req('selectTitles',selection)).data.childTaskIds,batch.childTaskIds);
t=(await req('task/'+batch.childTaskIds[0])).data;assert.equal(t.stage,'write');assert.equal(t.title,kept.title);assert.equal(t.outline,'');assert.equal(t.parentTaskId,batch.id);assert.equal(t.materials[0].body,quote);
const sibling=(await req('task/'+batch.childTaskIds[1])).data;assert.notEqual(sibling.title,t.title);assert.equal(sibling.markdown,'');

const firstDraft={title:t.title,markdown:markdown.replace('亚马逊收款指南',t.title),seoTitle:t.title,editorial:author,metaDescription:'',slug:'amazon-receiving',secondaryKeywords:[],ctaIds:[],missing:[]};
modelReply(firstDraft);
modelReply({...firstDraft,metaDescription:'核对收款条件。'});
t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'check',JSON.stringify(t));
assert.equal(t.editorial.promises[0].id,'P1');
assert.equal(t.metaDescription,'核对收款条件。');
assert.equal(t.draftVersion,1);
assert.match(t.events.at(-1).detail,/已自动修正/);
const low=review(t);
low.editorial.quality.rows[0].score=9;
modelReply(low);
t=(await req('run',{id:t.id,revision:t.revision})).data;
assert.equal(t.seoReview.quality.total,89);
assert.equal((await req('complete',{id:t.id,revision:t.revision,confirmed:true})).status,409);
t=(await req('recheck',{id:t.id,revision:t.revision})).data;
modelReply(review(t));t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'review',JSON.stringify(t));assert.equal(t.evidence.length,0);assert.equal(t.seoReview.blocked,false,JSON.stringify(t.seoMissing));
let output=await req('articleOutput',{id:t.id,revision:t.revision});assert.equal(output.status,200,JSON.stringify(output));for(const key of ['markdown','html','fragment']){assert.ok(output.data[key].includes(quote));assert.ok(!output.data[key].includes('[M1]'));assert.ok(!output.data[key].includes('内部培训文件'));assert.ok(!output.data[key].includes('参考资料'));}assert.equal((await req('articleOutput',{id:t.id,revision:t.revision,markdown:markdown+'[S1]'})).status,400);assert.equal((await req('articleOutput',{id:t.id,revision:t.revision},'other')).status,404);
modelReply({replacement:quote+'[M1]'});const proposal=await req('proposeTextRevision',{id:t.id,revision:t.revision,start:t.markdown.indexOf(quote),end:t.markdown.indexOf(quote)+quote.length+4,selected:quote+'[M1]',instruction:'保留条件，表达更清楚'});assert.equal(proposal.status,200,JSON.stringify(proposal));t=(await req('applyTextRevision',{id:t.id,revision:t.revision,proposalId:proposal.data.id})).data;assert.equal(t.stage,'check');assert.notEqual(t.seoReview?.draftVersion,t.draftVersion);modelReply(review(t));t=(await req('run',{id:t.id,revision:t.revision})).data;t=(await req('complete',{id:t.id,revision:t.revision,confirmed:true})).data;assert.equal(t.stage,'done');assert.equal((await req('task/'+sibling.id)).data.stage,'write');assert.equal((await req('articleOutput',{id:t.id,revision:t.revision})).status,200);let manual=(await req('createTask',{keyword:'亚马逊收款',platform:'官网'})).data;manual=(await req('prepareSources',{id:manual.id,revision:manual.revision})).data;manual=(await req('confirmSources',{id:manual.id,revision:manual.revision,ids:manual.sourceCandidates.map(s=>s.id),snapshots:manual.sourceCandidates})).data;
let packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;let imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:{title:'亚马逊收款指南',intent:'说明适用条件',queries:['亚马逊收款'],outline:'## 条件\n'+quote+'[M1]',publicReferences:[],missing:[]}});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;assert.equal(manual.evidence.length,0);manual=(await req('approveOutline',{id:manual.id,revision:manual.revision})).data;packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;assert.equal(packet.input.materials[0].materialRef,'M1');
assert.ok(packet.prompt[0].content.includes(edited.general[0]));
assert.ok(!packet.prompt[1].content.includes(edited.general[0]));
imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:{title:'亚马逊收款指南',markdown,editorial:author,seoTitle:'亚马逊收款指南',metaDescription:'核对条件',slug:'amazon-receiving',missing:[],ctaIds:[]}});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;
assert.ok(packet.input.markdown);
assert.doesNotMatch(JSON.stringify(packet.input),/"selfCheck":|"seoReview":/);
imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:review(manual)});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;assert.equal(manual.stage,'review');assert.equal(manual.seoReview.blocked,false,JSON.stringify(manual.seoMissing));assert.equal((await req('articleOutput',{id:manual.id,revision:manual.revision})).status,200);
const args=task=>({id:task.id,revision:task.revision});
const checker=change(await getProfile('seo','checker'),'重新核对地区限制与主体条件');
assert.equal((await req('editorialProfile',checker)).status,200);
assert.equal((await req('task/'+manual.id)).data.seoReviewOutdated,true);
assert.equal((await req('complete',{...args(manual),confirmed:true})).status,409);
manual=(await req('recheck',args(manual))).data;
assert.equal(manual.stage,'check');
const pending=(await req('handoffExport',{kind:'task',...args(manual)})).data.package;
assert.ok(pending.prompt[0].content.includes(checker.general[0]));
assert.ok(!pending.prompt[0].content.includes(edited.general[0]));
const newer=change(await getProfile('seo','checker'),'请核对原文是否明确列出限制');
assert.equal((await req('editorialProfile',newer)).status,200);
assert.equal((await req('handoffImport',{...pending.resultTemplate,reviewed:true,result:review(manual)})).status,409);
manual=(await req('task/'+manual.id)).data;
mock.get('https://model.test').intercept({path:'/v1/chat/completions',method:'POST'}).reply(200,async opts=>{
 const [system,input]=JSON.parse(await new Response(opts.body).text()).messages;
 assert.ok(system.content.includes(newer.general[0]));
 assert.ok(!input.content.includes(newer.general[0]));
 return JSON.stringify({choices:[{message:{content:JSON.stringify(review(manual))}}]});
});
manual=(await req('run',args(manual))).data;
assert.equal(manual.seoReview?.profileRevision,2,JSON.stringify(manual.error));
assert.equal((await req('complete',{...args(manual),confirmed:true})).data.stage,'done');
const history=(await req('taskHistory/'+manual.id)).data.versions;
assert.equal(history.length,1);
assert.deepEqual(history[0].reviews.map(entry=>entry.report.profileRevision),[2,0]);
assert.equal(history[0].reviews[0].rubric.genre,author.genre);
assert.equal((await req('taskHistory/'+manual.id,undefined,'other')).status,404);
mock.assertNoPendingInterceptors();console.log('PASS: title selection, regeneration, retained picks, multi-selection, idempotency and writing-only material with zero public references completes source selection→research→outline→write→check→local revision→human review→export; original material retained, old delete policy overridden, no internal markers or fabricated references in exports, auth and forged citation checks preserved. Model responses mocked.');}finally{await mf.dispose();await mock.close();}
