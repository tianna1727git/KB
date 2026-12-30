import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationPath,publicationKeywords} from '../lib/studio/seo-publication.mjs';
import {publicationPackage} from '../lib/studio/publishing.mjs';

const task={title:'亚马逊开店流程',keyword:'多平台经营系列',slug:'store-registration',markdown:'# 亚马逊开店流程\n\n核对材料。',
  secondaryKeywords:[' 亚马逊开店 ','店铺资质','店铺资质','Amazon','amazon'],
  writingBrief:{section:'亚马逊',seo:{mode:'新增',coreKeyword:'亚马逊开店'}}};

test('per-article primary keyword and approved directory agree with the handoff',()=>{
  assert.deepEqual(publicationKeywords(task),['亚马逊开店','店铺资质','Amazon']);
  const packet=publicationPackage(task),preview=publicationPath(task);
  assert.equal(packet.fields.metaKeywords,'亚马逊开店, 店铺资质, Amazon');
  assert.equal(preview.url,'https://www.payoneer.cn/amazon/store-registration/');
  assert.equal(packet.fields.schema.url,preview.url);
  assert.equal(packet.fields.schema['@type'],'Article');
  assert.equal(packet.target.suggestedURL,preview.url);
  assert.equal(publicationPackage(task,{slug:'store-setup'}).target.suggestedURL,'https://www.payoneer.cn/amazon/store-setup/');
  for(const [section,directory] of [['产品操作指南','/product-guides/'],['行业分析','/blogs/'],['博客 · 跨境收付','/blogs/'],['跨境电商学院','/amazon/']]){
    assert.equal(publicationPath({...task,writingBrief:{...task.writingBrief,section}}).directory,directory);
  }
});

test('optimizations preserve source URL even when the model or a saved draft proposes a different address',()=>{
  const url='https://www.payoneer.cn/existing/retail/old-address/';
  const edited={...task,writingBrief:{section:'产品指南',seo:{mode:'优化',original:{url:url+'?utm_medium=mail#old'}}}};
  const preview=publicationPath(edited),packet=publicationPackage(edited,{slug:'new'});
  assert.equal(preview.directory,'/existing/retail/');
  assert.equal(preview.url,url);
  assert.equal(packet.target.originalURL,url);
  assert.equal(packet.fields.slug,'old-address');
  assert.equal(packet.fields.schema.url,url);
});

test('use the selected blog or story section before considering platform-specific academy keywords',()=>{
  const path=(section,coreKeyword='亚马逊开店')=>publicationPath({...task,writingBrief:{section,seo:{coreKeyword}}});
  for(const section of ['博客 · 跨境趋势','引领者观','外汇前瞻','跨境收付']){
    assert.equal(path(section).url,'https://www.payoneer.cn/blogs/store-registration');
  }
  assert.equal(path('客户案例').url,'https://www.payoneer.cn/customer-stories/store-registration/');
  assert.equal(path('跨境电商学院','美国 TikTok Shop 入驻').directory,'/tiktok-shop/');
  assert.equal(path('跨境电商学院','美客多注册').directory,'/mercado-libre/');
  assert.equal(path('跨境电商学院','亚马逊与美客多').directory,'');
  assert.equal(path('跨境电商学院','无平台的教学稿').directory,'');
  assert.equal(path('跨境电商学院','Amazonian').directory,'');
  assert.equal(path('新学院').directory,'');
});

test('unknown or ambiguous sections, invalid slugs and untrusted original pages never yield invented URLs',()=>{
  for(const section of ['新学院','亚马逊 / 产品操作指南']){
    const packet=publicationPackage({...task,writingBrief:{section}});
    assert.equal(packet.fields.schema,null);
    assert.ok(packet.validation.missing.includes('directory'));
  }
  for(const slug of ['../draft','https://example.org/article','x?campaign=1','a'.repeat(201),'']){
    assert.equal(publicationPath(task,slug).url,'');
    assert.ok(publicationPackage(task,{slug}).validation.missing.includes('slug'));
  }
  for(const url of [undefined,'https://payoneer.cn.example.org/blogs/test','https://www.payoneer.cn/','https://www.payoneer.cn/blogs/']){
    const packet=publicationPackage({...task,writingBrief:{seo:{mode:'优化',original:{url}}}});
    assert.equal(packet.fields.schema,null);
    assert.ok(packet.validation.missing.includes('originalURL'));
  }
});

test('GEO handoffs do not inherit SEO terms or section recommendations',()=>{
  const packet=publicationPackage({...task,taskType:'GEO'});
  assert.ok(packet.fields.metaKeywords.startsWith(task.keyword));
  assert.equal(packet.target.suggestedURL,undefined);
  assert.equal(packet.fields.schema.url,'https://www.payoneer.cn/blogs/store-registration');
});
