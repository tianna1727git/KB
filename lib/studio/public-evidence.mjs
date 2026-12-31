import {isSocialSource,channelSources,insightURLAllowed,insightAddress} from './source-scope.mjs';
import {rank} from './knowledge.mjs';
import {citationPriority} from './insights-policy.mjs';
import {convert} from 'html-to-text';
import {modelJSON,messages} from './agent.mjs';
import {publicReferenceURL,isPublicEvidence} from './usage-scope.mjs';
const normalized=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
export const originalURLs=material=>[material.originalReferenceURL,...String(material.body||'').matchAll(/https:\/\/[^\s<>"')\]]+/g)].filter(Boolean).map(value=>typeof value==='string'?value:value[0]).filter(Boolean).flatMap(value=>{try{return [publicReferenceURL(value)];}catch{return [];}});
// A public URL supplied by hand must respect the same source permissions as
// the catalog. An RSS/WeChat address does not own the entire publishing host.
const address=insightAddress;
export function citationURLAllowed(value,configuredSources=[],channel='seo'){
 try{return insightURLAllowed(publicReferenceURL(value),configuredSources,channel,true);}
 catch{return false;}
}
export async function readPublicPage(value,fetcher=fetch,seo=false,allowed=()=>true){
 let url=publicReferenceURL(value);
 for(let redirects=0;redirects<4;redirects++){
  if(seo&&isSocialSource(url))throw Error('SEO请选择原始发布方网页。');
  if(!allowed(url))throw Error('该页面不在当前渠道的可引用范围内。');
  const response=await fetcher(url,{redirect:'manual',headers:{Accept:'text/html,text/plain'},signal:AbortSignal.timeout(12000)});
  if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');if(!location)throw Error('公开来源跳转无效');url=publicReferenceURL(new URL(location,url).href);continue;}
  if(!response.ok||!/text\/(html|plain)|application\/xhtml\+xml/i.test(response.headers.get('content-type')||''))throw Error('公开来源无法匿名读取');
  if(Number(response.headers.get('content-length'))>1500000)throw Error('公开来源内容过大');
  const reader=response.body?.getReader();if(!reader)throw Error('公开来源为空');let bytes=0,html='';const decoder=new TextDecoder();try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>1500000)throw Error('公开来源内容过大');html+=decoder.decode(part.value,{stream:true});}html+=decoder.decode();}finally{await reader.cancel();}
  const title=convert(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||new URL(url).hostname,{wordwrap:false});
  const body=convert(html,{wordwrap:false,selectors:[{selector:'a',options:{ignoreHref:true}},{selector:'img',format:'skip'},{selector:'script',format:'skip'},{selector:'style',format:'skip'}]});
  if(!body.trim())throw Error('公开来源正文为空');return {url,title,body};
 }
 throw Error('公开来源跳转次数过多');
}
// Public evidence is optional; unmatched writing materials remain usable without becoming citations.
export async function validatePublicReferences(materials,proposals,policy,{fetcher=fetch,libraryReferences=[],seo=false,configuredSources=undefined,channel=seo?'seo':'geo'}={}){
 if(!Array.isArray(proposals)||proposals.length>20)throw Error('公开参考引用最多20条');
 const cache=new Map(),evidence=[],mappings=[],covered=new Set(),checks=[];
 const permitted=configuredSources&&new Set(channelSources(configuredSources,channel).filter(s=>s.canCite).map(s=>s.id));
 const blocked=new Set();
 for(const item of [...materials,...libraryReferences]){
  if(!item.insightSourceId||isPublicEvidence(item)&&(!permitted||permitted.has(item.insightSourceId)))continue;
  for(const value of [item.url,item.referenceURL,item.requestedURL])if(value)blocked.add(address(value)?.href);
 }
 const allowed=url=>!blocked.has(address(url)?.href)&&citationURLAllowed(url,configuredSources||[],channel);
 for(const proposal of proposals){
  if(!proposal||typeof proposal.quote!=='string'||proposal.quote.trim().length<15||proposal.quote.length>8000||!Array.isArray(proposal.materialIds)||!proposal.materialIds.length)continue;
  const linked=materials.filter(m=>proposal.materialIds.includes(m.id));if(linked.length!==new Set(proposal.materialIds).size)throw Error('公开引用关联了不存在的写作素材');
  let url;try{url=publicReferenceURL(proposal.url);}catch{continue;}
  if(!allowed(url))continue;
  if(!policy.allowAlternativePublicSources&&linked.some(m=>m.usageScope==='reference'?m.referenceURL!==url:!originalURLs(m).includes(url)))continue;
  if(linked.some(m=>m.usageScope!=='reference')&&!String(proposal.authorityReason||'').trim())continue;
  if(!cache.has(url))cache.set(url,readPublicPage(url,fetcher,seo,allowed).catch(()=>null));const page=await cache.get(url);
  if(!page||!normalized(page.body).includes(normalized(proposal.quote))){checks.push({url,reason:'公开网页不可读取或原文不包含所引证据'});continue;}
  const known=libraryReferences.find(r=>r.id===proposal.referenceId&&r.referenceURL===url&&isPublicEvidence(r))
   ||libraryReferences.find(r=>r.insightSourceId&&isPublicEvidence(r)&&(r.referenceURL===url||r.referenceURL===page.url));
  const ref='S'+(evidence.length+1),snapshot={...(known||{}),id:known?.id||'public:'+ref,docId:known?.docId||null,title:page.title,body:proposal.quote.trim(),source:page.url,referenceURL:page.url,requestedURL:url,usageScope:'reference',canCite:true,publicVerifiedAt:new Date().toISOString(),externalPublic:!known||known.externalPublic===true,ref};
  evidence.push(snapshot);for(const material of linked){covered.add(material.id);mappings.push({materialId:material.id,reference:ref,authorityReason:String(proposal.authorityReason||''),referenceURL:page.url});}
 }
 return {evidence,mappings,checks,omitted:[],unreferenced:materials.filter(m=>!covered.has(m.id)).map(m=>({id:m.id,title:m.title,reason:'无对应公开引用，保留为写作素材，不列入参考资料'}))};
}
// SEO can ask for a passage instead of clipping a document at an arbitrary character.
// Never concatenate excerpts or let the model remove a qualifier inside a paragraph.
function publicText(value){
 return String(value||'').replace(/\r\n?/g,'\n').replace(/!\[[^\]]*\]\([^)]*\)/g,'')
  .replace(/^#{1,6}[ \t]+/gm,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\*\*|__/g,'').trim();
}
function completePassage(body,quote){
 if(typeof quote!=='string'||quote.length>8000)return '';
 const text=quote.replace(/\r\n?/g,'\n').trim();
 if(text.length<15)return '';
 if(body===text)return text;
 const offset=body.indexOf(text);
 if(offset<0||body.indexOf(text,offset+1)!==-1)return '';
 const before=body.slice(0,offset),after=body.slice(offset+text.length);
 if(before&&!/\n[ \t]*\n[ \t]*$/.test(before)||after&&!/^[ \t]*\n[ \t]*\n/.test(after))return '';
 // Reject detached headings, incomplete sentences and neighboring scope/exception clauses.
 const preceding=before.trim().split(/\n[ \t]*\n/).at(-1),following=after.trim().split(/\n[ \t]*\n/,1)[0];
 const qualifier=/适用|仅限|限制|条件|不得|除外|除非|例外|不含|不包括|前提|生效|有效期|注意|但|须|截至|范围|\b(?:only|except|unless|subject to|conditions?|however|restrictions?|eligible|eligibility|effective|excludes?)\b/i;
 if(!/[。！？.!?][”’」』"')）]*$/u.test(text)||preceding&&!/[。！？.!?][”’」』"')）]*$/u.test(preceding))return '';
 if(qualifier.test(preceding)||qualifier.test(following))return '';
 return text;
}

const seoReferenceRequest='{references:[{referenceId:string,url:string,quote:string,materialIds:string[],authorityReason:string}]}。只选publicSources中的准确ID和原网址；materialIds只填materials中实际存在的ID，不生成新编号。核对同一事实、地区、对象、时效与适用条件，不能用相近主题代替证明。资料指定referenceId时只取该出处。quote逐字复制同一出处连续、完整且可独立理解的自然段，15–8000字符，用空行保留原有分段；连同限制、注释、例外和必要标题，不得截断、拼接或改写。authorityReason说明该段如何支撑具体主张。同等适用时按citationPriority升序，数字越小越优先。证据不足则略过，均不适用时返回空references。';

async function seoReferences(materials,catalog,policy,env,profile,options,eligible){
 const allowed=item=>item&&typeof item.id==='string'&&item.id&&eligible(item)&&!isSocialSource(item);
 // The strict validator rejects unknown or ambiguous associations. Filter them
 // before batching automatic suggestions so one bad association cannot void the rest.
 const counts=new Map();
 for(const m of materials)counts.set(m.id,(counts.get(m.id)||0)+1);
 const unique=materials.filter(m=>typeof m.id==='string'&&m.id&&counts.get(m.id)===1);
 const direct=unique.filter(allowed);
 const candidates=catalog.filter(allowed);
 const query=materials.map(m=>[m.title,m.statement,m.body].filter(Boolean).join(' ').slice(0,4000)).join(' ');
 const ranked=rank(query,candidates,100);
 const sources=new Map(ranked.map(s=>[s.id,s]));
 for(const item of direct)sources.set(item.id,item);
 const bodies=new Map([...sources].map(([id,s])=>[id,publicText(s.originalBody||s.body||s.statement)]));
 const targets=unique.filter(m=>!allowed(m)||bodies.get(m.id)?.length>1200);
 // Keep full source text and qualifiers, dropping lower-priority documents
 // rather than truncating a paragraph when the candidate catalog is large.
 let remaining=60000;
 const publicSources=[...sources.values()]
  .sort((a,b)=>citationPriority(a)-citationPriority(b)||(b.score||0)-(a.score||0))
  .filter(s=>{
   const size=bodies.get(s.id).length;
   if(size<15||size>remaining)return false;
   remaining-=size;
   return true;
  });
 const proposals=[];
 let matchingFailed=false;
 if(targets.length&&publicSources.length&&env?.AI_URL&&env?.AI_MODEL){
  const wanted=new Map(targets.map(m=>[m.id,m]));
  const offered=new Map(publicSources.map(s=>[s.id,s]));
  const input={
   editorialProfile:profile?.general&&profile?.brand?profile:undefined,referencePolicy:policy,
   materials:targets.map(m=>({id:m.id,title:m.title,statement:m.statement,region:m.region,start:m.start,end:m.end,
    ...(allowed(m)?{referenceId:m.id}:{body:m.body})})),
   publicSources:publicSources.map(s=>({id:s.id,title:s.title,referenceURL:s.referenceURL,body:bodies.get(s.id),
    citationPriority:citationPriority(s),sourceAttribute:s.sourceAttribute,region:s.region,start:s.start,end:s.end}))
  };
  try{
   const output=await modelJSON(env,messages('研究策划 Agent',input,seoReferenceRequest),4000);
   if(!Array.isArray(output?.references))matchingFailed=true;
   else for(const item of output.references){
    const source=offered.get(item?.referenceId);
    if(!source||item.url!==source.referenceURL||typeof item.authorityReason!=='string'||!item.authorityReason.trim())continue;
    if(!Array.isArray(item.materialIds)||!item.materialIds.length||item.materialIds.some(id=>{
      const m=wanted.get(id);
      return !m||(allowed(m)&&id!==source.id);
    }))continue;
    const quote=completePassage(bodies.get(source.id),item.quote);
    if(quote)proposals.push({referenceId:source.id,url:source.referenceURL,quote,
     materialIds:[...new Set(item.materialIds)],authorityReason:item.authorityReason.trim()});
   }
  }catch{matchingFailed=true;}
 }
 // An invalid model suggestion must not suppress other sources or an independently verifiable original.
 for(const m of direct){
  const quote=bodies.get(m.id);
  if(quote.length<15||quote.length>8000||proposals.some(p=>p.referenceId===m.id&&p.materialIds.includes(m.id)))continue;
  proposals.push({referenceId:m.id,url:m.referenceURL,quote,materialIds:[m.id],authorityReason:'资料已标记为参考引用'});
 }
 const priority=p=>citationPriority(sources.get(p.referenceId));
 const selected=proposals.sort((a,b)=>priority(a)-priority(b)).slice(0,20);
 const result=await validatePublicReferences(materials,selected,policy,options);
 if(result.evidence.length)return result;
 const note=!direct.length&&!candidates.length?'暂无获准用于 SEO 引用的公开来源，请检查信源和资料的引用权限。':
  result.checks.length?'公开网页无法读取，或网页原文与候选引文不一致。请核对来源和适用版本。':
  selected.length?'候选来源不符合当前引用权限或原始出处要求，请核对引用设置。':
  matchingFailed?'公开来源匹配未完成，请稍后重试或补充可核验的原文。':
  '未找到能直接支持本篇内容的完整公开原文，请补充与主张及适用条件相符的来源。';
 return {...result,diagnostics:{note}};
}
/** @param {object[]} [configuredSources] Raw source settings before projecting to a task channel. */
export async function resolvePublicEvidence(materials,catalog,policy,env,editorialProfile,configuredSources){
 const channel=editorialProfile?.channel||'seo';
 const options={libraryReferences:catalog,seo:channel==='seo',channel,configuredSources};
 const permitted=configuredSources&&new Set(channelSources(configuredSources,channel).filter(s=>s.canCite).map(s=>s.id));
 const eligible=m=>isPublicEvidence(m)&&(!m.insightSourceId||!permitted||permitted.has(m.insightSourceId))&&citationURLAllowed(m.referenceURL,configuredSources,channel);
 if(channel==='seo')return seoReferences(materials,catalog,policy,env,editorialProfile,options,eligible);
 const publicSources=rank(materials.map(m=>[m.title,m.statement,m.body].filter(Boolean).join(' ').slice(0,4000)).join(' '),catalog.filter(eligible),100).sort((a,b)=>citationPriority(a)-citationPriority(b)||b.score-a.score),proposals=[];
 for(const material of materials.filter(eligible))proposals.push({referenceId:material.id,url:material.referenceURL,quote:String(material.originalBody||material.body||material.statement).replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/^#{1,6}\s+/gm,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\*\*|__/g,'').trim().slice(0,7000),materialIds:[material.id],authorityReason:'资料已标记为参考引用'});
 const internal=materials.filter(m=>!eligible(m));
 if(internal.length&&publicSources.length){
  try{const result=await modelJSON(env,messages('研究策划 Agent',{editorialProfile,materials:internal,publicSources,referencePolicy:policy},'{references:[{referenceId:string（必须来自publicSources）,url:string,quote:string（公开来源逐字原文，15–8000字符）,materialIds:string[],authorityReason:string（为何该公开来源能支撑素材中的同一事实）}]}；为所选素材匹配可核实的公开引用；先核对同一论点及适用条件，合适来源之间按citationPriority升序优先选用，数字越小越优先，同级比较直接相关性与时效，不能为优先级牺牲事实相关性；保留同一事实、地区、条件与时期；不得用相似主题代替事实核实。找不到引用就返回空references，不编造网址或引文；写作素材仍保留并可用于内容生产。'),4000);
  if(Array.isArray(result.references))for(const item of result.references){const reference=publicSources.find(s=>s.id===item.referenceId);if(reference&&item.url===reference.referenceURL&&normalized(reference.body).includes(normalized(item.quote)))proposals.push(item);}}catch{ /* Optional reference matching must not block use of writing materials. */ }
 }
 try{return await validatePublicReferences(materials,proposals.sort((a,b)=>citationPriority(publicSources.find(s=>s.id===a.referenceId))-citationPriority(publicSources.find(s=>s.id===b.referenceId))).slice(0,20),policy,options);}catch{return validatePublicReferences(materials,[],policy,options);}
}
