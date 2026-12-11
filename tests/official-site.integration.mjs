import {worldFirst1688Paths} from '../lib/studio/worldfirst-pages.mjs';
import {Miniflare,createFetchMock} from 'miniflare';import {build} from 'esbuild';import {mkdirSync,readdirSync,readFileSync} from 'node:fs';import assert from 'node:assert/strict';
mkdirSync('.sites-runtime/tests',{recursive:true});await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'.sites-runtime/tests/official-flow.mjs'});const mock=createFetchMock();mock.disableNetConnect();const mf=new Miniflare({modules:true,scriptPath:'.sites-runtime/tests/official-flow.mjs',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock});
async function req(path,body,owner='owner',extra={}){const r=await mf.dispatchFetch('https://studio.test/api/studio/'+path,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':owner,'oai-authenticated-user-email':'owner@example.com',...extra,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
try {
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))
  await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
 const root='https://www.worldfirst.com.cn',site=mock.get(root);
 const paths=Array.from({length:25},(_,i)=>'/content/articles/guide-'+i);
 paths[24]='/content/articles/1688buyersolution/guide';
 const reply=(path,body)=>site.intercept({path,method:'GET'}).reply(200,body).persist();
 reply('/cn/','<html><title>官网</title></html>');
 reply('/robots.txt','User-agent: *');
 reply('/sitemap.xml','<urlset/>');
 reply('/content/sitemap.xml','<urlset>'+paths.map(p=>'<url><loc>'+root+p+'</loc></url>').join('')+'</urlset>');
 site.intercept({path:paths[0],method:'GET'}).reply(503,'稍后重试');
 for(const path of paths)reply(path,'<title>跨境宝指南</title><article>使用万里汇余额在1688跨境直采中向供应商付款。</article>');
 for(const path of worldFirst1688Paths)reply(path,'<title>万里汇服务</title><div>通过万里汇在1688支付跨境采购货款。</div>');
 assert.equal(new Set(worldFirst1688Paths).size,16);
 const source={id:'wf',name:'万里汇官网',url:root+'/cn/',type:'website',enabled:true};
 const save=await req('insightsSettings',{sources:[source],revision:0,weeklyEnabled:false,defaultDays:15});
 assert.equal(save.status,200,JSON.stringify(save));
 const collect=async(expected='done')=>{const run=await req('insightsRefresh',{});assert.equal(run.data.state,expected,JSON.stringify(run));};
 const one=worldFirst1688Paths[0];
 const existing={url:root+one,title:'已入库的指南',content:'1688采购的最新正文',sourceId:'wf',sourceType:'website'};
 await db.prepare("INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,'insightArticle','owner','collected',1,?,?,?)").bind('one-page-test',JSON.stringify(existing),'2026-12-11','2026-12-11').run();
 const browser='insights?view=seo-browser&q=1688&days=180&includeGuides=1';
 const result=await req(browser);
 assert.equal(result.data.total,16);
 assert.equal(new Set(result.data.items.map(item=>item.url)).size,16);
 assert.ok(result.data.items.every(item=>item.content.includes('1688')));
 assert.equal(result.data.items.find(item=>item.url===existing.url).content,existing.content);
 assert.equal(result.data.items.filter(item=>item.snapshotDate).length,15);
 assert.equal((await req(browser,undefined,'other')).data.total,0);
 await db.prepare("DELETE FROM studio_records WHERE id='one-page-test'").run();
 const initial=await req('insightsRefresh',{});
 assert.equal(initial.status,200);
 const summary=await req('insightsSiteStatus?source=wf');
 assert.equal(summary.data.required.filter(row=>row.state==='已入库').length,16);
 for(const path of worldFirst1688Paths){
  const checked=await req('insightsSiteStatus?source=wf&url='+encodeURIComponent(root+path));
  assert.equal(checked.data.rows[0].state,'已入库',path);
 }
 const targeted=await req('insightsRefresh',{officialKeyword:'1688'});
 assert.equal(targeted.status,200,JSON.stringify(targeted));
 assert.equal(initial.data.details[0].state,'partial');
 const firstHits=await req('insights?days=180&q=1688&includeGuides=1');
 assert.ok(firstHits.data.items.some(item=>item.url===root+paths[24]),JSON.stringify(firstHits));

 const lookup='insightsSiteStatus?source=wf&url='+encodeURIComponent(root+paths[0]);
 assert.equal((await req(lookup)).data.rows[0].state,'已入库');
 let status=(await req('insightsSiteStatus?source=wf')).data;
 assert.ok(status.total>=16&&status.total<=41,JSON.stringify(status));

 await collect();
 assert.equal((await req(lookup)).data.rows[0].state,'已入库');
 await collect();
 status=(await req('insightsSiteStatus?source=wf&url='+encodeURIComponent(root+paths[24]))).data;
 assert.equal(status.total,41);assert.equal(status.rows[0].state,'已入库');
 const search='insights?days=15&q='+encodeURIComponent('1688跨境直采');
 assert.equal((await req(search)).data.total,0);
 assert.equal((await req(search+'&includeGuides=1')).data.total,37);
 assert.equal((await req('insightsSiteStatus?source=wf&url='+encodeURIComponent(root+'/missing'))).data.rows[0].state,'尚未发现');
 console.log('PASS: 官网分批续采、跨目录站点地图、库存去重、网址诊断和文档时间筛选');
}finally{await mf.dispose();await mock.close();}
