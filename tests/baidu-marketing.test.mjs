import test from 'node:test';
import assert from 'node:assert/strict';
import {expandBaidu,measureBaidu} from '../lib/studio/baidu-marketing.mjs';

const auth={userName:'mock-user',accessToken:'mock-access-token'};
const json=body=>Response.json(body);
const metrics=result=>result.volumes.map(({keyword,volume})=>[keyword,volume]);

test('one KR query per seed; API suggestions are not monthly measurements',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>json({header:{status:0},body:{data:[
  {word:'AI API',PV:888,pcPV:100},{word:'aiapi'},{word:'随心付'},{word:''},{word:123}
 ]}}));
 await assert.rejects(expandBaidu(auth,'x'.repeat(65)),/64/);
 const result=await expandBaidu(auth,'AI订阅');
 assert.deepEqual(result.keywords,[{keyword:'AI API'},{keyword:'随心付'}]);
 assert.equal(mock.mock.callCount(),1);
 const [url,options]=mock.mock.calls[0].arguments;
 assert.equal(url,'https://api.baidu.com/json/sms/service/KRService/getKRByQuery');
 assert.equal(options.redirect,'manual');
 assert.equal(options.method,'POST');
 assert.deepEqual(JSON.parse(options.body),{header:auth,body:{
  query:'AI订阅',seedFilter:{device:0,maxNum:50,removeDuplicate:false}
 }});
});

test('SDK response: key by normalized name, never by result order or estimates',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>json({header:{status:'0'},body:{data:[
  {data:[
   {keywordName:'随心付',averageMonthPv:0,show:12},{keywordName:'派安盈随心付',averageMonthPv:'<5'},
   {keywordName:'aiapi',averageMonthPv:'197'},{keywordName:'意外返回',averageMonthPv:100},
   {keywordName:'AI付款',click:9,pv:20,averageMonthPvPc:9,averageMonthPvMobile:11},
   {keywordName:'未实际预估',averageMonthPv:900}
  ],actualWordList:['AI API','随心付','派安盈随心付','AI付款'],errorItems:[{message:'private'}]},
  {data:[{keywordName:'派安盈',averageMonthPv:11973}]}
 ]}}));
 const names=['派安盈','随心付','AI API','派安盈随心付','AI付款','未实际预估'];
 const result=await measureBaidu(auth,[...names,'aiApi','ＡＩ API','重'.repeat(21)]);
 assert.deepEqual(metrics(result),[['派安盈',11973],['随心付',0],['AI API',197],['派安盈随心付','<5']]);
 assert.equal(result.requested,6);
 assert.equal(result.skipped,1);
 assert.equal(result.missing,2);
 assert.equal(result.failures.length,1);
 assert.doesNotMatch(JSON.stringify(result),/private/);
 const [url,options]=mock.mock.calls[0].arguments;
 assert.equal(url,'https://api.baidu.com/json/sms/service/PvSearchFunction/getPvSearch');
 assert.deepEqual(JSON.parse(options.body),{header:auth,body:{bidWordSource:'wordList',device:0,
  keywordList:names.map(keywordName=>({keywordName,matchType:2,phraseType:3}))}});
});

test('portal, wrapped and flat volume results preserve unknown versus zero',async t=>{
 const rows=[null,'',false,-1,0.4,'1e3',{},0].map((averageMonthPv,i)=>({keywordName:'词'+i,averageMonthPv}));
 const forms=[{data:{data:rows}},{body:{data:{data:rows}}},{body:{data:rows}},{body:{data:[]}}];
 t.mock.method(globalThis,'fetch',async()=>json(forms.shift()));
 while(forms.length){
  const result=await measureBaidu(auth,rows.map(row=>row.keywordName));
  assert.deepEqual(metrics(result),forms.length?[['词7',0]]:[]);
  assert.equal(result.missing,forms.length?7:8);
 }
});

test('1000-word batches, 40-byte boundaries, partial failure and no secret leakage',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async(_url,options)=>{
  const {keywordList}=JSON.parse(options.body).body;
  if(keywordList.length===1000)throw Error(auth.accessToken);
  return json({body:{data:keywordList.map(({keywordName})=>({keywordName,averageMonthPv:12}))}});
 });
 // Count a supplementary CJK code point once, not as two UTF-16 code units.
 const word='字'.repeat(18)+'𠀀a1';
 const result=await measureBaidu(auth,[...Array.from({length:1000},(_,i)=>String(i)),word,word+'b']);
 assert.equal(mock.mock.callCount(),2);
 assert.equal(result.requested,1001);
 assert.equal(result.missing,1000);
 assert.equal(result.skipped,1);
 assert.deepEqual(metrics(result),[[word,12]]);
 assert.equal(result.failures.length,1);
 assert.ok(!JSON.stringify(result).includes(auth.accessToken));
 await measureBaidu(auth,[word+'b']);
 assert.equal(mock.mock.callCount(),2);
});

test('HTTP, malformed JSON and provider errors cannot produce misleading metrics or leak headers',async t=>{
 const denied={body:{data:[{word:'错误',keywordName:'错误',averageMonthPv:123}]}};
 const replies=[
  ()=>new Response(auth.accessToken,{status:403}),
  ()=>new Response(auth.accessToken),
  ()=>json({...denied,header:{status:1,desc:auth.accessToken}}),
  ()=>json({...denied,header:{status:0,failures:[{code:auth.accessToken,message:auth.accessToken}]}})
 ];
 const mock=t.mock.method(globalThis,'fetch',async()=>replies[0]());
 while(replies.length){
  const result=await measureBaidu(auth,['错误']);
  assert.deepEqual(result.volumes,[]);
  assert.equal(result.failures.length,1);
  assert.ok(!JSON.stringify(result).includes(auth.accessToken));
  await assert.rejects(expandBaidu(auth,'示例'),e=>!e.message.includes(auth.accessToken));
  replies.shift();
 }
 assert.equal(mock.mock.callCount(),8);
});
