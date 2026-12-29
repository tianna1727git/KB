import {isPublicEvidence} from './usage-scope.mjs';

// One rubric for both agents and Settings. Do not add brand requirements to general prompts.
export const SEO_EDITORIAL_VERSION = 'seo-editorial-v1';
export const SEO_PROMISE_STATES = ['已兑现','部分兑现','缺失','证据不适用'];
export const SEO_RUBRICS = [
  {genre:'概念解释',general:'一句定义、容易混淆的相邻概念、适用与不适用例子、与读者决定的关系',brand:'例如收款、收单、结算分别描述哪个环节；不靠产品名解释业务概念'},
  {genre:'操作教程',general:'前提、入口、顺序、必要字段、完成标志、已知异常和下一步',brand:'账户类型、平台或界面版本、是否需另行审核。没有实际路径依据不虚构菜单'},
  {genre:'比较选型',general:'可先读的条件式结论、同口径对照、为什么选、何时改选',brand:'对齐收付双方、金额、币种、时间、费用承担方和可用范围；具体竞品比较另核准入要求'},
  {genre:'成本测算',general:'输入、单位、公式、逐步算例、结果解释、易重复或遗漏项目',brand:'区分订单额、成交金额、实际扣款、单列费用、退款。费用已包含时不再加一次'},
  {genre:'问题排查',general:'可观察现象、检查顺序、不同结果的处置、何时停止自行操作',brand:'绑卡失败、续费失败、扣款后状态未更新分别处理；不凭一个现象断言具体失败原因'},
  {genre:'政策或资格',general:'来源、适用对象、地区、时间、例外、需采取的行动',brand:'分开政策要求、平台要求和产品开通条件；中文读者不自动等同于某地注册主体'},
  {genre:'案例复盘',general:'基线、限制、选择理由、执行、结果、适用边界',brand:'核对授权、时间、样本和结果口径；客户原话不能润色成更强的效果承诺'},
  {genre:'行业分析',general:'明确判断、原始数据、可能的其他解释、对不同读者的影响',brand:'分清行业总体和目标客群，不把市场规模直接写成Payo客户收益或可服务范围'}
];
const dimensions = ['专业性','深度','可读性','合规性'];
const quality = ['符合','需修订','待核实','不适用'];
const finalDecision = '可交人工终审';
const text = (value,limit=600) => typeof value==='string' ? value.trim().slice(0,limit) : '';
const list = value => Array.isArray(value) ? value : [];
const genreOf = value => SEO_RUBRICS.some(r=>r.genre===value) ? value : '';
const draftVersion = task => task.draftVersion ?? 0;

export const SEO_WRITER_SCHEMA = {
  genre:'主稿型',promises:[{promise:'具体承诺及交付物',location:'正文连续原文或缺失时的预期章节',evidence:'核对依据',status:SEO_PROMISE_STATES.join('|')}]
};
export const SEO_REVIEW_SCHEMA = {
  summary:'一句话说明主要原因和下一步',missing:['关键待补事项；无则空数组'],
  issues:[{severity:'high|medium|low',quote:'正文原句；缺失则空字符串',location:'位置或标题承诺与预期章节',
    reason:'原因、依据及影响',suggestion:'最小修正',owner:'写作|策划|资料|产品|品牌|法务',recheck:'通过条件'}],
  editorial:{
    draftVersion:'原样返回数字',genre:'主稿型',genrePassed:'boolean',genreReview:'描述按稿型模拟完成任务的结果',
    factsVerified:'boolean',specialReview:'boolean',
    promises:[{id:'沿用输入id，补录留空',...SEO_WRITER_SCHEMA.promises[0],reason:'独立认定依据或缺口'}],
    dimensions:[{name:dimensions.join('|'),status:quality.join('|'),reason:'判定理由'}],
    rechecks:[{id:'上轮问题id',resolved:'boolean',location:'本版正文连续原文',reason:'复核结果及依据'}]
  }
};

