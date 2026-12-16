import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,rankTerms,businessBrief,effectiveRules} from '../lib/studio/research-fit.mjs';
import {researchPolicy} from '../lib/studio/research-guide.mjs';

test('业务优先级独立于流量，同级优先匹配目标读者，保留原始记录',()=>{
 const rows=['1688影视','1688官网','亚马逊卖家选品','1688跨境采购','供应商付款','海外买家1688付款'].map((keyword,index)=>({keyword,traffic:1000-index}));
 const ranked=rankTerms(rows,'海外买家');
 assert.deepEqual(ranked.map(row=>row.fit.grade),['A','A','B','C','D','E']);
 assert.equal(ranked[0].keyword,'海外买家1688付款');
 assert.equal(rows[0].fit,undefined);
 assert.equal(assess('1688').grade,'D');
 assert.equal(assess('1688批发').grade,'C');
 assert.equal(assess('Payoneer 官网').grade,'D');
});
test('用户自定义规则优先且不重复，默认规则通过保存校验',()=>{
 const custom=['评估业务相关性','优先核实客户场景'];
 const rules=effectiveRules([custom]);
 assert.equal(rules.length,8);
 assert.equal(rules[0],custom);
 assert.deepEqual(researchPolicy.validate(researchPolicy.defaults),researchPolicy.defaults);
});
test('产品和 CTA 需要对应的知识切片',()=>{
 const raw={product:'随心付',cta:'了解适用条件'};
 const fit=assess('随心付');
 assert.equal(businessBrief(raw,fit,[]).cta,'');
 assert.equal(businessBrief(raw,fit,[{title:'随心付使用说明',excerpt:''}]).cta,raw.cta);
});

import {researchGaps,nextIdeas,lookupIssue} from '../lib/studio/research-recovery.mjs';
test('无数据时扩大范围，避免重复，区分零和缺失',()=>{
 const demand={keywords:[{keyword:'1688跨境直采什么意思',fit:{grade:'C'},metrics:{longkeyword:{pcSearchVolume:0,mobileSearchVolume:'0'}}}],expansions:[{keyword:'1688 海外采购',count:0}]};
 assert.deepEqual(researchGaps(demand),{total:1,recommended:0,traffic:'zero',limited:true});
 assert.equal(researchGaps({}).traffic,'missing');
 assert.deepEqual(nextIdeas('1688跨境直采',demand),['1688跨境采购','跨境采购','供应商付款']);
 assert.equal(lookupIssue('HTTP 403'),'config');
 assert.equal(lookupIssue('TimeoutError'),'timeout');
 assert.equal(lookupIssue('状态码 10006'),'empty');
});
