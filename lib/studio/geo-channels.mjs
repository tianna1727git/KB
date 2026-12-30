import {publicReferenceURL} from './usage-scope.mjs';
import {brandSite,sourceChannels,insightURLAllowed,insightURLSources,learningAllowed} from './source-scope.mjs';

// A citation is not an invitation to publish. Only consider editorial hosts,
// never a site's self-reported name, a company site or an arbitrary subdomain.
const media=new Map([
 ['amz123.com','跨境电商卖家的实操和问答'],['caixin.com','财经和行业议题的分析'],
 ['36kr.com','出海业务和行业趋势的解读'],['cifnews.com','跨境电商卖家的经营经验'],
 ['ebrun.com','电商经营和行业趋势的分析'],['mjzj.com','跨境卖家的实操经验']
]);
const hosts=new Map([['weekly.caixin.com','caixin.com'],['go.36kr.com','36kr.com']]);
for(const domain of media.keys()){
 hosts.set(domain,domain);
 hosts.set('www.'+domain,domain);
}
const official={channel:'官网',reason:'品牌可在官网说明已核实的产品能力、适用条件和操作步骤。'};
function channelInfo(channel){
 return channel==='官网'?{...official}:{channel,reason:'适合的选题方向：'+media.get(hosts.get(channel))+'。'};
}
const noBody='暂未读到引用正文。标题和摘要只用于识别相关问题，不用于判断文章结构。规划将结合平台回答与所选知识切片。';
const list=v=>Array.isArray(v)?v:[];
const hasBody=s=>s.mode==='原文节选'&&!!s.text?.trim();
function host(url){
 try{return new URL(publicReferenceURL(url)).hostname.toLowerCase().replace(/\.$/,'');}
 catch{return '';}
}
function publication(s){
 if(s.sourceAttribute==='competitor'||s.citationEligible===false)return '';
 const origin=host(s.url),final=host(s.resolvedURL||s.url);
 if(!hosts.has(origin)||hosts.get(origin)!==hosts.get(final)||s.source==='PDF 正文'||/\.pdf(?:$|[?#])/i.test(s.resolvedURL||s.url))return '';
 return origin;
}
export function eligibleChannels(samples){
 return [...new Set(['官网',...samples.filter(hasBody).map(publication).filter(Boolean)])];
}

// Keep publication advice outside free-form learning notes and model reasons.
const advice=/投稿|刊发|发表|发布渠道|发文|投递|推荐至|推荐到|推荐渠道|传播渠道|建议渠道|(?:发布|分发|刊登)(?:到|至|于)|\.com\b|\.cn\b|(?:适合|建议|推荐|可在|可以在|优先在|通过).{0,80}(?:发布|发文|投放|投递|撰稿|刊登|推广)|(?:publish|submit|pitch)\b/i;
export const learningNotes=value=>typeof value==='string'?value.split(/(?<=[。！？\n])/).filter(part=>!advice.test(part)).join('').trim().slice(0,1600):'';
// Preserve the source bindings on both ends of a redirect. A selection from an
// AI platform is still just a sample; citation eligibility is not verification.
function scopeSample(s,brand,sources){
 const site=brandSite(s,brand?.sites);
 const own=site>=0&&brandSite({url:s.resolvedURL||s.url},brand?.sites)===site;
 if(!sources)return {...s,learningOnly:!own&&!publication(s)};
 const first=insightURLSources(s.url,sources),last=insightURLSources(s.resolvedURL,sources);
 const original=sources.find(src=>src.id===s.sourceId)||first.find(src=>sourceChannels(src).geo?.enabled);
 const resolved=sources.find(src=>src.id===s.resolvedSourceId)||last.find(src=>sourceChannels(src).geo?.enabled);
 const related=[...first,...last,original,resolved].filter(Boolean);
 const source=related.find(src=>src.attribute==='competitor')||resolved||original;
 const citationEligible=source?[s.url,s.resolvedURL].every(url=>!url||insightURLAllowed(url,sources,'geo',true)):undefined;
 const sample={...s,sourceId:original?.id,resolvedSourceId:resolved?.id,sourceType:source?.type,
  sourceAttribute:own?'owned':source?.attribute||'unknown',citationEligible};
 return {...sample,learningOnly:citationEligible===false||!own&&!publication(sample)};
}

/** @param {object[]} [sources] Raw Sources settings with current feed article addresses. */
export function safeAnalysis(analysis,brand,sources){
 if(!analysis)return analysis;
 const original=list(analysis.samples);
 const samples=original.filter(s=>!sources||learningAllowed(s,sources,'geo')).map(s=>scopeSample(s,brand,sources));
 // A combined note cannot be partially unlearned. Keep the history intact
 // and let the user rerun analysis with the remaining eligible selections.
 if(samples.length!==original.length)return {...analysis,samples,restricted:true,channels:[{...official}],
  learning:'部分信源已停用，请重新核对引用并分析。'};
 const channels=[{...official}];
 const candidates=new Set(eligibleChannels(samples).slice(1));
 for(const c of list(analysis.channels)){
  if(channels.length>=3)break;
  if(!candidates.delete(c?.channel))continue;
  channels.push(channelInfo(c.channel));
 }
 // Legacy one-article studies may already have an outline for a valid channel.
 for(const c of channels){
  const prev=list(analysis.channels).find(p=>p?.channel===c.channel);
  if(Array.isArray(prev?.outline))c.outline=prev.outline;
 }
 const learning=samples.some(hasBody)?learningNotes(analysis.learning)||'已取得引用正文，可查看节选并结合平台回答继续规划。':noBody;
 return {...analysis,samples,channels,learning};
}

function safeTopic(topic,allowed){
 if(!allowed.has(topic.channel))return {...topic,channel:'官网',reason:official.reason};
 return {...topic,reason:learningNotes(topic.reason)||'请结合选题和引用核对发布内容。'};
}
export function safeFanout(plan,analysis){
 if(!plan||!analysis)return plan;
 const channels=analysis.channels.map(c=>c.channel);
 const allowed=new Set(channels);
 return {...plan,channels,summary:learningNotes(plan.summary),items:list(plan.items).map(t=>safeTopic(t,allowed)),
  skipped:list(plan.skipped).map(t=>safeTopic(t,allowed)),
  ...(plan.edits?{edits:plan.edits.map(e=>allowed.has(e.channel)?e:{...e,channel:'官网'})}:{})};
}

// Legacy records may predate the channel filter. Keep published URLs and
// history intact; never use an old suggestion as a new writing destination.
export function safeEventChannel(channel){
 return hosts.has(channel)?channel:'官网';
}
export function safeGeoBoard(board){
 if(board.taskType!=='GEO'||!board.report?.geo)return board;
 const {report}=board;
 const channels=list(report.geo.channels).filter(c=>c.channel===safeEventChannel(c.channel));
 if(!channels.some(c=>c.channel==='官网'))channels.unshift(official);
 const allowed=new Set(channels.map(c=>c.channel));
 const items=board.items.map(w=>{
  if(!w.article.geo||w.published)return w;
  const geo=safeTopic(w.article.geo,allowed);
  return {...w,article:{...w.article,geo,reason:geo.reason}};
 });
 const boardNotes=list(report.learningArticles).some(s=>s.mode==='原文节选')?learningNotes(report.learningNotes):noBody;
 return {...board,items,report:{...report,learningNotes:boardNotes,geo:{...report.geo,channels:channels.map(c=>channelInfo(c.channel))}}};
}