function rubricText({payo=false}={}) {
  return '共用验收标准'+SEO_EDITORIAL_VERSION+'，按读者主任务选一个稿型：\n'+
    SEO_RUBRICS.map(r=>r.genre+'：'+r.general+(payo?'。适用时核对：'+r.brand:'')).join('\n')+
    '\n分别列出标题、摘要及Brief承诺的各项交付物，合并同义项。location摘取兑现承诺的正文连续原句，不能只填标题；完全缺失则填预期章节。'+
    'evidence给出[S1]等实际公开依据及适用范围；[M1]等仅供内部核对，不能代替必需的公开证明。纯推演以“推演：”开头说明过程，不代替事实。'+
    'status仅用已兑现、部分兑现、缺失、证据不适用；资料无法获取时留空并在missing写明待核事项，不能判为不适用。';
}
export function writerFormat(options) {
  return '\n在原JSON顶层追加字段editorial：'+JSON.stringify(SEO_WRITER_SCHEMA)+'。内部清单不得写入读者稿。missing只列影响读者任务或发布的未解决事项。\n'+rubricText(options);
}
export function reviewInstructions(options) {
  return rubricText(options)+
    '\n先独立验收实际稿件，再逐条复核authorPromises，保留原id与承诺原文并补录遗漏项。未提供清单也要从标题、摘要、Brief还原。'+
    '逐项核实证据适用范围、审批和全文SEO一致性。按稿型实走步骤、独立复算、代入反例或追溯原始记录，给出genreReview和布尔值genrePassed。'+
    'factsVerified仅在关键事实核验完成时为true；specialReview表示仍需专项确认，不得代替批准。四项质量各给一个判断，合规性无适用项目时可说明不适用。'+
    'P0阻断用high，P1必改用medium，P2建议用low。问题原句须逐字来自markdown；未写的内容留空并指出对应承诺及预期位置。'+
    '上一轮previousSeoIssues逐条填写rechecks，在本版定位验证修改，删除时定位相邻原句；未解决仍列入issues。缺交付物不要编造原句。'+
    '只返回JSON（字段中的boolean为布尔值，列表为空返回[]）：'+JSON.stringify(SEO_REVIEW_SCHEMA);
}

