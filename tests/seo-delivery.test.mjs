import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDelivery,writerContext} from '../lib/studio/writer-delivery.mjs';
import {publicProofGaps} from '../lib/studio/seo-proof.mjs';
import {normalizeEditorial,normalizeSeoReview,canApproveSeo} from '../lib/studio/seo-editorial.mjs';
import {proposedStrategy} from '../lib/studio/seo-strategy.mjs';
import {articleMarkdown} from '../lib/studio/article-output.mjs';

const url='https://www.payoneer.cn/product-guides/example/';
const title='如何核对账单？',fact='服务费为2%。';
const evidence=[{usageScope:'reference',canCite:true,referenceURL:url,title:'测试说明',ref:'S1',body:fact}];
const task={title,selectedTitle:{title},evidence,faqPolicyVersion:2,writingBrief:{seo:{coreKeyword:'核对账单',links:[{url}]}}};
const draft={title,markdown:fact,missing:[]};

test('writer gets approved source bindings and FAQ input; GEO has its own format',()=>{
 const source={...task,referenceMappings:[{materialId:'a',reference:'S1'}],materials:[{id:'a',materialRef:'M1'}],faqEntries:[{faqQuestion:'何时核对？'}]};
 const {sourceGuide,faqEntries}=writerContext(source);
 assert.deepEqual(sourceGuide.bindings,[{material:'M1',references:['S1']}]);
 assert.equal(faqEntries.length,1);
 assert.deepEqual(writerContext({...source,taskType:'GEO'}),{});
});

test('before review: title, heading levels, inline links, reader FAQ and citations agree with the export',()=>{
 const result=prepareDelivery(task,{...draft,markdown:[
   '# 临时标题','### 核对方式','请核对[账单明细]('+url+')。',fact+'[S1]',
   '相关阅读：[点击这里]('+url+')','## 修改意见','补齐答案。'
 ].join('\n\n'),faq:[{question:'在哪里对照？',answer:'请查看明细。[S1]'}]},[]);
 assert.equal(result.markdown.startsWith('# '+title+'\n\n## 核对方式'),true);
 assert.deepEqual(result.missing,[]);
 assert.doesNotMatch(result.markdown,/修改意见|临时标题|点击这里/);
 assert.equal(result.markdown.split(url).length,2);
 const md=articleMarkdown({...task,...result});
 assert.match(md,/请查看明细。\[1\]/);
 assert.equal(md.split('## 参考资料').length,2);
 assert.throws(()=>prepareDelivery(task,{...draft,markdown:'请查阅[资料](https://other.example.com/)。'},[]),/未核实/);
});

test('a source elsewhere, an internal note or a fabricated endnote cannot support a material claim',()=>{
 const other=prepareDelivery(task,{...draft,markdown:fact+'\n\n其他事项。[S1]'},[]);
 assert.equal(other.missing.length,1);
 const row={promise:'费率是多少',location:fact,status:'已兑现',evidence:'[S1]费率'};
 const current={...task,...other,draftVersion:1};
 assert.equal(normalizeEditorial({editorial:{promises:[row]}},current).promises[0].status,'');
 assert.equal(normalizeEditorial({editorial:{promises:[row]}},{...current,markdown:fact+'[S1]'}).promises[0].status,'已兑现');
 const review=normalizeSeoReview({issues:[],missing:[],editorial:{factsVerified:true}},current);
 assert.ok(review.missing.some(v=>v.includes('同段公开依据')));
 assert.equal(canApproveSeo({...current,seoReview:review.editorial,seoMissing:review.missing}),false);
 for(const suffix of ['[M1]','\n\n## 参考资料\n[S1]','\n\n## 修改意见\n[S1]']){
   assert.equal(publicProofGaps({...task,markdown:fact+suffix}).length,1);
 }
 assert.deepEqual(publicProofGaps({...task,markdown:'假设某笔订单的服务费为2%，用于演示。'}),[]);
 assert.equal(publicProofGaps({...task,markdown:'适用条件如下。'},'政策或资格').length,1);
});

test('an unrelated guide never becomes the next step just because it was first in the campaign',()=>{
 const item={id:'a',title:'退货成本怎么核对',groups:[-1],keywords:'退货成本'};
 const suggestion=proposedStrategy(item,{core:item.keywords,site:{}},{mode:'新增'},[
   {...item,id:'b',included:true,kind:'主题指南',title:'开店指南',keywords:'海外开店'}]);
 assert.deepEqual(suggestion.links,[]);
 const generic={...item,keywords:'费用'};
 const site={matches:[{title:'如何开店',url}]};
 assert.deepEqual(proposedStrategy(generic,{site,core:'费用'},{mode:'新增'},[
   {...generic,id:'c',included:true,title:'AI 订阅费用'}]).links,[]);
});
