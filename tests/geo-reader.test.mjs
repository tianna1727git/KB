import test from 'node:test';
import assert from 'node:assert/strict';
import {readGeoSample} from '../lib/studio/geo-reader.mjs';
import {safeAnalysis} from '../lib/studio/geo-channels.mjs';
import {insightURLAllowed} from '../lib/studio/source-scope.mjs';

const ref={url:'https://publisher.org/a?id=13',title:'跨境采购',platforms:['豆包']};
const article='备货时，先列出各笔订单的支付日期、采购数量与结算币种。收到发票后，再核对订单编号、应付金额和付款记录，最后登记差异。';
const html=body=>readGeoSample(ref,{fetcher:async()=>new Response(body,{headers:{'content-type':'text/html'}})});

test('GEO opt-out blocks cached excerpts, direct reads and redirects before fallback can expose a snippet',async()=>{
 const feed={id:'feed',type:'rss',url:'https://publisher.org/index.xml',channels:{seo:{enabled:true}},
  articleURLs:new Set([ref.url])};
 const allowed=url=>insightURLAllowed(url,[feed],'geo');
 const pages=[{url:ref.url,content:article,sourceId:feed.id}];
 const calls=[];
 const fetcher=async url=>{
  calls.push(url);
  return new Response(null,{status:302,headers:{location:ref.url+'&utm_campaign=test'}});
 };
 for(const url of [ref.url,'https://other.org/r']){
  await assert.rejects(readGeoSample({url,snippet:'公开摘要'},{allowed,pages,fetcher}),{code:409});
 }
 assert.deepEqual(calls,['https://other.org/r']);
 feed.channels.geo={enabled:true,canCite:false};
 const result=await readGeoSample(ref,{allowed,pages,fetcher});
 assert.equal(result.sourceId,feed.id);
 assert.equal(result.text,article);
 assert.equal(calls.length,1);
});

test('GEO permissions are checked again for combined notes, original and redirected sites and venue suggestions',()=>{
 const url='https://www.amz123.com/example';
 const site={id:'publisher',type:'website',url,channels:{geo:{enabled:true,canCite:true}}};
 const sample={url,mode:'原文节选',text:article};
 const report={learning:'合并笔记',samples:[sample],channels:[{channel:'www.amz123.com'}]};
 const scoped=safeAnalysis(report,{},[site]);
 assert.equal(scoped.samples[0].sourceId,site.id);
 assert.equal(scoped.channels.length,2);
 const competitor=safeAnalysis(scoped,{},[{...site,attribute:'competitor'}]);
 assert.deepEqual(competitor.channels.map(c=>c.channel),['官网']);
 assert.equal(competitor.samples[0].sourceAttribute,'competitor');
 const redirected=safeAnalysis({...report,samples:[{...sample,url:ref.url,resolvedURL:url}]},{},[site]);
 assert.equal(redirected.samples[0].resolvedSourceId,site.id);
 for(const old of [scoped,redirected]){
  for(const sources of [[],[{...site,paused:true}],[{...site,channels:{smo:{enabled:true}}}]]){
   const view=safeAnalysis(old,{},sources);
   assert.equal(view.restricted,true);
   assert.deepEqual(view.samples,[]);
   assert.doesNotMatch(view.learning,/合并笔记/);
   assert.equal(old.samples[0].text,article);
  }
 }
});

test('uses a matching enabled indexed article before fetching; never reuses another article or a bare snippet',async()=>{
 const pages=[
  {url:'https://publisher.org/a?id=99',content:article},
  {url:ref.url,enabled:false,content:article},
  {url:ref.url,content:'仅标题'},
  {url:ref.url+'&utm_source=a#intro',content:article.repeat(70)}
 ];
 let calls=0;
 const fetcher=async()=>{calls++;return new Response('<p>'+article+'</p>');};
 const cached=await readGeoSample(ref,{pages,fetcher});
 assert.equal(cached.source,'已收录正文');
 assert.equal(cached.text.length,3200);
 assert.equal(calls,0);
 const fresh=await readGeoSample({...ref,snippet:article},{pages:[...pages.slice(0,3),{url:ref.url,content:article}],fetcher:async()=>{
  calls++;return new Response('<p>'+article+'再安排下一批备货。</p>');
 }});
 assert.equal(fresh.source,'网页正文');
 assert.equal(calls,1);
});

test('accepts short Chinese prose from ordinary divs and article markup without navigation, scripts or sidebars',async()=>{
 for(const tag of ['article','main','div','div id="js_content"','div class="article-content"']){
  const sample=await html('<nav>产品介绍</nav><'+tag+'><h2>核对<b>订单</b></h2><p>'+article+'</p><script>广告</script></'+tag.split(' ')[0]+'><aside>其他文章</aside>');
  assert.equal(sample.mode,'原文节选');
  assert.equal(sample.text,article);
  assert.deepEqual(sample.headings,['核对订单']);
 }
});