function bodyHas(task,location) {
  if (!location || typeof task.markdown!=='string') return false;
  // An H1 or a table of contents is not delivery of the promised material.
  const body=task.markdown.replace(/^#{1,6}[ \t]+.*$/gm,'').replace(/^\s*[-*]\s*\[.*?\]\(#.*?\)\s*$/gm,'');
  return location.length>=2 && body.includes(location);
}

function validEvidence(task,evidence) {
  if (!evidence) return false;
  const refs=[...evidence.matchAll(/\[([SM]\d+)\]/g)].map(m=>m[1]);
  if (!refs.length) return /^推演[：:]\s*\S+/.test(evidence);
  return refs.every(ref => ref[0]==='S'
    ? list(task.evidence).some(s=>s?.ref===ref && isPublicEvidence(s) && text(s.body))
    : list(task.materials).some(m=>m?.materialRef===ref && (text(m.body)||text(m.statement))));
}

function promiseFields(row,task) {
  const promise=text(row?.promise,300),location=text(row?.location),evidence=text(row?.evidence);
  let status=SEO_PROMISE_STATES.includes(row?.status) ? row.status : '';
  if (!location || status!=='缺失' && !bodyHas(task,location)) status='';
  if (['已兑现','证据不适用'].includes(status) && !validEvidence(task,evidence)) status='';
  return {promise,location,evidence,status};
}

// A failed or incomplete self-check does not discard a usable draft. The reviewer
// receives the obligations, never an implicit pass or a copy of the self-ratings.
export function normalizeEditorial(output,task) {
  const source=output?.editorial;
  const promises=[];
  for (const entry of list(source?.promises).slice(0,30)) {
    const row=promiseFields(entry,task);
    if (row.promise && !promises.some(p=>p.promise===row.promise)) promises.push({id:'P'+(promises.length+1),...row});
  }
  return {version:SEO_EDITORIAL_VERSION,draftVersion:draftVersion(task),genre:genreOf(source?.genre),promises};
}

function previousIssues(task) {
  const issues=[...list(task.previousSeoIssues),...list(task.issues)].filter(i=>i?.severity!=='low');
  for (const gap of list(task.missing).slice(0,50)) {
    const reason=text(gap);
    if (reason && !issues.some(i=>i?.reason===reason)) {
      issues.push({severity:'medium',quote:'',location:'写作交接',reason,suggestion:'补充依据或调整表述。',owner:'资料',recheck:'核对依据与实际正文。'});
    }
  }
  return issues.map((i,index)=>({...i,id:'R'+(index+1)}));
}

export function reviewContext(task) {
  const current=task.editorial?.draftVersion===draftVersion(task);
  return {
    editorialVersion:SEO_EDITORIAL_VERSION,draftVersion:draftVersion(task),
    selectedTitle:task.selectedTitle,writingBrief:task.writingBrief,outline:task.outline,
    authorGenre:task.editorial?.genre||'',
    authorPromises:list(task.editorial?.promises).map(({id,promise,location,evidence})=>
      current ? {id,promise,location,evidence} : {id,promise}),
    writerMissing:list(task.missing),previousSeoIssues:previousIssues(task)
  };
}

function reviewPromises(task,review,missing) {
  const current=task.editorial?.draftVersion===draftVersion(task);
  const authors=list(task.editorial?.promises);
  const entries=list(review.promises);
  const results=[];
  if (entries.length>30) missing.add('承诺清单过长，请合并同义项后复核。');
  function append(row,author) {
    const fields=promiseFields(row,task);
    const promise=author?.promise || fields.promise;
    if (!promise || results.some(p=>p.promise===promise)) {
      missing.add('审核承诺缺少名称或重复，请逐条核对。');
      return;
    }
    let reason=text(row?.reason);
    if (author && fields.promise!==promise) {
      fields.status='';
      reason='未按原承诺复核，请补充独立判断。';
    }
    if (!reason || !fields.status) {
      fields.status='';
      reason ||= '复核依据不完整，请核对正文位置与证据。';
      missing.add('待核验：'+promise+'。请补齐本版原句、依据及复核理由。');
    }
    results.push({...fields,id:author?.id||'A'+(results.length+1),promise,reason,
      authorStatus:current ? author?.status||'' : '',supplemented:!author});
  }
  for (const author of authors) {
    const matches=entries.filter(p=>p?.id===author.id);
    append(matches.length===1 ? matches[0] : null,author);
  }
  for (const row of entries.slice(0,30)) {
    if (authors.some(a=>a.id===row?.id)) continue;
    if (row?.id) missing.add('补录承诺请留空id，不能替换原承诺编号。');
    append(row);
  }
  if (!results.length) missing.add('请从标题、摘要和Brief补列承诺并独立复核。');
  return results;
}

function reviewDimensions(review,missing) {
  const entries=list(review.dimensions);
  if (entries.length!==dimensions.length) missing.add('请分别给出专业性、深度、可读性和合规性判断。');
  return dimensions.map(name=>{
    const matches=entries.filter(d=>d?.name===name);
    const row=matches.length===1 ? matches[0] : null;
    if (!quality.includes(row?.status) || !text(row.reason) || (name!=='合规性' && row.status==='不适用')) {
      missing.add(name+'缺少有效判断或理由。');
      return {name,status:'待核实',reason:'请补充独立审核判断。'};
    }
    return {name,status:row.status,reason:text(row.reason)};
  });
}

function reviewIssues(task,output,missing) {
  if (!Array.isArray(output.issues) || output.issues.length>50) missing.add('请返回完整的问题清单，最多50项。');
  const issues=list(output.issues).slice(0,50).map(row=>{
    const severity=['high','medium','low'].includes(row?.severity) ? row.severity : 'high';
    const quote=text(row?.quote,3000),location=text(row?.location);
    const reason=text(row?.reason,1500),suggestion=text(row?.suggestion,1500);
    const owner=text(row?.owner,60),recheck=text(row?.recheck);
    const validQuote=typeof row?.quote==='string' && row.quote.trim()===quote &&
      (quote ? typeof task.markdown==='string' && task.markdown.includes(quote) : !!location);
    if (!validQuote || !reason || !suggestion || !owner || !recheck || severity!==row?.severity) {
      missing.add('问题卡需注明真实原句或缺失位置、级别、原因、修正、主责人及复核条件。');
    }
    return {severity,quote:validQuote ? quote : '',location,reason,suggestion,owner,recheck};
  });
  return issues;
}

function recheckIssues(task,review,missing,issues) {
  const entries=list(review.rechecks);
  const previous=previousIssues(task);
  if (entries.length!==previous.length) missing.add('请逐项对照上轮阻断问题复核，不得遗漏。');
  return previous.map(issue=>{
    const matches=entries.filter(e=>e?.id===issue.id);
    const row=matches.length===1 ? matches[0] : null;
    const location=text(row?.location),reason=text(row?.reason);
    const resolved=row?.resolved===true && !!reason && bodyHas(task,location);
    if (!resolved) {
      // Retain the unresolved blocker for subsequent versions, even if the model
      // omitted it or tried to reduce a mandatory issue to a stylistic suggestion.
      const existing=issues.find(i=>i.reason===issue.reason && i.owner===issue.owner);
      if (!existing) issues.push({...issue,quote:bodyHas(task,issue.quote) ? issue.quote : '',
        location:location||issue.location||'上轮'+issue.id});
      else if (issue.severity==='high' || existing.severity==='low') existing.severity=issue.severity;
      if (row?.resolved!==false || !reason) missing.add(issue.id+'尚未验证解决：'+text(issue.reason));
    }
    return {id:issue.id,location,reason,resolved};
  });
}

// The model supplies individual judgments, never the approval decision. Malformed
// responses stay visible to the editor, and cannot become a clean review via [].
export function normalizeSeoReview(output,task) {
  output=output||{};
  const review=output.editorial||{};
  const missing=new Set(list(output.missing).slice(0,50).map(item=>text(item,1200)).filter(Boolean));
  if (!Array.isArray(output.missing) || output.missing.length>50 || output.missing.some(item=>!text(item))) {
    missing.add('缺少有效的待补事项清单。');
  }
  const summary=text(output.summary,1500),genre=genreOf(review.genre),genreReview=text(review.genreReview,1200);
  const factsVerified=review.factsVerified===true,genrePassed=review.genrePassed===true;
  if (!summary) missing.add('请补充审核结论。');
  if (review.draftVersion!==draftVersion(task) || !Number.isSafeInteger(review.draftVersion) || review.draftVersion<0)
    missing.add('审核版本与当前正文不符，请重新审核。');
  if (!genre || !genreReview || typeof review.genrePassed!=='boolean') missing.add('请按主稿型模拟读者任务并给出验收结果。');
  if (task.editorial?.genre && task.editorial.genre!==genre) missing.add('写作与审核稿型不一致，请确认本篇主任务。');
  if (!factsVerified) missing.add('关键事实与依据尚未核实。');
  if (typeof review.specialReview!=='boolean') missing.add('请明确是否仍待专项审核。');
  const promises=reviewPromises(task,review,missing);
  const judgments=reviewDimensions(review,missing);
  const issues=reviewIssues(task,output,missing);
  const rechecks=recheckIssues(task,review,missing,issues);
  const priority=['high','medium','low'];
  issues.sort((a,b)=>priority.indexOf(a.severity)-priority.indexOf(b.severity));
  const blockers=issues.filter(i=>i.severity!=='low');
  const specialReview=review.specialReview===true || blockers.some(i=>/产品|品牌|法务/.test(i.owner));
  const h1s=typeof task.markdown==='string' ? [...task.markdown.matchAll(/^#\s+(.+)$/gm)] : [];
  const title=text(task.title);
  const titleMismatch=!title || h1s.length!==1 || h1s[0][1].trim()!==title ||
    (task.selectedTitle?.title && task.selectedTitle.title!==title) || (task.seoTitle && task.seoTitle!==title);
  if (titleMismatch) missing.add('请核对已确认标题、SEO标题和正文H1。');
  if (!text(task.markdown)) missing.add('请提交完整稿件。');
  const needEvidence=missing.size>0 || blockers.some(i=>/资料|策划/.test(i.owner)) ||
    promises.some(p=>p.status==='证据不适用') || judgments.some(d=>d.status==='待核实');
  const needRevision=blockers.length>0 || !genrePassed || promises.some(p=>p.status!=='已兑现') ||
    judgments.some(d=>d.status==='需修订');
  const decision=specialReview ? '待专项审核' : needEvidence ? '待补证或改题' : needRevision ? '退回修订' : finalDecision;
  return {
    summary:summary||'审核信息不完整，请补齐后复核。',issues,missing:[...missing],
    editorial:{version:SEO_EDITORIAL_VERSION,draftVersion:draftVersion(task),taskId:task.id||'',title,genre,
      genrePassed,genreReview,factsVerified,specialReview,decision,blocked:decision!==finalDecision,
      promises,dimensions:judgments,rechecks}
  };
}

export function canApproveSeo(task) {
  const review=task.seoReview;
  return !!(review && review.version===SEO_EDITORIAL_VERSION && review.taskId===(task.id||'') &&
    review.draftVersion===draftVersion(task) && review.title===text(task.title) &&
    review.blocked===false && review.decision===finalDecision && review.factsVerified===true &&
    review.genrePassed===true && review.specialReview===false && genreOf(review.genre) && text(review.genreReview) &&
    Array.isArray(task.issues) && task.issues.every(i=>i?.severity==='low') &&
    Array.isArray(task.seoMissing) && task.seoMissing.length===0 &&
    list(review.promises).length && review.promises.every(p=>p?.status==='已兑现' &&
      bodyHas(task,p.location) && validEvidence(task,p.evidence) && text(p.reason)) &&
    dimensions.every(name=>list(review.dimensions).some(d=>d?.name===name &&
      (d.status==='符合' || name==='合规性' && d.status==='不适用') && text(d.reason))) &&
    Array.isArray(review.rechecks) && review.rechecks.every(r=>r?.resolved===true));
}
