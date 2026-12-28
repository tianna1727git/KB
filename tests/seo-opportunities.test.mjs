import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeOpportunities,opportunityRows,snapshotFromSerp,defaultSettings} from '../lib/studio/seo-opportunities.mjs';
import {opportunitySheet,parseOpportunityImport} from '../lib/studio/seo-opportunity-sheet.mjs';

const query='AI工具订阅支付';
const observed={keyword:query,volume:3000,currentUV:102,source:'百度',period:'2026-11'};
const base={campaign:{seeds:[query,'本地收款账户','跨境支付']},demand:{keywords:[
  {keyword:query,fit:{grade:'B'}},
  {keyword:'aI 工具订阅支付',fit:{grade:'B'}},
  {keyword:'派安盈注册',metrics:{baidutrafficwords:{pcSearchVolume:5000}}},
  {keyword:'1688批发网'}
]}};
const rank={keyword:query,state:'ranked',rank:16,queriedAt:'2026-12-01'};
const report={...base,opportunities:{entries:[observed],snapshots:[rank]}};

test('Payo is an alias, payout is not; restricted terms cannot be restored by stale selections',()=>{
  const keywords=[{keyword:'Payo收款'},{keyword:'payout'},{keyword:'1688批发网',fit:{grade:'D'}},{keyword:'彩票',fit:{grade:'E'}}];
  const entries=keywords.slice(2).map(({keyword})=>({keyword,selected:true}));
  const data={campaign:{seeds:keywords.map(r=>r.keyword)},demand:{keywords},opportunities:{entries}};
  const [brand,other,...filtered]=opportunityRows(data);
  assert.equal(brand.category,'brand');
  assert.notEqual(other.category,'brand');
  assert.deepEqual(filtered.map(r=>r.selected),[false,false]);
  assert.deepEqual(normalizeOpportunities({entries},data).entries.map(r=>r.selected),[false,false]);
});

test('Only the exact China domains qualify; the best ranked result and page-index are retained',()=>{
  const group={keyword:query,queriedAt:'2026-12-10',results:[
    {rank:'1-1',url:'https://www.payoneer.com.cn/page'},
    {rank:'1-3',url:'https://payoneer.cn.evil.org/'},
    {rank:'1-4',url:'javascript:alert("x")'},
    {rank:'1-6',url:'https://www.payoneer.com/zh-hans/'}
  ]};
  assert.equal(snapshotFromSerp(group).state,'outside');
  group.results.push({rank:'3-10',url:'https://www.payoneer.cn/guides'},{rank:'2-6',url:'https://payoneer.cn/pay'});
  const row=opportunityRows({...base,searchResults:[group]})[0];
  assert.equal(row.rank,16);
  assert.equal(row.url,'https://payoneer.cn/pay');
  assert.equal(row.history[0].results.length,3);
  assert.equal(snapshotFromSerp({...group,results:[]}).state,'failed');
  assert.equal(snapshotFromSerp({...group,results:[{rank:'1-41',url:'https://payoneer.cn/'}]}).state,'failed');
});

test('Campaign merges duplicates; estimated traffic is never used as search volume',()=>{
  const rows=opportunityRows(report);
  assert.deepEqual(rows.map(r=>r.category),['scenario','brand','other','product','industry']);
  const [row,brand,filtered]=rows;
  assert.equal(brand.volume,null);
  assert.equal(brand.forecastUV,null);
  assert.equal(filtered.selected,false);
  assert.equal(row.difficulty,1.5);
  assert.equal(row.forecastClicks,200);
  assert.equal(row.targetUV,255);
  assert.equal(row.forecastUV,170);
  assert.equal(row.gain,102);
  const [updated]=opportunityRows({...base,opportunities:{entries:[{...observed,selected:false,category:'product'}],snapshots:[rank]}});
  assert.equal(updated.explicit,true);
  assert.equal(updated.selected,false);
  assert.equal(updated.difficulty,2);
  assert.equal(updated.forecastUV,720);
});

