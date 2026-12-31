import test from 'node:test';
import assert from 'node:assert/strict';
import {seoAudit,writingContext} from '../lib/studio/content-rules.mjs';
import {publicationPath} from '../lib/studio/seo-publication.mjs';

const url='https://www.payoneer.cn/blogs/returns';
const source={usageScope:'reference',canCite:true,referenceURL:'https://docs.example.com/returns'};
const task={
  title:'退款记录核对',keyword:'退款记录核对',metaDescription:'先比对订单日期与金额。',
  writingBrief:{seo:{links:[{url,anchor:'跨境订单退款记录核对完整指南'},{url:url+'-unused',anchor:'其他页面'}]}},
  evidence:[{...source,ref:'S1'},{...source,ref:'S2'},
    {...source,ref:'S3',canCite:false,referenceURL:'https://docs.example.com/private'},
    {...source,ref:'S4',referenceURL:'https://docs.example.com/other'}]
};
const article=[
  '# 退款记录核对','先比对订单日期与金额。','## 处理方式',
  '从订单明细中[核对退款记录]('+url+')。[S1] 按原交易金额核对。[S2]',
  '## 常见问题（FAQ）','### 部分退款如何核对？','逐笔对照明细。[S1]',
  '### 如何查看？','在明细页查看。[S3]',
  '## 其他资料','### 这不是问题','其他内容。',
  '## 参考资料','[S4] 退款记录核对。'
].join('\n\n');

test('title hits are not intro hits; unused and unapproved sources and duplicate URLs add no citations',()=>{
  for(const text of [article,article.replaceAll('\n','\r\n')]){
    const audit=seoAudit(task,text);
    assert.equal(audit.occurrences,1);
    assert.equal(audit.hasH1Keyword,true);
    assert.equal(audit.hasIntroKeyword,false);
    assert.equal(audit.publicSourceCount,1);
    assert.equal(audit.internalLinkCount,1);
    assert.equal(audit.faqCount,2);
    assert.deepEqual(audit.warnings,[],'a natural shorter anchor and an unused candidate are valid');
  }
  const otherTerm=seoAudit({...task,keyword:'核对退款记录'},article);
  assert.equal(otherTerm.hasTitleKeyword,false);
  assert.ok(!otherTerm.warnings.some(w=>w.includes('主关键词')),'equivalent wording is not a density or title error');
});

test('count only answered questions inside the FAQ; flag skipped levels and citation-only answers',()=>{
  const audit=seoAudit(task,article.replace('逐笔对照明细。','').replace('## 处理方式','### 处理方式'));
  assert.equal(audit.faqCount,1);
  assert.ok(audit.warnings.some(w=>w.includes('完整问答')));
  assert.ok(audit.warnings.some(w=>w.includes('跳级')));
});

test('isolated, vague, or duplicate planned internal links warrant a check, not an extra target',()=>{
  const audit=seoAudit(task,article.replace('其他内容。','相关阅读：[点击这里]('+url+')'));
  assert.equal(audit.internalLinkCount,1);
  assert.ok(audit.warnings.some(w=>w.includes('独立成段')));
  assert.ok(audit.warnings.some(w=>w.includes('内链文字')));
  assert.ok(audit.warnings.some(w=>w.includes('多次链接')));
  assert.equal(seoAudit(task,'[查看模板](https://www.payoneer.cn/tools)').internalLinkCount,0);
});

test('writer, revision and independent review see the same page suggestion, not the same assignment',()=>{
  const brief={section:'行业分析',seo:{coreKeyword:'跨境物流'}};
  const draft={taskType:'SEO',writingBrief:brief,slug:'logistics',stage:'check',
    editorial:{selfCheck:{rows:[{action:'不应带给审核'}]}},seoReview:{quality:{total:99}}};
  for(const candidate of [draft,{...draft,writingBrief:{seo:{mode:'优化',original:{url}}}}]){
    const check=writingContext(candidate);
    assert.deepEqual(check.pagePath,publicationPath(candidate));
    assert.equal(check.platformRules.outputContract,undefined);
    assert.equal(check.platformRules.template,undefined);
    assert.doesNotMatch(JSON.stringify(check),/不应带给审核|"total":99/);
    for(const stage of ['write','revise']){
      const writer=writingContext({...candidate,stage});
      assert.deepEqual(writer.pagePath,check.pagePath);
      assert.ok(writer.platformRules.outputContract.markdown);
      assert.notDeepEqual(check.platformRules.rules,writer.platformRules.rules);
    }
  }
  const edit=writingContext(draft,'edit');
  assert.notDeepEqual(edit.platformRules.rules,writingContext(draft).platformRules.rules);
  assert.equal(edit.platformRules.outputContract,undefined);
  assert.equal(writingContext({...draft,taskType:'GEO'}).pagePath,undefined);
  assert.equal(writingContext({...draft,stage:'research'}).pagePath,undefined);
});
