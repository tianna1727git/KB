import {balanced,invalidCore,key,readerHints,seedForTopic} from './campaign.mjs';
import {clusterScope,maxCandidates} from './cluster-selection.mjs';
import {normalizedKeyword} from './seo-keywords.mjs';
import {exactMeasures,opportunityRows} from './seo-opportunities.mjs';
import {flowConflict} from './research-clusters.mjs';
import {editorial,hub} from './sourcing-editorial.mjs';
import {rankTerms,assess,businessBrief} from './research-fit.mjs';
import {modelJSON,messages} from './agent.mjs';
import {buildResearchPrompt} from './research-guide.mjs';
import {isSocialSource,brandSite,organicSample,prioritizeSites} from './source-scope.mjs';

const metricLabels={baiduExpansion:'百度营销关键词扩展',baiduMarketing:'百度营销月均搜索量',longkeyword:'百度长尾词挖掘',baidutrafficwords:'百度流量词'};
const displaySources=items=>Array.isArray(items)?items.map(source=>metricLabels[source]||source):[];
const strings=(items,limit=8)=>Array.isArray(items)?items.filter(value=>typeof value==='string'&&value.trim()).slice(0,limit):[];
const short=(value,max)=>typeof value==='string'?value.slice(0,max):value;
function compactResearchInput(demand,articles,ownedPages,detailLimit){
 const compactRows=(rows,limit)=>Array.isArray(rows)?rows.slice(0,limit).map(row=>({keyword:short(row.keyword,100),allIndex:row.allIndex,bidCount:row.bidCount,sem:row.sem,pcSearchVolume:row.pcSearchVolume,mobileSearchVolume:row.mobileSearchVolume,pageNum:row.pageNum,optimizeLevel:row.optimizeLevel,longWordCount:row.longWordCount,features:short(row.features,80),competition:short(row.competition,40)})):[];
 const promptDemand=demand?{state:demand.state,note:short(demand.note,180),keyword:demand.keyword,keywords:Array.isArray(demand.keywords)?demand.keywords.slice(0,detailLimit).map(row=>({fit:row.fit,keyword:short(row.keyword,100),sources:displaySources(row.sources),monthlySearchVolume:row.editorVolume??row.metrics?.baiduMarketing?.volume??null,measuredAt:row.editorPeriod??row.metrics?.baiduMarketing?.queriedAt,manual:row.editorVolume!=null,metrics:Object.fromEntries(Object.entries(row.metrics||{}).map(([name,metrics])=>[metricLabels[name]||name,{keyword:short(metrics.keyword,100),allIndex:metrics.allIndex,bidCount:metrics.bidCount,sem:metrics.sem,pcSearchVolume:metrics.pcSearchVolume,mobileSearchVolume:metrics.mobileSearchVolume,optimizeLevel:metrics.optimizeLevel}]))})):[],百度长尾词挖掘:{keywords:compactRows(demand.longkeyword?.keywords,24)},百度流量词:{keywords:compactRows(demand.trafficwords?.keywords,24)},serp:{state:demand.serp?.state,queryCount:demand.serp?.queryCount,failures:strings(demand.serp?.failures,4),results:Array.isArray(demand.serp?.results)?demand.serp.results.slice(0,Math.max(4,demand.seeds?.length||0)).map(group=>({keyword:short(group.keyword,100),siteCount:group.siteCount,results:Array.isArray(group.results)?group.results.slice(0,10).map(result=>({rank:short(result.rank,20),title:short(result.title,180),url:short(result.url,500),description:short(result.description,180)})):[]})):[]},failures:strings(demand.failures,6)}:demand;
 return {demand:promptDemand,articles:articles.slice(0,16).map(article=>({...article,title:short(article.title,180),source:short(article.source,100),excerpt:short(article.excerpt,420)})),ownedPages:ownedPages.slice(0,24).map(article=>({...article,title:short(article.title,180),source:short(article.source,100),excerpt:short(article.excerpt,240)}))};
}

function rowMetric(row){const long=row.metrics?.longkeyword||{},traffic=row.metrics?.baidutrafficwords||{};return {keyword:row.keyword,sources:displaySources(row.sources||[]),monthlySearchVolume:row.editorVolume??row.metrics?.baiduMarketing?.volume??null,baiduIndex:traffic.allIndex??long.allIndex??null,pcEstimate:traffic.pcSearchVolume??long.pcSearchVolume??null,mobileEstimate:traffic.mobileSearchVolume??long.mobileSearchVolume??null,bidCount:traffic.bidCount??long.bidCount??null};}

