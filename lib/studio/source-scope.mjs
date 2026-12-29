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

// Older reports can contain a single note distilled from several channels.
// Do not reuse it if any contributing page was social. The DB read is read-only.
export function seoLearning(report, sources=[]) {
  const pages=Array.isArray(report?.learningArticles)?report.learningArticles:[];
  const socialIds=new Set(sources.filter(isSocialSource).map(s=>s.id).filter(Boolean));
  const learningArticles=pages.filter(a=>!socialIds.has(a.sourceId)&&!isSocialSource(a));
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
