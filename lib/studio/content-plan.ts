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
    const entries=topics.length?topics:[{title:group.name||core,reason:group.reason||'暂无分组，先围绕原关键词规划一篇。'}];
    entries.forEach((topic,pos)=>{
      const title=topic.title.trim().slice(0,200);
      const focus=topic.recommendedKeyword||core;
      const words=terms([focus,core,...(pos?[]:group.relatedKeywords||[])].join('、'));
      const grade=report.demand?.keywords?.find((r:Row)=>r.keyword===focus)?.fit?.grade;
      const item:Article={id:index+':'+pos,groups:[index],title,
        kind:/常见问题|FAQ|问答/i.test(title)?'常见问题':pos?'专题文章':'主题指南',
        priority:grade==='A'?'高':grade==='C'?'低':'中',
        reason:[topic.readerProblem,topic.newContentNeeded||topic.reason||topic.angle||group.reason||'围绕该搜索意图单独展开。'].filter(Boolean).join(' · ').slice(0,300),
        keywords:words.join('、').slice(0,800),included:true};
      // Shared titles or the same focus and angle should not create duplicate work.
      const same=items.findIndex(i=>normalize(i.title)===normalize(title)||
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
export function planError(plan:Plan,count:number){
  const valid=(n:number)=>Number.isInteger(n)&&(count?n>=0&&n<count:n===-1);
  if(!Array.isArray(plan?.groups)||!plan.groups.length||!plan.groups.every(valid)||new Set(plan.groups).size!==plan.groups.length)return '请重新选择搜索意图';
  if(!Array.isArray(plan.items)||!plan.items.length||plan.items.length>50)return '请保留1至50篇选题';
  const titles=new Set<string>(),ids=new Set<string>();
  for(const a of plan.items){
    if(!a||typeof a.id!=='string'||!a.id||a.id.length>60||ids.has(a.id)||typeof a.included!=='boolean'||
      !Array.isArray(a.groups)||!a.groups.length||a.groups.length>plan.groups.length||!a.groups.every(n=>plan.groups.includes(n))||
      !kinds.includes(a.kind)||!priorities.includes(a.priority)||typeof a.reason!=='string'||a.reason.length>300)return '选题格式异常，请重新检查';
    ids.add(a.id);
    if(typeof a.title!=='string'||!normalize(a.title)||a.title.length>200)return '请填写文章标题，最多200字';
    if(typeof a.keywords!=='string'||a.keywords.length>800||!terms(a.keywords).length)return '请填写覆盖关键词，最多800字';
    if(a.included&&titles.has(normalize(a.title)))return '已选标题重复，请修改或合并选题';
    if(a.included)titles.add(normalize(a.title));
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
