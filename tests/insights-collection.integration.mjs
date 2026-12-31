import assert from 'node:assert/strict';
import {mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';

const scriptPath='.sites-runtime/tests/insights-collection.mjs';
mkdirSync('.sites-runtime/tests',{recursive:true});
await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:scriptPath});
const mock=createFetchMock();
mock.disableNetConnect();
const mf=new Miniflare({scriptPath,modules:true,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock,bindings:{MODEL_SETTINGS_ENCRYPTION_KEY:'12'.repeat(32)}});

async function request(action,body){
 const response=await mf.dispatchFetch('https://studio.test/api/studio/'+action,{
  method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
  headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.com','Content-Type':'application/json'}
 });
 const data=await response.json();
 assert.equal(response.status,200,JSON.stringify(data).slice(0,300));
 return data;
}
const now=new Date().toISOString(),old='2020-01-01T00:00:00.000Z';
const learn={enabled:true,canCite:false,citationPriority:100},cite={...learn,canCite:true};
const row=(id,type,url,channels)=>({id,name:id,type,url,channels});
const host='https://news.company.com',site='https://docs.company.com',account='https://mp.weixin.qq.com/s/abc';
const channels={seo:cite,geo:learn,smo:cite};
const sources=[
 row('shared','rss',host+'/shared.xml',channels),
 row('legacy-seo','rss',host+'/legacy.xml',{seo:cite}),
 row('legacy-geo','rss',host+'/legacy.xml',{geo:learn}),
 row('docs-seo','website',site+'/',{seo:learn}),
 row('docs-geo','website',site+'/',{geo:learn}),
 ...['geo','smo'].map(channel=>({...row('wx-'+channel,'wechat',account+'-'+channel,{[channel]:learn}),accountOriginalId:'gh_owner'})),
 {...row('paused','rss',host+'/paused.xml',channels),paused:true},
 row('unused','rss',host+'/unused.xml',{seo:{...cite,enabled:false}})
];
const reply=(url,path,body)=>mock.get(url).intercept({path,method:'GET'}).reply(200,body);
const rss=which=>reply(host,'/'+which+'.xml','<rss><channel><item><title>知识库更新</title><link>'+host+'/'+which+
 '</link><pubDate>'+now+'</pubDate><description>官网指南的详细说明。</description></item></channel></rss>');
const wx=(path,data,consumption)=>mock.get('https://api.we-media.cn').intercept({method:'POST',path})
 .reply(200,JSON.stringify({data,consumption}),{headers:{'content-type':'application/json'}});
const article=url=>({url,title:'公众号内容',publishTime:now});
const list='/openapi/wechat-native-account-articles/accounts/articles';
const docs=()=>{
 reply(site,'/','<title>文档更新</title><time datetime="'+now+'"></time><article>查看官方文档的最新版本以及详细使用说明。</article>');
 reply(site,'/robots.txt','User-agent: *');
 reply(site,'/sitemap.xml','<urlset/>');
};
try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
  await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
 // Simulate an existing account: new registrations cannot create duplicates.
 await db.prepare("INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES('insights-settings:owner','insightsSettings','owner','saved',1,?,?,?)")
  .bind(JSON.stringify({sources,defaultDays:15,weeklyEnabled:true,autoUpdateDays:1}),old,old).run();
 reply('https://api.we-media.cn','/api/v1/products?page=1&pageSize=1','{}');
 await request('insightsMangyunSettings',{apiKey:'offline-test-value',revision:0});
 // Each mock is single-use. The entire scheduled refresh should read each
 // eligible object once even though legacy IDs have independent cursors.
 rss('shared');rss('legacy');docs();
 wx(list,{items:[article(account)]},0.1);
 const run=await request('insightsRefreshDue',{});
 assert.equal(run.state,'done',JSON.stringify(run.details));
 assert.equal(run.count,4);
 assert.equal(run.details.length,7);
 assert.equal(run.details.reduce((sum,d)=>sum+d.cost,0),0.1);
 const ids=async()=> (await db.prepare("SELECT id FROM studio_records WHERE kind='insightArticle' ORDER BY id").all()).results.map(row=>row.id);
 const initial=await ids();
 assert.equal(initial.length,7);
 for(const source of ['docs-seo','docs-geo']){
  const status=await request('insightsSiteStatus?source='+source);
  assert.equal(status.total,1);
  assert.equal(status.rows.find(r=>r.url===site+'/').state,'已入库');
 }
 for(const [channel,policy] of Object.entries(channels)){
  const {items}=await request('insights?channel='+channel);
  const shared=items.filter(item=>item.sourceId==='shared');
  assert.equal(shared.length,1);
  assert.equal(shared[0].canCite,policy.canCite);
  assert.equal(shared[0].insightChannel,channel);
  const legacy=items.filter(item=>item.sourceId.startsWith('legacy-'));
  assert.deepEqual(legacy.map(item=>item.sourceId),channel==='smo'?[]:['legacy-'+channel]);
  if(legacy.length)assert.equal(legacy[0].canCite,channel==='seo');
 }
 assert.equal((await request('insightsRefreshDue',{})).skipped,true);
 rss('shared');rss('legacy');docs();
 const seo=await request('insightsRefresh',{channel:'seo'});
 assert.equal(seo.state,'done');
 assert.deepEqual(seo.details.map(d=>d.sourceId),['shared','legacy-seo','docs-seo']);
 assert.deepEqual(await ids(),initial);
 // A later manual refresh loads the new article and charges once, retaining
 // the previous baseline under both IDs with their original permissions.
 rss('shared');rss('legacy');docs();
 wx(list,{items:[article(account+'2'),article(account)]},0.1);
 wx('/openapi/wechat-native-article-content/articles/content',{content:'新增文章正文'},0.3);
 const manual=await request('insightsRefresh',{});
 assert.equal(manual.state,'done',JSON.stringify(manual.details));
 assert.equal(manual.count,4);
 assert.equal(manual.details.reduce((sum,d)=>sum+d.cost,0),0.4);
 const updated=await ids();
 assert.equal(updated.length,9);
 assert.ok(initial.every(id=>updated.includes(id)));
 for(const channel of ['smo','geo']){
  const {items}=await request('insights?channel='+channel);
  assert.equal(items.find(item=>item.sourceId==='wx-'+channel&&item.url===account+'2').content,'新增文章正文');
 }
 mock.assertNoPendingInterceptors();
 console.log('PASS: shared collection, legacy IDs and cursors, scoped refresh, paused sources, incremental WeChat and costs.');
}finally{
 await mf.dispose();
 await mock.close();
}
