import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {browserPlan} from '../lib/studio/browser-candidates.mjs';
import {opportunitySheet} from '../lib/studio/seo-opportunity-sheet.mjs';

const {outputFiles}=await build({entryPoints:['tests/worker.ts'],bundle:true,format:'esm',platform:'browser',write:false});
const mock=createFetchMock();
mock.disableNetConnect();
const mf=new Miniflare({
 modules:true,script:outputFiles[0].text,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock,
 bindings:{AI_URL:'https://model.example/generate',AI_MODEL:'fixture',MODEL_SETTINGS_ENCRYPTION_KEY:'a'.repeat(64)}
});
const auth={userName:'baidu-fixture-user',accessToken:'baidu-fixture-access-token'};
const settings='insightsBaiduSettings',campaign={keyword:'派安盈AI平台刷卡机会',audience:'跨境电商卖家',days:15};
const business={name:'对话式AI订阅付款',terms:['ChatGPT订阅']},comparison={name:'企业用卡',terms:['派安盈','随心付']};
const checkPrivate=value=>{
 for(const secret of Object.values(auth))assert.ok(!value.includes(secret),'Baidu credentials escaped the provider boundary');
};
async function request(path,body,expected=200,owner='owner'){
 const response=await mf.dispatchFetch('https://studio.test/api/studio/'+path,{
  method:body?'POST':'GET',headers:{'oai-authenticated-user-id':owner,
   'oai-authenticated-user-email':owner+'@example.com','Content-Type':'application/json'},
  body:body&&JSON.stringify(body)
 });
 const text=await response.text();
 checkPrivate(text);
 assert.equal(response.status,expected,path+': '+text.slice(0,300));
 return JSON.parse(text);
}

const calls=[],prompts=[];
let expansionIdeas=[];
mock.get('https://model.example').intercept({path:'/generate',method:'POST'}).reply(200,async opts=>{
 prompts.push(await new Response(opts.body).text());
 return JSON.stringify({choices:[{message:{content:JSON.stringify({ideas:[],topics:[],expansionIdeas})}}]});
}).persist();
const baidu=mock.get('https://api.baidu.com');
function intercept(service,respond){
 baidu.intercept({path:'/json/sms/service/'+service,method:'POST'}).reply(200,async opts=>{
  const {header,body}=JSON.parse(await new Response(opts.body).text());
  calls.push({service,header,body});
  return JSON.stringify(respond(body));
 }).persist();
}
const expand='KRService/getKRByQuery',measure='PvSearchFunction/getPvSearch';
intercept(expand,()=>({header:{status:0},body:{data:[
 {word:'chatgpt 订阅',PV:9999},{word:'ChatGPT续费'},{word:'CHATGPT 续费'},
 {word:'ChatGPT绑卡'},{word:'ChatGPT扣款',PV:4321},{word:'富友随心付还能用吗'}
]}}));
let deny=false;
intercept(measure,()=>deny
 ?{header:{status:1,failures:[{code:401,message:auth.accessToken}]}}
 :{header:{status:0},body:{data:[{data:[
  {keywordName:'随心付',averageMonthPv:95},{keywordName:'派安盈',averageMonthPv:11973},
  {keywordName:'chatgpt续费',averageMonthPv:0},{keywordName:'ChatGPT绑卡',averageMonthPv:'<5'},
  {keywordName:'ChatGPT订阅',averageMonthPv:997},{keywordName:'未请求的关键词',averageMonthPv:5000}
 ],errorItems:[{code:1,message:auth.userName}]}]}});

