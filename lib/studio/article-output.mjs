import {publicationKeywords} from './seo-publication.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}};
function inline(raw){let escaped=escape(raw);escaped=escaped.replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,href)=>{const safe=url(href.replace(/&amp;/g,'&'));return safe?'<a href="'+escape(safe)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':label;});return escaped.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');}
export function stripReferences(markdown){return String(markdown||'').replace(/^#{1,6}\s*(?:参考资料|参考来源|References|Sources)\s*\n[\s\S]*?(?=^#{1,6}\s|$(?![\s\S]))/gim,'').trim();}


// Producer notes are not part of a public SEO article. Match only an explicitly
// labelled suffix, never ordinary sentences, examples or an article's H1.
const editorialHeading=/^(?:#{2,6}[ \t]+)?(?:\*\*)?(?:编辑意见|编辑建议|修改意见|修改建议|审核意见|审稿意见|修订建议|编辑批注|内部修改意见|SEO\s*(?:修改|优化)建议)(?:\*\*)?(?:[：:](?:\*\*)?.*)?$/i;
export function stripEditorialNotes(markdown){
 const raw=String(markdown||'');
 let fence='',offset=0,start=-1;
 for(const row of raw.split('\n')){
   const line=row.trim();
   const marker=row.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
   if(fence){
     if(marker?.startsWith(fence)&&line===marker)fence='';
   }else if(marker)fence=marker;
   else if(editorialHeading.test(line)){
     if(start<0)start=offset;
   }else if(/^#{1,6}[ \t]+/.test(line))start=-1;
   offset+=row.length+1;
 }
 return start<0?raw:raw.slice(0,start).replace(/(?:\r?\n[ \t]*)+---[ \t]*\s*$/,'').trimEnd();
}

export function readerMarkdown(task){
 return task.taskType && task.taskType!=='SEO'?String(task.markdown||''):stripEditorialNotes(task.markdown);
}

export function citationEntries(task){
 const body=stripReferences(readerMarkdown(task));
 const refs=[...new Set([...body.matchAll(/\[(S\d+)\]/g)].map(m=>m[1]))];
 return refs.map(ref=>(task.evidence||[]).find(s=>s.ref===ref && s.usageScope==='reference' &&
   s.canCite && url(s.referenceURL))).filter(Boolean).map((s,i)=>({...s,number:i+1}));
}

export function articleMarkdown(task){
 let body=stripReferences(readerMarkdown(task)).replace(/\[M\d+\]/g,'');
 const refs=citationEntries(task);
 for(const s of refs)body=body.replaceAll('['+s.ref+']','['+s.number+']');
 const heading=/^#\s+/m.test(body)?'':'# '+task.title+'\n\n';
 const notes=refs.map(s=>'['+s.number+'] ['+String(s.title||s.referenceURL).replace(/[\[\]\r\n]/g,'')+']('+s.referenceURL+')');
 return heading+body+(notes.length?'\n\n## 参考资料\n\n'+notes.join('\n\n'):'');
}

// A single block parser for the editor and exports. Offsets always refer to the
// original Markdown (including CRLF, indentation and optional outer table pipes).
export function renderArticleBlocks(markdown,renderInline,renderCode,hideReferences=false){
 const lines=String(markdown).split('\n');
 const out=[],paragraph=[];
 let offset=0,list='',fence='',code=[],skippingReferences=false;
 const flush=()=>{
   if(paragraph.length)out.push('<p>'+paragraph.splice(0).join('<br>')+'</p>');
   if(list){out.push('</'+list+'>');list='';}
 };
 const tableRow=(line,base,tag,count)=>{
   const start=line.match(/^\s*\|/)?.[0].length||0;
   const cells=line.slice(start).replace(/\|\s*$/,'').split('|');
   let at=start,result='<tr>';
   for(let n=0;n<(count??cells.length);n++){
     const cell=cells[n]||'',text=cell.trim();
     result+='<'+tag+'>'+renderInline(text,base+at+cell.indexOf(text))+'</'+tag+'>';
     at+=cell.length+1;
   }
   return {html:result+'</tr>',columns:cells.length};
 };
 const tableRule=/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/;
 for(let i=0;i<lines.length;i++){
   const line=lines[i].replace(/\r$/,''),base=offset;
   offset+=lines[i].length+1;
   const marker=line.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
   if(fence){
     if(marker?.startsWith(fence)&&line.trim()===marker){
       out.push('<pre><code>'+code.join('\n')+'</code></pre>');
       code=[];fence='';
     }else code.push(renderCode(line,base));
     continue;
   }
   const h=line.match(/^(#{1,6})[ \t]+(.+)$/);
   if(hideReferences && h)skippingReferences=/^(?:参考资料|参考来源|References|Sources)\s*$/i.test(h[2]);
   if(skippingReferences)continue;
   if(marker){flush();fence=marker;continue;}
   if(h){flush();const tag='h'+h[1].length;
     out.push('<'+tag+'>'+renderInline(h[2],base+line.length-h[2].length)+'</'+tag+'>');continue;}
   if(!line.trim()){flush();continue;}
   if(/^---+$/.test(line.trim())){flush();out.push('<hr>');continue;}
   const quote=line.match(/^ {0,3}>[ \t]?(.*)$/);
   if(quote){flush();out.push('<blockquote>'+renderInline(quote[1],base+line.length-quote[1].length)+'</blockquote>');continue;}
   if(line.includes('|')&&tableRule.test(lines[i+1]||'')){
     flush();const headers=tableRow(line,base,'th');
     out.push('<table><thead>'+headers.html+'</thead><tbody>');
     offset+=lines[++i].length+1;
     while(i+1<lines.length && lines[i+1].includes('|') && !/^#{1,6}\s/.test(lines[i+1])){
       const row=lines[++i];
       out.push(tableRow(row,offset,'td',headers.columns).html);
       offset+=row.length+1;
     }
     out.push('</tbody></table>');continue;
   }
   const bullet=line.match(/^\s*([-*]|\d+\.)[ \t]+(.+)$/);
   if(bullet){
     const tag=/^\d/.test(bullet[1])?'ol':'ul';
     if(list!==tag){flush();out.push('<'+tag+'>');list=tag;}
     out.push('<li>'+renderInline(bullet[2],base+line.length-bullet[2].length)+'</li>');continue;
   }
   if(list)flush();
   paragraph.push(renderInline(line,base));
 }
 flush();
 if(fence)out.push('<pre><code>'+code.join('\n')+'</code></pre>');
 return out.join('\n');
}

export function markdownHTML(markdown){
 return renderArticleBlocks(markdown,inline,escape);
}

export function articleHTML(task,{fragment=false}={}){const refs=citationEntries(task);
 const keywords=task.taskType==='GEO'?[task.keyword,...task.secondaryKeywords||[]].filter(Boolean):publicationKeywords(task);
 let raw=stripReferences(readerMarkdown(task)).replace(/\[M\d+\]/g,'');if(!/^#\s+/m.test(raw))raw='# '+task.title+'\n\n'+raw;let body=markdownHTML(raw);for(const s of refs)body=body.replaceAll('['+s.ref+']','<sup class="citation"><a href="#reference-'+s.number+'" aria-label="参考资料 '+s.number+'">['+s.number+']</a></sup>');if(refs.length)body+='<section class="article-references"><h2>参考资料</h2><ol>'+refs.map(s=>'<li id="reference-'+s.number+'"><a href="'+escape(url(s.referenceURL))+'" target="_blank" rel="noopener noreferrer">'+escape(s.title||s.referenceURL)+'</a></li>').join('')+'</ol></section>';return fragment?body:'<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(task.seoTitle||task.title)+'</title><meta name="description" content="'+escape(task.metaDescription||'')+'"><meta name="keywords" content="'+escape(keywords.join(', '))+'"><style>body{max-width:780px;margin:48px auto;padding:0 24px;font:17px/1.9 system-ui,sans-serif;color:#25212b}h1{font-size:2em;line-height:1.4}h2{margin-top:2em;line-height:1.5}h3{margin-top:1.5em}a{color:#86549a}blockquote{border-left:3px solid #ceb1d8;padding:8px 20px;margin:24px 0;color:#62526c;background:#fcf9fd}table{border-collapse:collapse;width:100%;margin:24px 0;font-size:.9em}th{background:#faf6fc}th,td{border:1px solid #ddd;padding:12px;text-align:left}.citation{font-size:.7em}.article-references{border-top:1px solid #ddd;margin-top:3em;font-size:.85em}</style></head><body><article>'+body+'</article></body></html>';}
