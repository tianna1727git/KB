import {key,invalidCore,seedForTopic} from './campaign.mjs';
import {clusterScope} from './cluster-selection.mjs';
import {opportunities,planningTerm,planFit,suggestedTerms} from './plan-fit.mjs';
import {proposedStrategy,strategyIssue} from './seo-strategy.mjs';
import {canonical,official} from './site-review.mjs';
import {isQuoteOnly} from './campaign-intent.mjs';
import {coverage,gaps,sourcing} from './sourcing-editorial.mjs';
type Row=Record<string,any>;
export const kinds=['主题指南','专题文章','常见问题'] as const;
export const priorities=['高','中','低'] as const;
export type Placement={mode:'新增'|'优化'|'保留';url:string};
export type PlanLink={anchor:string;url:string;targetId?:string;position:string;reverse:boolean};
export type Strategy={actions:string;links:PlanLink[];mergeFrom?:string[]};
export type PlanReader={id:string;name:string;title:string};
export type GeoTopic={
  id:string; cluster:string; question:string; relation:string; dependsOn:string[]; type:string;
  title:string; priority:typeof priorities[number]; channel:string; reason:string; product:string;
  bridge:string; evidenceIds:string[]; urls:string[]; verify:string; fact:string; basis:string;
  originalURL:string; action:string; coverage:string; reviewed?:boolean;
  relevance:number|null; gap:number|null; score:number|null;
};
export type Article={
  geo?:GeoTopic;
  placement?:Placement;
  strategy?:Strategy;
  readerId?:string;
  id:string; groups:number[]; title:string; keywords:string; reason:string; intent?:string;
  kind:typeof kinds[number]; priority:typeof priorities[number]; included:boolean;
};
export type Plan={estimates?:{factor:string;depth:string};groups:number[]; items:Article[]; current:string};
export const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s，。！？、,.!?]+/g,'');
export const terms=(s:string)=>Array.from(new Set(s.split(/[、,，\n]/).map(t=>t.trim()).filter(Boolean)));

// A campaign may address several readers, but each brief has one primary reader.
function primaryReader(readers:PlanReader[],text:string,readerId?:string){
  if(!readers.length)return {};
  const assigned=readers.find(r=>r.id===readerId);
  const match=assigned||readers.find(r=>{
    const role=r.title.replace(/^(?:出海)?企业|(?:经营)?负责人$|主理人$/g,'');
    return (r.name&&text.includes(r.name))||(role.length>=2&&text.includes(role));
  });
  return {readerId:(match||readers[0]).id};
}

