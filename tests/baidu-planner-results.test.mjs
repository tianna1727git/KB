import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/baidu-planner/results.js';

const { key, parsePaste } = globalThis.payoResults;

test('browser captures keywords independently from suggestions and bids', () => {
  const rows = [
    '\t关键词\t特色\t点击指导价\t匹配模式\t月均搜索量↑↓\t竞争激烈程度\t月均计算机搜索量',
    '\t派安盈\t\t2.11\t智能匹配\t11,973\t高\t44',
    '\t\t\t2.32\t智能匹配\t888\t低\t3',
    '\t随心付\t\t2.32\t智能匹配\t95\t中\t44',
    '\t派安盈随心付\t\t1.58\t智能匹配\t< 5\t低\t44',
    '\tAI API\t\t5\t智能匹配\t0\t低\t44',
    '\tＡＩ   api\t\t5\t智能匹配\t0\t低\t44',
    '\tChatGPT订阅\t\t999\t智能匹配\t/\t高\t44',
  ].join('\r\n');
  assert.deepEqual(parsePaste(rows, 'volume'), [
    { keyword: '派安盈', volume: 11973 },
    { keyword: '随心付', volume: 95 },
    { keyword: '派安盈随心付', volume: '<5' },
    { keyword: 'AI API', volume: 0 },
  ]);
  assert.deepEqual(parsePaste(rows, 'expand'),
    ['派安盈', '随心付', '派安盈随心付', 'AI API', 'ChatGPT订阅'].map(keyword => ({ keyword })));
  assert.equal(key(' ＡＩ  API '), 'ai api');
  assert.deepEqual(parsePaste('关键词\t月均搜索量\nchatgpt\t70\nChat GPT\t12', 'volume'), [
    { keyword: 'chatgpt', volume: 70 }, { keyword: 'Chat GPT', volume: 12 },
  ]);
  assert.deepEqual(parsePaste('AI API\nai  api\n算法订阅', 'expand'), [{ keyword: 'AI API' }, { keyword: '算法订阅' }]);
});

test('volume must have a unique, exact monthly column, valid integers or a true <5 bucket', () => {
  const header = '月均搜索量\t关键词\t点击指导价';
  const rows = ['1.5', '<10', '1,11', '1万', '1e3', '', '—', '-1', '1234567890123']
    .map((value, i) => value + '\t关键词' + i + '\t250');
  assert.deepEqual(parsePaste([header, ...rows, '９５\t随心付\t11'].join('\n'), 'volume'), [{ keyword: '随心付', volume: 95 }]);
  for (const table of [
    '日均搜索量\t关键词\n100\tAI',
    '关键词\t点击指导价\nAI\t50',
    '关键词\t月均搜索量\t月均搜索量\nAI\t5\t6',
    header + '\n5\tAI',
    header + '\n5\tai\t12\n55\tAI\t12',
    'AI\t19',
  ]) assert.throws(() => parsePaste(table, 'volume'));
  assert.throws(() => parsePaste('<img src=x>', 'expand'));
  assert.throws(() => parsePaste('ChatGPT…', 'expand'));
});
