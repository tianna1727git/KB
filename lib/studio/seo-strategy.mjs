import {canonical,official,pageType} from './site-review.mjs';
import {key} from './campaign.mjs';
import {editorialTask} from './seo-editorial-task.mjs';

const address=value=>canonical(official(value));
/** @returns {{url:string,title:string,covered:boolean,ranked:boolean}[]} */
export function competingPages(site){
  return (site.matches||[]).filter(m=>m.covered||m.ranked);
}

// Suggestions refer to the observed page/intent and remain editable. A partial
// excerpt is never evidence that a whole page lacks a feature or an answer.
function readerChecklist(article,core,product){
  const {title,kind}=article;
  const brief=editorialTask({plannedArticle:article,keyword:core});
  const task=title+' '+core;
  if(/扣款失败|付款失败|支付失败|绑卡失败/.test(task))
    return '按平台限制、账户状态、额度逐项列出排查步骤和联系支持的条件。';
  if(/对账|核对.*账单|退款/.test(task))
    return '用一笔示例核对订单号、计费周期、币种、支付流水与退款差异。';
  if(/汇损|汇率|换汇|汇兑/.test(task)&&/测算|费用|比较|成本|计算/.test(task))
    return '用同一笔订单比较时间、汇率、费用和实际付款金额，注明假设。';
  if(/订阅|续订|续费/.test(task)&&/预算|限额|计费|支出/.test(task))
    return '区分按席位订阅和按量计费，列出预算、限额与续费核对项。';
  if(/广告|营销|投放/.test(task)&&/成本|预算|转化率|点击率|归因/.test(task))
    return '核对统计周期、样本、转化事件和归因口径。'+
      (brief.suggestedGenre?brief.acceptance:'按相同口径比较渠道表现或分析变化原因。');
  return (kind==='常见问题'?'逐条回答用户问题，标明适用条件。':'')+brief.acceptance+
    (product?'核对「'+product.title+'」的适用范围。':'');
}

export function proposedStrategy(article,fit,placement,selected){
  const core=fit.core,site=fit.site,service=fit.product,mode=placement?.mode;
  const primary=address(placement?.url);
  const page=site.matches?.find(p=>address(p.url)===primary);
  const metric=fit.metric;
  const actions=[];
  if(mode==='保留'){
    return {actions:'保持原页面，跟踪「'+core+'」排名和自然搜索点击变化。',links:[]};
  }
  if(mode==='优化'){
    if(metric?.rank&&address(metric.url)===primary)
      actions.push('「'+core+'」当前第'+metric.rank+'名，目标'+metric.target+'。');
    if(page&&!key(page.title).includes(key(core)))actions.push('核对原标题和H1是否清楚表达「'+core+'」的需求。');
    if(page?.excerpt){
      const uncovered=article.keywords.split(/[、,，\n]/).filter(w=>w.trim()&&!key(page.excerpt).includes(key(w)));
      if(uncovered.length)actions.push('原文摘要未提及「'+uncovered.slice(0,3).join('、')+'」，核对正文后补充必要内容。');
    }else actions.push('先核对原文，保留已有答案和有效链接。');
    if(primary&&pageType(placement.url)==='产品与专题')actions.push('检查首屏适用场景、常见问题及下一步操作入口。');
  }else{
    actions.push('开篇回答「'+(article.intent||article.title).slice(0,120)+'」。');
    if(site.page)actions.push('与「'+site.page.title.slice(0,70)+'」区分读者任务，避免重复介绍。');
  }
  actions.push(readerChecklist(article,core,service));
  const links=[];
  const url=official(service?.url);
  if(url&&address(url)!==primary)
    links.push({anchor:service.title.slice(0,80),url,position:'读者需要了解具体功能与适用条件时',reverse:false});
  const candidates=selected.filter(b=>b.id!==article.id&&b.included&&b.title&&
    (!b.placement?.url||![address(url),primary].includes(address(b.placement.url))));
  // A series or an ungrouped bucket alone is not a reason to link two pages.
  const terms=item=>String(item.keywords||'').split(/[、,，\n]/).map(key).filter(w=>w.length>=2);
  const coreTerms=terms(article);
  const sharedTopic=term=>coreTerms.some(word=>{
    if(/^(?:费用|平台|支付|成本|ai|订阅|流程|服务|工具|操作|教程)$/i.test(word))return false;
    if(word===term)return true;
    // Require a specific common expression, not a generic token such as 费用 or AI.
    const parts=word.match(/[a-z0-9]+|[\u3400-\u9fff]/g)||[];
    for(let i=0;i+3<=parts.length;i++){
      const phrase=parts.slice(i,i+3).join('');
      if(phrase.length>=4&&term.includes(phrase))return true;
      if(i+4<=parts.length&&term.includes(parts.slice(i,i+4).join('')))return true;
    }
    return false;
  });
  const related=candidates.find(b=>b.groups.some(n=>n>=0&&article.groups.includes(n)))||
    candidates.find(b=>terms(b).some(sharedTopic));
  if(related){
    links.push({anchor:(related.keywords.split(/[、,，\n]/)[0].trim()||related.title).slice(0,80),
      url:'',targetId:related.id,position:'相关问题或下一步',reverse:true});
  }else{
    const prior=site.matches?.find(p=>!p.covered&&p.title&&official(p.url)&&sharedTopic(key(p.title))&&![primary,address(url)].includes(address(p.url)));
    if(prior)links.push({anchor:prior.title.slice(0,60),url:prior.url,position:'延伸阅读',reverse:true});
  }
  return {actions:actions.join('\n').slice(0,1200),links};
}

const exactKeys=(value,allowed)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k));
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
export function strategyIssue(article,items,choice){
  const s=article.strategy;
  if(s===undefined)return '';
  if(!exactKeys(s,['actions','links','mergeFrom'])||!text(s.actions,1200)||!Array.isArray(s.links)||s.links.length>8)
    return '请填写执行建议，最多1200字、8条内链。';
  const primary=address(choice?.url);
  const seen=new Set();
  if(s.mergeFrom!==undefined){
    if(!Array.isArray(s.mergeFrom)||s.mergeFrom.length>5||s.mergeFrom.length&&(!primary||choice?.mode!=='优化'))
      return '请先选择优化的目标页面。';
    for(const url of s.mergeFrom){
      const id=address(url);
      if(!text(url,2048)||!id||id===primary||seen.has(id))return '请核对合并来源，不能重复或包含目标页。';
      seen.add(id);
    }
  }
  for(const link of s.links){
    if(!exactKeys(link,['anchor','url','targetId','position','reverse'])||!text(link.anchor,80)||!text(link.position,80)||typeof link.reverse!=='boolean')
      return '请填写内链的锚文本和插入位置。';
    let id;
    if(link.targetId!==undefined){
      const candidate=items.find(i=>i.id===link.targetId&&i.included);
      if(!text(link.targetId,60)||link.url!==''||!candidate||candidate.id===article.id)return '请重新选择已纳入的内链目标文章。';
      id=address(candidate.placement?.url)||'article:'+link.targetId;
    }else{
      id=address(link.url);
      if(!text(link.url,2048)||!id)return '内链请使用payoneer.cn的HTTPS地址。';
    }
    if(seen.has(id)||id===primary)return '内链目标不能重复或指向本页、待合并的原文。';
    seen.add(id);
  }
  return '';
}
