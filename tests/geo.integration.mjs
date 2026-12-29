import assert from 'node:assert/strict';
import {mkdirSync, readdirSync, readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare, createFetchMock} from 'miniflare';

mkdirSync('.sites-runtime/tests',{recursive:true});
const scriptPath='.sites-runtime/tests/geo.mjs';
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
 const api=mock.get('https://openapi.aidso.com');
 const reply=(path,data,method='GET')=>api.intercept({method,path:'/geo_api/'+path}).reply(200,{code:200,data});
 reply('points',{total:12});
 assert.deepEqual((await request('geoSettings',{})).data,{configured:false});
 const keyResult=await request('geoKey',{token:'fixture'}); assert.equal(keyResult.data.total,12,JSON.stringify(keyResult));
 const prompt='1688跨境采购怎么付款？';
 assert.equal((await request('geoSubmit',{prompt,codes:['DB','DB']})).status,400);
 for(const code of ['DB','DP'])reply('task_commit',code,'POST');
 const submitted=await request('geoSubmit',{prompt,codes:['DB','DP']});
 assert.equal(submitted.status,200,JSON.stringify(submitted));
 const id=submitted.data.id;
 const channel='www.amz123.com', url='https://'+channel+'/pay';
 const result={status:'SUCCESS',result:[{search_word:'["采购"]'},{context:'对账步骤'},{quote:JSON.stringify([{url,title:'付款',snippet:'操作'},{url},{url:'javascript:bad'}])}]};
 reply('get_result?reqId=DB',{status:'ING'});
 reply('get_result?reqId=DP',result);
 assert.equal((await request('geoRefresh',{id})).data.refs.length,1);
 reply('get_result?reqId=DB',result);
 const done=await request('geoRefresh',{id});
 assert.deepEqual(done.data.refs[0].platforms,['豆包','DeepSeek']);
 assert.deepEqual((await request('geoSettings',{})).data,{configured:true});
 assert.equal((await request('geoHome',{})).data.history[0].id,id);
 assert.equal((await request('geoRefresh',{id})).data.refs.length,1);
 async function insert(key,kind,payload,state='ready'){
  await db.prepare('INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,?,?,?,1,?,?,?)').bind(key,kind,'owner',state,JSON.stringify(payload),new Date().toISOString(),new Date().toISOString()).run();
 }
 await insert('file','library',{name:'付款.md',sha256:'hash',fileKey:'a.md',libraryCategory:'Product Guide'},'stored');
 await insert('doc','document',{name:'付款.md',libraryId:'file',hash:'hash',fileKey:'a.md'});
 await insert('c','chunk',{title:'1688采购指南',body:'1688采购付款前核对供应商资料',purpose:'fact',docId:'doc',docRevision:1,order:0,risks:[]},'approved');
 const supportSnapshots=(await request('writingSupport',{keyword:prompt,taskType:'GEO'})).data.items;
 assert.equal(supportSnapshots.length,1);
 assert.equal((await request('geoAnalyze',{id,urls:['https://unknown.com/'],supportSnapshots})).status,400);
 for(const channel of ['seo','geo']){
  const saved=await request('editorialProfile',{channel,role:'research',revision:0,
   general:Array(8).fill(channel+'-research-fixture'),brand:Array(8).fill(channel+'-brand-fixture')});
  assert.equal(saved.status,200,JSON.stringify(saved));
 }
 const requests=[];
 function modelReply(data){
  mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
   const {messages}=JSON.parse(await new Response(opts.body).text());
   requests.push({system:messages[0].content,input:JSON.parse(messages[1].content)});
   return JSON.stringify({choices:[{message:{content:JSON.stringify(data)}}]});
  });
 }
 mock.get('https://'+channel).intercept({path:'/pay'}).reply(200,
  '<article><h2>采购步骤</h2><p>确认支付方式前，先核对订单中的供应商和采购主体信息。再检查订单状态和付款金额是否与采购记录一致，保留付款凭证。</p></article>',
  {headers:{'content-type':'text/html; charset=utf-8'}});
 modelReply({learning:'步骤式',channels:[{channel},{channel:'unknown.com'}]});
 const response=await request('geoAnalyze',{id,urls:[url],supportSnapshots});
 assert.equal(response.status,200,JSON.stringify(response));
 const {analysis}=response.data;
 assert.deepEqual(requests[0].input.samples[0].headings,['采购步骤']);
 assert.equal(requests[0].input.evidence[0].title,'1688采购指南');
 assert.deepEqual(analysis.channels.map(c=>c.channel),['官网',channel]);
 const bypass=await request('createTask',{geo:{id,analysisId:analysis.id,channel},
  keyword:prompt,titleSelection:true,topic:'如何付款',supportSnapshots});
 assert.equal(bypass.status,409,JSON.stringify(bypass));
 assert.match(bypass.data.error,/系列排期/);

 const audience='跨境电商卖家',stage='考虑';
 const direct={id:'Q1',relation:'直答',question:prompt,dependsOn:[],relevance:null,cluster:'采购付款',
  fact:'付款前的核对项',action:'单独成稿',type:'场景方案',title:'1688采购支付前怎么核对订单？',
  priority:'高',channel,reason:'补充付款前核对步骤',evidenceIds:['E1'],urls:['R1']};
 const detail={...direct,id:'Q2',relation:'依赖',question:'如何核对供应商资料？',dependsOn:['Q1'],
  relevance:2,title:'核对供应商资料的操作清单',type:'产品实操',channel:'官网'};
 modelReply({judgment:'核对订单与供应商后选择付款方式',anchors:'跨境采购订单',items:[direct,detail]});
 const planning={id,analysisId:analysis.id,supportSnapshots:analysis.snapshots};
 const plan=await request('geoFanout',{...planning,audience,stage});
 assert.equal(plan.status,200,JSON.stringify(plan));
 const {fanout}=plan.data;
 assert.deepEqual(fanout.items.map(row=>row.id),['Q1','Q2']);
 assert.equal(requests[1].input.prompt,prompt);
 assert.equal(requests[1].input.materials[0].title,'1688采购指南');
 const edits=fanout.items.map(({id,title,channel})=>({id,title,channel,reviewed:true}));
 const draft=await request('geoBoardCreate',{...planning,fanoutId:fanout.id,edits});
 assert.equal(draft.status,200,JSON.stringify(draft));
 const {board}=draft.data;
 assert.equal(board.taskType,'GEO');
 assert.equal(board.confirmed,false);
 const items=board.items.map((w,i)=>({...w,date:['2027-01-07','2027-01-14'][i]}));
 const scheduled=await request('seoBoardSave',{id:board.id,revision:board.revision,items,config:board.config,confirmed:true});
 assert.equal(scheduled.status,200,JSON.stringify(scheduled));
 const briefResearch={id,boardId:board.id,revision:scheduled.data.board.revision,articleId:'Q1'};
 const ref={keyword:prompt,supportSnapshots:board.support,briefResearch};
 modelReply({angle:'检查订单和采购主体',outline:'先核对供应商\n再核对订单',requirements:'不推断支付平台支持条件'});
 const generated=await request('generateWritingBrief',ref);
 assert.equal(generated.status,200,JSON.stringify(generated));
 assert.equal(requests[2].input.topic.channel,channel);
 assert.deepEqual(requests[2].input.learningArticles.map(item=>item.url),[url]);
 briefResearch.revision=generated.data.revision;
 const task=await request('createTask',{...ref,titleSelection:true,topic:direct.title,audience,confirmedBrief:generated.data.brief});
 assert.equal(task.status,200,JSON.stringify(task));
 assert.equal(task.data.platform,channel);
 assert.equal(task.data.taskType,'GEO');
 assert.deepEqual(task.data.writingBrief.outline,['先核对供应商','再核对订单']);
 modelReply({intent:'核对付款前提',queries:['采购付款']});
 const ready=await request('run',{id:task.data.id,revision:task.data.revision});
 assert.equal(ready.data.stage,'write',JSON.stringify(ready));
 assert.equal(requests[3].input.geoFocus.question,prompt);
 assert.equal(requests[3].input.seoPlan,undefined);
 assert.equal(requests.length,4);
 for(const {system,input} of requests){
  assert.match(system,/GEO研究策划Agent/);
  assert.match(system,/geo-research-fixture/);
  assert.match(system,/geo-brand-fixture/);
  assert.doesNotMatch(system,/seo-(research|brand)-fixture|seo-editorial-v1/);
  assert.equal(input.editorialProfile,undefined);
 }
 mock.assertNoPendingInterceptors();
 console.log('GEO provider, citations, fanout, schedule, Brief, writing handoff and research profile isolation passed (mocked)');
}finally{await mf.dispose();await mock.close();}
