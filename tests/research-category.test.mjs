import test from 'node:test';
import assert from 'node:assert/strict';
import {researchCategory} from '../lib/studio/research-category.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {opportunitySheet,parseOpportunityImport} from '../lib/studio/seo-opportunity-sheet.mjs';

const brand={name:'Payoneer',localName:'派安盈',aliases:'Payo、P卡',
  products:['全球付款','随心付解决方案','本地收款账户','1688跨境直采','AI平台支付']};

test('brand names and owned products differ from platforms, market categories and customer tasks',()=>{
  for(const [label,terms] of [
    ['品牌相关词',['派安盈','Payoneer','随心付','Payo收款','P卡','派安盈随心付']],
    ['业务场景词',['ChatGPT订阅','全球付款','海外雇佣','本地收款账户','外贸收款','1688跨境直采',
      'GitHub Copilot订阅','OpenRouter充值','海外软件订阅','跨境电商AI工具','取消订阅','亚马逊收款如何开通','PMP报名','ERP选型','Global payroll']],
    ['行业大热词',['AI API','AI设计工具','AI应用开发','海外软件','跨境电商','跨境电商平台','ChatGPT','1688','亚马逊']]
  ])for(const term of terms)assert.equal(researchCategory(term,brand),label,term);
  assert.notEqual(researchCategory('Payout',brand),'品牌相关词');
  const custom={name:'Acme',localName:'例云',aliases:'云事通'};
  assert.equal(researchCategory('Acme Payroll',custom),'品牌相关词');
  assert.equal(researchCategory('云事通开通',custom),'品牌相关词');
  assert.equal(researchCategory('CloudBox订阅',custom,['CloudBox']),'品牌相关词');
  assert.equal(researchCategory('CloudBoxes订阅',custom,['CloudBox']),'业务场景词');
  assert.notEqual(researchCategory('随心付',custom),'品牌相关词');
});

function sample(version){
  const terms=['本地收款账户','派安盈','亚马逊'];
  return {campaign:{topic:'跨境电商收款机会',seeds:[terms[0]],clusters:[
    {name:'电商收款渠道',product:terms[0],researchVersion:version,researchBrand:brand,terms}]},
    opportunities:{entries:[{keyword:terms[0],volume:1000,source:'百度',period:'2026-12'}]}};
}

test('research labels do not change prior forecasts or let broad research terms claim traffic',()=>{
  const [old]=opportunityRows(sample(2));
  assert.equal(old.category,'product');
  assert.equal(old.targetUV,480);
  const current=sample(3);
  const [task,...others]=opportunityRows(current);
  assert.equal(task.researchCategory,'业务场景词');
  assert.equal(task.targetUV,85);
  assert.equal(others.length,2);
  assert.ok(others.every(r=>r.core&&!r.filtered&&!r.planningEligible&&r.volume===null&&r.targetUV===null));
  current.opportunities.entries.push({keyword:'亚马逊',category:'scenario',volume:50000,selected:true});
  const platform=opportunityRows(current).find(r=>r.keyword==='亚马逊');
  assert.ok(!platform.planningEligible&&!platform.recommended);
  assert.equal(platform.targetUV,null);
});

test('exports the three research labels while imports keep the stored forecast profile',async()=>{
  const report=sample(2);
  report.opportunities.entries[0].category='product';
  for(const format of ['csv','xlsx']){
    const sheet=opportunitySheet(opportunityRows(report),format);
    if(format==='csv'){
      const text=new TextDecoder().decode(sheet);
      assert.match(text,/品牌相关词/);
      assert.match(text,/行业大热词/);
      assert.doesNotMatch(text,/产品词|行业热搜词/);
    }
    const parsed=await parseOpportunityImport(new File([sheet],'需求.'+format),report);
    assert.equal(parsed.entries[0].category,'product');
  }
});