// Keep topic names, search terms and publishable headlines distinct.
const titleKey=(s:string)=>normalize(s).replace(/[\p{P}\p{S}]/gu,'');
const task=/如何|怎么|怎样|哪些|什么|为何|为什么|多久|多少|能否|可以|是否|要不要|能不能|区别|对比|比较|计算|拆解|核对|步骤|办理|流程|指南|清单|条件|常见问题|注意事项|避坑|排查|方法|原因|选择|方案|示例|案例|详解|解析|攻略|趋势分析|市场解读|复盘|访谈|实操|入门教程|吗[？?]?$/;
function isLabel(title:string,words:string[],names:string[],topic:string){
  const k=titleKey(title);
  if(!k)return true;
  if(names.some(n=>n&&titleKey(n)===k))return true;
  if(/^(?:标题|选题|文章|关键词|待定|待填写)\d*$/.test(k))return true;
  if(task.test(title))return false;
  if([topic,...words].some(w=>titleKey(w)===k))return true;
  const parts=title.split(/和|与|及|、|[,，+&/｜|]/).map(s=>s.trim()).filter(Boolean);
  return parts.length>1&&parts.every(s=>s.length<=10);
}
function draftTitle(topic:string,focus:string,problem:string,group:string){
  const q=problem.trim().replace(/[。？?]+$/,'');
  const context=sourcing(topic)?'1688跨境采购':topic.trim();
  if(q&&q.length<=55&&task.test(q)&&titleKey(q).includes(titleKey(focus))&&titleKey(q)!==titleKey(group)){
    const prefix=sourcing(topic)&&!sourcing(q)?context+'：':'';
    return prefix+q+(/[吗]|怎么|如何|什么|哪些|多少|多久|能否|为何|是否/.test(q)?'？':'');
  }
  if(sourcing(topic)){
    if(/汇兑损失|汇损/.test(focus))return '1688跨境采购的'+(focus.includes('汇兑损失')?'汇兑损失':'汇损')+'怎么算？从订单金额到实际付款成本';
    if(/离岸人民币|CNH/i.test(focus))return '离岸人民币（CNH）是什么？1688采购结算时如何区分CNH和CNY？';
    if(/换汇|汇率/.test(focus))return '1688采购如何比较换汇成本？看懂汇率、点差和手续费';
    if(/批量付款|多笔订单/.test(focus))return '1688批量付款前，财务如何核对多笔采购订单？';
    if(/付款|支付|供应商/.test(focus))return '跨境卖家在1688采购怎么付款？不同付款方式的适用场景';
    if(/1688|采购/.test(focus)&&!/换汇|汇兑|离岸人民币/.test(group))return '1688跨境采购前，卖家要核对哪些账户和付款条件？';
  }
  if(/趋势|市场洞察|行业分析|市场规模/.test(focus))return focus+'：哪些变化值得关注，数据能说明什么？';
  if(/排查|异常|失败|骤降/.test(focus))return focus+'：如何定位原因并验证处理结果？';
  if(/案例|复盘/.test(focus))return focus+'：哪些做法可以借鉴，适用条件是什么？';
  if(task.test(focus)&&focus.length>=8&&titleKey(focus)!==titleKey(group))return focus;
  if(focus.length<=20&&/流程|指南|清单|步骤|条件|方法/.test(focus))return focus+'：开始前需要核对哪些信息？';
  if(focus.length<=20&&!task.test(focus)){
    if(/收款|支付|付款|结算|汇款|提现/.test(focus))return focus+'前要核对哪些费用和到账条件？';
    if(/注册|认证|开户|开店|入驻/.test(focus))return focus+'需要哪些材料？提交前的核对清单';
    if(/选品|上架|投放|搭建|设置/.test(focus))return focus+'怎么做？操作步骤与结果检查';
    return focus+'是什么？适用场景与常见问题';
  }
  return '';
}

function intentKey(a:Article){
  const focus=titleKey(terms(a.keywords)[0]||'');
  const intent=[/怎么算|如何计算|计算方法|计算公式/,/有何区别|有什么区别|对比|怎么选|如何选/,/是什么|什么意思|定义/,/多久|多长时间|时效/,/需要哪些材料|所需材料|材料清单/].findIndex(re=>re.test(a.title));
  return focus&&intent>=0?focus+':'+intent:'';
}

function overlap(a:string,b:string){
  const pairs=(s:string)=>new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2)));
  const x=pairs(titleKey(a)),y=pairs(titleKey(b));
  if(Math.min(x.size,y.size)<5)return false;
  return 2*[...x].filter(v=>y.has(v)).length/(x.size+y.size)>=0.68;
}
export function titleReview(a:Article,items:Article[],topic:string,report:Row){
  const words=terms(a.keywords),focus=words[0]||'';
  const names=a.groups.map(i=>report.keywordClusters?.[i]?.name||'');
  const k=titleKey(a.title);
  const other=items.filter(b=>b.id!==a.id&&b.included);
  const error=!k?'请填写文章标题。':isQuoteOnly(a.title,topic)?'请围绕实际业务问题拟题，避免只查询汇率行情。':other.some(b=>titleKey(b.title)===k)?'标题重复，请修改或合并选题。':
    isLabel(a.title,words,names,topic)?'这是分组名或关键词，请改成读者要解决的具体问题。':'';
  const tips:string[]=[];
  if(focus&&!k.includes(titleKey(focus)))tips.push('检查是否自然包含核心词「'+focus+'」。');
  else if(focus&&k.indexOf(titleKey(focus))>14)tips.push('可将核心词适当前移。');
  if(focus&&titleKey(focus)&&k.split(titleKey(focus)).length>3)tips.push('核心词重复出现，建议精简。');
  if(!task.test(a.title))tips.push('点明读者能学会什么、做出什么判断或完成什么操作。');
  if(sourcing(topic)&&!sourcing(a.title))tips.push('核对是否需要点明1688采购场景。');
  if(a.title.length>45)tips.push('标题较长，建议只保留一个主要问题。');
  const intent=intentKey(a);
  const near=k?other.find(b=>titleKey(b.title)===k||overlap(a.title,b.title)||intent&&intent===intentKey(b)):undefined;
  if(near&&!error)tips.push('与「'+near.title+'」相近，请区分读者任务或合并。');
  const existing=(report.siteTitles||[]).find((t:string)=>titleKey(t)===k||overlap(a.title,t));
  if(existing&&!report.planning)tips.push('官网有相似标题「'+existing+'」，建议先核对原文。');
  const candidate=error&&focus&&!isQuoteOnly(focus,topic)?draftTitle(topic,focus,'',names[0]):'';
  const suggestion=candidate&&titleKey(candidate)!==k&&!other.some(b=>titleKey(b.title)===titleKey(candidate))&&!isLabel(candidate,words,names,topic)?candidate:'';
  return {error,tips,suggestion,nearId:near?.id};
}

