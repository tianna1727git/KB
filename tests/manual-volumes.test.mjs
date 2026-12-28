import test from 'node:test';
import assert from 'node:assert/strict';
import {parseManualVolumes} from '../lib/studio/manual-volumes.mjs';

test('match by keyword, not position; preserve spelling, significant spaces, zero and <5',()=>{
  const words=['AI订阅','ChatGPT订阅','Chat GPT订阅','派安盈','随心付','未查','ai订阅'];
  const result=parseManualVolumes([
    '关键词\t月均搜索量',
    'chat   gpt订阅\t0',
    'ＡＩ订阅\t＜ ５',
    '其他\t99',
    'chatgpt订阅\t2,118',
    '随心付\t/',
    'AI订阅\t<5',
    '派安盈\t',
    '',
  ].join('\r\n'),words);
  assert.deepEqual(result,{
    entries:[{keyword:'AI订阅',volume:'<5'},{keyword:'ChatGPT订阅',volume:2118},{keyword:'Chat GPT订阅',volume:0}],
    missing:['派安盈','随心付','未查'],unknown:['其他'],errors:[],duplicates:1,
  });
});

test('accept spreadsheet and whitespace-separated pairs without splitting English keywords',()=>{
  for(const text of [
    '\uFEFF"关键词","百度月均搜索量（次/月）"\n"AI API","1,234"',
    'AI API 1,234','AI API\t1,234','AI API，1234','AI API,1234','关键词 月均搜索量\nAI API 1234',
    'search_volume,keyword_original\n1234,AI API',
  ]){
    const result=parseManualVolumes(text,['AI API']);
    assert.deepEqual(result.entries,[{keyword:'AI API',volume:1234}],text);
    assert.deepEqual(result.errors,[]);
  }
});

test('read Baidu tables with a leading checkbox and skip bid, competition and PC columns',()=>{
  const header='\t关键词\t特色\t点击指导价\t匹配模式\t月均搜索量↑↓\t竞争激烈程度\t月均计算机搜索量';
  const text=[
    header,
    '\t派安盈\t热搜\t2.11\t智能匹配\n智能匹配\t11,562\t高\t8670',
    header,
    '\t随心付\t\t2.32\t智能匹配\t101\t低\t51',
    '月均搜索量（次）\t月均计算机搜索量\t关键词\t点击指导价',
    '240\t147\tAI订阅\t1.58',
    '\t32\t未查\t1.58',
  ].join('\n');
  assert.deepEqual(parseManualVolumes(text,['派安盈','AI订阅','随心付','未查']),{
    entries:[{keyword:'派安盈',volume:11562},{keyword:'AI订阅',volume:240},{keyword:'随心付',volume:101}],
    errors:[],duplicates:0,unknown:[],missing:['未查'],
  });
});

test('accept only recognizable Baidu layouts for unlabelled multi-column data',()=>{
  const data=['\t派安盈\t热搜\t2.11\t智能匹配\t11562\t高\t8670',
    'AI订阅\t1.58\t智能匹配\t240\t低','开发工具\t-\t1.58\t智能匹配\t<5\t低'];
  const result=parseManualVolumes(data.join('\n'),['派安盈','AI订阅','开发工具']);
  assert.deepEqual(result.entries.map(r=>r.volume),[11562,240,'<5']);
  assert.deepEqual(result.errors,[]);
  for(const text of [
    '关键词\t点击指导价\t月均计算机搜索量\n随心付\t3\t51',
    '关键词\t月均搜索量\t月搜索量\n随心付\t101\t51',
    '关键词\t月均搜索量\t竞争程度\n随心付\t3',
    '随心付\t2.32\t51','随心付\t2.32\t智能匹配\t51\t101',
    '随心付\t1.58\t智能匹配\t101\t51\t低',
    '101\n240','11,562','"随心付,101','随心付 plus 2.11 智能匹配 90 低',
  ]){
    const parsed=parseManualVolumes(text,['随心付']);
    assert.ok(parsed.errors.length,text);
    assert.deepEqual(parsed.entries,[],text);
  }
});

test('reject conflicting observations, malformed volumes and oversized inputs with actionable feedback',()=>{
  const conflict=parseManualVolumes('AI订阅\t240\nai订阅\t241\nAI订阅\t240',['AI订阅']);
  assert.deepEqual(conflict.entries,[]);
  assert.match(conflict.errors[0],/第2行.*AI订阅/);
  for(const bad of ['0.1','-1','1e6','<10','5万','9,24','1000000000001','=24+6']){
    assert.match(parseManualVolumes('AI订阅\t'+bad,['AI订阅']).errors[0],/第1行/);
  }
  assert.deepEqual(parseManualVolumes('', ['AI订阅']),{entries:[],errors:[],unknown:[],missing:['AI订阅'],duplicates:0});
  for(const text of ['x'.repeat(500001),'AI订阅\t240\n'.repeat(2002)]){
    const result=parseManualVolumes(text,['AI订阅']);
    assert.equal(result.errors.length,1);
    assert.deepEqual(result.entries,[]);
  }
});
