import assert from 'node:assert/strict';
import {mkdirSync, readdirSync, readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare, createFetchMock} from 'miniflare';

mkdirSync('.sites-runtime/tests',{recursive:true});
const scriptPath='.sites-runtime/tests/research-brief.mjs';
await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',outfile:scriptPath});
const mock=createFetchMock();
mock.disableNetConnect();
const mf=new Miniflare({modules:true,scriptPath,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock,bindings:{AI_URL:'https://model.example/generate',AI_MODEL:'fixture',MODEL_SETTINGS_ENCRYPTION_KEY:'a'.repeat(64)}});
async function request(path,body){
 const response=await mf.dispatchFetch('https://studio.test/api/studio/'+path,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.com','Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 return {status:response.status,data:await response.json()};
}
try {
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
 const defaults=(await request('researchRules')).data.rules;
 assert.ok(defaults.some(([name])=>name==='评估业务相关性'));
 const rules=defaults.slice(6); // Previously saved account rules.

 rules.push(['测试角度','从实际订单场景切入']);
 assert.equal((await request('researchRules',{revision:0,rules})).status,200);
 assert.equal((await request('researchRules',{revision:0,rules})).status,409);
 const source={id:'industry',name:'行业观察',type:'rss',url:'https://news.company.com/rss',enabled:true};
 const settings=await request('insightsSettings',{revision:0,sources:[source],defaultDays:15,weeklyEnabled:false});
 assert.equal(settings.status,200,JSON.stringify(settings.data));
 const article={sourceId:source.id,sourceName:source.name,title:'海外订单收款',url:'https://news.company.com/order',publishedAt:new Date().toISOString(),content:'如何核对海外订单收款。'};
 await db.prepare("INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES('article','insightArticle','owner','saved',1,?,?,?)").bind(JSON.stringify(article),article.publishedAt,article.publishedAt).run();
 const title='海外订单收款怎么核对？';
 const modelReport={topics:[{businessBrief:{scenario:'海外订单对账',product:'无依据的产品',cta:'立即购买'},title,angle:'从对账切入',reason:'实际订单问题',recommendedKeyword:'收款',outline:['核对订单'],evidence:['article','keyword.import'],sourceReferences:[{articleId:'article',readerQuestion:'如何对账？',borrowableIdea:'按订单解释',payoAngle:'核对到账明细'},{articleId:'unknown'}]}],keywordClusters:[{name:'收款',coreKeyword:'收款',evidence:['keyword.import']}]};
 let input;
 mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
  input=JSON.parse(JSON.parse(await new Response(opts.body).text()).messages[1].content);
  return JSON.stringify({choices:[{message:{content:JSON.stringify(modelReport)}}]});
 });
 const result=await request('insightsResearch',{keyword:'收款',days:15,keywordFile:'关键词,月均搜索量,数据来源,数据日期\n收款,12,用户报表,2026-11'});
 assert.equal(result.status,200,JSON.stringify(result.data));
 assert.ok(input.constraints.some(text=>text.includes('从实际订单场景切入')));
 assert.equal(input.recentSourceArticles[0].readScope,'摘要');
 const {topics,savedId,savedAt,keywordClusters}=result.data;
 const available=await request('insightsSourceList');
 assert.ok(available.data.sources.some(s=>s.id==='industry'));
 assert.equal((await request('insights?sourceId=other&days=7')).data.total,0);
 assert.equal((await request('insights?sourceId=industry&days=7&q=不相干内容')).data.total,0);
 assert.equal((await request('insights?sourceId=industry&days=7')).data.total,1);
 const ref={savedId,savedAt};
 assert.equal((await request('insightsLearn',{...ref,ids:['article','article']})).status,400);
 assert.equal((await request('insightsLearn',{...ref,ids:['missing']})).status,404);
 mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
  const data=JSON.parse(JSON.parse(await new Response(opts.body).text()).messages[1].content);
  assert.equal(data.articles[0].readScope,'订阅源摘录');
  assert.deepEqual(data.articles.map(a=>a.text),[article.content]);
  return JSON.stringify({choices:[{message:{content:JSON.stringify({structure:'先给结论',keywords:'订单对账',style:'简短',links:'链接至操作指南',gaps:'补充步骤',suggestions:'按步骤写'})}}]});
 });
 const learned=await request('insightsLearn',{...ref,ids:['article']});
 assert.equal(learned.status,200,JSON.stringify(learned.data));
 assert.match(learned.data.notes,/先给结论/);
 const edit={...ref,previous:'',notes:'改为先列订单清单'};
 const savedNotes=await request('insightsLearnSave',edit);
 assert.equal(savedNotes.status,200,JSON.stringify(savedNotes.data));
 assert.equal((await request('insightsLearnSave',edit)).status,409);
 assert.equal((await request('insightsSavedResearch')).data.saved.report.learningNotes,edit.notes);
 assert.equal(topics[0].sourceReferences.length,1);
 assert.deepEqual(keywordClusters[0].topicIndices,[0]);
 const saved=(await request('insightsSavedResearch')).data.saved;
 assert.equal(saved.report.topics[0].sourceReferences[0].url,article.url);
 assert.equal(saved.report.topics[0].sourceReferences[0].basis,'摘要');
 const create={keyword:'收款',topic:title,insightIds:['article'],researchSelection:{id:savedId,savedAt,index:0},titleSelection:true};
 const task=await request('createTask',create);
 assert.equal(task.status,200,JSON.stringify(task.data));
 assert.equal(task.data.writingBrief.businessBrief.scenario,'海外订单对账');
 assert.equal(task.data.writingBrief.businessBrief.product,'');
 assert.equal(task.data.writingBrief.businessBrief.cta,'');
 // The RSS summary suggests a topic but cannot establish how the full article explains it.
 assert.equal(task.data.writingBrief.sourceReferences[0].basis,'摘要');
 assert.equal(task.data.writingBrief.sourceReferences[0].borrowableIdea,'仅供参考选题方向');
 assert.deepEqual(task.data.writingBrief.outline,['核对订单']);
 assert.equal((await request('createTask',{...create,researchSelection:{...create.researchSelection,savedAt:'stale'}})).status,409);
 const confirmed=await request('confirmInsightSources',{id:task.data.id,revision:task.data.revision});
 assert.equal(confirmed.status,200);
 mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,{choices:[{message:{content:JSON.stringify({intent:'核对订单',queries:['收款']})}}]});
 const ready=await request('run',{id:task.data.id,revision:confirmed.data.revision});
 assert.equal(ready.data.stage,'write',JSON.stringify(ready.data));
 assert.equal(ready.data.selectedTitle.title,title);
 assert.ok(input.constraints.some(text=>text.includes('评估业务相关性')));
 const keys={longkeyword:'test',baidutrafficwords:'test',baidupc_keywordtop50:'test'};
 assert.equal((await request('insightsBaiduSettings',{revision:0,apiKeys:keys})).status,200);
 const provider=mock.get('https://openapi.chinaz.net');
 const long=words=>provider.intercept({path:/^\/v1\/1001\/longkeyword\?/}).reply(200,{Result:{List:words.map(Keyword=>({Keyword}))}});
 long([...Array.from({length:107},(_,i)=>'1688影视'+i),'1688官网','海外买家1688付款']);
 provider.intercept({path:/^\/v1\/1001\/baidutrafficwords\?/}).reply(200,{Result:{List:[{Keyword:'1688官网',PcSearchVolume:999}]}});
 provider.intercept({path:/^\/v1\/1001\/baidupc_keywordtop50\?/}).reply(200,{Result:{Title:'搜索结果'}});
 mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
  input=JSON.parse(JSON.parse(await new Response(opts.body).text()).messages[1].content);
  return JSON.stringify({choices:[{message:{content:JSON.stringify({topics:[{title,angle:'',reason:'',recommendedKeyword:'1688官网',evidence:['baidu.keyword']}],expansionIdeas:['跨境采购付款','1688影视']})}}]});
 }).times(2);
 const query={keyword:'1688',audience:'海外买家',days:15};
 const initial=await request('insightsResearch',query);
 assert.equal(initial.status,200,JSON.stringify(initial.data));
 assert.equal(initial.data.demand.keywords.length,109);
 assert.equal(initial.data.demand.keywords[0].fit.grade,'A');
 assert.deepEqual(input.businessCandidates,[['海外买家1688付款','A']]);
 // 1688 is a platform name. Only its specific payment term is rankable.
 assert.equal(initial.data.demand.serp.queryCount,1);
 assert.deepEqual(initial.data.demand.serp.results.map(row=>row.keyword),['海外买家1688付款']);
 assert.deepEqual(initial.data.topics,[]);
 assert.deepEqual(initial.data.expansionIdeas,['跨境采购付款']);
 const expand={...query,savedAt:initial.data.savedAt,expand:'跨境采购付款'};
 assert.equal((await request('insightsResearch',{...expand,expand:'未知'})).status,400);
 long(['海外买家1688付款','1688跨境采购']);
 const expanded=await request('insightsResearch',expand);
 assert.equal(expanded.status,200,JSON.stringify(expanded.data));
 assert.equal(expanded.data.demand.keywords.length,110);
 assert.equal(expanded.data.demand.keywords[1].fit.grade,'B');
 assert.deepEqual(expanded.data.expansionIdeas,[]);
 assert.equal((await request('insightsResearch',expand)).status,409);
 console.log('Research rules, Sources, imported metrics, saved topic and writing Brief passed.');
} finally {await mf.dispose();}