export function combine(items:Article[]):Article{
  const unique=new Map<string,string>();
  for(const item of items)for(const word of terms(item.keywords)){
    const key=normalize(word);
    if(key&&!unique.has(key))unique.set(key,word);
  }
  return {...items[0],placement:undefined,strategy:undefined,groups:[...new Set(items.flatMap(i=>i.groups))],
    keywords:[...unique.values()].join('、'),
    reason:'合并相近选题：'+items.map(i=>i.title).join('、').slice(0,280)};
}
export function propose(report:Row,keyword:string,groups:number[]):Plan{
  const items:Article[]=[];
  const readers:PlanReader[]=report.campaign?.readers||[];
  const campaignSeeds:string[]=report.campaign?.seeds||[];
  const clustered=!!report.campaign?.clusters?.length;
  const measures=opportunities(report);
  const scope=clusterScope(keyword,report.campaign?.clusters);
  const nameOnly=campaignSeeds.length>0&&!campaignSeeds.some(s=>key(s)===key(keyword));
  for(const index of groups){
    const group=report.keywordClusters?.[index]||{};
    const relevant=(term:string)=>!!term&&(!nameOnly||key(term)!==key(keyword))&&
      (clustered?measures.get(key(term))?.selected===true:measures.get(key(term))?.selected!==false)&&
      !(report.planning?invalidCore(term,keyword):isQuoteOnly(term,keyword));
    const related=(group.relatedKeywords||[]).filter(relevant);
    const core=[group.coreKeyword||(!report.opportunities?keyword:''),...related,...(!clustered&&report.opportunities?group.seeds||[]:[])].find(relevant);
    if(clustered&&index!==-1&&!core)continue;
    const topics:Row[]=(index===-1?(report.topics||[]).map((_:Row,i:number)=>i):group.topicIndices||[]).map((n:number)=>report.topics?.[n]).filter((t:Row)=>t?.title?.trim()&&!scope.rejectText({keyword:t.title,seeds:group.seeds})&&
      (!t.recommendedKeyword||(clustered?relevant(t.recommendedKeyword):!scope.rejected({keyword:t.recommendedKeyword})))&&
      (report.planning?!invalidCore(t.title,keyword):!isQuoteOnly(t.recommendedKeyword,keyword)&&!isQuoteOnly(t.title,keyword))&&!isQuoteOnly(t.readerProblem,keyword));
    if(report.planning&&!topics.length&&!core)continue;
    const entries=topics.length?topics:[{title:'',reason:group.reason||'尚无具体选题，请核对读者需求。'}];
    entries.forEach((topic,pos)=>{
      const focus=[topic.recommendedKeyword,core,...(group.seeds||[])].find(relevant)||
        (!clustered&&report.planning&&topic.title?(campaignSeeds.length?seedForTopic(campaignSeeds.filter(relevant),topic.title):keyword):'');
      if(!focus)return;
      const words=terms([focus,core,...(report.planning?[...related,...(group.seeds||[])]:pos?[]:related)].filter(relevant).join('、'));
      const raw=topic.title.trim().slice(0,200);
      const title=isLabel(raw,words,[group.name],keyword)
        ?draftTitle(keyword,focus,topic.readerProblem||'',group.name||''):raw;
      const grade=report.demand?.keywords?.find((r:Row)=>r.keyword===focus)?.fit?.grade;
      const item:Article={id:index+':'+pos,groups:[index],title,
        ...primaryReader(readers,[title,topic.readerProblem].join(' '),topic.readerId),
        kind:/常见问题|FAQ|问答/i.test(title)?'常见问题':pos?'专题文章':'主题指南',
        priority:grade==='A'?'高':grade==='C'?'低':'中',
        reason:[title!==raw?'编辑建议，需核对搜索需求。':'',topic.readerProblem,topic.newContentNeeded||topic.reason||topic.angle||group.reason||'围绕该搜索意图单独展开。'].filter(Boolean).join(' · ').slice(0,300),
        keywords:words.join('、').slice(0,800),included:true};
      if(report.planning){
        const chosen=suggestedTerms(item,keyword,report);
        if(chosen.length)item.keywords=chosen.join('、').slice(0,800);
        else item.keywords=words.filter(w=>!invalidCore(w,keyword))[0]||'';
        const fit=planFit(item,keyword,report);
        const review=titleReview(item,items,keyword,report);
        item.included=!!chosen.length&&fit.verified&&!!fit.measured&&
          !review.nearId&&!review.error;
        item.priority=!fit.verified||!fit.measured?'低':fit.grade==='A'?'高':'中';
      }
      // Shared titles or the same focus and angle should not create duplicate work.
      const same=items.findIndex(i=>!!title&&titleKey(i.title)===titleKey(title)||
        (topic.angle?.trim()&&key(i.keywords.split('、')[0])===key(item.keywords.split('、')[0])&&
        report.topics?.some((t:Row)=>t.title===i.title&&t.angle===topic.angle)));
      if(same<0)items.push(item);
      else {
        const prev=items[same];
        const merged=combine(report.planning&&item.included&&!prev.included?[item,prev]:[prev,item]);
        const words=report.planning?suggestedTerms(merged,keyword,report).join('、'):merged.keywords;
        items[same]={...merged,keywords:(words||merged.keywords).slice(0,800)};
      }
    });
  }
  if(!report.planning)items.push(...seriesOptions(keyword,items,readers).slice(0,Math.max(0,50-items.length)));
  if(report.opportunities&&report.planning){
    const used=new Set<string>();
    for(const article of items)if(article.included){
      const options=terms(article.keywords);
      const first=options.find(w=>!used.has(key(w)));
      if(first){
        article.keywords=[first,...options.filter(w=>w!==first)].join('、');
        used.add(key(first));
      }
    }
  }
  return {groups,items,current:items.find(a=>a.included)?.id||''};
}
// Keep the selection with the editable topic, never infer it again on the calendar.
type Review={status:string;page?:{url:string};achieved?:boolean;conflict?:string};
export function placementFor(a:Article,site:Review):Placement{
  if(a.placement)return a.placement;
  return site.status==='covered'&&site.page?{mode:site.achieved?'保留':'优化',url:site.page.url}:{mode:'新增',url:''};
}
// Defaults stay derived until confirmation or save. An explicit choice
// settles ambiguous matches, but cannot assign a page or core to two owners.
type Decision={choice?:Placement;conflict:string};
export function placementDecisions(items:Article[],report:Row,fitFor:(a:Article)=>{site:Review;core:string}){
  const decisions=new Map<string,Decision>();
  const targets=new Map<string,Decision>(),cores=new Map<string,Decision>();
  function claim(owners:Map<string,Decision>,value:string,decision:Decision,message:string){
    if(!value)return;
    const prior=owners.get(value);
    if(prior){
      prior.conflict ||= message;
      decision.conflict ||= message;
    }else owners.set(value,decision);
  }
  for(const a of items){
    if(!a.included)continue;
    const {site,core}=fitFor(a);
    const choice=!a.placement&&site.conflict?undefined:placementFor(a,site);
    const conflict=!choice?site.conflict||'':
      choice.mode==='新增'&&site.status==='covered'?'官网已有同题内容，请选择优化或保留':
      choice.mode!=='新增'&&!official(choice.url)?'请选择原文或填写payoneer.cn官网链接':'';
    const decision={choice,conflict};
    decisions.set(a.id,decision);
    if(choice?.url)claim(targets,canonical(official(choice.url)),decision,'多个选题对应同一篇官网原文，请改选原文或合并选题');
    if(Array.isArray(a.strategy?.mergeFrom))for(const url of a.strategy.mergeFrom.slice(0,5))
      claim(targets,canonical(official(url)),decision,'待合并页面不能重复分配，请核对原文');
    if(report.opportunities&&core)claim(cores,key(core),decision,'「'+core+'」只能分配给一个主页面，请改词或合并选题');
  }
  return decisions;
}
export function preparePlan(plan:Plan,topic:string,report:Row):Plan{
  const fits=new Map(plan.items.filter(a=>a.included).map(a=>[a.id,planFit(a,topic,report)]));
  const decisions=placementDecisions(plan.items,report,a=>fits.get(a.id)!);
  const items=plan.items.map(a=>{
    const d=decisions.get(a.id);
    return !d||d.conflict||a.placement?a:{...a,placement:d.choice};
  });
  // Do not build links to unresolved targets: they may end up pointing to
  // the same URL as the product link or a page selected for merging.
  const resolved=items.filter(a=>a.included&&a.placement&&!decisions.get(a.id)?.conflict);
  return {...plan,items:items.map(a=>!a.included||!a.placement||!report.planning||a.strategy||decisions.get(a.id)?.conflict?a:
    {...a,strategy:proposedStrategy(a,fits.get(a.id),a.placement,resolved)})};
}
export function planError(plan:Plan,count:number,topic="",report:Row={}){
  const valid=(n:number)=>Number.isInteger(n)&&(count?n>=0&&n<count:n===-1);
  if(!Array.isArray(plan?.groups)||!plan.groups.length||!plan.groups.every(valid)||new Set(plan.groups).size!==plan.groups.length)return '请重新选择搜索意图';
  if(!Array.isArray(plan.items)||!plan.items.length||plan.items.length>50)return '请保留1至50篇选题';
  if(plan.estimates!==undefined){
    const {factor,depth}=plan.estimates||{};
    const numeric=(s:string)=>typeof s==='string'&&/^\d{1,9}(\.\d{1,6})?$/.test(s);
    if(factor!==''&&(!numeric(factor)||+factor<=0)||depth!==''&&(!numeric(depth)||+depth<1))return 'PV 换算系数需大于 0，人均浏览量不能低于 1';
  }
  const titles=new Set<string>(),ids=new Set<string>();
  const readers:PlanReader[]=report.campaign?.readers||[];
  for(const a of plan.items){
    if(!a||typeof a.id!=='string'||!a.id||a.id.length>60||ids.has(a.id)||typeof a.included!=='boolean'||
      !Array.isArray(a.groups)||!a.groups.length||a.groups.length>plan.groups.length||!a.groups.every(n=>plan.groups.includes(n))||
      !kinds.includes(a.kind)||!priorities.includes(a.priority)||typeof a.reason!=='string'||a.reason.length>300)return '选题格式异常，请重新检查';
    if(a.intent!==undefined&&(typeof a.intent!=='string'||!a.intent.trim()||a.intent.length>300))return '请填写搜索意图，最多300字';
    ids.add(a.id);
    if(a.placement!==undefined){
      const {mode,url}=a.placement||{};
      if(!['新增','优化','保留'].includes(mode)||typeof url!=='string'||url.length>2048||(mode==='新增'?!!url:!official(url)))return '「'+a.title+'」：优化或保留时，请提供 payoneer.cn 官网原文链接。';
    }
    if(typeof a.title!=='string'||(a.included&&!normalize(a.title))||a.title.length>200)return '请填写文章标题，最多200字';
    if((a.readerId!==undefined||a.included&&readers.length>1)&&!readers.some(r=>r.id===a.readerId))return '「'+a.title+'」：请从本系列的目标读者中选择一位主读者。';
    if(typeof a.keywords!=='string'||a.keywords.length>800||((!report.planning||a.included)&&!terms(a.keywords).length))return '请填写覆盖关键词，最多800字';
    if(a.included&&a.intent&&isQuoteOnly(a.intent,topic))return '请将搜索意图改为具体业务问题。';
    if(a.included&&titles.has(normalize(a.title)))return '已选标题重复，请修改或合并选题';
    if(a.included)titles.add(normalize(a.title));
  }
  const fits=new Map(plan.items.filter(a=>a.included&&report.planning).map(a=>[a.id,planFit(a,topic,report)]));
  const decisions=report.planning?placementDecisions(plan.items,report,a=>fits.get(a.id)!):undefined;
  const assigned=plan.items.map(a=>decisions?.has(a.id)?{...a,placement:decisions.get(a.id)?.choice}:a);
  for(const a of assigned){
    const conflict=decisions?.get(a.id)?.conflict;
    if(conflict)return '「'+a.title+'」：'+conflict+'。';
  }
  for(const a of assigned){
    const problem=strategyIssue(a,assigned,a.placement);
    if(problem)return '「'+a.title+'」：'+problem;
  }
  for(const a of plan.items)if(a.included){
    if(report.campaign?.clusters?.length){
      const blocked=terms(a.keywords).find(t=>!planningTerm(report,t));
      if(blocked){
        const row=opportunities(report).get(key(blocked));
        return row?.planningEligible!==false&&row?.selected===false?'「'+a.title+'」：请移除关键词研究中未选的词「'+blocked+'」。':
          '「'+a.title+'」：请移除仅供研究的关键词「'+blocked+'」。';
      }
    }
    if(report.planning){
      const fit=fits.get(a.id)!;
      if(!fit.verified)return '「'+a.title+'」：'+fit.reason;
      if(terms(a.keywords).some(t=>invalidCore(t,topic)))return '「'+a.title+'」：请移除与业务无关的关键词。';
      if(terms(a.keywords).some(t=>opportunities(report).get(key(t))?.selected===false))
        return '「'+a.title+'」：请移除关键词研究中未选的词。';
    }
    if(terms(a.keywords).some(t=>isQuoteOnly(t,topic)))return '「'+a.title+'」：请移除仅查询汇率行情的关键词。';
    const {error}=titleReview(a,plan.items,topic,report);
    if(error)return '「'+a.title+'」：'+error;
  }
  if(!titles.size)return '请至少纳入一篇选题';
  if(!plan.items.some(a=>a.included&&a.id===plan.current))return '规划中的选题已变化，请重新勾选要纳入的文章';
  return '';
}

