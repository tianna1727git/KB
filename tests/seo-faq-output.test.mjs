import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finishFAQ,validateFAQ} from '../lib/studio/article-faq.mjs';
import {articleHTML,articleMarkdown,citationEntries,stripEditorialNotes} from '../lib/studio/article-output.mjs';
import {canvasHTML} from '../lib/studio/article-canvas.mjs';
import {citationCheck} from '../lib/studio/knowledge.mjs';

const evidence=[2,8].map(n=>({
  ref:'S'+n,usageScope:'reference',canCite:true,title:'原始报告'+n,referenceURL:'https://example.com/report/'+n,
}));
const seo={faqPolicyVersion:2,evidence};
const question='如何选择比较周期？';
const answer='选择统计范围和时间跨度一致的样本。';

test('SEO preserves a Markdown-only FAQ and generates public endnotes in first-use order',()=>{
  const task={...seo,markdown:'# 市场分析\n\n正文。[S8]\n\n## 常见问题（FAQ）\n\n### '+question+'\n\n'+answer+'[S2]'};
  finishFAQ(task,task,{faq:[]});
  assert.deepEqual(citationCheck(task.markdown,evidence),['S8','S2']);
  assert.deepEqual(citationEntries(task).map(e=>e.ref),['S8','S2']);
  assert.ok(articleMarkdown(task).includes(answer+'[2]'));
  assert.match(articleHTML(task),/href="#reference-2"/);
  assert.match(canvasHTML(task),/href="#canvas-reference-2"/);
});

test('SEO merges overlapping structured and Markdown FAQs and keeps the CTA outside the answer',()=>{
  const cta={label:'获取模板与工具',url:'https://example.com/template'};
  const task={...seo,ctas:[cta],markdown:'# 教程\n\n## FAQ\n\n### '+question+'\n\n'+answer+' [S8]\n\n['+cta.label+']('+cta.url+')'};
  finishFAQ(task,task,{faq:[{question:'如何选择比较周期?',answer},{question:'单位不一致怎么办？',answer:'先统一单位。'}]});
  assert.equal(task.markdown.match(/^## 常见问题/gm).length,1);
  assert.equal(task.markdown.match(/^### /gm).length,2);
  assert.match(task.markdown,/一致的样本。 \[S8\]/);
  assert.ok(task.markdown.indexOf(cta.label)<task.markdown.indexOf('## 常见问题'));
  assert.throws(()=>validateFAQ(task,task.markdown.replace('先统一单位。','')),/完整问答/);
});

test('selected library answers retain matching citations, never transfer references from a mismatched answer',()=>{
  const entry={faqQuestion:question,faqAnswer:answer,materialRef:'M1'};
  for(const matching of [true,false]){
    const task={...seo,markdown:'# 教程',faqEntries:[entry]};
    const output={faq:[{question,answer:(matching?answer:'另一条主张。')+'[S8]'}]};
    finishFAQ(task,task,output);
    assert.ok(task.markdown.includes(answer));
    assert.match(task.markdown,/\[M1\]/);
    assert.doesNotMatch(articleMarkdown(task),/\[M1\]|另一条主张/);
    assert.equal(citationEntries(task).length,matching?1:0);
    assert.throws(()=>validateFAQ(task,task.markdown.replace(answer,'篡改。')),/完整回答/);
  }
});

test('SEO leaves non-FAQ sections intact; GEO still requires its own FAQ policy',()=>{
  const markdown='# 指南\n\n## 常见问题排查方法\n\n核对时间范围。\n\n~~~md\n## FAQ\n~~~';
  const article={markdown};
  finishFAQ(article,seo,{});
  assert.equal(article.markdown,markdown);
  assert.throws(()=>finishFAQ({markdown:'# 指南'}, {faqPolicyVersion:1}, {faq:[]}),/缺少FAQ/);
});

test('only trailing production notes are removed from SEO and its exported references',()=>{
  const body='# 修改意见\n\n正文保留“编辑建议”一词。\n\n## 修改意见\n\n供读者阅读的内容。\n\n## 操作步骤\n\n~~~\n## 审核意见\n~~~\n\n方法。[S8]';
  assert.equal(stripEditorialNotes(body),body);
  for(const marker of ['## 修改建议','**修改意见：**','编辑意见：','### 审核意见']){
    const task={...seo,markdown:body+'\n\n---\n\n'+marker+'\n\n请补充原文。[S2]'};
    assert.equal(stripEditorialNotes(task.markdown),body);
    assert.deepEqual(citationEntries(task).map(e=>e.ref),['S8']);
    for(const format of [articleMarkdown,articleHTML,canvasHTML]){
      assert.doesNotMatch(format(task),/请补充原文|原始报告2/);
      assert.match(format({...task,taskType:'GEO'}),/请补充原文/);
    }
  }
});

test('render comparison tables and quotes consistently and preserve exact editable offsets',()=>{
  for(const pipe of ['','|']){
    const markdown=['# 例子','', '> 仅作演示。[S8]','',pipe+'名称 | 成本'+pipe,pipe+'--- | :---:'+pipe,pipe+'**示例** | <script>测试</script>'+pipe].join('\r\n');
    const task={markdown,evidence};
    const canvas=canvasHTML(task);
    for(const rendered of [canvas,articleHTML(task,{fragment:true})]){
      assert.match(rendered,/<blockquote>.*<sup.*<\/blockquote>/);
      assert.match(rendered,/<table><thead>/);
      assert.match(rendered,/<td><strong>/);
      assert.match(rendered,/&lt;script&gt;/);
      assert.doesNotMatch(rendered,/<script>/);
    }
    for(const token of ['仅作演示。','名称','成本','示例','<script>测试</script>']){
      const start=markdown.indexOf(token);
      assert.ok(canvas.includes('data-md-start="'+start+'" data-md-end="'+(start+token.length)+'"'),token);
    }
  }
});

test('SEO HTML uses article keywords, not the broader campaign; GEO keeps its prompt',()=>{
  const task={markdown:'# 指南',keyword:'系列主题',writingBrief:{seo:{coreKeyword:'选品方法'}},secondaryKeywords:['选品方法','行业数据']};
  assert.match(articleHTML(task),/name="keywords" content="选品方法, 行业数据"/);
  assert.match(articleHTML({...task,taskType:'GEO'}),/name="keywords" content="系列主题, 选品方法, 行业数据"/);
});