export async function runResearchAgent(env,{brand,index=[],policy,knowledge=[],importedKeywords=[],keyword,clusters=[],audience,readers=[],days,demand,articles,ownedPages=[],sourceCount,sourceSummary=[],refinement=null,savedOpportunities}){
 // Filter before truncation. Never derive the allowed channel from a user-selected article ID alone.
 const excluded=new Set(sourceSummary.filter(isSocialSource).map(s=>s.id).filter(Boolean));
 sourceSummary=sourceSummary.filter(s=>!isSocialSource(s));
 if(sourceCount!=null)sourceCount=Math.max(0,sourceCount-excluded.size);
 const permitted=a=>!excluded.has(a.sourceId)&&!isSocialSource(a);
 articles=prioritizeSites((articles||[]).filter(permitted),brand?.sites);
 ownedPages=ownedPages.filter(a=>permitted(a)&&brandSite(a,brand?.sites)===0);
 knowledge=knowledge.filter(permitted);
 const scope=clusterScope(keyword,clusters);
 const ranked=scope.screen(rankTerms(demand?.keywords||[],audience));
 const origins=new Map(ranked.map(row=>[normalizedKeyword(row.keyword),row]));
 // Discovery can compare a broad name with a specific service. Its figures
 // remain in the report, never in the evidence sent to the planning model.
 const omitted=new Set((savedOpportunities?.entries||[]).filter(e=>e.selected===false||e.category==='industry').map(e=>normalizedKeyword(e.keyword)));
 const routed=clusters[0]?.researchVersion>=3;
 const canPlan=row=>!clusters.length||!omitted.has(normalizedKeyword(row.keyword))&&scope.canPlan(row)&&
  (routed?forecasts.has(normalizedKeyword(row.keyword)):(row.fit||assess(row.keyword,audience)).grade<='B');
 const planSeed=seed=>!invalidCore(seed,keyword)&&canPlan({keyword:seed});
 const relevantOrigins=row=>{
  if(!clusters.length)return row.seeds;
  const names=scope.names(row);
  return row.seeds?.filter(seed=>planSeed(seed)&&clusters.some(c=>names.includes(c.name)&&c.terms.includes(seed)));
 };
 // Keep the query's origins when testing a suggested question. Even a mixed
 // campaign must not turn a buyer's payment into a seller's collection.
 const allowed=(word,core)=>{
  if(!clusters.length||!key(word))return true;
  const row=routed?{keyword:word}:origins.get(normalizedKeyword(word))||{keyword:word};
  if(scope.rejectText(row))return false;
  if(!core)return true;
  const source=origins.get(normalizedKeyword(core))||{keyword:core};
  return !flowConflict(core,word)&&!scope.rejectText({keyword:word,seeds:[core,...(relevantOrigins(source)||[])],
   ...(routed?{clusterNames:scope.names(source)}:{})});
 };
 const overrides=new Map((savedOpportunities?.entries||[]).filter(e=>e.volume!=null).map(e=>[normalizedKeyword(e.keyword),e]));
 // Never overwrite the source snapshot while applying editorial corrections.
 const manual=demand?.provider==='manual'&&demand.state==='available';
 const withMeasures=row=>{
  row=exactMeasures(row);
  const override=overrides.get(normalizedKeyword(row.keyword));
  return override?{...row,editorVolume:override.volume,editorPeriod:override.period,
   ...(manual?{sources:[override.source]}:{})}:row;
 };
 // Use the same configured CTR, visitor ratio, rank and business filters as
 // the keyword table. Missing measurements remain visible for later editing.
 const forecasts=manual||routed?new Map(opportunityRows({
  keyword,audience,demand,importedKeywords,campaign:{topic:keyword,clusters,seeds:demand.seeds},opportunities:savedOpportunities
 }).filter(row=>row.planningEligible&&(!manual||overrides.has(normalizedKeyword(row.keyword))))
  .map(row=>[normalizedKeyword(row.keyword),row])):null;
 const ordered=manual?[...forecasts.keys()].map(id=>origins.get(id)).filter(Boolean):ranked;
 const shortlist=ordered.filter(row=>row.fit.grade<='C'&&canPlan(row)).map(withMeasures);
 // Manual planning uses measured business terms, not the capped API expansion seeds.
 const seeds=manual?shortlist.map(row=>row.keyword):
  (demand?.seeds??(clusters.length?[...new Set(clusters.flatMap(c=>c.terms))]:undefined))?.filter(planSeed);
 const marketing=demand?.provider==='baidu-marketing';
 if(marketing){
  const volume=row=>Number(row.editorVolume??row.metrics?.baiduMarketing?.volume)||0;
  shortlist.sort((a,b)=>volume(b)-volume(a));
 }
 const eligible=balanced(shortlist,seeds);
 if(scope.focus){
  const core=row=>Number(scope.focus.isCore(row.keyword));
  eligible.sort((a,b)=>core(b)-core(a));
 }
 importedKeywords=scope.screen(rankTerms(importedKeywords,audience));
 const usableImports=importedKeywords.filter(row=>row.fit.grade<='C'&&canPlan(row));
 demand={...demand,keywords:ranked};
 // Keep raw provider data in the saved report. Only shortlisted terms supply model evidence.
 const metrics=name=>({keywords:eligible.flatMap(row=>row.metrics?.[name]?[row.metrics[name]]:[])});
 let results=(demand.serp?.results||[]).filter(r=>!invalidCore(r.keyword,keyword)&&canPlan(origins.get(normalizedKeyword(r.keyword))||r));
 results=results.map(group=>({...group,results:(group.results||[])
  .filter(item=>organicSample(item)&&(!clusters.length||allowed(item.title,group.keyword)&&allowed(item.description,group.keyword)))}))
  .filter(group=>group.results.length);
 const serp={...demand.serp,results,state:results.length?'available':'unavailable'};
 const detailLimit=manual?maxCandidates:32;
 const compact=compactResearchInput({...demand,serp,keywords:eligible,longkeyword:metrics('longkeyword'),trafficwords:metrics('baidutrafficwords')},articles,ownedPages,detailLimit);
 if(clusters.length){
  const input=compact.demand;
  input.failures=input.failures.filter(msg=>allowed(msg));
  input.serp.failures=input.serp.failures.filter(msg=>allowed(msg));
 }
 const query=seeds?.length?seeds.join('、'):keyword;
 if(seeds?.length)compact.demand.keyword=query;
 if(manual){
  compact.demand.measurement='百度关键词规划师月均搜索量，由用户手动录入。缺失不补零，<5不等于0，同义词不累加。优先采用与业务相关的推荐词。targetUV为目标月UV，非实际流量；缺少排名时不推算预计月UV，缺少基线时不推算新增月UV。';
  for(const item of compact.demand.keywords){
   const {tier,recommended,targetUV,forecastUV,gain}=forecasts.get(normalizedKeyword(item.keyword));
   item.opportunity={tier,recommended,targetUV,forecastUV,gain};
  }
 }
 if(marketing){
  const browser=demand.transport==='browser'||eligible.some(row=>row.metrics?.baiduMarketing?.transport==='browser');
  compact.demand.measurement=(browser?'百度关键词规划师月均搜索量，含浏览器结果，未确认匹配方式和设备。':'百度营销月均搜索量（智能匹配、全部设备）。')+
   'manual=true时为用户核对值。缺失不补零，<5不等于0，同义词不累加。';
 }
 const prompt=buildResearchPrompt({importedKeywords:usableImports,knowledge,rules:policy?.rules,keyword:query,audience,readers:readerHints(readers),days,demand:compact.demand,articles:compact.articles,ownedPages:compact.ownedPages});
 prompt.editorialProfile=policy?.profile;
 prompt.editorialPlanning=editorial(brandSite({url:hub},brand?.sites)===0?keyword:'');
 const primary=index.filter(p=>p.priority===0&&brandSite(p,brand?.sites)===0);
 const candidatesForProduct=[...new Set([...(clusters.length?seeds:[]),...[...eligible.slice(0,32),...usableImports.slice(0,16)].map(row=>row.keyword)])];
 prompt.primaryProducts=primary.map(p=>({name:p.title,url:p.url,terms:candidatesForProduct.filter(s=>p.match(key(s))&&allowed(p.title,s)).slice(0,8)}))
  .filter(p=>p.terms.length).slice(0,16);
 prompt.planningChecks='先核对目标官网文章与专题目录，能回答同一问题的应解释原文可改之处或建议保留，不另拟同义新文。新增须说明独立需求。行业分析、实操教学等选题须明确读者任务与内容价值，不要求关联产品。涉及产品时按读者任务匹配品牌主站产品或知识切片。primaryProducts为关键词候选关联，不代表功能已核实；不得据此虚构产品能力、开通条件或知识切片ID。核心词须直接对应文章问题，不使用纯行情、平台入口或起批量设置。';
 if(brand)prompt.brandContext={...brand,usage:'首站为目标官网，其他站点仅供补充。品牌名称与网址不证明产品适用性，不得从泛词虚构产品需求。'};
 const limit=6;
 if(seeds)prompt.campaign={topic:keyword,seeds,guide:'topic是Campaign名称，只提供背景。按用户选定的seeds综合规划一个系列。合并相同意图，区分不同读者问题。研究词不是流量证据。说明未覆盖方向，不能用平台泛流量代替具体业务需求。',origins:eligible.slice(0,32).map(r=>[r.keyword,relevantOrigins(r)])};
 if(clusters.length){
  prompt.campaign.clusters=clusters.map(({name,scenario,terms,flow})=>({
   name,scenario,terms:terms.filter(term=>planSeed(term)&&(!routed||scope.names({keyword:term}).includes(name))&&(!manual||forecasts.has(normalizedKeyword(term)))),flow,
   ...(routed?{expansions:[...new Set([...eligible,...usableImports]
    .filter(r=>scope.names(r).includes(name)&&!terms.includes(r.keyword)).map(r=>r.keyword))].slice(0,10)}:{})
  })).filter(c=>!routed||c.terms.length||c.expansions.length);
  if(routed)prompt.campaign.guide+='expansions是逐词复核后归入本簇的拓展词；原始来源仅用于追溯，不作为业务归属或产品依据。';
  prompt.campaign.guide+='关键词研究可分别观察品牌、产品和行业需求。内容规划只采用能明确对应栏目和读者任务的关键词；涉及产品时须核实依据，不得以泛词、同名词单独建选题。各词指标独立，不能合并或转移流量。组合表达、问句和长尾变体留给写作自然覆盖，不作为关键词分类或独立选题。';
  prompt.campaign.guide+='clusters是已选业务方向，terms为候选关键词，仅seeds用于拓词，不得将未查询的词当作数据证据。拓词须保留目标平台与业务动作，不要仅按产品同名、行业泛词拓展。按每簇的scenario和flow识别读者任务：outbound指向外付款，inbound指接收款项，exchange指币种兑换。按搜索意图生成keywordClusters，不按关键词数量拆文章；可合并同一任务，禁止混淆收付角色。选题、拓词、补充要求均须遵守对应簇的方向。业务簇和推荐产品都不是服务承诺，不得凭名称推断平台支持、费用或资格。';
 }
 prompt.businessCandidates=(seeds?eligible.slice(0,120):eligible).map(row=>[row.keyword,row.fit.grade]);
 prompt.screening={total:ranked.length,excluded:ranked.length-eligible.length,detailLimit};
 prompt.outputGuidance='businessCandidates 为通过初筛的词和等级，只有提供指标的词可引用数字。选题优先 A/B，C 需说明依据，不可用泛词流量推断跨境需求。每项 businessBrief 各字段不超过40字。请严格精简输出：观察、缺口、角度各最多3条且每条不超过45字；关键词簇最多6个，选题的recommendedKeyword必须取自对应簇的核心词或相关词，不能仅因有关键词簇就创建文章，每簇相关词最多8个且只能使用输入中真实返回的关键词；选题最多6个；证据不足时可以不推荐。目录只是已发布基线，不是需求证据。每项的标题、读者问题、角度、理由、需求说明各用一句话，理由不超过70字，需求说明不超过50字，evidence只返回ID数组，有信源摘录直接支持选题时，sourceReferences引用对应articleId并逐篇说明哪条信息支持该写作方向；缺乏直接支持时留空。引用关键词指标或搜索结果时，推荐关键词必须与被引用数据精确对应；指标为0时不得称为需求强或高搜索量。只在没有相关搜索指标、自然搜索结果和近期文章时使用keyword.input，并明确标注为待验证假设。官网内链最多2个。无需复述输入数据或长段解释，确保返回完整JSON。';
 if(refinement){
  prompt.editorConversation=clusters.length?{
   feedback:allowed(refinement.feedback)?refinement.feedback:'',
   learningNotes:allowed(refinement.learningNotes)?refinement.learningNotes:'',
   previousGroups:refinement.previousGroups?.filter(name=>allowed(name)),
   previousTopics:refinement.previousTopics?.filter(title=>allowed(title)),
   dialogue:refinement.dialogue?.filter(turn=>allowed(turn.user)&&allowed(turn.reply))
  }:refinement;
  prompt.outputGuidance+=' 按对话中最新要求修订分组和选题。用户指定的方向只作为编辑要求，不能算作检索证据。另返回revisionReply字符串，简短直接回答本轮问题，说明实际调整、保留的候选词依据及证据缺口。检索关键词和日期以请求参数为准，不声称执行额外检索。';
 }
 prompt.titleGuidance='严格区分Campaign主题、核心词、关键词簇、读者问题与SEO文章标题。先确定目标读者和学习、实操或决策任务，再写自然可发布的中文标题。核心词自然靠前，不拼接标签或照搬簇名；点明场景与读者可获得的答案，不硬套问句。结合提供的百度结果和官网标题查重，相同意图合并，不同意图区分概念、实操、选型、测算、排查、政策、案例和行业分析等切入点。缺少证据时不编造数字、时效、效果或产品适用性。输出前逐篇复核标题和推荐词、读者问题的一致性。';
 prompt.intentCriteria='逐选题返回intentAssessment：conversion按泛了解、比较方案、明确办理或操作分别为0/1/2；persona按不匹配、场景相近、目标读者职责直接匹配为0/1/2；opportunity按对应关键词的百度自然结果已充分覆盖、部分缺口、明确缺口为0/1/2，gap用30字内写具体缺口，没有样本时留空。businessBrief.product只填与该问题直接关联、在knowledgeIds对应切片中原文出现的具体派安盈产品或服务名，不能只填品牌、平台或泛称。placement写清产品如何解决读者问题，不确定则留空。';
 const report=await modelJSON(env,messages('SEO研究策划Agent',prompt,prompt.output),7600);
 if(!Array.isArray(report.topics)||report.topics.length>limit||report.topics.some(topic=>!topic||typeof topic.title!=='string'||typeof topic.angle!=='string'||typeof topic.reason!=='string'))throw Object.assign(Error('研究策划Agent返回的选题格式无效，请重试'),{code:502});
 const suggestions=list=>strings(list).filter(text=>allowed(text));
 const limitations=suggestions(report.limitations);
 if(demand?.state!=='available')limitations.unshift('百度关键词需求数据暂不可用：'+(demand?.note||'三个接口均未返回关键词数据'));
 if(demand?.failures?.length)limitations.push(...demand.failures.filter(msg=>allowed(msg)));
 if(!marketing&&!manual&&demand?.state==='available')limitations.push('百度长尾词挖掘和百度流量词均未提供月均搜索量；百度指数、PC／移动预估流量、竞价数据为不同指标，未进行换算。');
 if(!results.length)limitations.push('没有可用的相关自然搜索结果，未据此判断SERP内容覆盖。');
 if(!prompt.internalLinkPageIds.length)limitations.push('未读取目标官网正文，现有页面覆盖情况待核。');
 const byId=new Map(compact.articles.map(article=>[article.id,article])),ownedById=new Map(compact.ownedPages.map(article=>[article.id,article]));
 if(!byId.size)limitations.push('所选时间范围内未匹配到行业或竞品文章。');
 const candidates=[...eligible];
 const seenTerms=new Set([keyword,...(seeds||[]),...ranked.map(row=>row.keyword),...importedKeywords.map(row=>row.keyword),...(demand.expansions||[]).map(item=>item.keyword)].map(term=>term.toLowerCase()));
 const expansionIdeas=[...new Set(strings(report.expansionIdeas,6).map(term=>term.trim()))].filter(term=>
   new TextEncoder().encode(term).length<=120&&!seenTerms.has(term.toLowerCase())&&!invalidCore(term,keyword)&&scope.canExpand({keyword:term})&&assess(term,audience).grade<='C'
 ).slice(0,3);
 for(const row of usableImports){
  if(!candidates.some(item=>item.keyword.toLowerCase()===row.keyword.toLowerCase()))candidates.push({keyword:row.keyword,sources:['用户导入']});
 }
 const validQueries=new Set([...(manual?[]:seeds||[]),...candidates.map(row=>row.keyword),...results.map(row=>row.keyword)].map(key));
 const belongs=(term,core)=>allowed(term,core)&&(!routed||validQueries.has(key(term))&&
  scope.names({keyword:term}).some(name=>scope.names({keyword:core}).includes(name)));
 const nameOnly=seeds?.length&&!seeds.some(s=>key(s)===key(keyword));
 const topics=report.topics.map(raw=>{
  const topic=seeds?.length&&(!key(raw.recommendedKeyword)||(nameOnly&&key(raw.recommendedKeyword)===key(keyword)))
   ?{...raw,recommendedKeyword:seedForTopic(seeds,raw.title)||''}:raw;
  const core=typeof topic.recommendedKeyword==='string'?topic.recommendedKeyword.trim():'';
  if(topic.recommendedKeyword!=null&&typeof topic.recommendedKeyword!=='string')return null;
  if(clusters.length&&(!validQueries.has(key(core))||![core,topic.title,topic.angle,topic.readerProblem,topic.reason,topic.demand,
   topic.newContentNeeded,topic.businessBrief?.scenario].every(text=>allowed(text,core))))return null;
  // A lower-volume primary term cannot borrow another term's demand or SERP.
  const exact=normalizedKeyword(core);
  const matches=row=>!!exact&&normalizedKeyword(row.keyword)===exact;
  const matchingKeywords=eligible.filter(matches);
  const matchingSearchGroups=compact.demand.serp.results.filter(matches);
  const importedMetrics=usableImports.filter(matches);
  const evidenceIds=[...new Set(strings(topic.evidence,8))].filter(id=>id==='baidu.keyword'?matchingKeywords.some(r=>!marketing||r.sources?.length):id==='baidu.serp'?matchingSearchGroups.length>0:id==='keyword.import'?importedMetrics.length>0:id==='keyword.input'||byId.has(id));
  const evidence=evidenceIds.map(id=>{
   if(id==='keyword.import')return '用户导入词表：'+importedMetrics.map(row=>row.keyword).join('、');
   if(manual&&id==='baidu.keyword')return '百度关键词规划师：手动录入'+matchingKeywords.length+'个匹配词的月均搜索量。';
   if(marketing&&id==='baidu.keyword')return '百度关键词规划师：已查得'+matchingKeywords.filter(r=>r.metrics?.baiduMarketing).length+'个匹配词的月均搜索量。';
   if(id==='baidu.keyword')return `关键词扩展与需求指标共返回${demand.keywords?.length||0}个去重词；百度指数、PC／移动预估流量按原口径展示，没有换算成月均搜索量。`;
   if(id==='baidu.serp')return `百度自然搜索样例：${matchingSearchGroups.length}个相关搜索词返回结果；依据标题、排名与摘要观察覆盖情况。`;
   if(id==='keyword.input')return `依据${seeds?.length?'所选研究词':'用户输入关键词'}「${query}」形成的选题假设；未获搜索指标或近期文章支持，不代表搜索需求排序。`;
   const article=byId.get(id);return `${article.source}｜${article.title}｜${article.publishedAt||'日期未提供'}｜${article.url}`;
  });
  const internalLinks=[...new Set(strings(topic.internalLinkArticleIds,3))].filter(id=>prompt.internalLinkPageIds.includes(id)).slice(0,2).map(id=>{const page=ownedById.get(id);return {id,title:page.title,url:page.url,source:page.source};});
  const evidenceDetails=evidenceIds.map(id=>{
   if(id==='keyword.import')return {type:'import',title:'用户导入词表',rows:importedMetrics};
   if(id==='baidu.keyword')return {type:'keywordMetrics',title:'关键词需求数据',keywords:matchingKeywords.slice(0,4).map(rowMetric)};
   if(id==='baidu.serp')return {type:'searchResults',title:'百度自然搜索结果样例',groups:matchingSearchGroups.slice(0,2).map(group=>({keyword:group.keyword,results:(group.results||[]).slice(0,3).map(result=>({rank:result.rank,title:result.title,url:result.url,description:result.description}))}))};
   if(id==='keyword.input')return {type:'assumption',title:seeds?.length?'基于所选研究词的编辑假设':'基于输入关键词的编辑假设',text:`围绕「${query}」提出；没有搜索指标或近期内容支持。`};
   const article=byId.get(id);return {type:'article',sourceId:article.sourceId,title:article.title,source:article.source,date:article.publishedAt,url:article.url,excerpt:article.excerpt,readScope:article.readScope};
  });
  const sourceReferences=[];
  const seen=new Set();
  for(const reference of Array.isArray(topic.sourceReferences)?topic.sourceReferences:[]){
   const article=byId.get(reference?.articleId);
   if(!article||seen.has(article.id)||sourceReferences.length>=4)continue;
   if(![reference.readerQuestion,reference.borrowableIdea,reference.payoAngle].every(text=>allowed(text,core)))continue;
   seen.add(article.id);
   sourceReferences.push({articleId:article.id,sourceId:article.sourceId,title:article.title,source:article.source,url:article.url,publishedAt:article.publishedAt,updatedAt:article.updatedAt,
    excerpt:article.excerpt,snapshotDate:article.snapshotDate,basis:article.readScope||(article.excerpt?'摘录':'仅标题'),readerQuestion:short(String(reference.readerQuestion||''),240),
    borrowableIdea:article.excerpt&&article.readScope!=='摘要'?short(String(reference.borrowableIdea||''),360):'仅供参考选题方向',
    payoAngle:short(String(reference.payoAngle||''),360)});
  }
  const articleIds=[...new Set([...seen,...strings(topic.evidence).filter(id=>byId.has(id))])].slice(0,10);
  const knowledgeIds=strings(topic.knowledgeIds).filter(id=>knowledge.some(chunk=>chunk.id===id));
  const reader=readers.length===1?readers[0]:readers.find(r=>r.id===topic.readerId);
  const target=readers.length?reader?.title:audience;
  const candidate=topic.recommendedKeyword||(seeds?.length?topic.title:keyword);
  const fit=routed?scope.screen(rankTerms([{keyword:candidate}],target))[0].fit:assess(candidate,target);
  const brief=businessBrief(topic.businessBrief,fit,knowledge.filter(item=>knowledgeIds.includes(item.id)));
  if(clusters.length&&(![brief.product,brief.placement,brief.cta].every(text=>allowed(text,core))||
    /^(派安盈|payoneer|payo|1688|亚马逊|amazon|付款|收款|支付|账户|跨境支付)$/.test(key(brief.product)))){
   brief.product=brief.placement=brief.cta='';
  }
  const assessment=topic.intentAssessment||{};
  const level=value=>[0,1,2].includes(value)?value:null;
  const productSource=brief.product&&knowledge.find(k=>knowledgeIds.includes(k.id)&&[k.title,k.excerpt].some(v=>String(v||'').normalize('NFKC').toLowerCase().includes(brief.product.normalize('NFKC').toLowerCase())));
  const hasSample=matchingSearchGroups.some(group=>group.results.some(item=>item.description?.trim()));
  const intentAssessment={conversion:level(assessment.conversion),persona:target?level(assessment.persona):null,
   opportunity:hasSample?level(assessment.opportunity):null,gap:hasSample&&typeof assessment.gap==='string'&&allowed(assessment.gap,core)?assessment.gap.trim().slice(0,80):''};
  return {...(reader?{readerId:reader.id}:{}),intentAssessment,productSource:productSource?{id:productSource.id,title:productSource.title}:null,businessBrief:brief,knowledgeIds,articleIds,sourceReferences,outline:strings(topic.outline,8).filter(line=>allowed(line,core)).map(line=>line.slice(0,240)),title:topic.title.slice(0,200),readerProblem:String(topic.readerProblem||'').slice(0,500),angle:topic.angle.slice(0,900),reason:String(topic.reason||'').slice(0,900),recommendedKeyword:String(topic.recommendedKeyword||'').slice(0,200),evidence,evidenceDetails,demand:String(topic.demand||'').slice(0,500),internalLinks,newContentNeeded:String(topic.newContentNeeded||'').slice(0,500)};
 }).filter(topic=>topic&&!invalidCore(topic.recommendedKeyword||(seeds?.length?topic.title:keyword),keyword)&&!invalidCore(topic.title,keyword)&&topic.businessBrief.grade<='C'&&(topic.evidence.length||topic.sourceReferences.length||topic.knowledgeIds.length));
 const returned=new Map(candidates.map(row=>[row.keyword.toLocaleLowerCase(),row.keyword]));
 const keywordClusters=candidates.length&&Array.isArray(report.keywordClusters)?report.keywordClusters
  .filter(cluster=>strings(cluster?.evidence).some(id=>id==='baidu.keyword'||id==='keyword.import')).slice(0,8)
  .map(cluster=>{
   const candidateCore=String(cluster.coreKeyword||'').trim();
   if(!allowed(candidateCore))return null;
   const coreKeyword=returned.get(candidateCore.toLocaleLowerCase())||'';
   const related=strings(cluster.relatedKeywords,12)
    .filter(term=>returned.has(term.toLocaleLowerCase())&&term.toLocaleLowerCase()!==coreKeyword.toLocaleLowerCase())
    .map(term=>returned.get(term.toLocaleLowerCase())).slice(0,10);
   const verifiedCore=coreKeyword||related.shift()||'';
   if(!verifiedCore||!allowed(cluster.name,verifiedCore)||!allowed(cluster.reason,verifiedCore))return null;
   const relatedKeywords=related.filter(term=>belongs(term,verifiedCore));
   const names=new Set([verifiedCore,...relatedKeywords].map(term=>term.toLocaleLowerCase()));
   const keywordData=candidates.filter(row=>names.has(row.keyword.toLocaleLowerCase())).map(rowMetric);
   const positiveMetrics=keywordData.filter(row=>[row.monthlySearchVolume,row.baiduIndex,row.pcEstimate,row.mobileEstimate,row.bidCount]
    .some(value=>value!==null&&value!==''&&Number(value)>0)).length;
   return {name:String(cluster.name||verifiedCore).slice(0,120),coreKeyword:verifiedCore,relatedKeywords,
    reason:String(cluster.reason||'').slice(0,500),evidence:`基于${keywordData.length}个匹配关键词；有正向指标的词${positiveMetrics}个`,keywordData,positiveMetrics};
  }).filter(Boolean):[];
 if(topics.length<report.topics.length)limitations.push('已移除低相关或没有引用有效文章、关键词接口数据、百度自然搜索结果或明确标注为输入关键词假设的选题。');
 for(const cluster of keywordClusters){
  const terms=new Set([cluster.coreKeyword,...cluster.relatedKeywords].map(key));
  if(seeds)cluster.seeds=seeds.filter(s=>terms.has(key(s))||eligible.some(row=>terms.has(key(row.keyword))&&relevantOrigins(row)?.includes(s)));
  cluster.topicIndices=topics.flatMap((topic,index)=>terms.has(key(topic.recommendedKeyword))?[index]:[]);
 }
 const metricRows=(demand?.keywords||[]).map(row=>rowMetric(withMeasures(row))),hasMetric=row=>[row.monthlySearchVolume,row.baiduIndex,row.pcEstimate,row.mobileEstimate,row.bidCount].some(value=>value!==null&&value!==''),hasPositive=row=>[row.monthlySearchVolume,row.baiduIndex,row.pcEstimate,row.mobileEstimate,row.bidCount].some(value=>value!==null&&value!==''&&Number(value)>0),positiveMetricKeywords=metricRows.filter(hasPositive).length,zeroMetricKeywords=metricRows.filter(row=>hasMetric(row)&&row.monthlySearchVolume!=='<5'&&!hasPositive(row)).length,missingMetricKeywords=metricRows.filter(row=>!hasMetric(row)).length,analyzedSources=sourceSummary.map(source=>({...source,analyzedArticleCount:compact.articles.filter(article=>article.sourceId===source.id).length}));
 return {siteTitles:compact.ownedPages.map(p=>p.title).filter(Boolean),expansionIdeas,revisionReply:refinement&&allowed(report.revisionReply)?String(report.revisionReply||'').slice(0,800):undefined,importedKeywords,ruleRevision:policy?.revision||0,profileRevision:policy?.profile?.revision||0,keyword,days,articleCount:compact.articles.length,demand,keywordClusters,topics,observations:suggestions(report.observations),gaps:suggestions(report.gaps),angles:suggestions(report.angles),limitations,hasReadingMetrics:compact.articles.some(article=>article.readingCount!=null||article.views!=null),sourceCount,searchResults:results,ownedPageCount:compact.ownedPages.length,researchBasis:{keywordCount:metricRows.length,positiveMetricKeywords,zeroMetricKeywords,missingMetricKeywords,serpQueryCount:compact.demand?.serp?.results?.length||0,serpResultCount:(compact.demand?.serp?.results||[]).reduce((count,group)=>count+(group.results?.length||0),0),recentArticleCount:compact.articles.length,readingMetricsAvailable:compact.articles.some(article=>article.readingCount!=null||article.views!=null),sources:analyzedSources}};
}
