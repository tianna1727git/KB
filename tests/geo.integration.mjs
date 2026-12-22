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
 const url='https://news.company.com/pay';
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
 const supportSnapshots=(await request('writingSupport',{keyword:prompt})).data.items;
 assert.equal(supportSnapshots.length,1);
 assert.equal((await request('geoAnalyze',{id,urls:['https://unknown.com/'],supportSnapshots})).status,400);
 mock.get('https://news.company.com').intercept({path:'/pay'}).reply(200,'<article><h2>采购步骤</h2>'+('采购说明'.repeat(60))+'</article>');
 mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
  const input=JSON.parse(JSON.parse(await new Response(opts.body).text()).messages[1].content);
  assert.deepEqual(input.samples[0].headings,['采购步骤']);
  assert.equal(input.evidence[0].title,'1688采购指南');
  return JSON.stringify({choices:[{message:{content:JSON.stringify({learning:'步骤式',channels:['news.company.com','unknown.com'].map(channel=>({channel,title:'如何付款',reason:'采购专题',outline:['先核对']}))})}}]});
 });
 const response=await request('geoAnalyze',{id,urls:[url],supportSnapshots});
 assert.equal(response.status,200,JSON.stringify(response));
 const {analysis}=response.data;
 assert.equal(analysis.channels.length,1);
 const task=await request('createTask',{geo:{id,analysisId:analysis.id,channel:'news.company.com'},keyword:prompt,titleSelection:true,topic:'如何付款',supportSnapshots});
 assert.equal(task.status,200,JSON.stringify(task));
 assert.equal(task.data.platform,'news.company.com');
 assert.equal(task.data.taskType,'GEO');
 assert.deepEqual(task.data.writingBrief.outline,['先核对']);
 mock.assertNoPendingInterceptors();
 console.log('GEO mocked provider, refresh, citations, analysis and writing handoff passed');
}finally{await mf.dispose();await mock.close();}
