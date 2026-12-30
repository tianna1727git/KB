function scheduleSteps(channel) {
  return [
    { id: channel + '-schedule', label: '安排发布日期', text: '设置开始日期和发布频率，生成排期预览。' },
    { id: channel + '-brief', label: '准备写作 Brief', text: '先为一篇文章生成 Brief，核对写作方向。生成会消耗模型额度。' },
  ];
}

export const seoSteps = [
  { id: 'seo-type', label: '选择 SEO', text: '选择 SEO，从读者的搜索需求出发规划官网文章。' },
  { id: 'seo-campaign', label: '确定主题和读者', text: '输入本次 Campaign 的主题，例如「跨境电商旺季备货」。' },
  { id: 'seo-clusters', label: '选择关键词簇', text: '展开与主题相关的词簇，逐词勾选或补充，再进入下一步。' },
  { id: 'seo-volume', label: '查询月均搜索量', text: '复制关键词，到百度营销的「关键词规划师」查询月均搜索量。' },
  { id: 'seo-keywords', label: '筛选关键词', text: '按读者需求勾选关键词，核对「可规划」中的已选词，再查看搜索意图。' },
  { id: 'seo-intent', label: '确认搜索意图', text: '选出文章要回答的问题。可补充参考文章，再核对内容依据。' },
  { id: 'seo-sources', label: '核对内容依据', text: '展开切片核对原文，至少选一条相关的品牌知识，再点「规划内容」。' },
  { id: 'seo-plan', label: '确认选题', text: '勾选要做的文章，核对新增、优化或保留建议，再进入发布排期。' },
  ...scheduleSteps('seo'),
];

export const geoSteps = [
  { id: 'geo-type', label: '选择 GEO', text: '选择 GEO，了解 AI 平台如何回答读者的问题。' },
  { id: 'geo-question', label: '提出问题', text: '用读者的口吻写一个具体问题，例如「跨境电商卖家如何准备旺季库存？」' },
  { id: 'geo-results', label: '查看平台回答', text: '对比各平台的回答，勾选 1 至 5 篇值得研究的引用文章。' },
  { id: 'geo-sources', label: '分析引用', text: '核对引用文章和品牌知识切片，确认后点「分析引用」。' },
  { id: 'geo-series', label: '规划系列文章', text: '参考平台回答，选好目标读者和决策阶段，生成系列规划。' },
  { id: 'geo-topics', label: '确认拟发文章', text: '核对子问题、渠道和前置文章，勾选要排期的选题。' },
  ...scheduleSteps('geo'),
];
