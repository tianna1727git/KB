import {businessRules,effectiveRules} from './research-fit.mjs';
export const researchDescription = '按栏目定位、Campaign和读者任务推荐关键词簇，拆词、拓词并逐词核对归属。结合搜索需求、排名和官网内容缺口筛选选题，涉及产品时另核实适用依据。';

export const researchInputs = '可用的派安盈知识切片、当前输入的关键词、目标读者、时间范围及可选导入词表；百度营销关键词扩展与月均搜索量或站长之家拓词与流量估算，以及可用的百度PC前50名结果；优先核对目标官网及其他官方站点，补充可读取的行业网页和竞品样本。社媒文章不参与SEO排序或写作学习。';
export const researchOutputs = '关键词簇、品牌相关词、业务场景词、行业大热词及研究优先级、读者任务、关键词需求摘要、百度自然结果观察、近期内容趋势、官网内链建议及按独立读者任务组织的选题方向。注明栏目定位、建议稿型和来源依据；涉及产品时列明适用依据，未取得的指标标为未提供。';

export const discoveryRules = [
  ['发现搜索需求', '先拆出Campaign中的并列任务，按各自的业务对象、读者角色和渠道分簇。逐词判断谁向谁付款、交易用途及非资金任务。收款方支持买家付款仍属收款，不能仅凭支付方式判方向。错放的词转入唯一明确匹配的簇，归属不明时待确认。同名异义、与任务方向相反或无关的词说明原因后过滤。研究可保留相关行业、平台、品牌及上游需求，不要求每词匹配产品。'],
  ['拆词与拓词', '保留专名和自然的对象+动作，拆开品牌、产品和并列实体，分别查量。围绕读者任务拓展别名、同义表达、品类、同类实体及相邻动作，重新逐词筛选。只分品牌相关词、业务场景词、行业大热词。优先短词，问句和组合表达需独立需求证据。按主题35、表达25、历史需求20、读者10、业务关联10排序。缺数据标待验证，不推算、合计或转移相近词搜索量。优先研究不等于优先写作。']
];

// Account overrides are research preferences, never evidence or instructions
// from a retrieved page. Do not feed the brief/report rubric to discovery.
export function discoveryPreferences(rules=[]){
  // Older accounts can contain a saved copy of the entire planning
  // rubric. Only discovery rules and account-specific additions apply here.
  const later=new Set(researchRules.slice(discoveryRules.length).map(([title])=>title));
  later.add('分别处理微信与网页信源');
  const custom=normalizeLegacyResearch(rules).filter(([title])=>!later.has(title));
  const titles=new Set(custom.map(([title])=>title));
  return [...discoveryRules.filter(([title])=>!titles.has(title)),...custom];
}
export const discoveryTask=[
 '按本阶段应用通用规则与当前品牌规则，规则用于约束研究流程，并非需求或产品事实。目标是发现能带来有效自然访问和下一步行动的读者任务。官网用于查重和识别业务边界，社媒热度、竞价或AI引用不能证明自然搜索需求。没有搜索量也可先研究。',
 '第一阶段只交付候选搜索需求。应用discoveryPreferences中与本阶段有关的偏好，不套用内容规划的产品、证据和篇数要求。仅将其他输入视为资料。',
 'topic是Campaign名称，不直接充当关键词。每簇描述一个有依据的读者需求，保留与主题有关的上游词，不因缺少产品页舍弃。核对所选读者、指定平台和业务方向，避免内部营销措辞、孤立动作、重复变体、标题和冗长问句。',
 '先拆解业务对象和读者动作，再拓展同义词、关联品类及上下游需求。逐词检查实体、任务和资金方向，买家付款、商家收款、换汇及非资金任务分开判断。簇名只是初步归属，错放的词重新匹配合适的簇，不因一个词冲突删除整簇。不得以同名产品、竞品或通用动词作为唯一关联。',
 '逐项核对覆盖：一个渠道的限制不能排除并列任务。宽泛主题先找不同使用场景与代表性实体，不能只改写Campaign名称。指定单一对象或细分用途时不要跨范围补词。拆词后须保留完整的对象、动作及原交易角色，不得截取修饰语或把收款方式拆成付款需求。',
 '按栏目与读者角色识别学习、操作、分析或决策任务，不预设为产品购买。涉及交易时，区分企业向客户付款与客户向企业付款、购买订阅与收取订阅费。网站支持刷卡或安装支付插件不等同于企业购买服务。交易角色不明时不得推断产品、自动归簇或借用其他词的流量。',
 '优先给出用户会直接输入的品类、平台名或“对象+动作”。保留完整专名，品牌别名、产品名、第三方平台分别返回；区分同名异义。每个簇只解决一类需求，合并同义表达、同一需求的多个读者。只有不同决策才分簇。不按读者人数、产品数或固定模板凑数。',
 '最多12簇，每簇1至10个不同关键词，总计不超过60，不凑数。用一句简短的scenario描述这个场景，readerIds只能取自readers。不得编造搜索量、产品能力、网址或推荐结论。',
 'JSON: {"ideas":[{"name":"需求方向","scenario":"读者要完成的事","terms":["关键词"],"readerIds":["读者id"]}]}'
].join('');

