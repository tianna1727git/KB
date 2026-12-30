import {reviewInstructions} from './seo-editorial.mjs';
import {editorialTask} from './seo-editorial-task.mjs';
import {publicationPath} from './seo-publication.mjs';
import {citationEntries,stripReferences} from './article-output.mjs';
// These rules were distilled from source reading during development; generation never fetches learning articles.
export const CONTENT_PLATFORMS=['官网'];
const CTA_RULES=[
 'CTA应与读者当前问题、阅读进度及目标资源相关，采用明确行动词，说明点击后能得到什么；适合在相关章节完成后或文章结尾出现。不得虚构免费、稀缺、限时优惠、报名资格或收益承诺。',
 '本工作台CTA资源范围固定为Whitepaper、Events、Templates & Tools，最多两个；仅选择ctaCandidates中与主题相关的资源，无合适资源则不添加。Events必须有可核实且未到期的截止/结束时间，时效未知或已结束不得使用。此分类和数量约束来自本工作台业务要求。',
 '正文不手写CTA链接；返回ctaIds及可选ctaPlacements，每个位置的afterHeading必须逐字等于已有H2/H3标题，不包含#；空字符串表示结尾。系统核对来源、链接和时效后插入。资源只在说明用途所需的范围内展示，不把内部资料文件名写成文章参考来源。'
];
const reviewedAt='2026-12-30';
export const SEO_RULES={version:'website-seo-v10',platform:'官网',reviewedAt,sources:[
 {title:'12 SEO writing tips to earn visibility [2026]',url:'https://www.semrush.com/blog/seo-writing/',publishedAt:'2026-06-10',verification:'reviewed'},
 {title:'Keyword Density: What Is It & Does It Impact SEO?',url:'https://www.semrush.com/blog/keyword-density/',publishedAt:'2024-09-12',verification:'reviewed'},
 {title:'What Is a Title Tag? How to Optimize Your SEO Titles',url:'https://www.semrush.com/blog/title-tag/',publishedAt:'2026-02-24',verification:'reviewed'},
 {title:'What Is a Meta Description? (+ Examples & Tips)',url:'https://www.semrush.com/blog/meta-description/',publishedAt:'2025-05-15',verification:'reviewed'},
 {title:'What Is a Call to Action & How to Write a CTA That Converts',url:'https://www.semrush.com/blog/what-is-a-call-to-action/',publishedAt:'2024-05-27',verification:'reviewed'}
 ],rules:[
 '起笔前，先在内部明确主关键词、主读者、核心意图和读完能完成的任务。对照简报、已确认标题和稿型，将每项承诺对应到要回答的问题、关键依据和交付形式。只用实际提供的搜索结果、关键词数据和页面原文判断需求或缺口；没有数据时只作编辑判断，不虚构检索、排名或流量。',
 '从读者最难判断或执行的环节切入，提供资料复述之外的价值。按主稿型选择可复算的例子、同口径比较、排查分支、反例或可复现的操作，说明哪些条件改变后结论也会改变。区分原始事实、推演和假设，不虚构专家、测试或经历。',
 '直接成稿，不另交大纲。一个H1；开篇尽量在前100–150字内回答核心问题，点明适用范围；H2概括各节要解决的问题，H3只细分所属H2，不跳级。标题、段落和列表间留空行。一段一个要点，通常2–4句，术语首次出现就地解释；按内容调整长短，不用字数验收，连续步骤编号，同口径比较用带表头、单位和分隔行的Markdown表格。',
 '已确认标题逐字用于title、seoTitle和H1；不擅改，不追加站点后缀。拟题时优先在标题中自然使用主关键词一次，读起来通顺时尽量靠前。已确认标题使用等义表达且意图准确时照用；确实偏题则把冲突交策划确认，不硬塞原词。不同页面的标题和摘要应有区分。',
 '标题以信息完整、简洁可读为先。字宽、设备和搜索结果展示方式不同，没有统一的中文字符限额；不要为了凑长度截断意思或堆叠关键词。',
 'Meta Description用1–2句说明本文回答什么、适用条件与具体价值，自然使用主关键词或近义表达，不承诺正文没有支持的价格、结果或利益。摘要可能被搜索引擎重写，不保证原文完整展示。',
 '编辑关键词用于策划，不承诺排名。优化或保留原页时沿用已核实的原网址。新稿的pagePath为系统根据栏目和官网路径提供的目录建议，待确认时不编造目录，不将建议网址当作已上线页面。slug只填网址最后一段，用简短的小写英文单词或数字，单词间用连字符，不填域名、目录或参数。',
 '开篇自然点明主题，辅助词和读者追问只在相应章节出现。关键词密度没有统一理想值；次数与分词占比仅辅助发现遗漏、表达生硬或过度重复。不要强制每个标题、每段或每个问题都出现主词，不用同义词反复改写同一句话。',
 '政策查主管机构，标准查发布组织，产品或操作规则查对应市场和版本的官方文档，行业数字查原始数据发布方。核对主体、日期、范围、样本、单位和例外。在关键事实、规则和数据旁用对应的[S#]标注，表格的数据口径和出处也要就近交代。不得把相关但不支持结论的链接当作证明。',
 '公开引文只取evidence中有可核查原文、usageScope为reference、canCite为true且有referenceURL的适用依据，遵守SEO引用权限。搜索摘要、仅供学习的Insights和站内导航不能证明事实；[M#]仅供内部追溯。资料不足先删除无依据的断言，影响标题兑现或发布的缺口在missing写明具体主张和所需原文，不编造出处。',
 '以seoPlan的主词和单篇任务为准，优化稿按实际原文与调整清单修订。搜索量、历史排名等只用来判断机会，不当作公开事实依据。只在有证据且与读者当前任务直接相关时介绍派安盈服务，说明条件和限制；其他主题不强加产品或交易流程。',
 '内链只选seoPlan.links中直接帮助读者完成当前任务的已核实页面，保留目标URL。anchor和position是选材与位置提示，不是要求逐字粘贴的文案。优先链接句中自然出现的具体动作或主题短语，去掉链接后整句仍通顺，单读锚文本能预知去向。',
 '不粘贴冗长整页标题，不单列“点击这里”“相关阅读”或堆链。不链当前页、pending待上线页面或自造路径，不为用完候选强插无关链接。外部依据以[S#]引用，不把内链或推广入口当作证据。',
 ...CTA_RULES,
 '默认从简报、相关搜索问题、适用的FAQ知识和正文所述场景中找2–3个有实际帮助的追问，优先回答例外、限制、失败处理或下一步。每问只解决一个问题，先答再说明条件。可用1–5条，不重复正文，不虚称问题热度。没有能补充新信息且有依据的问题才返回空数组；承诺的问答缺证时列入missing。',
 'FAQ仅填faq数组，不在markdown重复写问答章节。匹配的知识库问答须适用于本篇，保留完整条件和原意；自行组织的问答只依据已核实的事实和来源，涉及规则、数据或产品能力要在答案中就近标[S#]。不为凑数量编造事实，不承诺收录、排名、富结果或AI引用。',
 '整篇起草与修订时，按八维标准自检。依稿型试读、复算或核对步骤，检查标题与摘要承诺、引文、层级、列表、表格、内链、FAQ及CTA。先改正文，再同步摘要、证据和承诺清单。复核修正后的版本，修订稿逐项核查上轮意见。',
 '自检只写实际核对结果：能修正就先修正，缺少依据就收窄结论，仍影响交付才列入missing。未完成的改动不得标记为已修正。严禁在正文、摘要或FAQ追加自评、修改意见、审核报告、缺口清单或内部说明。',
 '发布字段、公开正文与内部记录分开，保留人工终审。参考资料、CTA和FAQ章节由系统按实际引用与所选条目组装，不重复生成，不自动发布到官网CMS。'
 ],template:'内部准备：主意图｜读者任务｜稿型｜标题承诺对应的证据与交付形式\n发布字段：SEO Title｜Meta Description｜建议slug｜编辑关键词\nH1：沿用确认标题\n开篇：先回答问题，标明适用范围\nH2/H3：按任务分节，提供可应用的解释、方法或例子，限制与引用紧跟结论；相关内链融入原句\nFAQ：另交有依据的追问与回答，通常2–3条\n内部验收：八维自检 → 修正并复核成稿 → 单独提交承诺清单、自检记录与必要缺口',
 outputContract:{title:'文章标题/H1',seoTitle:'与文章H1一致，有已确认标题时沿用原文',metaDescription:'1–2句真实摘要',slug:'简洁URL路径建议',secondaryKeywords:'相关辅助词数组',markdown:'正文依据materials和已核实evidence；关键事实/数据用[S#]引用；不自写参考资料列表或CTA链接',faq:'通常2–3个{question,answer}，有依据时1–5个，无可补充的问题或依据时返回[]；必要时就近标[S#]',ctaIds:'允许资源ID数组，最多2个',ctaPlacements:'可选位置数组：{id,afterHeading}；不提供则放结尾',missing:'只列影响核心交付且尚未解决的缺口，选配内容不列入'}};
