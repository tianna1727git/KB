import {businessRules,effectiveRules} from './research-fit.mjs';
export const researchDescription = '根据Campaign、目标读者和资金流向选择业务场景，再围绕每个关键词簇的具体关键词，结合百度关键词扩展、需求数据、百度自然搜索结果，以及已接入网站、RSS和微信公众号近期内容，分析行业与竞品近期写了什么、可借鉴之处及Payoneer可补充的角度，向内容写作Agent交付写作Brief。接口未提供月均搜索量时明确标注缺失。';

export const researchInputs = '可用的派安盈知识切片、当前输入的关键词、目标读者、时间范围及可选导入词表；百度营销关键词扩展与月均搜索量或站长之家拓词与流量估算，以及可用的百度PC前50名结果；已配置网站、RSS和微信公众号来源中可读取的近期文章；并单独提供标记为Payoneer官网的既有页面以评估内链。';
export const researchOutputs = '全量候选词业务初筛、待验证拓词、业务场景与产品依据、关键词需求摘要与关键词簇、百度自然结果观察、近期内容趋势、官网内链建议、待新增内容及最多3个选题方向（1688专题、多核心词或多读者系列最多6个）。每项注明来源证据；未取得的指标明确标为未提供。';

export const researchRules = [
  ...businessRules,
  ['先查关键词需求', '使用百度关键词规划师时先扩展关键词，再对去重且符合业务方向的词查询月均搜索量。按实际来源标注口径，不推断匹配方式或设备。<5表示不足5次，不等于0；不累加相近词。使用站长之家时，longkeyword用于扩展候选长尾词，baidutrafficwords补充百度指数、PC/移动预估流量、竞价词数、SEM价格和难度。按关键词去重并保留数据来源和原始单位，不把不同字段相加。'],
  ['分析百度自然结果', '使用baidupc_keywordtop50（百度PC前50名）查询种子词和最多3个优先长尾词（每个种子词最多4个SERP查询，按簇研究时跨簇重复词只查一次）。根据RankStr、Title、Url、Description判断结果类型、常见意图和覆盖空缺；只拿到摘要时称为搜索结果摘要分析，不声称阅读全文。SiteCount是收录量，不是搜索量。'],
  ['按搜索意图归组', '保留原始业务簇归属，依据长尾词、词义、搜索意图和SERP结果归组。每簇给出核心词、相关词、各接口的可用指标及推荐理由；词面相似但意图不同的词分开。没有月均搜索量字段时，不得声称搜索量高或低。'],
  ['分别处理微信与网页信源', '微信文章取自Sources已配置并成功采集的公众号文章，不区分订阅号/服务号；网站/RSS文章只来自启用来源，优先用RSS/Atom，其次读取配置站点并限于同域公开文章。按所选时间范围采用日期可核实的内容；失败来源、无日期文章、摘要与全文需区分，不能猜测或冒充已采集。'],
  ['分析行业与竞品近期内容', '逐篇说明它围绕关键词回答什么问题、切入角度、可借鉴的问题或表达结构，以及Payoneer能用什么场景、步骤或证据补充。每个选题用sourceReferences关联真正相关的文章ID。只有标题时仅描述标题指向的问题，不能推断正文结构。仅使用提供的摘录，不照搬文案。竞品观点仅作选题参考，费率、准入等事实另行查证。样本不足时说明覆盖范围。'],
  ['交付写作Brief', '从availableKnowledge选出直接支撑选题的素材ID，证据不足时列出缺口。围绕确认选题交付主关键词、目标读者、读者问题、差异化角度、提纲、可借鉴的Sources原文、官网内链及待补证据。'],
  ['识别官网内链与新增内容', '只把明确标记为Payoneer官网内容的页面用于内链建议。推荐内链必须来自输入的官网页面ID，并保留其标题和URL；没有匹配页面时说明未发现可核验内链，再提出新增页面主题。第三方网站和公众号用于观察受众问题与写作角度，不得误认为官网内容或自动当成正式引用。'],
  ['依据证据形成选题', '结合关键词簇、SERP覆盖、近期微信/网页主题、真实提供的阅读或流量数据、官网页面和读者问题排序。每个方向写清读者问题、主关键词、角度、来源依据、内链页面ID或新增内容建议。证据只能使用输入中提供的文章ID、baidu.keyword、baidu.serp、keyword.import；无这些证据时可引用keyword.input，但必须标为未验证假设。'],
  ['区分事实、估算与缺口', '百度指数、PC/移动预估流量、竞价数据、SERP排名、阅读量和真实网页流量分别标注，不换算成月均搜索量。接口未提供、网页未返回或微信来源无阅读指标时标记“未提供”，不推测、不填零。'],
  ['尊重用户受众设定', '目标读者未指定时，不得自行假设其职业、行业或跨境卖家身份；只能依据关键词和信源推断内容问题，并将推断标为假设。目标读者已指定时，结论须与该设定一致。'],
  ['只推荐有依据的方向', '按需求信号、搜索结果内容缺口、近期来源表现、官网承接能力和目标读者匹配度综合排序，最多推荐3项，1688专题、多核心词或多读者系列最多6项；不把不同单位合成为伪精确分数。证据不足时减少方向并说明原因，不为凑数编造。'],
  ['保留来源与适用范围', '文章判断须保留来源名称、原始URL和发布日期；保留数据名称和查询日期。导入词表按提供方、快照日期和指标单位单列，标记为用户导入。报告中不展示接口代号、服务商或调用实现细节。结论只适用于实际配置和读取的来源、地区、时间、条件及样本，不推广为全网热度。'],
];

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
  return '{observations:string[], gaps:string[], angles:string[], keywordClusters:[{name:string, coreKeyword:string, relatedKeywords:string[], reason:string, evidence:string[]（可填baidu.keyword或keyword.import）}], expansionIdeas:string[], topics:[{' + (withReaders ? 'readerId:string, ' : '') + 'intentAssessment:{conversion:0|1|2,persona:0|1|2,opportunity:0|1|2,gap:string},businessBrief:{scenario:string,stage:string,product:string,placement:string,cta:string,verify:string},title:string, readerProblem:string, angle:string, reason:string, recommendedKeyword:string, evidence:string[]（只能填文章id、baidu.keyword、baidu.serp、keyword.import或keyword.input）, demand:string, internalLinkArticleIds:string[]（只能填ownedWebsitePages中的ID）, knowledgeIds:string[]（仅用availableKnowledge中的素材ID）,outline:string[], sourceReferences:[{articleId:string,readerQuestion:string,borrowableIdea:string,payoAngle:string}], newContentNeeded:string}], limitations:string[]}';
}

export function buildResearchPrompt({keyword, audience = '', readers = [], days, demand, articles, ownedPages = [], knowledge = [], rules = researchRules, importedKeywords = []}) {
  return {
    keyword,
    seriesPlanning:'围绕一个主题规划内容系列，同一意图可有多篇。先识别总览问题，再按读者要做的独立决定或操作拆分专题；有多个独立需求时分别返回topics，不把多个问题塞进一个标题。每篇的recommendedKeyword必须原样取自对应簇的coreKeyword或relatedKeywords。若仅有一个需求，在limitations说明原因；不按同义词凑篇数。',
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
    internalLinkPageIds: ownedPages.map(article => article.id).filter(Boolean),
    availableKnowledge: knowledge,
    constraints: effectiveRules(rules).map(([title, detail]) => `${title}：${detail}`),
    output: researchResultSchema(readers.length > 0),
  };
}
