import assert from 'node:assert/strict';
import test from 'node:test';
import {schedule,moveDate,swapDates,conflictDates,ruleIssue} from '../lib/studio/schedule.ts';

const rule={start:'2026-12-23',frequency:'weekly',weekdays:[4],interval:7,order:'original'};
const work=(id,kind='专题文章',priority='中')=>({
  article:{id,keywords:id,kind,priority,included:true},mode:'新增',date:'',published:''
});
const dates=items=>items.map(w=>w.date);

test('six Thursdays span two years; only selected new and updated articles occupy slots',()=>{
  const selected=Array.from({length:6},(_,i)=>work(String(i)));
  selected[1].mode='优化';
  selected[1].brief={title:'已写的Brief'};
  const inputs=[...selected,{...work('keep'),mode:'保留'},{...work('later'),mode:'待核对'},
    {...work('unchecked'),article:{...work('x').article,included:false}}];
  const before=structuredClone(inputs);
  const preview=schedule(inputs,rule);
  assert.deepEqual(dates(preview),['2026-12-24','2026-12-31','2027-01-07','2027-01-14','2027-01-21','2027-01-28','','','']);
  assert.deepEqual(inputs,before);
  assert.deepEqual(preview[1].brief,{title:'已写的Brief'});
  assert.deepEqual(schedule(preview,rule),preview);
});

test('chosen weekdays are inclusive and chronological even if clicked in reverse order',()=>{
  const queue=['a','b','c','d'].map(id=>work(id));
  const settings={...rule,start:'2026-12-24',weekdays:[4,2],holidays:['2026-12-31'],excluded:['2027-01-05']};
  assert.deepEqual(dates(schedule(queue,settings)),['2026-12-24','2026-12-29','2027-01-07','2027-01-12']);
  assert.deepEqual(dates(schedule(queue,{...rule,start:'2026-12-27',weekdays:[0]})),
    ['2026-12-27','2027-01-03','2027-01-10','2027-01-17']);
});

test('custom interval crosses leap day and avoids explicit exclusions and published slots',()=>{
  const queue=[work('a'),{...work('b'),date:'2028-02-29',published:'2028-02-29'},work('c'),work('d')];
  const settings={...rule,frequency:'interval',interval:3,start:'2028-02-26',weekdays:[],excluded:['2028-03-01']};
  assert.deepEqual(dates(schedule(queue,settings)),['2028-02-26','2028-02-29','2028-03-02','2028-03-05']);
});

test('recommended order uses role, priority, product relevance and only the matching keyword’s traffic',()=>{
  const items=[work('常见问题','常见问题','高'),work('采购换汇'),work('批量付款'),
    work('指南','主题指南','低'),work('采购对账'),work('美元离岸人民币'),work('优先','专题文章','高')];
  const report={campaign:{topic:'1688跨境直采'},demand:{keywords:[
    {keyword:'采购换汇',fit:{grade:'B'}},{keyword:'批量付款',fit:{grade:'A'}},
    {keyword:'采购对账',fit:{grade:'A'}},{keyword:'美元离岸人民币',fit:{grade:'A'}}
  ]},keywordClusters:[{keywordData:[
    {keyword:'采购换汇',pcEstimate:500},{keyword:'批量付款',pcEstimate:30},
    {keyword:'采购对账',pcEstimate:100},{keyword:'美元离岸人民币',pcEstimate:90000}
  ]}]};
  const inputOrder=items.map(w=>w.article.id);
  const planned=schedule(items,{...rule,order:'recommended'},report);
  assert.deepEqual(planned.map(w=>w.article.id),inputOrder);
  assert.deepEqual([...planned].sort((a,b)=>a.date.localeCompare(b.date)).map(w=>w.article.id),
    ['指南','优先','采购对账','批量付款','采购换汇','美元离岸人民币','常见问题']);
  const original=dates(schedule(items,rule,report));
  assert.deepEqual(original,[...original].sort());
});

test('date changes preserve article identity; follow-up moves use date order, not array order',()=>{
  const current=schedule([work('a'),work('b'),work('c'),work('d')],rule);
  const swapped=swapDates(current,'a','c');
  assert.deepEqual(dates(swapped),['2027-01-07','2026-12-31','2026-12-24','2027-01-14']);
  swapped[3].published='2027-01-14';
  const shifted=moveDate(swapped,'b','2027-01-01',true);
  assert.deepEqual(dates(shifted),['2027-01-08','2027-01-01','2026-12-24','2027-01-14']);
  const single=moveDate(swapped,'b','2027-01-07');
  assert.deepEqual(conflictDates(single,[{date:'2026-12-24'},{date:'2026-12-13'},{date:'2026-12-13'}]),
    ['2026-12-24','2027-01-07']);
  assert.throws(()=>swapDates(swapped,'a','d'),/尚未发布/);
  assert.throws(()=>moveDate(swapped,'d','2027-01-16'),/尚未发布/);
  assert.throws(()=>moveDate(swapped,'b','2027-02-29'),/有效日期/);
});

test('reject invalid recurrence settings and overflows without producing partial results',()=>{
  for(const patch of [{weekdays:[]},{weekdays:[7]},{weekdays:[1,1]},{interval:31},{interval:0},
    {interval:1.5},{start:'2027-02-29'},{excluded:['2027-04-31']},{holidays:'2026-12-31'}]){
    assert.ok(ruleIssue({...rule,...patch}));
  }
  const items=[work('a'),work('b')];
  assert.throws(()=>schedule(items,{...rule,start:'2099-12-31'}),/有效日期/);
  assert.throws(()=>moveDate(schedule(items,rule),'a','2099-12-31',true),/有效日期/);
  assert.deepEqual(dates(items),['','']);
});