export const PLATFORM_RULES={'官网':SEO_RULES};
export const GEO_VERSION='geo-v2';
export function geoFocus(task){
 const brief=task.writingBrief||{},topic=brief.plannedArticle?.geo||{};
 return {prompt:task.keyword,question:topic.question||brief.question||brief.intent||task.keyword,
  stage:brief.stage||'',channel:task.platform||brief.channel||'官网',cluster:topic.cluster||brief.cluster,
  relation:topic.relation,fact:topic.fact,verify:topic.verify,product:topic.product,bridge:topic.bridge,
  dependsOn:topic.dependsOn,outline:brief.outline,requirements:brief.requirements};
}
export const GEO_CHECKS=[
 '直接回答：开篇先回答本篇问题，说明适用对象、结论与限制，不能只复述系列提示词。',
 '问题覆盖：对照本篇分支、必要前提、待核事实和已确认大纲检查遗漏，不要求单篇覆盖整个系列。',
 '品牌依据：仅在素材支持且与判断相关时提及品牌与产品，明确适用边界；不为提及率强行植入。',
 '可引用性：关键答案脱离上下文后仍有明确主语、条件和结论，不承诺被 AI 引用。',
 '事实与引用：逐项核对数据、适用地区、时效与公开证据；学习样本仅参考结构，不能替代事实来源。',
 '渠道适配：结合目标读者与决策阶段，官网说明产品条件和操作，外部媒体保持独立叙述，不冒充媒体或暗示背书。'
];
export function reviewFormat(task){
 const format='{summary:string,issues:[{severity:"high"或"medium"或"low",quote:string（正文原句）,reason:string,suggestion:string}],missing:string[]}';
 if(task.taskType!=='GEO')return reviewInstructions({payo:true});
 return '按 geoFocus 和 platformRules 中的六项 GEO 标准逐项审核。summary 逐项简述判断或待核原因，每项一行，问题须定位正文并给出改法，缺失的内容或证据列入 missing。不得按提示词原文出现次数、关键词密度或 SEO 标题判定优劣，不推测实际提及率或引用率。返回 JSON：'+format;
}
// The reviewer gets the published fields and acceptance criteria, never the
// writing template or its incompatible output contract. Both handoffs use this.
const SEO_CHECKS=[
 '按当前成稿独立评分，只返回审核结果。复核标题和摘要承诺，按主稿型重做关键步骤、计算或比较，区分新增判断与素材复述。不能把本版之外的内容当作已交付。',
 '核对已确认标题、唯一H1和SEO标题是否一致，摘要是否准确。主词或同义表达应自然点明搜索意图；不按密度、字数或位置机械给分。pagePath是目录建议或保留的原网址，不是发布证明。目录待确认时区分资料不足与路径错误。',
 '核对关键数字、政策、标准及产品规则与同段[S#]原文，检查SEO引用权限、适用对象、地区、时效和口径。[M#]、仅供学习的材料和站内导航不能代替必要的公开依据。',
 '检查标题层级、段落、表格和列表能否帮助读者理解。问答须有依据、补足正文遗漏；内链须自然融入原句并指向可用的相关页。推广资源应与读者所需的下一步相符，活动未过期。没有合适问答、链接或推广资源时不凑数。'
];

