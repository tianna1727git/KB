import {INSIGHT_CHANNELS,SOURCE_ATTRIBUTES,sourceChannels,isSocialSource,channelSources,matchesSource,brandSite,sourceBrandSite,sourcePaused,insightAddress} from './source-scope.mjs';
export {sourceChannels,channelSources};
export const INSIGHT_DAYS=[7,15,30,60,90,180];
export function insightDays(value=15){const days=Number(value)===14?15:Number(value);if(!INSIGHT_DAYS.includes(days))throw Error('请选择近7、15、30、60、90或180天');return days;}
export function citationPriority(source){return Number.isInteger(source?.citationPriority)&&source.citationPriority>0?source.citationPriority:100;}

export function sourceIdentity(source){
 const address=value=>{
  if(!value)return '';
  try{const url=new URL(value);url.hash='';return url.href;}catch{return String(value).trim();}
 };
 return JSON.stringify([source.type,address(source.url),address(source.feedURL),source.collectorSourceId||'']);
}

// Keep collection status separate from the permissions used by a writer.
// The unscoped catalog may only show a citation if every channel agrees.
export function configuredSource(source,prior){
 const attribute=source.attribute??prior?.attribute??'unknown';
 if(typeof attribute!=='string'||!Object.hasOwn(SOURCE_ATTRIBUTES,attribute))throw Error('请选择有效的信源属性。');
 const paused=source.paused??prior?.paused??false;
 if(typeof paused!=='boolean')throw Error('信源状态无效。');
 const channels=sourceChannels(source),keys=Object.keys(channels);
 if(typeof channels!=='object'||Array.isArray(channels)||!keys.length||keys.some(k=>!INSIGHT_CHANNELS.includes(k)))
  throw Error('请为信源选择SEO、GEO或SMO。');
 if(channels.seo&&isSocialSource(source))throw Error('SEO不使用公众号或社媒信源，请选择官网或其他公开网页。');
 const replaced=prior&&sourceIdentity(prior)!==sourceIdentity(source);
 const rules={};
 for(const k of keys){
  const rule=channels[k];
  if(!rule||typeof rule.enabled!=='boolean'||typeof rule.canCite!=='boolean')
   throw Error('请确认信源的启用和引用设置。');
  const priority=rule.citationPriority??100;
  if(!Number.isInteger(priority)||priority<1||priority>999)throw Error('引用优先级须为1–999的整数');
  rules[k]={enabled:rule.enabled,canCite:!replaced&&rule.canCite,citationPriority:priority};
 }
 const suspended=sourcePaused({...source,paused});
 const enabled=!suspended&&keys.some(k=>rules[k].enabled);
 const canCite=enabled&&keys.every(k=>rules[k].enabled&&rules[k].canCite);
 const priority=canCite?Math.max(...keys.map(k=>rules[k].citationPriority)):100;
 return {...source,id:replaced?crypto.randomUUID():source.id,attribute,paused:suspended,channels:rules,enabled,canCite,citationPriority:priority};
}

// Index only known article addresses for shared publishing hosts. This index
// is request-local, never part of a source settings record or model input.
export function withArticleURLs(sources,articles){
 const byId=new Map(sources.filter(s=>s.type!=='website').map(s=>[s.id,new Set()]));
 for(const row of articles){
  const urls=byId.get(row.sourceId);
  if(!urls)continue;
  const url=insightAddress(row.url);
  if(url)urls.add(url.href);
 }
 return sources.map(s=>byId.has(s.id)?{...s,articleURLs:byId.get(s.id)}:s);
}

export function insightPolicyKey(source){
 const fields=[source?.id,source?.url||'',source?.feedURL||'',source?.enabled===true,source?.canCite===true,citationPriority(source)];
 // Keep existing signatures valid for unclassified sources.
 if(source?.attribute&&source.attribute!=='unknown')fields.push(source.attribute);
 return JSON.stringify(fields);
}
export function withInsightPolicy(article,sources=[],sites=[]){
 const source=sources.find(s=>s.id===article.sourceId);
 const canCite=source?.enabled===true&&!sourcePaused(source)&&source.canCite===true;
 // A feed may syndicate third-party pages. Check the article URL separately
 // and never promote an external feed to a source of internal links.
 const site=brandSite(article,sites);
 const isOwned=site>=0&&!!source&&sourceBrandSite(source,sites)===site;
 return {...article,sourceName:source?.name||article.sourceName,sourceType:source?.type||article.sourceType,
  sourceAttribute:isOwned?'owned':source?.attribute||'unknown',insightChannel:source?.insightChannel,
  insightUsage:canCite?'可核验后引用':'仅学习',
  site,isOwned,insightSourceId:article.sourceId,insightPolicyKey:insightPolicyKey(source),
  citationPriority:citationPriority(source),usageScope:canCite?'reference':'writing',canCite,
  referenceURL:canCite?article.url:'',externalPublic:true,publicVerifiedAt:article.fetchedAt,
  body:article.content||article.body,docId:null,usageRevision:0};
}


// A snapshot is invalidated only by changes to the task's own permissions.
export function currentInsight(item,sources,channel){
 if(item.insightChannel&&item.insightChannel!==channel)return false;
 const id=item.insightSourceId||item.sourceId;
 const source=sources.find(s=>s.id===id);
 if(!matchesSource(source,item,channel)||item.canCite&&!source.canCite)return false;
 return !item.insightSourceId||item.insightPolicyKey===insightPolicyKey(source);
}

export function insightArticles(articles,sources,channel,sites){
 const byId=new Map(sources.map(s=>[s.id,s]));
 return articles.filter(a=>matchesSource(byId.get(a.sourceId),a,channel))
   .map(a=>withInsightPolicy(a,sources,sites));
}