export function seriesOptions(keyword:string,items:Article[],readers:PlanReader[]=[]):Article[]{
  if(!items.length||!sourcing(keyword)||!/支付|付款|跨境直采|采购|跨境采购/.test(keyword))return [];
  const axes=[
    ...coverage.filter(x=>['账户选型','付款方式','结算币种','换汇成本','开通资格'].includes(x.name))
      .map(x=>({pattern:x.pattern,title:'1688'+x.name+'：'+x.question,reason:'官网已有相关内容，先核对是否需要更新。'+x.format})),
    ...gaps.filter(x=>!/先采后付/.test(x.title)||/先采后付|还款/.test(keyword))
  ];
  const narrow=axes.filter(x=>x.pattern.test(keyword));
  return (narrow.length&&!/^(1688)(跨境)?(支付|付款|采购|跨境直采)$/.test(normalize(keyword))?narrow:axes)
    .filter(x=>!items.some(a=>a.title===x.title||x.pattern.test(a.title)))
    .map(x=>({id:'series:'+axes.indexOf(x),groups:[items[0].groups[0]],title:x.title,keywords:x.title.split(/[：，]/)[0],
      ...primaryReader(readers,x.title),
      reason:x.reason,kind:'专题文章' as const,priority:'中' as const,included:false}))
    .filter(x=>!items.some(a=>a.id===x.id));
}
