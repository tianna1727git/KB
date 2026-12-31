import {Miniflare,createFetchMock} from 'miniflare';import {build} from 'esbuild';import {mkdirSync,readdirSync,readFileSync} from 'node:fs';import assert from 'node:assert/strict';
mkdirSync('.sites-runtime/tests',{recursive:true});await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'.sites-runtime/tests/writing-materials.mjs'});const mock=createFetchMock();mock.disableNetConnect();const mf=new Miniflare({modules:true,scriptPath:'.sites-runtime/tests/writing-materials.mjs',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{AI_URL:'https://model.test/v1/chat/completions',AI_MODEL:'fixture'},d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock});
async function req(action,body,owner='owner'){const r=await mf.dispatchFetch('https://studio.test/api/studio/'+action,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':owner,'oai-authenticated-user-email':'owner@example.com',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
const quote='亚马逊收款应先核对账户主体、收款地区和平台的适用条件，再按照账户页面操作。',markdown='# 亚马逊收款指南\n\n## 操作条件\n\n'+quote+'[M1]';
import {editorialFixture} from './editorial-fixture.mjs';
const {author,review}=editorialFixture(quote);
const modelReply=data=>mock.get('https://model.test').intercept({path:'/v1/chat/completions',method:'POST'}).reply(200,{choices:[{message:{content:JSON.stringify(data)}}]});
try{const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))await db.exec(readFileSync('drizzle/'+f,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));async function insert(id,kind,payload,state='ready'){await db.prepare('INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,?,?,?,1,?,?,?)').bind(id,kind,'owner',state,JSON.stringify(payload),new Date().toISOString(),new Date().toISOString()).run();}
await insert('internal-library','library',{name:'内部培训文件.md',sha256:'internal-hash',fileKey:'internal.md',libraryCategory:'Product Guide'},'stored');await insert('internal-doc','document',{name:'内部培训文件.md',libraryId:'internal-library',hash:'internal-hash',fileKey:'internal.md'});await insert('internal-chunk','chunk',{title:'亚马逊收款条件',body:quote,docId:'internal-doc',docRevision:1,purpose:'fact',risks:[],order:0},'approved');await (await mf.getR2Bucket('BUCKET')).put('internal.md',quote);
const support=await req('writingSupport',{keyword:'亚马逊收款'});
assert.equal(support.status,200,JSON.stringify(support));
assert.deepEqual(support.data.items.map(item=>item.id),['internal-chunk']);
assert.deepEqual((await req('writingSupport',{keyword:'园艺工具'})).data.items,[]);
const guided={keyword:'亚马逊收款',supportSnapshots:support.data.items};
assert.equal((await req('createTask',{...guided,supportSnapshots:[]})).status,400);
assert.equal((await req('createTask',{...guided,supportSnapshots:[{...support.data.items[0],revision:0}]})).status,409);
const launch=await req('createTask',guided);
assert.equal(launch.data.stage,'research',JSON.stringify(launch));
assert.deepEqual(launch.data.selectedSourceIds,['internal-chunk']);
// An old saved delete policy cannot restore the superseded rule.
await insert('reference-settings:owner','referenceSettings',{allowAlternativePublicSources:false,unverifiedContent:'delete'},'saved');let policy=(await req('referenceSettings')).data;assert.equal(policy.unverifiedContent,'retain_as_writing');assert.equal(policy.allowAlternativePublicSources,false);
let t=(await req('createTask',{keyword:'亚马逊收款',platform:'官网',autoProduce:true})).data;t=(await req('prepareSources',{id:t.id,revision:t.revision})).data;assert.equal(t.sourceCandidates.length,1);t=(await req('confirmSources',{id:t.id,revision:t.revision,ids:t.sourceCandidates.map(s=>s.id),snapshots:t.sourceCandidates})).data;
modelReply({intent:'核对收款条件',queries:['亚马逊收款']});modelReply({title:'亚马逊收款指南',outline:[{heading:'操作条件',points:[quote+'[M1]']}]});t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'outline',JSON.stringify(t));assert.equal(t.evidence.length,0);assert.equal(t.materials.length,1);assert.equal(t.materials[0].body,quote);assert.equal(t.materials[0].materialRef,'M1');assert.deepEqual(t.omittedMaterials,[]);assert.deepEqual(t.stale,[]);t=(await req('approveOutline',{id:t.id,revision:t.revision})).data;
await insert('faq-doc','document',{name:'FAQ.md',libraryCategory:'FAQ',hash:'faq-hash'});await insert('faq-chunk','chunk',{title:'亚马逊收款如何准备注册材料？',body:'亚马逊收款如何准备注册材料？\n\n请核对账户主体与平台条件，并按注册页面提供有效身份证明。',docId:'faq-doc',docRevision:1,purpose:'fact',risks:[],order:0},'approved');
modelReply({title:t.title,markdown:markdown.replace('亚马逊收款指南',t.title),seoTitle:t.title,editorial:author,faq:[{question:'亚马逊收款如何准备注册材料？',answer:'这段不会替代资料库核准的回答。'}],metaDescription:'核对收款条件。',slug:'amazon-receiving',secondaryKeywords:[],ctaIds:[],missing:[]});t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'check',JSON.stringify(t));assert.equal(t.faqEntries.length,1);assert.ok(t.markdown.includes('## 常见问题（FAQ）'));assert.equal((await req('saveTask',{id:t.id,revision:t.revision,markdown:t.markdown.replace('有效身份证明','无需身份证明')})).status,400);
assert.equal(t.editorial.promises[0].id,'P1');modelReply(review(t));t=(await req('run',{id:t.id,revision:t.revision})).data;assert.equal(t.stage,'review',JSON.stringify(t));assert.equal(t.evidence.length,0);assert.equal(t.seoReview.blocked,false,JSON.stringify(t.seoMissing));
let output=await req('articleOutput',{id:t.id,revision:t.revision});assert.equal(output.status,200,JSON.stringify(output));for(const key of ['markdown','html','fragment']){assert.ok(output.data[key].includes(quote));assert.ok(!output.data[key].includes('[M1]'));assert.ok(!output.data[key].includes('内部培训文件'));assert.ok(!output.data[key].includes('参考资料'));}assert.equal((await req('articleOutput',{id:t.id,revision:t.revision,markdown:markdown+'[S1]'})).status,400);assert.equal((await req('articleOutput',{id:t.id,revision:t.revision},'other')).status,404);
modelReply({replacement:quote+'[M1]'});const proposal=await req('proposeTextRevision',{id:t.id,revision:t.revision,start:t.markdown.indexOf(quote),end:t.markdown.indexOf(quote)+quote.length+4,selected:quote+'[M1]',instruction:'保留条件，表达更清楚'});assert.equal(proposal.status,200,JSON.stringify(proposal));t=(await req('applyTextRevision',{id:t.id,revision:t.revision,proposalId:proposal.data.id})).data;assert.equal(t.stage,'check');assert.notEqual(t.seoReview?.draftVersion,t.draftVersion);modelReply(review(t));t=(await req('run',{id:t.id,revision:t.revision})).data;t=(await req('complete',{id:t.id,revision:t.revision,confirmed:true})).data;assert.equal(t.stage,'done');assert.equal((await req('articleOutput',{id:t.id,revision:t.revision})).status,200);let manual=(await req('createTask',{keyword:'亚马逊收款',platform:'官网'})).data;manual=(await req('prepareSources',{id:manual.id,revision:manual.revision})).data;manual=(await req('confirmSources',{id:manual.id,revision:manual.revision,ids:manual.sourceCandidates.map(s=>s.id),snapshots:manual.sourceCandidates})).data;
let packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;let imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:{title:'亚马逊收款指南',intent:'说明适用条件',queries:['亚马逊收款'],outline:'## 条件\n'+quote+'[M1]',publicReferences:[],missing:[]}});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;assert.equal(manual.evidence.length,0);manual=(await req('approveOutline',{id:manual.id,revision:manual.revision})).data;packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;assert.equal(packet.input.materials[0].materialRef,'M1');imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:{title:'亚马逊收款指南',markdown,editorial:author,seoTitle:'亚马逊收款指南',metaDescription:'核对条件',slug:'amazon-receiving',missing:[],ctaIds:[]}});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;packet=(await req('handoffExport',{kind:'task',id:manual.id,revision:manual.revision})).data.package;imported=await req('handoffImport',{...packet.resultTemplate,reviewed:true,result:review(manual)});assert.equal(imported.status,200,JSON.stringify(imported));manual=imported.data.record;assert.equal(manual.stage,'review');assert.equal(manual.seoReview.blocked,false,JSON.stringify(manual.seoMissing));assert.equal((await req('articleOutput',{id:manual.id,revision:manual.revision})).status,200);
const cases=[
 ['generic','跨境出海与出口','东南亚跨境服务'],
 ['money','跨境订单','订单金额1688元'],
 ['number','跨境订单号','订单编号116880'],
 ['platform','1688采购流程','采购支付'],
 ['exact','支持1688跨境直采','采购支付'],
 ['body','付款步骤','说明'.repeat(300)+'在１６８８平台进行跨境支付']
];
for(const [id,title,body] of cases)await insert(id,'chunk',{title,body,keywords:['1688'],docId:'internal-doc',docRevision:1,purpose:'fact',risks:[],order:1},'approved');
const scoped=await req('writingSupport',{keyword:'1688跨境'});
assert.deepEqual(scoped.data.items.map(k=>k.id),['exact','body','platform']);
assert.match(scoped.data.items[1].excerpt,/１６８８/);
assert.equal(scoped.data.items[1].matchReason,'正文命中「1688」');
assert.equal((await req('createTask',{keyword:'1688跨境',supportSnapshots:scoped.data.items})).status,200);
assert.equal((await req('createTask',{keyword:'1688跨境',supportSnapshots:[{...scoped.data.items[0],id:'generic'}]})).status,409);
const briefResearch={id:'report',savedAt:'current',cluster:1,notes:'按采购流程组织'};
await insert('report','insightsResearchSaved',{keyword:'1688跨境',savedAt:'current',audience:'采购负责人',report:{learningNotes:briefResearch.notes,keywordClusters:[{name:'发货'},{name:'采购付款'}]}},'saved');
const briefInput={keyword:'1688跨境',briefResearch,supportSnapshots:[scoped.data.items[0]]};
assert.equal((await req('generateWritingBrief',{...briefInput,briefResearch:{...briefResearch,notes:'过期'}})).status,409);
assert.equal((await req('generateWritingBrief',{...briefInput,briefResearch:{...briefResearch,cluster:9}})).status,400);
mock.get('https://model.test').intercept({path:'/v1/chat/completions',method:'POST'}).reply(200,async opts=>{
 const data=JSON.parse(JSON.parse(await new Response(opts.body).text()).messages[1].content);
 assert.equal(data.intent.name,'采购付款');
 assert.equal(data.editorialTask.intent,'采购付款');
 assert.equal(data.learningNotes,briefResearch.notes);
 assert.deepEqual(data.evidence.map(k=>k.title),['支持1688跨境直采']);
 return JSON.stringify({choices:[{message:{content:JSON.stringify({title:'采购指南',section:'采购实务',genre:'操作教程',intent:'如何付款',angle:'采购流程',outline:'流程'})}}]});
});
const generated=await req('generateWritingBrief',briefInput);
assert.equal(generated.status,200,JSON.stringify(generated));
const confirmedBrief={...generated.data.brief,title:'1688采购如何付款？',outline:'采购准备\n付款步骤',requirements:'先写结论'};
assert.equal(confirmedBrief.genre,'操作教程');
assert.equal(confirmedBrief.section,'采购实务');
const invalidBrief=await req('createTask',{...briefInput,confirmedBrief:{...confirmedBrief,genre:'专题文章'},titleSelection:true,topic:confirmedBrief.title});
assert.equal(invalidBrief.status,400);
confirmedBrief.section='跨境电商学院';
const created=await req('createTask',{...briefInput,confirmedBrief,titleSelection:true,topic:confirmedBrief.title});
assert.equal(created.status,200,JSON.stringify(created));
assert.equal(created.data.writingBrief.requirements,'先写结论');
assert.equal(created.data.writingBrief.genre,'操作教程');
assert.equal(created.data.writingBrief.section,'跨境电商学院');
assert.deepEqual(created.data.writingBrief.knowledgeIds,['exact']);
modelReply({intent:'其他方向',queries:['采购']});
const ready=await req('run',{id:created.data.id,revision:created.data.revision});
assert.equal(ready.data.stage,'write',JSON.stringify(ready));
assert.equal(ready.data.intent,'如何付款');
assert.equal(ready.data.title,confirmedBrief.title);
assert.equal(ready.data.outline,confirmedBrief.outline);
await req('libraryCategoryUpdate',{id:'faq-doc',categoryRevision:0,libraryCategory:'Product Guide'});assert.ok((await req('task/'+t.id)).data.stale.length);mock.assertNoPendingInterceptors();console.log('PASS: writing-only material with zero public references completes source selection→research→outline→write→check→local revision→human review→export; original material retained, old delete policy overridden, no internal markers or fabricated references in exports, auth and forged citation checks preserved. Model responses mocked.');}finally{await mf.dispose();await mock.close();}