test('Outside the first 50, missing, zero, unknown baseline and imported averages are distinct',()=>{
  const get=(entry,snapshots=[])=>opportunityRows({...base,opportunities:{entries:[entry],snapshots}})[0];
  const missing=get(observed);
  assert.equal(missing.state,'missing');
  assert.equal(missing.difficulty,null);
  assert.equal(missing.forecastUV,null);
  assert.equal(missing.gain,null);
  const outside=get({...observed,volume:0},[{...rank,rank:null,state:'outside'}]);
  assert.equal(outside.difficulty,3);
  assert.equal(outside.forecastUV,0);
  const failed=get({...observed,currentUV:null,averageRank:7.5},[rank,{...rank,state:'failed',rank:null,queriedAt:'2026-12-02'}]);
  assert.equal(failed.rank,null);
  assert.equal(failed.state,'failed');
  assert.equal(failed.gain,null);
  assert.equal(failed.achieved,true);
  assert.equal(failed.history.length,2);
  const byClicks=get({...observed,currentUV:null,clicks:120,averageRank:34});
  assert.equal(byClicks.derivedUV,true);
  assert.equal(byClicks.currentUV,102);
  assert.equal(byClicks.difficulty,2);
  assert.equal(byClicks.gain,77);
});

test('Only allow captured terms, bounded rates and trusted snapshot fields',()=>{
  for(const invalid of [
    {snapshots:[rank]}, {entries:[observed,observed]}, {entries:[{keyword:'unknown'}]},
    {entries:[{...observed,period:'2026-13'}]}, {entries:[{...observed,source:''}]},
    {entries:[{...observed,volume:-1}]}, {entries:[{...observed,averageRank:false}]},
    {settings:{...defaultSettings,brand:{ctr:102,uv:75}}}
  ])assert.throws(()=>normalizeOpportunities(invalid,base));
  assert.deepEqual(normalizeOpportunities({entries:[{...observed,rank:2,gain:99}]},base),{entries:[observed]});
});

test('Roundtrip Excel and UTF-8 CSV; skip unrelated rows and preserve the selected set',async()=>{
  const destination={...base,opportunities:{entries:[{keyword:query,selected:false}]}};
  for(const format of ['xlsx','csv']){
    const file=new File([opportunitySheet(opportunityRows(report),format)],'词表.'+format);
    const result=await parseOpportunityImport(file,destination);
    assert.deepEqual(result.entries,[{...observed,selected:false}]);
    assert.equal(result.matched,1);
  }
  const csv=(s)=>new File(['关键词,月均搜索量,数据月份,设备,月自然点击,数据来源\r\n'+s],'关键词.csv');
  const result=await parseOpportunityImport(csv('其他词,3,2026-11,PC,5,外部\r\n'+query+',"3,000",2026-11,PC,0,"站点,流量"'),base);
  assert.equal(result.entries[0].clicks,0);
  assert.equal(result.entries[0].volume,3000);
  assert.equal(result.entries[0].source,'站点,流量');
  assert.equal(result.skipped,1);
  for(const missing of ['/','—']){
    const partial=await parseOpportunityImport(csv(query+','+missing+',2026-11,PC,0,百度'),report);
    assert.equal(partial.entries[0].clicks,0);
    assert.equal(partial.entries[0].volume,observed.volume);
  }
  await assert.rejects(parseOpportunityImport(csv(query+',69,2026-11,移动,,'),base),/PC/);
  await assert.rejects(parseOpportunityImport(csv(query+',0,2026-11,PC,,\n'+query+',20,2026-11,PC,,'),base),/重复/);
  await assert.rejects(parseOpportunityImport(csv(query+',0,,PC,,'),base),/月份/);
  await assert.rejects(parseOpportunityImport(new File(['关键词,移动预估\r\n'+query+',23'],'bad.csv'),base),/月度数据/);
});

test('all-device measurements remain reference data across PC template round trips',async()=>{
  const input={...report,demand:{provider:'baidu-marketing',keywords:[query,'本地收款账户','跨境支付'].map((keyword,i)=>({
    keyword,metrics:{baiduMarketing:{keyword,volume:[999,0,'<5'][i],queriedAt:'2026-11-30T20:00:00Z'}}
  }))}};
  const rows=opportunityRows(input);
  assert.equal(rows[0].volume,3000);
  assert.equal(rows[1].volumePeriod,'2026-12');
  assert.equal(rows[2].belowFive,true);
  for(const format of ['csv','xlsx']){
    const bytes=opportunitySheet(rows,format);
    const imported=await parseOpportunityImport(new File([bytes],'data.'+format),input);
    assert.equal(imported.matched,1);
    assert.equal(imported.entries[0].volume,3000);
    assert.equal(imported.entries.length,1);
    if(format==='csv')assert.match(new TextDecoder().decode(bytes),/智能匹配·全部设备.*\r?\n[^\n]*"999"/);
  }
});
