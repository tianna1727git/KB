import assert from 'node:assert/strict';
import {mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';

const scriptPath='.sites-runtime/tests/source-channels.mjs';
mkdirSync('.sites-runtime/tests',{recursive:true});
await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:scriptPath});
const mock=createFetchMock();
mock.disableNetConnect();
const mf=new Miniflare({scriptPath,modules:true,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock});
async function request(action,body,status=200){
 const response=await mf.dispatchFetch('https://studio.test/api/studio/'+action,{
  method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
  headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.com','Content-Type':'application/json'}
 });
 const data=await response.json();
 assert.ok([status].flat().includes(response.status),action+' '+response.status+': '+JSON.stringify(data).slice(0,300));
 return data;
}
const rule=(canCite,citationPriority)=>({enabled:true,canCite,citationPriority});
const site=(id,channels)=>({id,type:'website',name:id,url:'https://'+id+'.company.com/',enabled:true,channels});
const sources=[
 site('shared',{seo:rule(true,2),geo:rule(false,7)}),
 site('learn',{seo:rule(false,8),geo:rule(true,4)}),
 site('geo',{geo:rule(true,1),seo:{...rule(true,3),enabled:false}}),
 {id:'social',name:'社媒',type:'social',url:'https://www.weibo.com/company',enabled:true,channels:{smo:rule(true,1)}}
];
const ids=rows=>rows.map(row=>row.sourceId).sort();
const time=new Date().toISOString();
const quote='跨境收款需要按照地区、平台及账户条件核对适用范围。';
try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
  await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
 }
 const insert=(id,kind,payload)=>db.prepare(`INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated)
  VALUES(?,?,'owner','waiting',1,?,?,?)`).bind(id,kind,JSON.stringify(payload),time,time).run();
 const config={revision:0,sources,weeklyEnabled:false,defaultDays:15};
 for(const bad of [site('bad',{other:rule(true,1)}),site('bad',{seo:rule(true,0)}),
  {...site('bad',{seo:rule(true,2)}),url:'https://mp.weixin.qq.com/s/acct'}]){
  await request('insightsSettings',{...config,sources:[bad]},400);
 }
 await request('insightsSettings',config);
 await request('insightsSettings',config,409);
 let saved=await request('insightsSettings');
 assert.deepEqual(saved.sources.find(s=>s.id==='shared').channels,sources[0].channels);
 for(const s of sources){
  // Cached permissions are deliberately stale. Every consumer must apply the current channel.
  const url=new URL('/article',s.url).href;
  await insert('item-'+s.id,'insightArticle',{sourceId:s.id,sourceType:s.type,url,title:'收款指南',
   publishedAt:time,fetchedAt:time,content:quote,canCite:true,usageScope:'reference',referenceURL:url});
 }
 await request('insights?channel=unknown',undefined,400);
 assert.deepEqual((await request('insightsSourceList?channel=smo')).sources.map(s=>s.id),['social']);
 const seo=await request('insights?view=seo-browser');
 const geo=await request('insights?channel=geo');
 assert.deepEqual(ids(seo.items),['learn','shared']);
 assert.deepEqual(ids((await request('insights?channel=seo')).items),ids(seo.items));
 assert.deepEqual(ids(geo.items),['geo','learn','shared']);
 assert.deepEqual(ids((await request('insights?channel=smo')).items),['social']);
 const learn=seo.items.find(a=>a.sourceId==='learn');
 const shared=geo.items.find(a=>a.sourceId==='shared');
 assert.equal(learn.canCite,false);
 assert.equal(learn.referenceURL,'');
 assert.equal(shared.canCite,false);
 assert.equal(geo.items.find(a=>a.sourceId==='learn').citationPriority,4);
 const task={keyword:'跨境收款',platform:'官网'};
 await request('createTask',{...task,insightIds:['item-geo']},[400,409]);
 const selected=await request('createTask',{...task,insightIds:['item-shared','item-learn']});
 assert.equal(selected.insightContext.find(a=>a.sourceId==='learn').usageScope,'writing');
 const confirmed=await request('confirmInsightSources',{id:selected.id,revision:selected.revision});
 const packet=await request('handoffExport',{id:selected.id,revision:confirmed.revision,kind:'task'});
 assert.deepEqual(ids(packet.package.input.publicSources),['shared']);
 await insert('geo-task','task',{...task,taskType:'GEO',stage:'research',sourcesConfirmed:true,
  selectedSourceIds:[],insightContext:[shared]});
 const geoPacket=await request('handoffExport',{id:'geo-task',revision:1,kind:'task'});
 assert.deepEqual(ids(geoPacket.package.input.publicSources),['geo','learn']);

 // A manual proposal may not turn another channel's learning page into a public citation.
 for(const host of ['shared','learn']){
  mock.get('https://'+host+'.company.com').intercept({path:'/article',method:'GET'})
   .reply(200,'<article>'+quote+'</article>',{headers:{'content-type':'text/html'}});
 }
 const result=await request('handoffImport',{...packet.package.resultTemplate,reviewed:true,result:{
  title:'跨境收款指南',intent:'核对条件',queries:['跨境收款'],outline:'## 适用范围\n'+quote+'[S1]',missing:[],
  publicReferences:['shared','learn'].map(id=>({referenceId:'item-'+id,url:'https://'+id+'.company.com/article',
    quote,materialIds:['item-shared'],authorityReason:'原文明确列明条件'}))
 }});
 assert.deepEqual(ids(result.record.evidence),['shared']);
 const edit=async(channel,canCite)=>{
  saved.sources.find(s=>s.id==='shared').channels[channel].canCite=canCite;
  saved=await request('insightsSettings',saved);
 };
 await edit('geo',true);
 assert.deepEqual((await request('task/'+selected.id)).stale,[]);
 assert.ok((await request('task/geo-task')).stale.length);
 await edit('seo',false);
 assert.ok((await request('task/'+selected.id)).stale.length);
 await request('approveOutline',{id:selected.id,revision:result.record.revision},409);
 assert.equal((await request('insights?channel=geo')).items.find(a=>a.sourceId==='shared').canCite,true);
 // Two feeds can publish the same page without sharing permissions or overwriting history.
 const feeds=['seo','geo'].map(channel=>({
  id:channel+'-feed',name:channel,type:'rss',url:'https://news.company.com/'+channel+'.xml',
  channels:{[channel]:rule(channel==='seo',2)}
 }));
 await request('insightsSettings',{...saved,sources:feeds});
 const rss='<rss><channel><item><title>同一篇指南</title><link>https://news.company.com/shared</link><pubDate>'+time+'</pubDate><description>'+quote+'</description></item></channel></rss>';
 for(const channel of ['seo','geo']){
  mock.get('https://news.company.com').intercept({path:'/'+channel+'.xml',method:'GET'})
   .reply(200,rss,{headers:{'content-type':'application/rss+xml'}});
  const run=await request('insightsRefresh',{channel});
  assert.equal(run.state,'done');
  assert.deepEqual(ids(run.details),[channel+'-feed']);
 }
 for(const channel of ['seo','geo']){
  const {items}=await request('insights?channel='+channel);
  assert.deepEqual(ids(items),[channel+'-feed']);
  assert.equal(items[0].canCite,channel==='seo');
 }
 console.log('PASS: channel settings, scoped research, writing materials, handoff evidence and permission revocation.');
}finally{
 await mf.dispose();
 await mock.close();
}
