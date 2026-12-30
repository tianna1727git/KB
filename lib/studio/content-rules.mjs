import {reviewInstructions} from './seo-editorial.mjs';
import {editorialTask} from './seo-editorial-task.mjs';
// These rules were distilled from source reading during development; generation never fetches learning articles.
export const CONTENT_PLATFORMS=['官网'];
const reviewedAt='2026-12-29';
export const SEO_RULES={version:'website-seo-v8',platform:'官网',reviewedAt,sources:[
 {title:'12 SEO writing tips to earn visibility [2026]',url:'https://www.semrush.com/blog/seo-writing/',publishedAt:'2026-06-10',verification:'reviewed'},
 {title:'Keyword Density: What Is It & Does It Impact SEO?',url:'https://www.semrush.com/blog/keyword-density/',publishedAt:'2024-09-12',verification:'reviewed'},
 {title:'What Is a Title Tag? How to Optimize Your SEO Titles',url:'https://www.semrush.com/blog/title-tag/',publishedAt:'2026-02-24',verification:'reviewed'},
 {title:'What Is a Meta Description? (+ Examples & Tips)',url:'https://www.semrush.com/blog/meta-description/',publishedAt:'2025-05-15',verification:'reviewed'},
 {title:'What Is a Call to Action & How to Write a CTA That Converts',url:'https://www.semrush.com/blog/what-is-a-call-to-action/',publishedAt:'2024-05-27',verification:'reviewed'}
 ],rules:[
 '写作前明确一个主关键词、目标读者、搜索意图及选题价值。按解释、操作、比较或选择等意图决定内容格式。只有提供真实SERP或关键词工具数据时才讨论搜索量、难度、排名；否则把意图标为编辑判断，不假称做过实时SERP分析。',
 '围绕一个主关键词选取相关子问题、同义表达和长尾词。自然覆盖读者需要的概念，不追求关键词数量，不机械重复相同词组；不编造关键词搜索量或流量预测。',
 '依据选定标题和组织好的素材直接生成正文，不单独输出或等待确认大纲：一个H1，H2回答核心子问题，H3支持对应H2。每节写明要解决的问题及可用素材，顺序从直接回答到条件、方法与下一步。不为凑字数增加章节，不要求所有文章都用同一框架。',
 'SEO标题准确概括内容、体现读者收益，主关键词自然出现一次并尽量靠前；避免夸张承诺与堆词。按已确认的文章标题生成一致的Title与H1；同一站点各篇标题与描述应有区分，不照搬竞争文章标题。',
 'Title展示长度可参考约550像素、50–60个拉丁字符，但不是搜索引擎硬上限，也不等于中文字符配额。中文以信息完整、简洁可读及实际搜索展示为准，不为凑长度截断意思。',
 'Meta Description用1–2句简洁概括文章回答的问题与价值，自然包含主关键词或近义表达，可采用明确行动动词；每篇独立撰写，不写正文未支持的利益或价格。不同设备、字宽及查询会影响展示，搜索引擎可能重写摘要；不设统一中文字符限额，不保证原文完整展示。',
 'TDK中的关键词列表用于编辑策划；不把meta keywords标签当成排名保证。slug简短、描述清楚，以连字符分隔单词；避免无必要的年份、日期和重复词，除非选题本身需要时间标识。',
 '主关键词自然布局在Title、H1、开篇、相关小标题、正文与描述中；辅助词对应具体子问题。关键词密度没有统一理想值，也不是单独的排名因子；出现次数与分词占比仅用于发现遗漏或过度重复，不设固定达标百分比，不强制每段或每个标题出现关键词。',
 '开篇尽快回答核心问题，避免空泛铺垫。正文采用短句、短段落、具体小标题；步骤用有序列表，并列条件用列表，真实的多方案比较可用表格。图表、示例和数据只在有来源或已授权素材时使用，不虚构图片、专家引语、原创实验或第一手经历。',
 '提供原创的组织与解释，保留适用国家、账户条件、统计期间与限制；不要只改写近期相关文章。政策、标准、产品规则、市场/行业数据优先引用主管机构、标准组织、产品官方文档或原始数据发布方；关键事实与数字在相邻段落用[S1]标注，并在参考资料列出可核验原始链接。引用只能来自已核验且允许公开引用的evidence，不得编造数字或URL。若现有资料缺少适用的权威/官方来源，将缺口列入missing并请求补充，不能把内部素材[M1]伪装成公开引用。',
 '按 seoPlan 的单篇关键词、主读者和调整清单写作，保留已有 URL 的搜索意图；原文、系列计划、历史流量、排名仅用于定位机会，不是可引用事实。不要将编辑说明写入正文。',
 '根据主稿型选择有依据的例子、同口径对比或可执行的步骤。仅在派安盈服务直接帮助读者解决本篇问题且有证据时介绍，说明适用条件与限制。其他主题无需引入产品、收付款流程或推广入口。',
 'seoPlan.links 是已核实的站内导航，按指定位置用描述性锚文本加入正文，勿当成事实引用；pending 中待上线页面不写链接。',
 '内链帮助读者继续完成相关问题，外链支撑引用；锚文本具体描述目标内容，不用含糊的“点击这里”，不为SEO堆放链接。只使用已核实的来源网址、seoPlan.links 和允许的CTA网址，不自行补造站内路径、资源下载链接或其他页面。',
 'CTA应与读者当前问题、阅读进度及目标资源相关，采用明确行动词，说明点击后能得到什么；适合在相关章节完成后或文章结尾出现。不得虚构免费、稀缺、限时优惠、报名资格或收益承诺。',
 '本工作台CTA资源范围固定为Whitepaper、Events、Templates & Tools，最多两个；仅选择ctaCandidates中与主题相关的资源，无合适资源则不添加。Events必须有可核实且未到期的截止/结束时间，时效未知或已结束不得使用。此分类和数量约束来自本工作台业务要求。',
 '正文不手写CTA链接；返回ctaIds及可选ctaPlacements，每个位置的afterHeading必须逐字等于已有H2/H3标题，不包含#；空字符串表示结尾。系统核对来源、链接和时效后插入。资源只在说明用途所需的范围内展示，不把内部资料文件名写成文章参考来源。',
 'FAQ按需添加0–5项，正文已充分回答时留空。资料库中存在按关键词匹配的FAQ知识时优先使用并保留原有条件；没有FAQ知识时，由写作Agent根据本文已核实的事实与公开证据生成真实读者问题和简明回答，不新增正文或来源未支持的事实，必要时保留[S1]引用；依据不足的问题说明边界并列入missing。不要承诺FAQ、关键词或特定格式必然带来排名、富结果、收录或AI引用。',
 '发布前依次复核搜索意图与主题、标题层级、表达与重复、事实和公开引用、TDK与slug、链接与活动CTA时效。保留最终人工审核，不自动发布到官网CMS。输出排版文稿、HTML和Markdown；参考资料由系统按实际使用的公开来源统一生成。'
 ],template:'写作Brief：主关键词｜辅助词｜目标读者｜搜索意图（证据或编辑判断）｜选题价值\n发布字段：SEO Title｜Meta Description｜建议slug｜编辑关键词\nH1：准确回应主题与读者问题\n开篇：直接回答 + 适用范围 + 阅读价值\nH2/H3：按搜索意图组织内容；关键事实和数据附近用[S1]引用权威/官方公开来源；[M1]仅供内部溯源\n关键条件/限制/误区：与对应结论或步骤同段呈现\n可选FAQ：0–5个，优先采用匹配的FAQ知识；没有时只根据本文已核实内容生成\n相关章节结束处/结尾：有合适且有效的资源时插入CTA\n参考资料：仅实际引用的公开来源\n交付：排版文稿｜HTML｜Markdown',
 outputContract:{title:'文章标题/H1',seoTitle:'与文章H1一致，有已确认标题时沿用原文',metaDescription:'1–2句真实摘要',slug:'简洁URL路径建议',secondaryKeywords:'相关辅助词数组',markdown:'正文依据materials和已核实evidence；关键事实/数据用[S#]引用；不自写参考资料列表或CTA链接',faq:'0–5个{question,answer}；只能基于本文已核实内容和来源，必要时保留[S#]',ctaIds:'允许资源ID数组，最多2个',ctaPlacements:'可选位置数组：{id,afterHeading}；不提供则放结尾',missing:'只列影响核心交付且尚未解决的缺口，选配内容不列入'}};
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
export function writingContext(task){const focus=task.taskType==='GEO'?geoFocus(task):null;const rules=focus?{
 version:GEO_VERSION,platform:focus.channel,
 rules:[...GEO_CHECKS,'以 geoFocus.question 为本篇任务，prompt 仅提供系列背景。学习结构但不复刻样本，按原文保留条件，不重复其他分支。',...SEO_RULES.rules.slice(-5,-2),'按渠道整理3–5条有依据的常见问题。'],
 template:'问题式标题、简明结论、按所选渠道编排的分节、适用边界、常见问题。外部样本不是事实来源。',outputContract:{...SEO_RULES.outputContract,seoTitle:'独立SEO标题',faq:'3–5条基于已核实内容的问答。'}
}:PLATFORM_RULES[task.platform]||SEO_RULES;return {...(focus?{}:{editorialTask:editorialTask(task)}),...(focus?{geoFocus:focus}:task.writingBrief?.seo?{seoPlan:task.writingBrief.seo}:{}),platform:focus?.channel||task.platform,platformRules:{version:rules.version,platform:rules.platform,rules:rules.rules,template:rules.template,outputContract:rules.outputContract},mainKeyword:focus?.question||task.writingBrief?.seo?.coreKeyword||task.keyword,secondaryKeywords:task.secondaryKeywords||[],selectedTopic:task.topic||task.keyword,persona:task.persona||null,ctaCandidates:task.ctaCandidates||[],insightContext:task.insightContext||[]};}
export function seoAudit(task,markdown){
 const keyword=String(task.writingBrief?.seo?.coreKeyword||task.keyword||'').trim(),escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),plain=String(markdown||'').replace(/^#{1,6}\s+/gm,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\[[SM]\d+\]/g,''),count=value=>keyword?(String(value).match(new RegExp(escape(keyword),'gi'))||[]).length:0;
 let wordCount=0,wordMethod='词语分词';try{wordCount=[...new Intl.Segmenter('zh',{granularity:'word'}).segment(plain)].filter(part=>part.isWordLike).length;}catch{wordCount=(plain.match(/[A-Za-z0-9]+|[\u3400-\u9fff]/g)||[]).length;wordMethod='中文字符/拉丁词回退计数';}
 const h1s=[...String(markdown).matchAll(/^#\s+(.+)$/gm)].map(m=>m[1]),title=String(task.seoTitle||task.title||''),description=String(task.metaDescription||''),warnings=[];
 if(h1s.length!==1)warnings.push('正文应有且只有一个H1');if(!count(title))warnings.push('SEO标题未出现主关键词，请核对是否采用了合适近义表达');if(count(title)>1)warnings.push('SEO标题重复主关键词，请检查是否堆砌');if(!description.trim())warnings.push('尚未填写Meta Description');if(!count(plain.slice(0,200)))warnings.push('开篇未出现主关键词，请核对是否自然回答了核心问题');const used=[...String(markdown||'').matchAll(/\[(S\d+)\]/g)].map(m=>m[1]),publicRefs=new Set((task.evidence||[]).filter(s=>s.usageScope==='reference'&&s.canCite&&s.referenceURL).map(s=>s.ref));if(!used.some(ref=>publicRefs.has(ref)))warnings.push('缺少可核验的公开来源引用；请补充权威数据或官方链接');const faqStart=String(markdown||'').search(/^##\s+(?:常见问题|常见问答|FAQ)/im),faqCount=faqStart<0?0:[...String(markdown).slice(faqStart).matchAll(/^###\s+.+$/gm)].length;if(faqStart>=0&&(!faqCount||faqCount>5))warnings.push('FAQ可省略，保留时请提供1至5条有依据的问答');
 if(task.writingBrief?.seo){
   if(h1s.length===1&&h1s[0].trim()!==title.trim())warnings.push('请统一正文 H1 与已确认标题');
   if(!/^##\s+\S/m.test(markdown))warnings.push('请用二级标题组织核心问题');
   for(const {url,anchor} of task.writingBrief.seo.links||[]){
     if(!String(markdown).includes(']('+url+')'))warnings.push('核对站内链接：'+anchor);
   }
   if(task.writingBrief.seo.pending?.length)warnings.push('有待上线的内链目标，发布后再补链');
 }
 return {keyword,occurrences:count(plain),wordCount,wordMethod,density:wordCount?Number((count(plain)/wordCount*100).toFixed(2)):0,h1Count:h1s.length,hasTitleKeyword:!!count(title),hasDescriptionKeyword:!!count(description),hasH1Keyword:h1s.some(h=>count(h)>0),titleLength:[...title].length,descriptionLength:[...description].length,warnings,note:'分词占比＝主关键词出现次数÷分词词语数×100%；中文采用词语分词，只作重复检查，不设置理想密度或统一中文标题/描述长度。'};
}
