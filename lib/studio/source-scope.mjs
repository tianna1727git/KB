// A feed can contain links from another channel. Check both the registered
// source and the page itself, never an untrusted substring in a URL.
const socialHost = /(?:^|\.)(?:weixin\.qq\.com|wechat\.com|xiaohongshu\.com|xhslink\.com|weibo\.(?:com|cn)|douyin\.com|zhihu\.com|bilibili\.com|kuaishou\.com|linkedin\.com|facebook\.com|instagram\.com|threads\.net|twitter\.com|x\.com|youtube\.com|youtu\.be|tiktok\.com|reddit\.com)$/i;

export function isSocialSource(source) {
  if (!source) return false;
  if (source.provider==='mangyun'||[source.type, source.sourceType, source.channel, source.category, source.source, source.sourceName].some(t=>/^(?:wechat|weixin|social|社媒|微信|微信公众号|公众号|知乎|小红书|抖音|微博)$/i.test(String(t||'').trim()))) return true;
  const links = typeof source==='string' ? [source] : [
    source.url, source.referenceURL, source.originalReferenceURL, source.resolvedURL, source.feedURL, source.sourceURL, source.source
  ];
  return links.some(value=>{
    if (typeof value!=='string' || !value.includes('.')) return false;
    try {
      const link=value.trim();
      const url = new URL(/^https?:\/\//i.test(link)? link : 'https://'+link.replace(/^\/\//,''));
      return socialHost.test(url.hostname.replace(/\.$/,''));
    } catch { return false; }
  });
}

export function scopeAllows(source,url){
 let path;
 try{
  const page=new URL(url),base=source.url||source.feedURL;
  if(source.type==='website'&&base&&page.origin!==new URL(base).origin)return false;
  path=page.pathname;
 }catch{return false;}
 const paths=text=>String(text||'').split(/[\s,，]+/).filter(Boolean);
 const matches=p=>path===p||path.startsWith(p.endsWith('/')?p:p+'/');
 return !paths(source.excludePaths).some(matches)&&(!paths(source.includePaths).length||paths(source.includePaths).some(matches));
}

export const INSIGHT_CHANNELS=['seo','geo','smo'];
// "owned" is derived from Brands at read time, never a user-supplied role.
export const SOURCE_ATTRIBUTES={
  unknown:'未分类',competitor:'竞品',platform:'平台官方',regulator:'政府与监管机构',
  media:'行业媒体',expert:'专业机构'
};
export const legacyCollector=s=>s.type==='wechat'&&s.collectorClientId==='we-mp-rss';
export const sourcePaused=s=>s.paused===true||legacyCollector(s);

// Suggestions are opt-in UI defaults, never a migration or a grant on read.
export function suggestedChannels(source,sites=[]){
  const canCite=sourceBrandSite(source,sites)>=0||['regulator','platform','expert'].includes(source.attribute);
  const keys=isSocialSource(source)?['geo','smo']:INSIGHT_CHANNELS;
  return Object.fromEntries(keys.map(key=>[key,{enabled:true,canCite,citationPriority:100}]));
}

// A shared address is collected once. Before channel settings existed both
// writers could use sites, but social feeds were excluded from SEO.
export function sourceChannels(source){
  if(source.channels!==undefined)return source.channels??{};
  const policy={enabled:source.enabled===true,canCite:source.canCite===true,citationPriority:source.citationPriority||100};
  return isSocialSource(source)?{geo:policy,smo:{...policy}}:{seo:policy,geo:{...policy}};
}

export function channelSources(sources,channel){
  if(!INSIGHT_CHANNELS.includes(channel))throw Error('信源分类无效');
  return sources.flatMap(source=>{
    const rule=sourceChannels(source)[channel];
    if(sourcePaused(source)||rule?.enabled!==true||channel==='seo'&&isSocialSource(source))return [];
    const {channels,articleURLs,...info}=source;
    return [{...info,insightChannel:channel,enabled:true,canCite:rule.canCite===true,citationPriority:rule.citationPriority||100}];
  });
}

export function matchesSource(source,article,channel){
  return !!source?.enabled&&!sourcePaused(source)&&!(channel==='seo'&&isSocialSource(article))&&
    (source.type!=='website'||scopeAllows(source,article.url));
}

// Identify a page even when a tracking parameter or fragment has been added.
// Keep functional query parameters (e.g. distinct WeChat article IDs).
export function insightAddress(value){
  if(!value)return null;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password)return null;
    url.hash='';url.hostname=url.hostname.replace(/\.+$/,'');
    for(const key of [...url.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(key))url.searchParams.delete(key);
    url.searchParams.sort();
    return url;
  }catch{return null;}
}
function registrations(url,sources){
  const matches=[];
  let registeredSite=false,inScope=false;
  for(const s of sources){
    const base=insightAddress(s.url||s.feedURL);
    if(s.type==='website'){
      if(base?.origin!==url.origin)continue;
      registeredSite=true;
      if(!scopeAllows({...s,url:base.href},url.href))continue;
      inScope=true;
    }else if(base?.href!==url.href&&insightAddress(s.feedURL)?.href!==url.href&&!s.articleURLs?.has(url.href))continue;
    matches.push(s);
  }
  return {matches,outside:registeredSite&&!inScope};
}
export function insightURLSources(value,sources){
  const url=insightAddress(value);
  return url?registrations(url,sources).matches:[];
}
// Public search results not registered in Sources retain their usual checks.
// A registered page cannot regain permission via a redirect or manual URL.
export function insightURLAllowed(value,sources,channel,needsCitation=false){
  const url=insightAddress(value);
  if(!url||!INSIGHT_CHANNELS.includes(channel)||channel==='seo'&&isSocialSource(url.href))return false;
  const {matches,outside}=registrations(url,sources);
  if(outside)return false;
  if(!matches.length)return true;
  // Pre-library configurations can register the same page once per channel.
  // A missing channel on another copy is not an explicit grant or revocation.
  const assigned=matches.filter(s=>Object.hasOwn(sourceChannels(s),channel));
  return assigned.length>0&&assigned.every(s=>{
    const rule=sourceChannels(s)[channel];
    return !sourcePaused(s)&&rule?.enabled===true&&(!needsCitation||rule.canCite===true)&&
      !(channel==='seo'&&isSocialSource(s));
  });
}
export function learningAllowed(item,sources,channel){
  const id=item.insightSourceId||item.sourceId;
  if(id&&!matchesSource(channelSources(sources,channel).find(s=>s.id===id),item,channel))return false;
  if(item.resolvedSourceId&&!matchesSource(channelSources(sources,channel).find(s=>s.id===item.resolvedSourceId),{url:item.resolvedURL},channel))return false;
  if(channel==='seo'&&isSocialSource(item))return false;
  return [item.url,item.resolvedURL].every(url=>!url||insightURLAllowed(url,sources,channel));
}