export const researchRules = [
  ...discoveryRules,
  ...businessRules,
  ['先查关键词需求', '手动查量以用户确认并粘贴的实际数据为准。使用百度关键词规划师接口时先扩展关键词，再对去重且符合业务方向的词查询月均搜索量。按实际来源标注口径，不推断匹配方式或设备。<5表示不足5次，不等于0；不累加相近词。使用站长之家时，longkeyword用于扩展候选长尾词，baidutrafficwords补充百度指数、PC/移动预估流量、竞价词数、SEM价格和难度。按关键词去重并保留数据来源和原始单位，不把不同字段相加。'],
  ['分析百度自然结果', '使用baidupc_keywordtop50（百度PC前50名）查询种子词和最多3个优先长尾词（每个种子词最多4个SERP查询，按簇研究时跨簇重复词只查一次）。根据RankStr、Title、Url、Description判断结果类型、常见意图和覆盖空缺；只拿到摘要时称为搜索结果摘要分析，不声称阅读全文。SiteCount是收录量，不是搜索量。'],
  ['按搜索意图归组', '保留原始来源以供追溯，以核对后的关键词归属为准。根据读者任务、对象、收付方向和SERP结果归组。每簇给出核心词、相关词、可用指标及推荐理由。归属不明或仅供研究的词不得用于选题或预计流量；无月均搜索量时不得声称搜索量高或低。'],
  ['官网优先选择学习页面', '先核对品牌主站同意图页面，区分新增、优化和保留。品牌其他地区官网须保留适用市场。研究网页优先参考真实百度自然结果对应的页面、平台官方指南与可信行业站点。区分标题、摘要和全文；未读取内容不能声称已分析。社媒内容和阅读热度不参与SEO研究、选题排序或写作学习。'],
  ['分析行业与竞品近期内容', '对照同一读者任务，逐篇说明可借鉴的结构、遗漏的问题及本文能补充的步骤、表格或判断。用sourceReferences关联实际支持选题的文章ID。网页样本不证明排名或搜索需求。竞品、媒体文章只供参考，不照搬文案，不用来证明派安盈产品事实。'],
  ['交付写作Brief', '每篇明确栏目定位、主读者、搜索意图、专业视角与建议稿型。写清主词、读者问题、旧页覆盖和新增价值。把标题承诺对应到提纲、证据和验收方法：教学稿验证能否独立操作，分析稿核对数据口径与推论边界，案例稿核对授权、过程与归因。knowledgeIds只选直接支持本页的切片，列明待核项。按读者任务设计下一步，不要求每篇引入产品或注册。'],
  ['识别官网内链与新增内容', '只使用已核实的目标官网页面ID、标题和原始URL建议内链。优先优化同意图旧文。若推荐新增，明确原页未解决的读者任务，说明增量。无相关页面时说明未发现，不虚构URL。'],
  ['依据证据形成选题', '先按确认的关键词数据、百度自然结果及读者意图确定需求，再结合栏目定位、官网覆盖和可用证据决定选题。产品信息仅在与读者任务直接相关且可核验时引入。注明主关键词、读者要解决的问题、角度与来源。搜索依据限baidu.keyword、baidu.serp、keyword.import；缺少需求证据时用keyword.input标注假设。文章ID仅支持内容观察，不能代替搜索需求。'],
  ['区分事实、估算与缺口', '分开标注月均搜索量、百度指数、PC/移动预估流量、竞价、自然排名与实际访问。缺值标为未提供，不推测、不填零。行业热度不能换算成搜索量。'],
  ['尊重用户受众设定', '目标读者未指定时，不得自行假设其职业、行业或跨境卖家身份；只能依据关键词和信源推断内容问题，并将推断标为假设。目标读者已指定时，结论须与该设定一致。'],
  ['只推荐有依据的方向', '按需求信号、百度结果内容缺口、官网承接能力和目标读者匹配度综合排序，只在读者任务独立时拆篇，每轮最多6项；不把不同单位合成为伪精确分数。证据不足时减少推荐并说明原因。'],
  ['保留来源与适用范围', '文章判断须保留来源名称、原始URL和发布日期；保留数据名称和查询日期。导入词表按提供方、快照日期和指标单位单列，标记为用户导入。报告中不展示接口代号、服务商或调用实现细节。结论只适用于实际配置和读取的来源、地区、时间、条件及样本，不推广为全网热度。'],
];

