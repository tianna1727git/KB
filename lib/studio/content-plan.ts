import {coverage,gaps,sourcing} from './sourcing-editorial.mjs';
type Row=Record<string,any>;
export const kinds=['主题指南','专题文章','常见问题'] as const;
export const priorities=['高','中','低'] as const;
export type Article={
  id:string; groups:number[]; title:string; keywords:string; reason:string;
  kind:typeof kinds[number]; priority:typeof priorities[number]; included:boolean;
};
export type Plan={groups:number[]; items:Article[]; current:string};
export const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s，。！？、,.!?]+/g,'');
export const terms=(s:string)=>Array.from(new Set(s.split(/[、,，\n]/).map(t=>t.trim()).filter(Boolean)));

// Keep topic names, search terms and publishable headlines distinct.
const titleKey=(s:string)=>normalize(s).replace(/[\p{P}\p{S}]/gu,'');
const task=/如何|怎么|怎样|哪些|什么|为何|为什么|多久|多少|能否|可以|是否|要不要|能不能|区别|对比|比较|计算|拆解|核对|步骤|办理|流程|指南|清单|条件|常见问题|注意事项|避坑|排查|方法|原因|选择|方案|示例|案例|详解|解析|攻略|吗[？?]?$/;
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
    if(/付款|支付|供应商/.test(focus))return '跨境卖家在1688采购怎么付款？不同付款方式的适用场景';
    if(/1688|采购/.test(focus)&&!/换汇|汇兑|离岸人民币/.test(group))return '1688跨境采购前，卖家要核对哪些账户和付款条件？';
  }
  if(task.test(focus)&&focus.length>=8&&titleKey(focus)!==titleKey(group))return focus;
  if(focus.length<=20&&/流程|指南|清单|步骤|条件|方法/.test(focus))return focus+'：开始前需要核对哪些信息？';
  if(focus.length<=20&&!task.test(focus)){
    const prefix=topic.length<=24&&!titleKey(focus).includes(titleKey(topic))?topic+'：':'';
    if(/收款|支付|付款|结算|汇款|提现/.test(focus))return prefix+focus+'前要核对哪些费用和到账条件？';
    if(/注册|认证|开户/.test(focus))return prefix+focus+'需要哪些材料？提交前的核对清单';
    return prefix+focus+'是什么？适用场景与常见问题';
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
  const error=!k?'请填写文章标题。':other.some(b=>titleKey(b.title)===k)?'标题重复，请修改或合并选题。':
    isLabel(a.title,words,names,topic)?'这是分组名或关键词，请改成读者要解决的具体问题。':'';
  const tips:string[]=[];
  if(focus&&!k.includes(titleKey(focus)))tips.push('检查是否自然包含核心词「'+focus+'」。');
  else if(focus&&k.indexOf(titleKey(focus))>14)tips.push('可将核心词适当前移。');
  if(focus&&titleKey(focus)&&k.split(titleKey(focus)).length>3)tips.push('核心词重复出现，建议精简。');
  if(!task.test(a.title))tips.push('说明读者能解决什么问题，例如比较成本或核对条件。');
  if(sourcing(topic)&&!sourcing(a.title))tips.push('核对是否需要点明1688采购场景。');
  if(a.title.length>45)tips.push('标题较长，建议只保留一个主要问题。');
  const intent=intentKey(a);
  const near=other.find(b=>overlap(a.title,b.title)||intent&&intent===intentKey(b));
  if(near&&!error)tips.push('与「'+near.title+'」相近，请区分读者任务或合并。');
  const existing=(report.siteTitles||[]).find((t:string)=>titleKey(t)===k||overlap(a.title,t));
  if(existing)tips.push('官网有相似标题「'+existing+'」，建议先核对原文。');
  const candidate=error&&focus?draftTitle(topic,focus,'',names[0]):'';
  const suggestion=candidate&&titleKey(candidate)!==k&&!other.some(b=>titleKey(b.title)===titleKey(candidate))&&!isLabel(candidate,words,names,topic)?candidate:'';
  return {error,tips,suggestion};
}

