import {worldFirst1688Paths} from './worldfirst-pages.mjs';
import {fetchPublicResource,parseFeed,parsePage} from './insights.mjs';
import {convert} from 'html-to-text';
import {publicReferenceURL} from './usage-scope.mjs';

export function sourceFamily(source){
 let host='';
 try{host=new URL(source.url||source.feedURL).hostname;}catch{}
 return ['social','wechat'].includes(source.type)||/(^|\.)(xiaohongshu\.com|xhslink\.com|weibo\.com|douyin\.com)$/.test(host)?'社媒':'官网';
}
export function siteURL(value,base){
 try{
  const url=new URL(value.replaceAll('&amp;','&'),base);
  if(url.origin!==new URL(base).origin)return '';
  url.hash='';
  for(const key of [...url.searchParams.keys()])if(/^utm_|^from$/.test(key))url.searchParams.delete(key);
  return publicReferenceURL(url.href);
 }catch{return '';}
}
export function scopeAllows(source,url){
 let path;
 try{path=new URL(url).pathname;}catch{return false;}
 const paths=text=>String(text||'').split(/[\s,，]+/).filter(Boolean);
 const matches=p=>path===p||path.startsWith(p.endsWith('/')?p:p+'/');
 return !paths(source.excludePaths).some(matches)&&(!paths(source.includePaths).length||paths(source.includePaths).some(matches));
}
export function requiredSiteURLs(source){
 const base=source.url||source.feedURL;
 return new URL(base).origin==='https://www.worldfirst.com.cn'
  ?worldFirst1688Paths.map(path=>new URL(path,base).href).filter(url=>scopeAllows(source,url)):[];
}
export function officialArticle(raw,url){
 const page=parsePage(raw,url);
 const heading=raw.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
 if(heading){
  const title=convert(heading,{wordwrap:false}).trim();
  if(title)page.title=title.slice(0,300);
 }
 return page;
}
function verifiedStaticArticle(body,url){
 const clean=body.replace(/<(nav|footer|header|aside|svg|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
 const page=officialArticle(clean,url);
 const text=convert(clean,{wordwrap:false,selectors:[{selector:'img',format:'skip'},{selector:'a',options:{ignoreHref:true}}]}).trim();
 if(text.includes('1688')&&!page.content.includes('1688'))page.content=text.slice(0,18000);
 if(!page.title)page.title=text.split(/\n+/).find(line=>line.includes('1688'))?.trim().slice(0,100)||'';
 return page;
}
export function contentKind(article){
 if(article.contentKind)return article.contentKind;
 let path='';
 try{path=new URL(article.url).pathname;}catch{}
 if(article.sourceType==='faq')return '产品文档';
 if(/公告|通知|下线|发布会/.test(article.title)||/\/(news|blog|press|events?|announcements?)(\/|$)/i.test(path))return '资讯';
 return /\/(help|docs?|guides?|faq|manual|content\/articles)(\/|$)/i.test(path)||/指南|常见问题|操作手册/.test(article.title)?'产品文档':'其他网页';
}
const table='official_site_pages';
export async function siteTable(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS official_site_pages (site TEXT NOT NULL,url TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL DEFAULT \'待采集\',checked TEXT NOT NULL DEFAULT \'\',message TEXT NOT NULL DEFAULT \'\',PRIMARY KEY(site,url))').run();
}
export const siteKey=(uid,s)=>JSON.stringify([uid,s.id,s.url||s.feedURL,s.includePaths||'',s.excludePaths||'']);
async function enqueue(db,key,links){
 const unique=[...new Map(links.map(l=>[l.url,l])).values()];
 const statements=[];
 for(let i=0;i<unique.length;i+=20){
  const batch=unique.slice(i,i+20);
  statements.push(db.prepare('INSERT OR IGNORE INTO '+table+' (site,url,kind) VALUES '+batch.map(()=>'(?,?,?)').join(',')).bind(...batch.flatMap(l=>[key,l.url,l.kind])));
  if(statements.length===40){await db.batch(statements.splice(0));}
 }
 if(statements.length)await db.batch(statements);
}
export async function crawlSite(db,uid,source,now,fetcher=fetch,keyword=''){
 const base=source.url||source.feedURL,key=siteKey(uid,source);
 await siteTable(db);
 const seeds=[{url:base,kind:'入口'},{url:new URL('/robots.txt',base).href,kind:'索引'},{url:new URL('/sitemap.xml',base).href,kind:'索引'}];
 for(const path of String(source.includePaths||'').split(/[\s,，]+/).filter(Boolean))seeds.push({url:new URL(path,base).href,kind:'栏目'});
 if(source.feedURL&&siteURL(source.feedURL,base))seeds.push({url:source.feedURL,kind:'订阅'});
 // WorldFirst publishes its product documentation in a separate sitemap.
 if(new URL(base).hostname==='www.worldfirst.com.cn')seeds.push({url:new URL('/content/sitemap.xml',base).href,kind:'索引'});
 const required=new Set(requiredSiteURLs(source));
 await enqueue(db,key,[...seeds,...Array.from(required,url=>({url,kind:'正文'}))]);
 const requiredRows=required.size?(await db.prepare('SELECT * FROM '+table+' WHERE site=? AND url IN ('+Array.from(required,()=>'?').join(',')+') AND state<>? ORDER BY rowid').bind(key,...required,'已入库').all()).results:[];

 const items=[],updates=[];
 let failures=0,successfulReads=0;
 const rounds=3+Math.ceil(requiredRows.length/6);
 for(let round=0;round<rounds;round++){
  const {results}=await db.prepare('SELECT * FROM '+table+' WHERE site=? AND checked<? ORDER BY CASE WHEN checked=\'\' AND kind IN (\'入口\',\'索引\',\'栏目\',\'订阅\') THEN 0 WHEN checked=\'\' THEN 1 ELSE 2 END,checked,rowid LIMIT 6').bind(key,now).all();
  if(keyword){
   const preferred=await db.prepare("SELECT * FROM "+table+" WHERE site=? AND checked<? AND kind='正文' AND instr(lower(url),lower(?))>0 ORDER BY checked,rowid LIMIT 4").bind(key,now,keyword).all();
   const first=preferred.results.filter(row=>scopeAllows(source,row.url));
   results.splice(0,results.length,...[...first,...results.filter(row=>!first.some(p=>p.url===row.url))].slice(0,6));
  }
  if(round===0&&results.length===6){
   const retry=await db.prepare("SELECT * FROM "+table+" WHERE site=? AND state='读取失败' AND checked<? ORDER BY checked,rowid LIMIT 1").bind(key,now).first();
   if(retry&&!results.some(row=>row.url===retry.url))results[5]=retry;
  }
  const priority=requiredRows.splice(0,6);
  if(priority.length)results.splice(0,results.length,...priority,...results.filter(row=>!priority.some(p=>p.url===row.url)).slice(0,6-priority.length));
  if(!results.length)break;
  const outcomes=await Promise.all(results.map(async row=>{
   try{
    const read=url=>fetchPublicResource(url,(target,options)=>{
     if(!siteURL(target,base))throw Error('跳转至其他域名');
     return fetcher(target,options);
    });
    const {url,body}=await read(row.url);
    if(!siteURL(url,base))throw Error('跳转至其他域名');
    const links=[];
    function add(value,kind){
     const link=siteURL(value,url);
     if(!link||/\.(?:jpg|png|svg|webp|gif|pdf|zip|js|css|mp4|woff2?)(?:\?|$)/i.test(link))return;
     if(kind==='正文'&&!scopeAllows(source,link))return;
     links.push({url:link,kind});
    }
    if(row.url.endsWith('/robots.txt')){
     for(const m of body.matchAll(/^sitemap:\s*(\S+)/gim))add(m[1],'索引');
    }else if(/<(sitemapindex|urlset)\b/i.test(body)){
     const kind=/<sitemapindex\b/i.test(body)?'索引':'正文';
     for(const m of body.matchAll(/<loc\b[^>]*>\s*(?:<!\[CDATA\[)?([^<\]]+)/gi))add(m[1].trim(),kind);
    }else{
     const feed=parseFeed(body,url);
     if(feed){for(const item of feed)add(item.url,'正文');}
     else{
      for(const m of body.matchAll(/<link\b[^>]+>/gi))if(/application\/(?:rss|atom)\+xml/i.test(m[0])){const href=m[0].match(/href=["']([^"']+)/i);if(href)add(href[1],'订阅');}
      for(const m of body.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi))add(m[1],'正文');
      const clean=body.replace(/<(nav|footer|header|aside)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
      const canonical=[...body.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]).find(tag=>/rel=["']canonical["']/i.test(tag))?.match(/href=["']([^"']+)/i)?.[1];
      const canonicalURL=canonical&&siteURL(canonical,url);
      const articleURL=canonicalURL&&scopeAllows(source,canonicalURL)?canonicalURL:url;
      const requiredStatic=required.has(row.url)&&new URL(row.url).pathname.startsWith('/static/');
      let page=requiredStatic?verifiedStaticArticle(body,articleURL):officialArticle(clean,articleURL);
      if(requiredStatic&&!page.content.includes('1688')&&row.url.endsWith('/index.html')){
       const alternative=await read(row.url.slice(0,-'index.html'.length));
       if(!scopeAllows(source,alternative.url))throw Error('正文跳转至采集范围外');
       page=verifiedStaticArticle(alternative.body,articleURL);
      }
      if(!page.publishedAt&&!page.updatedAt){
       const stamp=clean.match(/<time\b[^>]*datetime=["']([^"']+)/i)?.[1];
       if(stamp&&Number.isFinite(Date.parse(stamp)))page.publishedAt=new Date(stamp).toISOString();
      }
      const verifiedBody=required.has(row.url)&&/1688/.test(page.content);
      if(scopeAllows(source,url)&&(!required.has(row.url)||verifiedBody)&&page.title&&page.content.length>=15&&(verifiedBody||page.publishedAt||page.updatedAt||/<article\b/i.test(clean)||(/<main\b|<h1\b/i.test(clean)&&row.kind==='正文'))){
       page.contentKind=contentKind(page);
       page.language=clean.match(/<html[^>]*\blang=["']([^"']+)/i)?.[1]||null;
       page.section=new URL(url).pathname.split('/').filter(Boolean).slice(0,-1).join('/');
       return {row,links,page,state:'已入库',message:''};
      }
     }
    }
    if(required.has(row.url))return {row,links,state:'读取失败',message:'未取得该页面的1688相关正文'};
    return {row,links,state:'已检查',message:'索引、栏目或未识别到文章正文'};
   }catch(e){
    const optionalIndex=seeds.some(s=>s.kind==='索引'&&s.url===row.url)&&/HTTP (404|410)\b/.test(e.message);
    return {row,links:[],state:optionalIndex?'已检查':'读取失败',message:optionalIndex?'未提供此默认索引':String(e.message).slice(0,200)};
   }
  }));
  for(const o of outcomes){
   await enqueue(db,key,o.links);
   if(o.state==='读取失败')failures++;
   else if(o.row.kind!=='索引')successfulReads++;
   if(o.page)items.push(o.page);
   // Article rows are acknowledged only after the caller has stored their bodies.
   const update=db.prepare('UPDATE '+table+' SET state=?,checked=?,message=? WHERE site=? AND url=?').bind(o.state,now,o.message,key,o.row.url);
   if(o.page){updates.push(update);await db.prepare('UPDATE '+table+' SET checked=? WHERE site=? AND url=?').bind(now,key,o.row.url).run();}
   else await update.run();
  }
 }
 return {items,updates,failures,state:failures?(successfulReads?'partial':'failed'):'done',method:'官网分批采集'};
}