function platformContext(task,focus,stage){
 if(focus)return {
   version:GEO_VERSION,platform:focus.channel,
   rules:[...GEO_CHECKS,'以 geoFocus.question 为本篇任务，prompt 仅提供系列背景。学习结构但不复刻样本，按原文保留条件，不重复其他分支。',...CTA_RULES,'按渠道整理3–5条有依据的常见问题。'],
   template:'问题式标题、简明结论、按所选渠道编排的分节、适用边界、常见问题。外部样本不是事实来源。',outputContract:{...SEO_RULES.outputContract,seoTitle:'独立SEO标题',faq:'3–5条基于已核实内容的问答。'}
 };
 const {version,platform,rules,template,outputContract}=PLATFORM_RULES[task.platform]||SEO_RULES;
 if(stage==='check')return {version,platform,rules:SEO_CHECKS};
 if(stage==='edit')return {version,platform,rules:['只修改指定范围，并复核修改后的原意、事实、引用和格式。保留必要限制与上下文，不输出整篇文章的自检或审核记录。']};
 return {version,platform,rules,template,outputContract};
}

export function writingContext(task,stage=task.stage){
 const focus=task.taskType==='GEO'?geoFocus(task):null;
 return {
   ...(focus?{geoFocus:focus}:{
     editorialTask:editorialTask(task),
     ...(task.writingBrief?.seo?{seoPlan:task.writingBrief.seo}:{}),
     ...(['write','revise','check'].includes(stage)?{pagePath:publicationPath(task)}:{})
   }),
   platform:focus?.channel||task.platform,platformRules:platformContext(task,focus,stage),
   mainKeyword:focus?.question||task.writingBrief?.seo?.coreKeyword||task.keyword,
   secondaryKeywords:task.secondaryKeywords||[],selectedTopic:task.topic||task.keyword,
   persona:task.persona||null,ctaCandidates:task.ctaCandidates||[],insightContext:task.insightContext||[]
 };
}
// Diagnostics describe the article being edited. They are not a ranking score or a publication gate.
function readableText(raw){
 return raw.replace(/^#{1,6}[ \t]+/gm,'').replace(/\[([^\]\n]+)\]\([^)]+\)/g,'$1')
   .replace(/\[[SM]\d+\]/g,'').replace(/\*\*/g,'').trim();
}

function checkFAQ(markdown,warnings){
 const heading=/^##[ \t]+(?:常见问题|常见问答|常见疑问|FAQ\b).*$/im.exec(markdown);
 if(!heading)return 0;
 const section=markdown.slice(heading.index+heading[0].length).split(/^#{1,2}[ \t]+/m,1)[0];
 const questions=section.split(/^###[ \t]+/m).slice(1);
 const complete=questions.filter(block=>{
   const [question,...answer]=block.split('\n');
   return question.trim()&&readableText(answer.join('\n'));
 });
 if(!complete.length||complete.length!==questions.length||questions.length>5)
   warnings.push('常见问题应包含1–5组完整问答，问题用三级标题，回答另起一段。');
 return complete.length;
}

function checkInternalLinks(markdown,seo,warnings){
 const targets=new Set((seo?.links||[]).map(link=>link.url).filter(Boolean));
 if(!targets.size)return 0;
 const used=new Set();
 let unclear=false,isolated=false,repeated=false;
 const link=/(?<!!)\[([^\[\]\n]+)\]\(([^)\n]+)\)/g;
 for(const paragraph of markdown.split(/\n[ \t]*\n/)){
   let hasTarget=false;
   for(const [,anchor,url] of paragraph.matchAll(link)){
     if(!targets.has(url)||url===seo?.original?.url)continue;
     hasTarget=true;
     if(used.has(url))repeated=true;
     used.add(url);
     if(/^(?:点击这里|点击查看|这里|阅读原文|查看更多|了解更多|详情|相关阅读|https?:\/\/.*)$/i.test(anchor.trim()))unclear=true;
   }
   if(hasTarget&&!readableText(paragraph.replace(link,'')).replace(/^(?:延伸阅读|相关阅读|参考|推荐阅读)/,'').replace(/[\s\p{P}]/gu,''))isolated=true;
 }
 if(unclear)warnings.push('内链文字应说明目标内容，例如把“点击这里”换成句中具体的操作或主题。');
 if(isolated)warnings.push('发现独立成段的内链，请把链接融入说明用途或下一步的句子。');
 if(repeated)warnings.push('同一页面被多次链接，请检查是否每处都对读者有帮助。');
 return used.size;
}

export function seoAudit(task,markdown){
 const seo=task.writingBrief?.seo;
 const keyword=String(seo?.coreKeyword||task.keyword||'').trim();
 const title=String(task.seoTitle||task.title||''),description=String(task.metaDescription||'');
 const body=stripReferences(markdown).replace(/\r\n?/g,'\n');
 const plain=readableText(body);
 const escaped=keyword.replace(/[.*+?^$()|[\]\\{}]/g,'\\$&');
 const count=value=>keyword?(value.match(new RegExp(escaped,'gi'))||[]).length:0;
 let wordCount=0,wordMethod='词语分词';
 try{
   for(const part of new Intl.Segmenter('zh',{granularity:'word'}).segment(plain))if(part.isWordLike)wordCount++;
 }catch{
   wordCount=(plain.match(/[A-Za-z0-9]+|[\u3400-\u9fff]/g)||[]).length;
   wordMethod='中文字符/拉丁词回退计数';
 }
 const occurrences=count(plain),warnings=[],advisories=[];
 const h1s=[...body.matchAll(/^#[ \t]+(.+)$/gm)].map(m=>m[1].trim());
 // A keyword in the H1 must not count as an occurrence in the lead paragraph.
 const lead=body.replace(/^#{1,6}[ \t]+.*$/gm,'\n').trim().split(/\n[ \t]*\n/,1)[0];
 const hasIntroKeyword=count(readableText(lead))>0;
 const approved=String(task.selectedTitle?.title||title).trim();
 if(h1s.length!==1)warnings.push('正文应有且只有一个一级标题（H1）。');
 else if(approved&&(h1s[0]!==approved||title.trim()!==approved))warnings.push('请核对正文 H1、SEO 标题与已确认标题是否一致。');
 if(keyword&&count(title)>1)advisories.push('标题多次出现主关键词，请核对是否影响阅读。');
 if(!description.trim())warnings.push('尚未填写页面摘要（Meta Description）。');
 if(seo&&!/^##[ \t]+(?!常见问题|常见问答|常见疑问|FAQ\b)\S/im.test(body))warnings.push('请用二级标题组织正文的核心问题。');
 let depth=0;
 for(const [,level] of body.matchAll(/^(#{1,6})[ \t]+/gm)){
   if(level.length>depth+1){warnings.push('存在跳级标题，请按一级、二级、三级标题依次组织内容。');break;}
   depth=level.length;
 }
 const publicSourceCount=new Set(citationEntries({...task,markdown:body}).map(source=>source.referenceURL)).size;
 if(!publicSourceCount)advisories.push('暂无公开引用。涉及政策、规则或关键数据时，请在对应论述旁标注获准引用的一手来源。');
 const internalLinkCount=checkInternalLinks(body,seo,warnings);
 const faqCount=checkFAQ(body,warnings);
 return {keyword,occurrences,wordCount,wordMethod,density:wordCount?Number((occurrences/wordCount*100).toFixed(2)):0,
   h1Count:h1s.length,hasTitleKeyword:count(title)>0,hasDescriptionKeyword:count(description)>0,
   hasH1Keyword:h1s.some(h=>count(h)>0),hasIntroKeyword,publicSourceCount,internalLinkCount,faqCount,
   titleLength:[...title].length,descriptionLength:[...description].length,warnings:[...warnings,...advisories],fixes:warnings,
   note:'分词占比＝主关键词原词出现次数÷分词总数×100%。含正文标题和问答，不区分英文大小写，不计网址和引用编号。'};
}