// Older reports can contain a single note distilled from several channels.
// Drop notes if a contributing page has left the SEO scope.
export function seoLearning(report, sources=[]) {
  const pages=Array.isArray(report?.learningArticles)?report.learningArticles:[];
  const learningArticles=pages.filter(a=>learningAllowed(a,sources,'seo'));
  const ids=new Set(learningArticles.map(a=>a.id));
  const excludedSocial=learningArticles.length!==pages.length||(report?.learnedIds||[]).some(id=>!ids.has(id));
  return {
    learningArticles, excludedSocial,
    learningNotes:excludedSocial?'':report?.learningNotes||'',
    learnedIds:excludedSocial?[]:report?.learnedIds||[]
  };
}

// Match the exact configured origin and path. Another regional site may
// provide editorial context, but isn't a target-site internal link.
export function brandSite(page, sites=[]) {
  if(!page?.url||isSocialSource(page))return -1;
  try{
    const url=new URL(page.url);
    if(!/^https?:$/.test(url.protocol)||url.username||url.password)return -1;
    return sites.findIndex(value=>{
      const site=new URL(value),root=site.pathname.replace(/\/$/,'');
      return url.origin===site.origin&&(url.pathname===root||url.pathname.startsWith(root+'/'));
    });
  }catch{return -1;}
}

// Use the same entry URL as the website crawler or feed reader. A source's
// name and the legacy isOwned checkbox never establish ownership.
export function sourceBrandSite(source, sites) {
  const {type,url,feedURL}=source;
  const address=type==='website' ? url||feedURL : feedURL||url;
  return brandSite({...source,url:address},sites);
}

export function withSourceOwnership(sources, sites) {
  return sources.map(source=>({...source,isOwned:sourceBrandSite(source,sites)>=0}));
}

// Only use non-advertising, non-social pages as evidence of an answer gap.
// Keep the original provider snapshot for site-position reporting.
export function organicSample(row) {
  if(!row||isSocialSource(row)||row.isAd||row.sponsored||/^(?:广告|推广|ad|sponsored)$/i.test(row.type||''))return false;
  return !!(row.title?.trim?.()||row.description?.trim?.());
}

// Called after matching the reader's task. A configured first-party source
// is more useful than a popular syndicated story, regardless of view count.
export function prioritizeSites(articles, sites=[]) {
  const priority=a=>{
    const position=brandSite(a,sites);
    return position>=0?position:sites.length;
  };
  return articles.filter(a=>!isSocialSource(a))
    .map(a=>[a,priority(a)]).sort(([a,i],[b,j])=>i-j||(b.score||0)-(a.score||0))
    .map(([a])=>a);
}
