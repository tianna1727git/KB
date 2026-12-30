import {compile} from 'html-to-text';
import {publicReferenceURL} from './usage-scope.mjs';

const MAX_EXCERPT=3200, HTML_LIMIT=2_000_000, PDF_LIMIT=5_000_000;
const tidy=s=>typeof s==='string'?s.replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim():'';
class ReadError extends Error {}
class RestrictedSource extends Error {
 constructor(){
  super('该信源未启用GEO学习，请重新选择引用或调整信源设置。');
  this.code=409;
 }
}

function checkedURL(value,base){
 try{
  const u=new URL(value,base);
  u.hostname=u.hostname.replace(/\.+$/,'');
  if(u.href.length<=4096)return publicReferenceURL(u.href);
 }catch{}
 throw new ReadError('链接不是可公开访问的 HTTPS 地址');
}
function key(url){
 const u=new URL(url);
 for(const name of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(name))u.searchParams.delete(name);
 return u.href.replace(/\/(?=\?|$)/,'');
}

// Keep the bytes until we know whether this is a PDF or a legacy Chinese page.
async function download(url,fetcher,allowed){
 const signal=AbortSignal.timeout(12000);
 for(let i=0;i<4;i++){
  const r=await fetcher(url,{redirect:'manual',credentials:'omit',signal,
   headers:{Accept:'text/html,application/xhtml+xml,application/pdf,text/plain;q=0.8','Accept-Language':'zh-CN,zh;q=0.9,en;q=0.7'}});
  const reader=r.body?.getReader();
  try{
   if([301,302,303,307,308].includes(r.status)){
    const location=r.headers.get('location');
    if(!location)throw new ReadError('网站没有返回跳转地址');
    url=checkedURL(location,url);
    if(!allowed(url))throw new RestrictedSource();
    continue;
   }
   if(!r.ok)throw new ReadError(({401:'原文需要登录',402:'原文需要订阅',403:'网站拒绝访问',429:'网站限制访问频率，请稍后重试'})[r.status]||'网站返回 HTTP '+r.status);
   if(!reader)throw new ReadError('网站没有返回正文');
   const type=r.headers.get('content-type')||'';
   const limit=/^(?:text\/|application\/xhtml)/i.test(type)?HTML_LIMIT:PDF_LIMIT;
   const tooLarge=new ReadError('原文超过 '+(limit/1_000_000)+' MB，无法读取');
   if(Number(r.headers.get('content-length'))>limit)throw tooLarge;
   const chunks=[];
   let size=0;
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit)throw tooLarge;
    chunks.push(value);
   }
   const bytes=new Uint8Array(size);
   let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   return {url,bytes,type};
  }finally{await reader?.cancel().catch(()=>{});}
 }
 throw new ReadError('链接跳转次数过多');
}