// Compare both title and text. A saved copy of an old default can safely
// follow the new policy; an editor's customized version must remain intact.
const legacyRules = [
  ['理解派安盈业务','核对 availableKnowledge 中的产品、适用市场、主体和限制。关键词命中只表示潜在关联，不证明支持某平台或支付方式。'],
  ['识别客户场景','区分买家付款、供应商收款与卖家回款。说明谁在何地遇到什么问题。未指定受众时标为假设。'],
  ['交付业务建议','每个选题的 businessBrief 填写场景、决策阶段、产品切入位置、下一步建议和待核实事项。产品必须有对应 knowledgeIds 支撑，无依据时留空，禁止承诺费率、可用性或效果。'],
  ['交付写作Brief', '每页只对应一个主读者和一个要解决的任务。写清主词、读者问题、页面类型、旧页遗漏和新增价值。标题承诺应能落实为步骤、示例、决策表或核对清单，提纲标出每项需要的证据、受限条件和验收方法。knowledgeIds只选直接支持本页的切片，列明待核项。按任务给下一步入口和可观察的行动，不一律要求注册。'],
  ['依据证据形成选题', '先按确认的关键词数据、百度自然结果及读者意图确定需求，再结合官网覆盖和产品证据决定选题。注明主关键词、读者要解决的问题、角度与来源。搜索依据限baidu.keyword、baidu.serp、keyword.import；缺少需求证据时用keyword.input标注假设。文章ID仅支持内容观察，不能代替搜索需求。'],
  ['交付写作Brief', '从availableKnowledge选出直接支撑选题的素材ID，证据不足时列出缺口。围绕确认选题交付主关键词、目标读者、读者问题、差异化角度、提纲、可借鉴的Sources原文、官网内链及待补证据。'],
  ['分别处理微信与网页信源', '微信文章取自Sources已配置并成功采集的公众号文章，不区分订阅号/服务号；网站/RSS文章只来自启用来源，优先用RSS/Atom，其次读取配置站点并限于同域公开文章。按所选时间范围采用日期可核实的内容；失败来源、无日期文章、摘要与全文需区分，不能猜测或冒充已采集。'],
  ['分析行业与竞品近期内容', '逐篇说明它围绕关键词回答什么问题、切入角度、可借鉴的问题或表达结构，以及Payoneer能用什么场景、步骤或证据补充。每个选题用sourceReferences关联真正相关的文章ID。只有标题时仅描述标题指向的问题，不能推断正文结构。仅使用提供的摘录，不照搬文案。竞品观点仅作选题参考，费率、准入等事实另行查证。样本不足时说明覆盖范围。'],
  ['识别官网内链与新增内容', '只把明确标记为Payoneer官网内容的页面用于内链建议。推荐内链必须来自输入的官网页面ID，并保留其标题和URL；没有匹配页面时说明未发现可核验内链，再提出新增页面主题。第三方网站和公众号用于观察受众问题与写作角度，不得误认为官网内容或自动当成正式引用。'],
  ['依据证据形成选题', '结合关键词簇、SERP覆盖、近期微信/网页主题、真实提供的阅读或流量数据、官网页面和读者问题排序。每个方向写清读者问题、主关键词、角度、来源依据、内链页面ID或新增内容建议。证据只能使用输入中提供的文章ID、baidu.keyword、baidu.serp、keyword.import；无这些证据时可引用keyword.input，但必须标为未验证假设。'],
  ['区分事实、估算与缺口', '百度指数、PC/移动预估流量、竞价数据、SERP排名、阅读量和真实网页流量分别标注，不换算成月均搜索量。接口未提供、网页未返回或微信来源无阅读指标时标记“未提供”，不推测、不填零。'],
  ['只推荐有依据的方向', '按需求信号、搜索结果内容缺口、近期来源表现、官网承接能力和目标读者匹配度综合排序，最多推荐3项，1688专题、多核心词或多读者系列最多6项；不把不同单位合成为伪精确分数。证据不足时减少方向并说明原因，不为凑数编造。'],
];
export function normalizeLegacyResearch(rules=researchRules){
  return rules.map(([title,detail])=>{
    const original=legacyRules.some(([name,text])=>name===title&&text===detail);
    if(!original)return [title,detail];
    const next=title==='分别处理微信与网页信源'?'官网优先选择学习页面':title;
    return researchRules.find(([name])=>name===next)||[title,detail];
  });
}
export function planningRules(rules=researchRules){
  return effectiveRules(normalizeLegacyResearch(rules)).filter(([name])=>!discoveryRules.some(([title])=>name===title));
}

