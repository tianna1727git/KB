import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {recommendClusters} from '../lib/studio/research-clusters.mjs';
import {clusterScope,selectClusters} from '../lib/studio/cluster-selection.mjs';
import {brandIndex,defaults} from '../lib/studio/brands.mjs';
import {fetchChinazResearchData} from '../lib/studio/insights-api.mjs';

const topic='派安盈AI平台刷卡机会';
const clusters=[
 {name:'派安盈随心付与AI订阅',product:'随心付解决方案',terms:['派安盈随心付','随心付','派安盈随心付怎么订阅AI工具']},
 {name:'对话式AI订阅付款',product:'AI平台支付',terms:['ChatGPT订阅','ChatGPT Plus订阅','Claude订阅']}
];
const campaign={topic,seeds:['派安盈随心付','ChatGPT订阅'],clusters};
const data=['派安盈随心付卡','chatgpt plus订阅服务怎么订阅','chatgpt plus订阅服务',
 'chatgpt在中国市场订阅量','AI我们无法验证您的订阅状态','chatgpt订阅','如何取消ChatGPT订阅','Claude订阅怎么付款'];
const demand={keywords:data.map(keyword=>({keyword,seeds:campaign.seeds}))};

test('old campaigns show actual short terms before unmeasured variants, keeping original identifiers',()=>{
 const rows=opportunityRows({campaign,demand});
 const get=k=>rows.find(r=>r.keyword===k);
 assert.deepEqual(rows.filter(r=>r.core).map(r=>r.displayKeyword),['ChatGPT订阅','Claude订阅','派安盈','随心付']);
 assert.equal(get('chatgpt订阅').product.title,'AI平台支付');
 for(const word of ['派安盈随心付','派安盈随心付卡','派安盈随心付怎么订阅AI工具'])
  assert.equal(get(word).parentKeyword,'随心付');
 for(const term of [data[1],data[2],data[6],'ChatGPT Plus订阅'])assert.equal(get(term).parentKeyword,'chatgpt订阅');
 assert.equal(get(data[7]).parentKeyword,'Claude订阅');
 assert.deepEqual(rows.filter(r=>r.filtered).map(r=>r.keyword),data.slice(3,5));
 assert.ok(get('随心付').reviewOnly);
 assert.ok(!rows.some(r=>r.selected));
});

test('variant volumes, rankings and explicit choices stay separate; a popular question cannot auto-select its family',()=>{
 const rows=opportunityRows({campaign,demand,opportunities:{
  entries:[{keyword:data[1],volume:8000,currentUV:0},{keyword:data[2],selected:true,volume:'<5'}],
  snapshots:[{keyword:data[1],state:'ranked',rank:9,queriedAt:'2026-12-24'}]
 }});
 const main=rows.find(r=>r.displayKeyword==='ChatGPT订阅');
 assert.deepEqual([main.rank,main.volume,main.gain,main.selected],[null,null,null,false]);
 assert.equal(rows.find(r=>r.keyword===data[1]).rank,9);
 assert.deepEqual(rows.filter(r=>r.selected).map(r=>r.keyword),[data[2]]);
 assert.ok(!rows.some(r=>r.recommended));
});

test('custom searches do not invent a shorter row or collapse API recharges into subscriptions',()=>{
 const terms=['OpenAI API充值','OpenAI订阅','Claude订阅需要什么银行卡'];
 const rows=opportunityRows({campaign:{topic,...selectClusters([{name:'AI工具付款',terms}],topic)}});
 assert.equal(rows.length,3);
 assert.deepEqual(rows.filter(r=>r.core).map(r=>r.keyword).sort(),terms.slice(0,2).sort());
 assert.ok(!rows.some(r=>r.parentKeyword));
});

test('recommendations use concise seeds even when the model supplies Plus variants and brand questions',()=>{
 const ideas=[{name:clusters[1].name,terms:[data[1],data[2],data[3]]},
  {name:clusters[0].name,terms:['派安盈随心付卡','派安盈随心付怎么订阅AI工具']}];
 const suggested=recommendClusters({topic,ideas,brand:defaults,index:brandIndex(defaults,[],[])});
 const {seeds}=selectClusters(suggested,topic);
 assert.ok(seeds.includes('派安盈随心付')&&seeds.includes('ChatGPT订阅'));
 const terms=suggested.flatMap(c=>c.terms);
 assert.ok(terms.some(t=>/^chatgpt plus$/i.test(t))&&!seeds.some(t=>/plus/i.test(t)));
 assert.ok(!terms.some(t=>/怎么|plus订阅|订阅量|随心付卡/i.test(t)));
});

test('limited ranking slots prioritize different core terms over duplicates and questions',async t=>{
 const actual=[];
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.pathname.endsWith('baidupc_keywordtop50')){
   actual.push(url.searchParams.get('keyword'));
   return Response.json({Result:{Ranks:[{Title:'test',RankStr:'1-1'}]}});
  }
  const List=[data[1],data[2],data[3],'chatgpt 订阅','Claude订阅'].map((Keyword,i)=>({Keyword,PcSearchVolume:999-i}));
  return Response.json({Result:{List}});
 });
 await fetchChinazResearchData({longkeyword:'mock',baidutrafficwords:'mock',baidupc_keywordtop50:'mock'},
  'ChatGPT订阅','',topic,clusterScope(topic,clusters));
 assert.deepEqual(actual,['ChatGPT订阅','Claude订阅',data[1],data[2]]);
});