function decode(bytes,type){
 const prefix=new TextDecoder().decode(bytes.subarray(0,4096));
 const label=/charset\s*=\s*["']?([\w-]+)/i;
 const charset=type.match(label)?.[1]||prefix.match(/<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i)?.[1];
 for(const encoding of new Set(['utf-8',charset||'gb18030'])){
  try{return new TextDecoder(encoding,{fatal:true}).decode(bytes);}catch{}
 }
 throw new ReadError('无法识别原文编码');
}

// Verification and login are themselves normal subjects of these articles.
// Detect reading barriers, not instructions to verify a merchant's account.
const access=/(?:登录|订阅|付费|开通会员)(?:后|即可|后方可|后可|后才可)?(?:继续阅读|阅读|查看全文|查看剩余)|剩余.{0,12}(?:登录|订阅)|(?:subscribe|sign in|log in) to (?:read|continue)|验证您是人类|完成.{0,6}验证后继续访问|拖动滑块|verify (?:that )?you are human|checking your browser|enable javascript and cookies|access denied/i;
const gateTitle=/^(?:(?:用户|请先)?登录|请完成验证|安全验证|安全检查|访问异常|请稍候|just a moment|sign in|log ?in|captcha|403 forbidden|404 not found)(?:\s|$|[-|_，,。.：:])/i;
const gated='原文需要登录、订阅或完成验证';
function usable(text,title,snippet){
 const s=tidy(text).slice(0,MAX_EXCERPT);
 if(!s||access.test(s)||gateTitle.test(s)||/[\u0000\ufffd]/.test(s))return false;
 const prose=s.replace(tidy(title),'').trim();
 if(!prose||prose===tidy(snippet))return false;
 return prose.length>=(/\p{Script=Han}/u.test(prose)?45:80)&&/[。！？；，.!?,;]/.test(prose);
}

// Capture the article and headings in one DOM pass; ordinary div-only pages
// can still provide prose, but menu links, forms and page chrome cannot.
const skip=['nav','footer','aside','form','button','input','noscript','template','svg','img','iframe',
 '[hidden]','[aria-hidden="true"]','[role="navigation"]','.menu','.nav','.footer','.sidebar','.related','.comments',
 '[style*="display:none"]','[style*="display: none"]'];
const containers=['article','main','[itemprop="articleBody"]','#js_content','.article-content','.post-content','.entry-content','#article_content'];
const render=compile({
 wordwrap:false,baseElements:{selectors:[]},limits:{maxDepth:75,maxChildNodes:8000},
 selectors:[
  ...skip.map(selector=>({selector,format:'skip'})),
  ...containers.map(selector=>({selector,format:'capture'})),
  ...['h1','h2','h3','h4','title'].map(selector=>({selector,format:'capture'})),
  {selector:'meta',format:'description'},{selector:'a',format:'skip'},
  {selector:'p > a',format:'inline'},{selector:'header',format:'skip'}
 ],
 formatters:{
  description({attribs:a},_,builder){
   if(/^(?:og:)?description$/i.test(a.name||a.property))builder.metadata.summary||=tidy(a.content).slice(0,400);
  },
  capture(node,walk,builder){
   const info=builder.metadata;
   builder.openBlock();
   walk(node.children,builder);
   builder.closeBlock({blockTransform:value=>{
    const text=tidy(value);
    if(node.name==='title'){info.title=text;return '';}
    if(/^h[1-4]$/.test(node.name)){if(text&&info.headings.length<16)info.headings.push(text.slice(0,100));return '';}
    if(text.length>info.body.length)info.body=text;
    return value;
   }});
  }
 }
});

function structuredBody(html){
 let body='';
 for(const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)){
  let data;
  try{data=JSON.parse(match[1]);}catch{continue;}
  const queue=[data];
  while(queue.length){
   const obj=queue.pop();
   if(!obj||typeof obj!=='object')continue;
   if(String(obj.isAccessibleForFree).toLowerCase()==='false')throw new ReadError(gated);
   if(typeof obj.articleBody==='string'&&obj.articleBody.length>body.length)body=obj.articleBody;
   if(Array.isArray(obj)){for(const item of obj)queue.push(item);}
   else queue.push(obj['@graph'],obj.mainEntity,obj.hasPart);
  }
 }
 return body;
}
function webPage(html,ref){
 const info={headings:[],body:''};
 const visible=tidy(render(html,info));
 if([info.title,...info.headings].some(t=>gateTitle.test(t)||access.test(t))||access.test(visible))throw new ReadError(gated);
 const structured=structuredBody(html);
 const body=structured?tidy(render(structured,{headings:[],body:''})):'';
 const summary=info.summary;
 const text=[info.body,body,visible].find(t=>usable(t,ref.title,ref.snippet)&&t!==summary);
 if(text)return {text,headings:info.headings};
 return {summary,reason:/启用\s*JavaScript|enable JavaScript|id=["'](?:app|root|__next)["']/i.test(html)?
  '网页需要动态加载，未返回可读正文':'网页未提供足够的正文'};
}

async function pdfText(bytes){
 let pdf;
 try{
  const {getDocumentProxy}=await import('unpdf');
  pdf=await getDocumentProxy(bytes,{isEvalSupported:false,disableFontFace:true,verbosity:0});
  let text='';
  for(let i=1;i<=Math.min(pdf.numPages,8)&&text.length<MAX_EXCERPT;i++){
   const page=await pdf.getPage(i);
   const {items}=await page.getTextContent();
   for(const item of items){
    if(item.str)text+=item.str+(item.hasEOL?' ':'');
    if(text.length>=MAX_EXCERPT)break;
   }
   text+=' ';
   page.cleanup?.();
  }
  return tidy(text);
 }catch(e){throw new ReadError(e.name==='PasswordException'?'PDF 需要密码':'PDF 无法解析');}
 finally{
  if(pdf?.loadingTask)await pdf.loadingTask.destroy();
  else await pdf?.destroy?.();
 }
}

export async function readGeoSample(ref,{fetcher=fetch,pages=[],allowed=()=>true}={}){
 const fallback=(reason,summary)=>{
  const snippet=tidy(ref.snippet)||summary||'';
  return {...ref,snippet,mode:snippet?'仅摘要':'仅标题',reason};
 };
 const excerpt=(source,resolvedURL,text,headings=[])=>({...ref,mode:'原文节选',source,resolvedURL,text:text.slice(0,MAX_EXCERPT),headings});
 try{
  const url=checkedURL(ref.url),target=key(url);
  if(!allowed(url))throw new RestrictedSource();
  for(const p of pages){
   if(!p?.content||p.enabled===false)continue;
   let link;
   try{link=checkedURL(p.url);}catch{continue;}
   if(key(link)!==target)continue;
   if(!allowed(link))throw new RestrictedSource();
   const text=tidy(p.content);
   if(usable(text,p.title||ref.title,ref.snippet))
    return {...excerpt('已收录正文',link,text),sourceId:p.insightSourceId||p.sourceId};
  }
  const page=await download(url,fetcher,allowed);
  if(new TextDecoder().decode(page.bytes.subarray(0,5))==='%PDF-'){
   const text=await pdfText(page.bytes);
   return usable(text,ref.title,ref.snippet)?excerpt('PDF 正文',page.url,text):fallback('PDF 前几页没有足够的可读文字');
  }
  if(page.type&&!/^(?:text\/(?:html|plain)|application\/xhtml\+xml)\b/i.test(page.type))return fallback('来源未返回可读的网页或 PDF');
  if(page.bytes.length>HTML_LIMIT)return fallback('网页超过 2 MB，无法读取');
  const article=webPage(decode(page.bytes,page.type),ref);
  return article.text?excerpt('网页正文',page.url,article.text,article.headings):fallback(article.reason,article.summary);
 }catch(e){
  // Falling back to the title/snippet would still let rejected sources into the model.
  if(e instanceof RestrictedSource)throw e;
  return fallback(e instanceof ReadError?e.message:/^(Timeout|Abort)Error$/.test(e?.name)?'读取原文超时，请稍后重试':'暂时无法读取原文，请稍后重试');
 }
}
