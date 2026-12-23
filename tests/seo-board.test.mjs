import test from 'node:test';
import assert from 'node:assert/strict';
import {official,seed,match,forecast,issue,arrange} from '../lib/studio/seo-board.ts';

const config={start:'2026-12-30',interval:'3',factor:'0.2',depth:'2'};
const plan={items:['采购','付款','已有'].map((title,i)=>({title,id:String(i),included:true,keywords:title+'、共同',priority:i===1?'高':'中'}))};
const items=seed(plan,[]);
items[0].mode='新增';
Object.assign(items[1],{mode:'优化',url:'https://payoneer.cn/pay'});
Object.assign(items[2],{mode:'保留',url:'https://www.payoneer.cn/old'});

test('cn scope, match ranking and duplicate page protection',()=>{
  assert.equal(official('https://www.payoneer.com.cn/blog'),'');
  assert.equal(official('https://payoneer.cn.example.net'),'');
  assert.equal(official('https://payoneer.cn/x?utm_source=a#intro'),'https://payoneer.cn/x');
  assert.equal(match(plan.items[0],[{title:'其他',excerpt:'采购'},{title:'采购',excerpt:''}])[0].title,'采购');
  assert.match(issue([...items,{...items[1]}],config,false),/一次/);
});
test('priority, year boundary and retained page',()=>{
  const queue=arrange(items,config);
  assert.deepEqual(queue.map(w=>w.date),['2027-01-02','2026-12-30','']);
  assert.equal(issue(queue,config,true),'');
  assert.ok(issue(items,config,true));
  assert.ok(issue([{...queue[0],published:'2025-01-01',live:'https://payoneer.cn/x',pv:'3',uv:'6'}],config,true));
});
test('calibration requires explicit inputs, zeros survive and shared demand is counted once',()=>{
  const report={keywordClusters:[{keywordData:[
    {keyword:'共同',pcEstimate:30,mobileEstimate:70},
    {keyword:'付款',pcEstimate:0,mobileEstimate:0},
    {keyword:'采购',pcEstimate:50}
  ]}]};
  const result=forecast(items,report,config);
  assert.equal(result.pv,20);assert.equal(result.uv,10);
  assert.equal(result.rows[1].pv,0);assert.equal(result.rows[2].pv,null);
  assert.equal(result.missing,2);
  assert.equal(forecast(items,report,{...config,factor:''}).pv,null);
});

test('legacy planned quotes do not affect business traffic estimates',()=>{
 const quote='美元兑离岸人民币汇率';
 const report={campaign:{topic:'1688跨境直采'},keywordClusters:[{keywordData:[
  {keyword:quote,pcEstimate:20000,mobileEstimate:8000},
  {keyword:'采购换汇成本',pcEstimate:80,mobileEstimate:20}
 ]}]};
 const result=forecast([{article:{keywords:quote+'、采购换汇成本'}}],report,config);
 assert.equal(result.total,1);
 assert.equal(result.pv,20);
 assert.equal(result.uv,10);
 assert.equal(forecast([{article:{keywords:quote}}],report,config).pv,null);
});
