import test from 'node:test';
import assert from 'node:assert/strict';
import {writingContext,reviewFormat,geoFocus,SEO_RULES,GEO_CHECKS} from '../lib/studio/content-rules.mjs';

test('GEO checks the article branch in its campaign and channel, without keyword density scoring',()=>{
 const task={taskType:'GEO',keyword:'跨境支付平台怎么选？',platform:'www.amz123.com',
  writingBrief:{stage:'考虑',outline:['核验主体','核验条件'],plannedArticle:{geo:{
   question:'如何核对适用地区？',fact:'服务覆盖地区',verify:'有效日期',relation:'依赖',dependsOn:['Q1']}}}};
 const ctx=writingContext(task);
 assert.equal(ctx.geoFocus.prompt,task.keyword);
 assert.equal(ctx.mainKeyword,'如何核对适用地区？');
 assert.equal(ctx.geoFocus.stage,'考虑');
 assert.equal(ctx.geoFocus.verify,'有效日期');
 assert.equal(ctx.platformRules.platform,task.platform);
 assert.deepEqual(ctx.geoFocus.dependsOn,['Q1']);
 assert.deepEqual(ctx.geoFocus.outline,task.writingBrief.outline);
 assert.equal(GEO_CHECKS.length,6);
 for(const rule of GEO_CHECKS)assert.ok(ctx.platformRules.rules.includes(rule));
 assert.match(reviewFormat(task),/六项 GEO/);
 assert.doesNotMatch(ctx.platformRules.rules.join(''),/关键词密度|TDK/);
});
test('legacy GEO tasks and SEO tasks keep separate fallbacks',()=>{
 const task={keyword:'跨境支付',platform:'官网'};
 const ctx=writingContext(task);
 assert.deepEqual(ctx.platformRules.rules,SEO_RULES.rules);
 assert.equal(ctx.geoFocus,undefined);
 assert.doesNotMatch(reviewFormat(task),/GEO/);
 const old={...task,taskType:'GEO'};
 assert.equal(geoFocus(old).question,task.keyword);
 assert.equal(geoFocus({...old,writingBrief:{question:'问题'}}).question,'问题');
 assert.equal(writingContext(old).platformRules.platform,'官网');
});