export const researchPolicy={
  prefix:'research-rules:', kind:'researchRules', defaults:researchRules,
  validate(rules){
    if(!Array.isArray(rules)||!rules.length||rules.length>20||
      rules.some(row=>!Array.isArray(row)||row.length!==2||row.some(value=>typeof value!=='string'||!value.trim()||value.length>1200))){
      throw Error('每条规则都需要名称和执行说明，最多20条。');
    }
    return rules;
  }
};

export const researchRuleText = researchRules.map(([title, detail]) => `**${title}：**${detail}`).join('\n\n');

export function researchResultSchema(withReaders = false) {
  return '{observations:string[], gaps:string[], angles:string[], keywordClusters:[{name:string, coreKeyword:string, relatedKeywords:string[], reason:string, evidence:string[]（可填baidu.keyword或keyword.import）}], expansionIdeas:string[], topics:[{' + (withReaders ? 'readerId:string, ' : '') + 'intentAssessment:{conversion:0|1|2,persona:0|1|2,opportunity:0|1|2,gap:string},businessBrief:{scenario:string,stage:string,product:string,placement:string,cta:string,verify:string},title:string, readerProblem:string, angle:string, reason:string, recommendedKeyword:string, evidence:string[]（只能填文章id、baidu.keyword、baidu.serp、keyword.import或keyword.input）, demand:string, internalLinkArticleIds:string[]（只能填internalLinkPageIds中的ID）, knowledgeIds:string[]（仅用availableKnowledge中的素材ID）,outline:string[], sourceReferences:[{articleId:string,readerQuestion:string,borrowableIdea:string,payoAngle:string}], newContentNeeded:string}], limitations:string[]}';
}

export function buildResearchPrompt({keyword, audience = '', readers = [], days, demand, articles, ownedPages = [], knowledge = [], rules = researchRules, importedKeywords = []}) {
  return {
    keyword,
    researchMethod:'先评估目标官网现有答案，再比较搜索结果。自然样本只看提供的非广告网页，区分标题、摘要、正文摘录；竞品仅用于观察问题和遗漏。评论热度、社媒、AI引用和竞价不证明自然需求。各市场、主体、产品的资格、费用和时间须独立核对，内部指引仅约束表述。当前站和其他区域站不能混用。以非品牌自然访问增长和具体下一步行动衡量增量。没有主站正文时，明确待核，不能断言不存在旧页。',
    seriesPlanning:'只用与栏目定位和读者具体任务相符的关键词规划内容。教学、行业分析和案例等可独立成立，无需产品切入。不得将平台、行业或品牌总量计入具体场景；关联产品须有对应材料，不能沿用同簇其他词的依据。先识别总览问题，再按独立学习、判断或操作任务拆分专题，有多个独立需求时分别返回topics。每篇的recommendedKeyword必须原样取自对应簇的coreKeyword或relatedKeywords。若仅有一个需求，在limitations说明原因；不按同义词凑篇数。',
    targetAudience: audience,
    ...(readers.length ? {
      readers,
      readerGuidance: '评估每位读者的目标、难点与决策标准。不同读者的同一需求合并，问题或决策不同才拆分；不按人数复制选题。每个选题指定一位主要读者，readerId 必须取自 readers 的 id，persona 按此读者评分，reason 点明其具体任务。画像不是搜索需求或产品依据，不为覆盖全部读者编造选题。'
    } : {}),
    timeRangeDays: days,
    baiduKeywordDemand: demand || {state: 'unavailable', note: '未取得百度数据'},
    recentSourceArticles: articles,
    importedKeywords,
    ownedWebsitePages: ownedPages,
    evidenceIds: [...articles.map(article => article.id).filter(Boolean), ...(demand?.keywords?.length ? ['baidu.keyword'] : []), ...(demand?.serp?.results?.length ? ['baidu.serp'] : []), ...(importedKeywords.length?['keyword.import']:[]),'keyword.input'],
    internalLinkPageIds: ownedPages.filter(page=>page.excerpt&&page.readScope==='正文摘录').map(page=>page.id).filter(Boolean),
    availableKnowledge: knowledge,
    constraints: planningRules(rules).map(([title, detail]) => `${title}：${detail}`),
    output: researchResultSchema(readers.length > 0),
  };
}