test('uses structured articleBody; ignores unrelated scripts and never reads restricted text from metadata',async()=>{
 const page=free=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'NewsArticle',articleBody:article,isAccessibleForFree:free}]})+'</script><div id="root"></div>';
 assert.equal((await html(page(true))).text,article);
 const gated=await html(page(false));
 assert.equal(gated.mode,'仅标题');
 assert.match(gated.reason,/订阅/);
 assert.equal(gated.text,undefined);
});

test('decodes GBK Chinese HTML declared in the document',async()=>{
 const sentence=Buffer.from('b2c9b9bab8b6bfeebaf3a3acc7ebbacbb6d4b6a9b5a5d0c5cfa2bacdb8b6bfeebcc7c2bca1a3','hex');
 const body=Buffer.concat([Buffer.from('<meta charset=gb2312><p>'),sentence,sentence,sentence,Buffer.from('</p>')]);
 assert.equal((await html(body)).text,'采购付款后，请核对订单信息和付款记录。'.repeat(3));
});

test('separates summary, title and access failures from readable articles',async()=>{
 const steps='先完成身份验证，再登记收款账户。若您需要调整账户资料，请先登录控制台，选择“管理银行账户”，核对相关账号是否匹配。';
 assert.equal((await html('<h2>如何完成安全验证</h2><article>'+steps+'</article>')).text,steps);
 const summary=await html('<meta property="og:description" content="公开摘要"><div id="app"></div>');
 assert.equal(summary.mode,'仅摘要');
 assert.equal(summary.snippet,'公开摘要');
 assert.match(summary.reason,/动态/);
 for(const page of ['<nav>'+article+'</nav><footer>'+article+'</footer>','<script>'+article+'</script>',
  '<form>'+article+'</form>','<title>登录</title>'+article,'<main>'+article+'订阅后查看全文</main>',
  '<h1>安全验证</h1><div>'+article+'</div>','<div hidden>'+article+'</div>']){
  const sample=await html(page);
  assert.equal(sample.mode,'仅标题');
  assert.ok(sample.reason);
  assert.equal(sample.text,undefined);
 }
 const denied=await readGeoSample({...ref,snippet:'已有摘要'},{fetcher:async()=>new Response(article,{status:403})});
 assert.equal(denied.mode,'仅摘要');
 assert.match(denied.reason,/拒绝/);
});

test('checks every redirect, keeps original citation identity, caps streamed bytes and handles timeouts',async()=>{
 const seen=[];
 const fetcher=async(url,init)=>{
  seen.push([url,init.redirect,init.credentials,!!init.signal]);
  return seen.length===1?new Response(null,{status:302,headers:{location:'/story'}}):new Response(article);
 };
 const ok=await readGeoSample(ref,{fetcher});
 assert.equal(ok.resolvedURL,'https://publisher.org/story');
 assert.equal(ok.url,ref.url);
 assert.deepEqual(seen,[[ref.url,'manual','omit',true],[ok.resolvedURL,'manual','omit',true]]);
 for(const location of ['http://publisher.org','https://127.0.0.1','https://a.internal./','https://user:pass@publisher.org']){
  let calls=0;
  const blocked=await readGeoSample(ref,{fetcher:async()=>{calls++;return new Response(null,{status:302,headers:{location}});}});
  assert.equal(calls,1);
  assert.equal(blocked.mode,'仅标题');
 }
 assert.match((await html('a'.repeat(2_000_001))).reason,/2 MB/);
 assert.match((await readGeoSample(ref,{fetcher:async()=>{throw new DOMException('internal details','TimeoutError');}})).reason,/超时/);
});

// Tiny valid PDF with a real text layer. No fixture download or PDF mock.
function pdf(text){
 const stream='BT /F1 10 Tf 12 180 Td ('+text+') Tj ET';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'
 ];
 let data='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
 for(const [i,o] of objects.entries()){
  xref+=String(data.length).padStart(10,'0')+' 00000 n \n';
  data+=(i+1)+' 0 obj\n'+o+'\nendobj\n';
 }
 return new TextEncoder().encode(data+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF\n');
}

test('reads actual PDF text even without a .pdf suffix; reports documents without a text layer',async()=>{
 const text='First identify the order number. Then check payment dates, invoices and receipts before closing the order.';
 const read=body=>readGeoSample(ref,{fetcher:async()=>new Response(pdf(body),{headers:{'content-type':'application/octet-stream'}})});
 const sample=await read(text);
 assert.equal(sample.source,'PDF 正文');
 assert.equal(sample.text,text);
 const empty=await read('');
 assert.equal(empty.mode,'仅标题');
 assert.match(empty.reason,/PDF/);
});
