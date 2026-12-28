import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {build} from 'esbuild';

const manifest=JSON.parse(readFileSync('extension/baidu-planner/manifest.json','utf8'));
const worker=readFileSync('extension/baidu-planner/'+manifest.background.service_worker,'utf8');
const id=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32)
 .replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)));
const {outputFiles}=await build({entryPoints:['components/baidu-planner.ts'],platform:'browser',
 bundle:true,globalName:'bridge',format:'iife',write:false});
const sender={origin:'https://stage.tianna.net.cn',frameId:0,tab:{id:7}};
const planner={id:17,url:'https://qingge.baidu.com/ad/toolsCenter/kr/'};
const event=()=>({addListener(cb){this.emit=cb;}});

// Run the real browser bundle and MV3 worker on opposite ends of async ports.
// Only the Chrome transport and Baidu page responses are simulated.
function ports(name,source){
 const pair=[0,1].map(()=>({name,sender:source,onMessage:event(),onDisconnect:event()}));
 let closed=false;
 pair.forEach((port,i)=>{
  const peer=pair[1-i];
  port.postMessage=data=>queueMicrotask(()=>{if(!closed)peer.onMessage.emit(structuredClone(data));});
  port.disconnect=()=>{
   if(!closed)queueMicrotask(()=>peer.onDisconnect.emit?.());
   closed=true;
  };
 });
 return pair;
}
function session(){
 const store={},queries=[],onClicked=event(),onRemoved=event(),onConnectExternal=event();
 const mock={source:sender,queries,click:tab=>onClicked.emit(tab),remove:()=>onRemoved.emit(planner.id)};
 const runtime={connect(extension,{name}){
  assert.equal(extension,id);
  const [page,port]=ports(name,mock.source);
  onConnectExternal.emit(port);
  return page;
 }};
 let mode='expand',active=sender.tab.id;
 const chrome={
  runtime:{onConnectExternal},storage:{session:{
   async set(data){Object.assign(store,data);},async get(){return store;},async remove(k){delete store[k];}
  }},
  action:{onClicked,async setBadgeText(){},async setBadgeBackgroundColor(){},async setTitle(){}},
  tabs:{onRemoved,async get(tab){return {active:active===tab};},async update(tab){active=tab;},
   async sendMessage(tab,message){
    assert.equal(tab,planner.id);
    if(message.type==='select')mode=message.mode;
    return {ready:true,mode};
   },
   connect(tab,{name}){
    assert.equal(tab,planner.id);
    assert.equal(name,'payo-query-v1');
    const [channel,page]=ports(name);
    page.onMessage.addListener(msg=>{
     assert.equal(msg.mode,mode);
     queries.push(msg);
     mock.respond(msg,page);
    });
    return channel;
   }
  }
 };
 const globals={setTimeout,clearTimeout,DOMException,AbortController,URL,TextEncoder};
 runInNewContext(worker,{...globals,chrome});
 const api=runInNewContext(outputFiles[0].text+';bridge',{...globals,window:{chrome:{runtime}}});
 return Object.assign(mock,api);
}

test('only an explicitly paired planner and the Stage top-level page may communicate',async()=>{
 assert.deepEqual(manifest.externally_connectable.matches,[sender.origin+'/*']);
 const app=session();
 await app.click({id:12,url:'https://qingge.baidu.com/ad/toolsCenter/kr-other'});
 assert.equal(await app.plannerStatus(),'disconnected');
 await app.click(planner);
 for(const invalid of [{frameId:4},{origin:sender.origin+'.example'},{id:'another-extension'}]){
  app.source={...sender,...invalid};
  assert.equal(await app.plannerStatus(),'missing');
 }
 app.source=sender;
 assert.equal(await app.plannerStatus(),'ready');
 await app.remove();
 assert.equal(await app.plannerStatus(),'disconnected');
 assert.deepEqual(app.queries,[]);
});

test('expand per seed then measure a screened, deduplicated list including comparison-only keywords',async()=>{
 const app=session(),steps=[];
 await app.click(planner);
 const suggestions={'ChatGPT订阅':['ChatGPT续费','富友随心付还能用吗'],'Claude订阅':['Claude续费','ChatGPT续费']};
 app.respond=({mode,words},page)=>page.postMessage({rows:mode==='expand'?
  suggestions[words[0]].map(keyword=>({keyword})):
  words.toReversed().map(keyword=>({keyword,volume:keyword==='ChatGPT订阅'?'<5':0}))});
 const clusters=[{name:'对话式AI订阅付款',terms:Object.keys(suggestions)},{name:'企业用卡',terms:['派安盈','随心付']}];
 const result=await app.runPlanner({topic:'派安盈AI平台刷卡机会',clusters,signal:new AbortController().signal,
  onProgress:message=>steps.push(message)});
 assert.deepEqual(result.expansions,Object.entries(suggestions).map(([seed,keywords])=>({seed,keywords})));
 assert.deepEqual(app.queries.slice(0,2).map(q=>q.words),[['ChatGPT订阅'],['Claude订阅']]);
 assert.equal(app.queries.length,3);
 assert.deepEqual(app.queries[2].words.sort(),['ChatGPT订阅','Claude订阅','派安盈','随心付','ChatGPT续费','Claude续费'].sort());
 assert.equal(result.volumes.find(v=>v.keyword==='ChatGPT订阅').volume,'<5');
 assert.equal(result.volumes.find(v=>v.keyword==='Claude订阅').volume,0);
 assert.ok(steps.some(s=>s.includes('拓词'))&&steps.some(s=>s.includes('月均搜索量')));
});

test('volume-only batches stop on a challenge, never replay, and allow an explicit retry',async()=>{
 const app=session(),words=Array.from({length:41},(_,i)=>'AI工具'+i);
 await app.click(planner);
 const run=()=>app.queryPlannerVolumes(words,new AbortController().signal,()=>{});
 app.respond=({words},page)=>page.postMessage(app.queries.length===2?{error:'请完成验证'}:
  {rows:words.map(keyword=>({keyword,volume:7}))});
 await assert.rejects(run(),/请完成验证/);
 assert.deepEqual(app.queries.map(q=>q.words.length),[20,20]);
 const result=await run();
 assert.deepEqual(app.queries.slice(2).map(q=>q.words.length),[20,20,1]);
 assert.deepEqual(result.volumes.map(v=>v.keyword),words);
});

test('cancel disconnects the active query and prevents any subsequent batch',async()=>{
 const app=session(),controller=new AbortController(),closed=Promise.withResolvers();
 await app.click(planner);
 app.respond=(_,page)=>{
  page.onDisconnect.addListener(closed.resolve);
  controller.abort();
 };
 const pending=app.queryPlannerVolumes(Array(21).fill('关键词'),controller.signal,()=>{});
 await assert.rejects(pending,{name:'AbortError'});
 await closed.promise;
 assert.equal(app.queries.length,1);
});