export function combine(items:Article[]):Article{
  return {...items[0],groups:[...new Set(items.flatMap(i=>i.groups))],
    keywords:terms(items.map(i=>i.keywords).join('、')).join('、'),
    reason:'合并相近选题：'+items.map(i=>i.title).join('、').slice(0,280)};
}
export function propose(report:Row,keyword:string,groups:number[]):Plan{
  const items:Article[]=[];
  for(const index of groups){
    const group=report.keywordClusters?.[index]||{};
    const core=group.coreKeyword||keyword;
    const topics:Row[]=(index===-1?(report.topics||[]).map((_:Row,i:number)=>i):group.topicIndices||[]).map((n:number)=>report.topics?.[n]).filter((t:Row)=>t?.title?.trim());
    const entries=topics.length?topics:[{title:'',reason:group.reason||'尚无具体选题，请核对读者需求。'}];
    entries.forEach((topic,pos)=>{
      const focus=topic.recommendedKeyword||core;
      const words=terms([focus,core,...(pos?[]:group.relatedKeywords||[])].join('、'));
      const raw=topic.title.trim().slice(0,200);
      const title=isLabel(raw,words,[group.name],keyword)
        ?draftTitle(keyword,focus,topic.readerProblem||'',group.name||''):raw;
      const grade=report.demand?.keywords?.find((r:Row)=>r.keyword===focus)?.fit?.grade;
      const item:Article={id:index+':'+pos,groups:[index],title,
        kind:/常见问题|FAQ|问答/i.test(title)?'常见问题':pos?'专题文章':'主题指南',
        priority:grade==='A'?'高':grade==='C'?'低':'中',
        reason:[title!==raw?'编辑建议，需核对搜索需求。':'',topic.readerProblem,topic.newContentNeeded||topic.reason||topic.angle||group.reason||'围绕该搜索意图单独展开。'].filter(Boolean).join(' · ').slice(0,300),
        keywords:words.join('、').slice(0,800),included:true};
      // Shared titles or the same focus and angle should not create duplicate work.
      const same=items.findIndex(i=>!!title&&titleKey(i.title)===titleKey(title)||
        (topic.angle?.trim()&&normalize(i.keywords.split('、')[0])===normalize(focus)&&
        report.topics?.some((t:Row)=>t.title===i.title&&t.angle===topic.angle)));
      if(same<0)items.push(item);
      else {
        const merged=combine([items[same],item]);
        items[same]={...merged,keywords:merged.keywords.slice(0,800)};
      }
    });
  }
  items.push(...seriesOptions(keyword,items).slice(0,Math.max(0,50-items.length)));
  return {groups,items,current:items[0]?.id||''};
}
export function planError(plan:Plan,count:number,topic="",report:Row={}){
  const valid=(n:number)=>Number.isInteger(n)&&(count?n>=0&&n<count:n===-1);
  if(!Array.isArray(plan?.groups)||!plan.groups.length||!plan.groups.every(valid)||new Set(plan.groups).size!==plan.groups.length)return '请重新选择搜索意图';
  if(!Array.isArray(plan.items)||!plan.items.length||plan.items.length>50)return '请保留1至50篇选题';
  const titles=new Set<string>(),ids=new Set<string>();
  for(const a of plan.items){
    if(!a||typeof a.id!=='string'||!a.id||a.id.length>60||ids.has(a.id)||typeof a.included!=='boolean'||
      !Array.isArray(a.groups)||!a.groups.length||a.groups.length>plan.groups.length||!a.groups.every(n=>plan.groups.includes(n))||
      !kinds.includes(a.kind)||!priorities.includes(a.priority)||typeof a.reason!=='string'||a.reason.length>300)return '选题格式异常，请重新检查';
    ids.add(a.id);
    if(typeof a.title!=='string'||(a.included&&!normalize(a.title))||a.title.length>200)return '请填写文章标题，最多200字';
    if(typeof a.keywords!=='string'||a.keywords.length>800||!terms(a.keywords).length)return '请填写覆盖关键词，最多800字';
    if(a.included&&titles.has(normalize(a.title)))return '已选标题重复，请修改或合并选题';
    if(a.included)titles.add(normalize(a.title));
  }
  for(const a of plan.items)if(a.included){
    const {error}=titleReview(a,plan.items,topic,report);
    if(error)return '「'+a.title+'」：'+error;
  }
  if(!titles.size)return '请至少纳入一篇选题';
  if(!plan.items.some(a=>a.included&&a.id===plan.current))return '请选择本次生成Brief的文章';
  return '';
}

export function seriesOptions(keyword:string,items:Article[]):Article[]{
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
      reason:x.reason,kind:'专题文章' as const,priority:'中' as const,included:false}))
    .filter(x=>!items.some(a=>a.id===x.id));
}