try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
  await db.exec(readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').replace(/\n/g,' '));
 const initial=await request(settings);
 const config={revision:initial.revision,apiKeys:{},marketing:{enabled:true,...auth}};
 const saved=await request(settings,config);
 assert.deepEqual(saved.marketing,{enabled:true,configured:true});
 assert.deepEqual((await request(settings)).marketing,saved.marketing);
 await request(settings,config,409);
 assert.equal((await request(settings,null,200,'other')).marketing.configured,false);
 const stored=await db.prepare("SELECT payload FROM studio_records WHERE kind='baiduKeywordSettings'").first();
 checkPrivate(stored.payload);

 const suggestions=await request('campaignSeeds',{...campaign,mode:'clusters'});
 assert.equal(suggestions.baiduMarketing,true);
 assert.equal(calls.length,0,'Recommending clusters must not consume Baidu quota');
 const report=await request('insightsResearch',{...campaign,clusters:[business,comparison]});
 assert.deepEqual(calls.map(c=>c.service),[expand,measure]);
 for(const call of calls)assert.deepEqual(call.header,auth);
 assert.equal(calls[0].body.query,'ChatGPT订阅');
 const names=call=>call.body.keywordList.map(r=>r.keywordName).sort();
 assert.deepEqual(names(calls[1]),['ChatGPT订阅','ChatGPT续费','ChatGPT绑卡','ChatGPT扣款','派安盈','随心付'].sort());
 assert.equal(report.demand.provider,'baidu-marketing');
 const rows=report.demand.keywords;
 assert.deepEqual(rows.map(r=>r.keyword).sort(),[...names(calls[1]),'富友随心付还能用吗'].sort());
 for(const [keyword,volume] of [['ChatGPT订阅',997],['ChatGPT续费',0],['ChatGPT绑卡','<5'],['派安盈',11973],['随心付',95]]){
  const metric=rows.find(r=>r.keyword===keyword).metrics.baiduMarketing;
  assert.equal(metric.keyword,keyword);
  assert.equal(metric.volume,volume);
  assert.ok(Number.isFinite(Date.parse(metric.queriedAt)));
 }
 const view=data=>Object.fromEntries(opportunityRows(data).map(r=>[r.keyword,r]));
 const by=view(report);
 assert.equal(by['ChatGPT订阅'].volume,997);
 assert.equal(by['ChatGPT续费'].volume,0);
 assert.equal(by['ChatGPT绑卡'].belowFive,true);
 assert.equal(by['ChatGPT扣款'].volume,null,'KR PV is not a monthly search volume');
 assert.equal(by['富友随心付还能用吗'].filtered,true,'An unrelated product must not be measured or recommended');
 assert.equal(by['派安盈'].planningEligible,false);
 assert.equal(by['随心付'].planningEligible,false);
 assert.equal(prompts.length,2);
 const evidence=JSON.parse(JSON.parse(prompts[1]).messages[1].content).baiduKeywordDemand.keywords;
 assert.equal(evidence.find(r=>r.keyword==='ChatGPT订阅').monthlySearchVolume,997);
 assert.ok(!prompts[1].includes('11973'),'Brand totals should not become campaign evidence');
 assert.ok(!prompts[1].includes('富友随心付还能用吗'));

 // Corrections belong to the saved study. Preserve the initial provider snapshot.
 await request('seoMeasures',{savedId:report.savedId,savedAt:report.savedAt,version:report.opportunities.version,
  changes:{entries:[{keyword:'ChatGPT订阅',volume:805,source:'手工核对',period:'2026-12'}]}});
 const reopened=(await request('insightsSavedResearch')).saved.report;
 assert.equal(view(reopened)['ChatGPT订阅'].volume,805);
 assert.equal(view(reopened)['ChatGPT订阅'].metrics.baiduMarketing.volume,997);
 assert.equal(view(reopened)['随心付'].volume,95);
 assert.equal(calls.length,2,'Saving or reopening a report should not buy another query');

 // A pure control group needs volumes, but never suggestions or model planning.
 const compare=await request('insightsResearch',{...campaign,clusters:[comparison]});
 assert.equal(calls[2].service,measure);
 assert.deepEqual(names(calls[2]),[...comparison.terms].sort());
 assert.equal(view(compare)['派安盈'].volume,11973);
 assert.deepEqual(compare.topics,[]);
 assert.equal(prompts.length,2);
 deny=true;
 const failed=await request('insightsResearch',{...campaign,clusters:[comparison]});
 assert.equal(view(failed)['派安盈'].volume,null,'An authorization failure must not create a zero or reuse stale data');
 assert.deepEqual(calls.map(c=>c.service),[expand,measure,measure,measure]);
 const retry={savedId:failed.savedId,savedAt:failed.savedAt,version:failed.opportunities.version,keywords:comparison.terms};
 await request('seoVolumes',{...retry,keywords:['不在研究中的词']},400);
 await request('seoVolumes',{...retry,version:retry.version+1},409);
 await request('seoVolumes',retry,502);
 deny=false;
 const measured=await request('seoVolumes',retry);
 assert.equal(measured.opportunities.version,retry.version+1);
 assert.equal(view({...failed,...measured})['派安盈'].volume,11973);
 assert.equal((await request('insightsSavedResearch')).baiduMarketing,true);
 await request('seoVolumes',{...retry,version:measured.opportunities.version},400);
 assert.deepEqual(calls.slice(4).map(c=>c.service),[measure,measure]);
 assert.equal(prompts.length,2,'A retry must not trigger model analysis');
 const off=await request(settings,{revision:saved.revision,marketing:{enabled:false}});
 assert.deepEqual(off.marketing,{enabled:false,configured:true});
 const on=await request(settings,{revision:off.revision,marketing:{enabled:true,userName:'',accessToken:''}});
 assert.deepEqual(on.marketing,saved.marketing);
 // Ranking is opt-in and deduplicated separately. It never supplies search volume.
 const rankedWords=[];
 mock.get('https://openapi.chinaz.net').intercept({path:/^\/v1\/1001\/baidupc_keywordtop50\?/}).reply(200,opts=>{
  rankedWords.push(new URL(opts.path,'https://openapi.chinaz.net').searchParams.get('keyword'));
  return {Result:{Ranks:[{Title:'测试页面',Url:'https://www.payoneer.cn/',RankStr:'1-4'}]}};
 }).persist();
 await request(settings,{revision:on.revision,apiKeys:{baidupc_keywordtop50:'fixture'}});
 const ranked=await request('insightsResearch',{...campaign,clusters:[{...business,terms:['ChatGPT订阅','Claude订阅']},comparison]});
 assert.equal(ranked.demand.serp.queryCount,rankedWords.length);
 assert.ok(rankedWords.length>=2&&rankedWords.length<=8);
 assert.equal(new Set(rankedWords).size,rankedWords.length);
 assert.ok(!rankedWords.some(k=>comparison.terms.includes(k)||k.includes('富友')));
 assert.equal(view(ranked)['ChatGPT订阅'].rank,4);
 assert.equal(view(ranked)['ChatGPT订阅'].volume,997);
 assert.deepEqual(calls.slice(-3).map(c=>c.service),[expand,expand,measure]);
 // Submit browser observations while both marketing and ranking credentials
 // exist. Neither missing fields nor malformed inputs may trigger an API retry.
 const paidBefore=calls.length,rankBefore=rankedWords.length;
 const clusters=[business,comparison];
 const input={topic:campaign.keyword,clusters,brand:suggestions.researchBrand};
 const expansions=[{seed:'ChatGPT订阅',keywords:['CHATGPT 订阅','ChatGPT续费','chatgpt 续费','ChatGPT绑卡','ChatGPT扣款','富友随心付还能用吗']}];
 const volumes=[{keyword:'随心付',volume:95},{keyword:'派安盈',volume:11973},
  {keyword:'ChatGPT续费',volume:0},{keyword:'ChatGPT绑卡',volume:'<5'},
  {keyword:'chatgpt订阅',volume:800,rank:1,queriedAt:'invalid',transport:'api'}];
 const browserResearch={expansions,volumes};
 assert.deepEqual(browserPlan(input).seeds,['ChatGPT订阅']);
 const plan=browserPlan({...input,expansions});
 assert.deepEqual(plan.words.sort(),names(calls[1]));
 const generic=browserPlan({...input,clusters:[{name:'AI平台订阅与付款',terms:['AI订阅']}],
  expansions:[{seed:'AI订阅',keywords:['ai自瞄购买','如何购买ai域名','.ai域名如何购买','ChatGPT订阅']}]});
 assert.deepEqual(generic.words.sort(),['AI订阅','ChatGPT订阅']);
 for(const bad of [null,{},false,{expansions,volumes:[]},{expansions:[],volumes},
  {expansions:[{seed:'随心付',keywords:[]}],volumes},
  {expansions:[{seed:'ChatGPT订阅',keywords:Array(51).fill('ChatGPT扣款')}],volumes},
  {expansions:[{seed:'ChatGPT订阅',keywords:['ChatGPT\n扣款']}],volumes},
  {expansions,volumes:[{keyword:'富友随心付还能用吗',volume:9000}]},
  {expansions,volumes:[{keyword:'chat gpt订阅',volume:1234}]},
  {expansions,volumes:[...volumes,{keyword:'ChatGPT订阅',volume:999}]},
  ...[-1,0.25,1e13,null,'0','/','<10'].map(volume=>({expansions,volumes:[{keyword:'随心付',volume}]}))])
   await request('insightsResearch',{...campaign,clusters,browserResearch:bad},400);
 assert.equal(rankedWords.length,rankBefore);
 await request('insightsResearch',{...campaign,clusters,keywordSource:'browser'},400);
 await request('insightsResearch',{...campaign,clusters,browserResearch,keywordSource:'baidu-marketing'},400);
 await request('insightsResearch',{...campaign,clusters,keywordSource:'chinaz'},409);
 const manual=await request('insightsResearch',{...campaign,clusters,keywordSource:'manual'});
 assert.equal(manual.demand.provider,'manual');
 assert.equal(manual.demand.state,'skipped','Old manual clients may still fill in the table later');
 const period='2026-12',entries=[
  {keyword:'派安盈',volume:11973},{keyword:'Claude订阅',volume:0},{keyword:'Cursor订阅',volume:'<5'},
  {keyword:'chatgpt订阅',volume:800,source:'forged',averageRank:1,selected:false}
 ];
 const byHand={...campaign,keywordSource:'manual',manualVolumes:{period,entries},
  clusters:[{...business,terms:['ChatGPT订阅','Claude订阅','Cursor订阅','Midjourney订阅']},comparison]};
 const beforeManual=prompts.length;
 for(const bad of [null,{},false,{period,entries:[]},{period:'2026-13',entries},{period:'2026-2',entries},
  {period,entries:[{keyword:'Chat GPT订阅',volume:10}]},{period,entries:[{keyword:'无关词',volume:10}]},
  {period,entries:[...entries,{keyword:'ChatGPT订阅',volume:10}]},
  ...[-1,0.25,1e13,null,'0','/','<10'].map(volume=>({period,entries:[{keyword:'ChatGPT订阅',volume}]}))])
   await request('insightsResearch',{...byHand,manualVolumes:bad},400);
 for(const conflict of [{keywordSource:'browser'},{keywordSource:'chinaz'},{keywordSource:'baidu-marketing'},
  {keywordSource:undefined},{clusters:undefined},{browserResearch},{keywordFile:{}},{expand:'Claude订阅'},{feedback:'重新分析'}])
   await request('insightsResearch',{...byHand,...conflict},400);
 assert.equal(prompts.length,beforeManual,'Reject bad manual data before model analysis');
 const control=await request('insightsResearch',{...byHand,clusters:[comparison],manualVolumes:{period,entries:[entries[0]]}});
 assert.equal(view(control)['派安盈'].volume,11973);
 assert.deepEqual(control.topics,[]);
 assert.equal(prompts.length,beforeManual,'Brand-only comparisons must not trigger planning');
 const defaults=await request('seoForecastSettings');
 const configured={...defaults.settings,scenario:{ctr:20,uv:80}};
 await request('seoForecastSettings',{revision:defaults.revision,settings:configured});
 const pasted=await request('insightsResearch',byHand);
 assert.equal(prompts.length,beforeManual+1);
 assert.equal(pasted.demand.provider,'manual');
 assert.deepEqual(pasted.opportunities.settings,configured);
 const manualView=view(pasted),chat=manualView['ChatGPT订阅'];
 assert.deepEqual(chat.entry,{keyword:'ChatGPT订阅',volume:800,source:'百度关键词规划师·手动录入',period});
 assert.equal(chat.targetUV,128);
 assert.equal(chat.forecastUV,null);
 assert.equal(chat.rank,null);
 assert.equal(chat.automatic,false);
 assert.equal(manualView['Claude订阅'].volume,0);
 assert.equal(manualView['Cursor订阅'].belowFive,true);
 assert.equal(manualView['Midjourney订阅'].volume,null);
 assert.equal(pasted.researchBasis.positiveMetricKeywords,2);
 assert.equal(pasted.researchBasis.zeroMetricKeywords,1);
 assert.equal(pasted.researchBasis.missingMetricKeywords,2);
 const manualEvidence=()=>Object.fromEntries(JSON.parse(JSON.parse(prompts.at(-1)).messages[1].content)
  .baiduKeywordDemand.keywords.map(row=>[row.keyword,row]));
 const measuredByHand=manualEvidence();
 const manualPrompt=JSON.parse(JSON.parse(prompts.at(-1)).messages[1].content);
 assert.deepEqual(manualPrompt.campaign.seeds.sort(),Object.keys(measuredByHand).sort());
 assert.ok(!manualPrompt.campaign.clusters.some(c=>c.terms.includes('Midjourney订阅')));
 assert.deepEqual(Object.keys(measuredByHand).sort(),['ChatGPT订阅','Claude订阅','Cursor订阅']);
 assert.equal(measuredByHand['ChatGPT订阅'].monthlySearchVolume,800);
 assert.equal(measuredByHand['ChatGPT订阅'].measuredAt,period);
 assert.equal(measuredByHand['ChatGPT订阅'].opportunity.targetUV,128);
 assert.equal(measuredByHand['Claude订阅'].monthlySearchVolume,0);
 assert.equal(measuredByHand['Cursor订阅'].monthlySearchVolume,'<5');
 assert.ok(!prompts.at(-1).includes('11973'));
 const savedManual=(await request('insightsSavedResearch')).items.find(r=>r.id===pasted.savedId);
 assert.deepEqual(savedManual.report.opportunities,pasted.opportunities);
 const manualRef={savedId:pasted.savedId,savedAt:pasted.savedAt};
 const corrections=pasted.opportunities.entries.map(r=>r.keyword==='ChatGPT订阅'?{...r,volume:400,averageRank:15,currentUV:10}:r);
 await request('seoMeasures',{...manualRef,version:0,changes:{entries:corrections,settings:defaults.settings}});
 const updatedManual=await request('insightsResearch',{...campaign,...manualRef,seeds:pasted.campaign.seeds,feedback:'按最新数据规划'});
 const corrected=manualEvidence()['ChatGPT订阅'];
 assert.equal(corrected.monthlySearchVolume,400);
 assert.equal(corrected.opportunity.targetUV,34);
 assert.equal(corrected.opportunity.forecastUV,23);
 assert.equal(corrected.opportunity.gain,16);
 assert.deepEqual(updatedManual.opportunities.entries,corrections);
 assert.equal(calls.length,paidBefore,'Pasting and revising results must not invoke paid APIs');
 assert.equal(rankedWords.length,rankBefore);
 expansionIdeas=['Claude订阅'];
 const browser=await request('insightsResearch',{...campaign,clusters,browserResearch,keywordSource:'browser'});
 assert.equal(browser.demand.transport,'browser');
 assert.equal(browser.demand.volumeLookup.transport,'browser');
 assert.equal(browser.demand.volumeLookup.requested,6);
 assert.equal(browser.demand.volumeLookup.missing,1);
 const web=view(browser),snapshot=web['ChatGPT订阅'].metrics.baiduMarketing;
 assert.equal(snapshot.transport,'browser');
 assert.ok(Number.isFinite(Date.parse(snapshot.queriedAt)));
 assert.equal(web['ChatGPT订阅'].volume,800);
 assert.equal(web['ChatGPT订阅'].rank,4);
 assert.ok(rankedWords.length>rankBefore);
 assert.equal(web['ChatGPT续费'].volume,0);
 assert.equal(web['ChatGPT绑卡'].belowFive,true);
 assert.equal(web['ChatGPT扣款'].volume,null);
 assert.equal(web['富友随心付还能用吗'].filtered,true);
 assert.equal(web['派安盈'].planningEligible,false);
 assert.ok(!prompts.at(-1).includes('11973'));
 assert.match(prompts.at(-1),/浏览器/);
 assert.doesNotMatch(prompts.at(-1),/智能匹配/);
 const csv=new TextDecoder().decode(opportunitySheet(Object.values(web)));
 assert.match(csv,/百度关键词规划师·浏览器/);
 assert.doesNotMatch(csv,/智能匹配/);
 const savedRef={savedId:browser.savedId,savedAt:browser.savedAt};
 const edited=await request('seoMeasures',{...savedRef,version:browser.opportunities.version,
  changes:{entries:[{keyword:'ChatGPT订阅',volume:400,source:'手工核对',period:'2026-12'}]}});
 const refill={...savedRef,version:edited.opportunities.version,keywords:['ChatGPT扣款'],
  browserResearch:{expansions:[],volumes:[{keyword:'chatgpt扣款',volume:38}]}};
 await request('seoVolumes',{...refill,browserResearch:{...refill.browserResearch,expansions}},400);
 await request('seoVolumes',{...refill,keywordSource:'browser',browserResearch:undefined},400);
 await request('seoVolumes',{...refill,browserResearch:{expansions:[],volumes:[{keyword:'派安盈',volume:9000}]}},400);
 await request('seoVolumes',{...refill,keywords:['ChatGPT订阅']},400);
 const filled=await request('seoVolumes',refill);
 await request('seoVolumes',refill,409);
 assert.equal(filled.demand.volumeLookup.transport,'browser');
 assert.equal(view({...browser,...filled})['ChatGPT扣款'].volume,38);
 const extra=[{seed:'Claude订阅',keywords:['ChatGPT订阅','Claude续费']}];
 const next=browserPlan({...input,clusters:browser.campaign.clusters,expand:'Claude订阅',previous:filled.demand,expansions:extra});
 assert.deepEqual(next.seeds,['Claude订阅']);
 assert.ok(!next.words.includes('ChatGPT订阅'),'Existing volume snapshots must not be queried again');
 const extension={...campaign,...savedRef,seeds:browser.campaign.seeds,expand:'Claude订阅',
  browserResearch:{expansions:extra,volumes:next.words.map(keyword=>({keyword,volume:71}))}};
 await request('insightsResearch',{...extension,browserResearch},400);
 const expanded=await request('insightsResearch',extension);
 assert.equal(view(expanded)['ChatGPT订阅'].volume,400);
 assert.deepEqual(view(expanded)['ChatGPT订阅'].metrics.baiduMarketing,snapshot);
 assert.equal(view(expanded)['ChatGPT扣款'].volume,38);
 assert.equal(view(expanded)['Claude订阅'].volume,71);
 assert.deepEqual(expanded.demand.serp,browser.demand.serp);
 assert.equal(expanded.demand.expansions.at(-1).transport,'browser');
 // A second user has no Baidu credentials. Comparison-only browser runs can
 // still record a partial set without invoking the planner or a ranking API.
 const beforeCompare=prompts.length;
 const comparisonReport=await request('insightsResearch',{...campaign,clusters:[comparison],
  browserResearch:{expansions:[],volumes:[{keyword:'随心付',volume:0}]}},200,'other');
 assert.equal(view(comparisonReport)['随心付'].volume,0);
 assert.equal(view(comparisonReport)['派安盈'].volume,null);
 assert.equal(prompts.length,beforeCompare);
 assert.equal(calls.length,paidBefore,'Browser research must never trigger paid marketing API calls');
 prompts.forEach(checkPrivate);
 console.log('Baidu API, browser and manual volume research, provenance, ranking, corrections and comparison-only research passed.');
}finally{await mf.dispose();}
