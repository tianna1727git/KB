import {test} from 'node:test';
import assert from 'node:assert/strict';
import {helpArticles,searchHelp} from '../lib/studio/help-wiki.mjs';

test('All Wiki articles have unique destinations and navigable related topics',()=>{
  const ids=new Set(helpArticles.map(doc=>doc.id));
  assert.equal(ids.size,helpArticles.length);
  for(const doc of helpArticles){
    assert.equal(searchHelp(doc.title)[0]?.id,doc.id,doc.title);
    assert.ok(doc.steps.length>0&&doc.tip&&doc.summary,doc.id);
    assert.ok(doc.related.every(id=>id!==doc.id&&ids.has(id)),doc.id);
  }
});

test('Exact labels, aliases and Chinese user questions lead to the relevant task',()=>{
  for(const [query,id] of [
    ['  ＢＲＩＥＦ　pending？','brief'],
    ['Query Fan-out','geo-series'],
    ['Inna Guide','guide'],
    ['怎样重新开始新手引导？','guide'],
    ['Calendar','schedule'],
    ['请问如何批量导入月均搜索量？','volumes'],
    ['<5','volumes'],
    ['如何查百度排名','ranks'],
    ['新增月 UV 怎么算？','uv'],
    ['建议布局','intent'],
    ['SEO 评分','score'],
    ['为什么信源不能引用？','sources'],
    ['信源可以多选吗','references'],
    ['为什么90分还不能交付？','review'],
    ['为什么下一步是灰色的','troubleshooting'],
    ['ZCMS','publish'],
  ])assert.equal(searchHelp(query)[0]?.id,id,query);
});

test('Search respects category and clearing it restores the original reading order',()=>{
  const original=helpArticles.map(doc=>doc.id);
  assert.deepEqual(searchHelp('  ','geo').map(doc=>doc.id),['geo-start','geo-analysis','geo-series']);
  assert.equal(searchHelp('信源','SEO')[0].id,'references');
  assert.equal(searchHelp('信源','全部')[0].id,'sources');
  assert.deepEqual(searchHelp('Brief pending','GEO'),[]);
  assert.deepEqual(searchHelp('不存在的词条xyz'),[]);
  assert.deepEqual(searchHelp('[.*?]'),[]);
  assert.deepEqual(searchHelp('').map(doc=>doc.id),original);
});
