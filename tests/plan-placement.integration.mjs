import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {propose} from '../lib/studio/content-plan.ts';

const {outputFiles}=await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',write:false});
const mock=createFetchMock();
mock.disableNetConnect();
const mf=new Miniflare({
  modules:true,script:outputFiles[0].text,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock
});
async function request(path,body,expected=200){
  const response=await mf.dispatchFetch('https://studio.test/api/studio/'+path,{
    method:'POST',headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.com','Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  const text=await response.text();
  assert.equal(response.status,expected,path+': '+text.slice(0,300));
  return JSON.parse(text);
}
try{
  const db=await mf.getD1Database('DB');
  for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
    await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
  const insert=(id,kind,payload,state='ready')=>db.prepare('INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,?,?,?,1,?,?,?)')
    .bind(id,kind,'owner',state,JSON.stringify(payload),new Date().toISOString(),new Date().toISOString()).run();
  const keyword='派安盈AI平台刷卡机会',savedAt='2026-12-28T00:00:00Z';
  const seeds=['ChatGPT订阅','OpenAI API充值','AI订阅'];
  const titles=['ChatGPT等主流AI工具订阅付款全解：企业如何高效绑卡与支付','技术企业如何合规充值OpenAI API等模型平台？一用企业卡提升用量管理','派安盈AI平台刷卡机会：AI订阅是什么？适用场景与常见问题'];
  const report={
    campaign:{topic:keyword,seeds},
    opportunities:{entries:seeds.map((keyword,i)=>({keyword,selected:true,volume:[997,62,197][i],period:'2026-12',source:'百度关键词规划师·手动录入'}))},
    demand:{provider:'manual',state:'available',keywords:seeds.map(keyword=>({keyword,fit:{grade:'A'}}))},
    topics:titles.map((title,i)=>({title,recommendedKeyword:seeds[i]}))
  };
  await insert('document','document',{name:'产品.md',hash:'fixture'});
  await insert('chunk','chunk',{title:keyword,body:keyword+'的订阅场景',docId:'document',docRevision:1,purpose:'fact',risks:[],order:0},'approved');
  const {items:supportSnapshots}=await request('writingSupport',{keyword});
  assert.equal(supportSnapshots.length,1);
  const ref={id:'campaign',savedAt,version:''};
  await insert(ref.id,'insightsResearchSaved',{keyword,savedAt,report},'saved');
  const planning=await request('seoInventory',{});
  const plan=propose({...report,planning},keyword,[-1]);
  assert.equal(plan.items.filter(a=>a.included).length,3);
  const first=await request('saveContentPlan',{...ref,plan});
  const saved=async()=>JSON.parse((await db.prepare('SELECT payload FROM studio_records WHERE id=?').bind(ref.id).first()).payload);
  assert.deepEqual((await saved()).contentPlan.items.map(a=>a.placement.mode),['新增','新增','新增']);
  const {board}=await request('seoBoardCreate',{...ref,version:first.version,supportSnapshots});
  assert.deepEqual(board.items.map(w=>w.mode),['新增','新增','新增']);

  const url='https://www.payoneer.cn/blogs/a/',other='https://www.payoneer.cn/blogs/b/';
  await insert('insights-settings:owner','insightsSettings',{sources:[{enabled:true,type:'website',id:'cn',url:'https://www.payoneer.cn/'}]});
  await insert('first','insightArticle',{title:titles[0],url,sourceId:'cn'});
  await insert('other','insightArticle',{title:titles[0],url:other,sourceId:'cn'});
  const latest={...ref,version:first.version};
  await request('seoBoardCreate',{...latest,supportSnapshots},400);
  await request('saveContentPlan',{...latest,plan},400);
  assert.equal((await saved()).planVersion,first.version);
  plan.items[0].placement={mode:'保留',url:other};
  const next=await request('saveContentPlan',{...latest,plan});
  const updated=await request('seoBoardCreate',{...ref,version:next.version,supportSnapshots});
  assert.deepEqual(updated.board.items.map(w=>w.mode),['保留','新增','新增']);
  assert.equal(updated.board.items[0].url,other);
  console.log('PASS: manual research → D1 save → board, stale index rejection, matching page conflict and explicit retention.');
}finally{
  await mf.dispose();
}
