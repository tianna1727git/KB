import {normalizeEditorial,normalizeSeoReview,reviewContext} from './seo-editorial.mjs';
import {GEO_VERSION,seoAudit} from './content-rules.mjs';
import {currentInsight,channelSources} from './insights-policy.mjs';
import {isSocialSource,seoLearning,learningAllowed} from './source-scope.mjs';

export function outdatedBriefSources(task,sources){
  const brief=task.writingBrief;
  if(!brief)return false;
  if(task.taskType==='GEO'){
    return (brief.learningOrigins||brief.learningArticles||[]).some(item=>!learningAllowed(item,sources,'geo'));
  }
  // Topic excerpts in saved research are independent of editable learning notes.
  const excerpts=[...(brief.sourceReferences||[]),...(brief.evidenceDetails||[]).filter(item=>item.type==='article')];
  return excerpts.some(item=>!learningAllowed(item,sources,'seo'));
}

export function scopedSources(items,docs,geo=false){
  if(geo)return items;
  const social=new Set(docs.filter(isSocialSource).map(d=>d.id));
  return items.filter(item=>!social.has(item.docId)&&!isSocialSource(item));
}

// Avoid silently changing previously confirmed materials on legacy tasks.
export function scopedTask(task,sources=[]){
  const snapshots=[...task.insightContext||[],...task.materials||[],...task.evidence||[]];
  const channel=task.taskType==='GEO'?'geo':'seo',active=channelSources(sources,channel);
  if(snapshots.some(s=>(s.insightSourceId||s.kind==='insightArticle'||s.externalPublic&&s.sourceId)&&!currentInsight(s,active,channel))){
    throw Object.assign(Error('信源或引用权限已变化，请返回研究，重新确认素材。'),{code:409});
  }
  if(outdatedBriefSources(task,sources))throw Object.assign(Error('选题信源权限已变化，请返回研究重新分析。'),{code:409});
  if(task.taskType==='GEO')return task;
  const social=new Set(sources.filter(isSocialSource).map(s=>s.id));
  if(snapshots.some(s=>isSocialSource(s)||social.has(s.insightSourceId)||social.has(s.sourceId))){
    throw Error('原稿含社交渠道来源。请返回研究，重新选择官网或原始资料。');
  }
  if(!task.writingBrief)return task;
  const brief=task.writingBrief;
  return {...task,writingBrief:{...brief,...seoLearning(brief,sources)}};
}

export function invalidateReview(t){
  return {approvedAt:null,handoff:null,checkSummary:'',issues:[],
    ...(t.taskType==='GEO'?{geoMissing:[],geoReviewVersion:null}:{
      seoReview:null,seoMissing:[],
      previousSeoIssues:[...t.previousSeoIssues||[],...t.issues||[]].filter(i=>i.severity!=='low')
    })};
}

export function draftPatch(t,output,draft,profile){
  const next={...invalidateReview(t),...draft,writerRevision:profile.revision};
  if(t.taskType!=='GEO'){
    next.editorial=normalizeEditorial(output,{...t,...next});
    next.editorial.profileRevision=profile.revision;
  }
  return next;
}

export function reviewInput(t){
  return {title:t.title,seoTitle:t.seoTitle,metaDescription:t.metaDescription,slug:t.slug,
    markdown:t.markdown,materials:t.materials||[],evidence:t.evidence,rules:t.rules,
    writingRules:t.writingRules||'',audience:t.audience,keyword:t.writingBrief?.seo?.coreKeyword||t.keyword,
    ctas:t.ctas||[],...(t.taskType==='GEO'?{}:{...reviewContext(t),pageChecks:seoAudit(t,t.markdown)})};
}

export function reviewPatch(t,output,profile){
  const base={stage:'review',approvedAt:null,checkerRevision:profile.revision};
  if(t.taskType!=='GEO'){
    const r=normalizeSeoReview(output,t);
    return {...base,...(r.editorial.blocked?{}:{missing:[]}),issues:r.issues,checkSummary:r.summary,seoMissing:r.missing,
      seoReview:{...r.editorial,profileRevision:profile.revision},previousSeoIssues:[]};
  }
  if(typeof output.summary!=='string'||!Array.isArray(output.issues)||output.issues.length>50||
    output.issues.some(x=>!['high','medium','low'].includes(x?.severity)||typeof x.quote!=='string'||!x.quote||
      !t.markdown.includes(x.quote)||typeof x.reason!=='string'||typeof x.suggestion!=='string')){
    throw Error('检查结果缺少有效段落定位，请重试');
  }
  return {...base,issues:output.issues,checkSummary:output.summary,geoReviewVersion:GEO_VERSION,
    geoMissing:Array.isArray(output.missing)?output.missing.filter(v=>typeof v==='string').slice(0,50):[]};
}
