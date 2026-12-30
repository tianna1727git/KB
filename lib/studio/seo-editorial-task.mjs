import {SEO_RUBRICS} from './seo-editorial.mjs';

export const seoGenres=SEO_RUBRICS.map(row=>row.genre);
const clean=value=>typeof value==='string'?value.trim():'';

// Section describes the publication context, not the article format. In
// particular, a guide, a comparison and an investigation can share a section.
const sections=[
  [/学院|课堂|学习|入门/,'教学编辑：从已有知识出发，用实例检验理解','读者能否将所学方法用到另一个例子中？'],
  [/访谈|引领者观|人物/,'访谈编辑：区分受访者观点、背景和可核实的事实','引述是否保留原意、语境和授权范围？'],
  [/案例|客户故事/,'案例编辑：交代当事人的约束和可借鉴的条件','是否区分可复用的经验与个案结果？'],
  [/趋势|洞察|前瞻|研究|报告/,'行业研究编辑：核对数据口径，解释变化与不确定性','结论是否超出样本、地区或时间范围？'],
  [/产品|实操|指南|帮助/,'实务编辑：核对适用条件和完成标志','读者能否确认自身条件和下一步？']
];
const genres=[
  ['问题排查',/排查|报错|失败|异常|故障|无法|没反应|怎么办|不生效|骤降|突然下降|突然下滑|下降的原因/,'从可观察的现象定位问题'],
  ['案例复盘',/复盘|案例|访谈|客户故事|亲历/,'还原真实决策与结果'],
  ['政策或资格',/政策|资格|新规|监管|准入|入驻条件|申请条件|生效日期/,'解读原文与适用边界'],
  ['比较选型',/对比|比较|优劣|选型|怎么选(?!品)|如何选(?!品)|哪[个种家]|更适合|区别/,'在相同条件下比较选择'],
  ['成本测算',/测算|核算|怎么算|计算|预算分配|盈亏|成本构成/,'逐项说明算法和假设'],
  ['概念解释',/是什么|什么是|定义|含义|概念|什么意思/,'解释概念和易混边界'],
  ['行业分析',/趋势|行业分析|展望|前景|变化|洞察|市场规模|增长原因/,'从证据推导结论并说明局限'],
  ['操作教程',/怎么|如何|怎样|操作|实操|设置|搭建|注册|开店|步骤|流程|教程/,'演示步骤并说明如何验证结果']
];
function infer(text){return genres.find(([,pattern])=>pattern.test(text))?.[0]||''}

export function editorialTask(task){
  const brief=task.writingBrief||{},article=brief.plannedArticle||task.plannedArticle||{};
  const section=clean(brief.section)||clean(article.section);
  const reader=clean(task.persona?.title)||clean(brief.audience)||clean(task.audience);
  const intent=clean(brief.intent)||clean(article.intent)||clean(task.intent)||clean(task.intent?.name);
  const title=clean(brief.title)||clean(article.title)||clean(task.selectedTitle?.title)||clean(task.selectedTitle)||clean(task.title)||clean(task.topic);
  const confirmed=seoGenres.includes(brief.genre)?brief.genre:'';
  const genre=confirmed||infer(intent)||infer(brief.angle)||infer(title)||infer(task.keyword);
  const rubric=SEO_RUBRICS.find(row=>row.genre===genre);
  const [,lens,sectionCheck]=sections.find(([pattern])=>pattern.test(section))||[];
  const taskLens=genres.find(([name])=>name===genre)?.[2];
  const [level,readerCheck]=/新手|初学|入门|零基础/.test(reader)?['先解释术语，再演示一个完整例子','新手是否还需要另查关键术语？']:
    /负责人|管理者|决策|总监|创始人/.test(reader)?['说明决策依据、资源投入与取舍','哪些条件会改变决策？']:
    /运营|执行|专员|经办|实操/.test(reader)?['说明具体操作与核对方法','执行者如何验证结果？']:[];
  const perspective=[lens|| (section?'按「'+section+'」的栏目定位选材':''),taskLens,level]
    .filter(Boolean).join('；')||'从读者要解决的问题确定专业视角';
  return {section,reader,intent,genre:confirmed||undefined,suggestedGenre:confirmed?undefined:genre||undefined,perspective,
    acceptance:[rubric?.general||'先明确读者任务，再选择能检验该任务的主稿型。',sectionCheck,readerCheck].filter(Boolean).join('')};
}
