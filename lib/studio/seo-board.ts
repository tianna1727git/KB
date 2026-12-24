import {reviewIssue} from './seo-review.mjs';
import {publicReferenceURL} from './usage-scope.mjs';
import {invalidCore,key} from './campaign.mjs';
import {opportunities} from './plan-fit.mjs';
import {day,plus,actionable} from './schedule-dates.mjs';
export {day,plus,actionable};
import {canonical,official,matchPages,siteReview} from './site-review.mjs';
export {official,siteReview};
import type {Article,Plan} from './content-plan';
type Row=Record<string,any>;
export type Page={title:string;url:string;excerpt:string};
export type Mode='待核对'|'新增'|'优化'|'保留';
export type Work={article:Article;mode:Mode;url:string;date:string;published:string;live:string;pv:string;uv:string;reviews?:Record<string,Record<string,string>>;brief?:Record<string,string>};
export type Settings={factor:string;depth:string;start:string;interval:string;rule?:import('./schedule').ScheduleRule};
export type Board={taskType?:'SEO'|'GEO';id:string;researchId:string;revision:number;keyword:string;items:Work[];config:Settings;confirmed:boolean;report:Row;support:Row[];audience:string;updated:string};
const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s，。！？、,.!?]/g,'');
export function match(a:Article,pages:Page[],keyword=''){
  return matchPages(a,pages,keyword);
}
export function seed(plan:Plan,pages:Page[],keyword=''):Work[]{
  return plan.items.filter(a=>a.included).map(article=>{
    const review=siteReview(article,pages,keyword);
    const mode=article.placement?.mode??'待核对';
    return {article,mode,url:article.placement?.url??(review.status==='covered'?review.page?.url||'':''),date:'',published:'',live:'',pv:'',uv:''};
  });
}
export function pageIssue(items:Work[],pages:Page[],keyword:string){
  const duplicate=items.find(w=>w.mode==='新增'&&siteReview(w.article,pages,keyword).status==='covered');
  return duplicate?'「'+duplicate.article.title+'」官网已有相同内容，请选择优化或保留':'';
}
export const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export function arrange(items:Work[],config:Settings){
  const rank=['高','中','低'];
  const queue=items.filter(actionable).sort((a,b)=>rank.indexOf(a.article.priority)-rank.indexOf(b.article.priority));
  return items.map(w=>({...w,date:actionable(w)?plus(config.start,queue.indexOf(w)*Number(config.interval)):''}));
}
const numeric=(v:unknown)=>typeof v==='string'&&/^\d{1,9}(\.\d{1,6})?$/.test(v);
export function publishedURL(value:string){
  try{return publicReferenceURL(value)}catch{return ''}
}
// Date-only publishing: a prerequisite needs a strictly earlier release day.
export function dependencyIssue(items:Work[]){
  const dates=new Map(items.map(w=>[w.article.id,w]));
  for(const w of items){
    if(!w.article.geo)continue;
    for(const id of w.article.geo.dependsOn){
      const before=dates.get(id);
      if(!before)continue; // An already covered question has no new task.
      if((before.published||before.date)>=(w.published||w.date))
        return '请先发布「'+before.article.title+'」，再安排「'+w.article.title+'」。';
    }
  }
  return '';
}
export function issue(items:Work[],config:Settings,confirmed:boolean){
  if(!day(config.start)||!/^([1-9]|[12]\d|30)$/.test(config.interval))return '请选择开始日期和1至30天的发文间隔';
  if(config.factor!==''&&(!numeric(config.factor)||+config.factor<=0)||config.depth!==''&&(!numeric(config.depth)||+config.depth<1))return '换算系数需大于0，人均浏览量不能低于1';
  const urls=new Set<string>();
  for(const w of items){
    if(!['待核对','新增','优化','保留'].includes(w.mode)||confirmed&&w.mode==='待核对')return '请逐篇确认新增、优化或保留';
    if(!w.article.geo){
      const invalid=reviewIssue(w,today());
      if(invalid)return invalid;
    }
    const link=w.article.geo?publishedURL:official;
    if(w.url&&!link(w.url)||w.live&&!link(w.live))return w.article.geo?'请填写公开文章的 HTTPS 地址':'请填写payoneer.cn官网的HTTPS地址';
    if(['优化','保留'].includes(w.mode)&&!w.url)return '优化或保留需要填写原页面链接';
    if(confirmed&&actionable(w)&&!day(w.date))return '请为每篇新增或优化文章选择排期';
    if(w.published&&(!day(w.published)||w.published>today()||!w.live))return '请核对实际发布日期和上线链接';
    if(w.live||w.mode==='优化'||w.mode==='保留'){
      const url=canonical(link(w.live||w.url));
      if(urls.has(url))return '同一页面请只安排一次，避免重复计算';
      urls.add(url);
    }
    if(w.pv!==''||w.uv!==''){
      if(!w.published||!day(w.published)||plus(w.published,30)>today())return '发布满30天后再记录完整周期数据';
      if(!/^\d{1,9}$/.test(w.pv)||!/^\d{1,9}$/.test(w.uv)||+w.uv>+w.pv)return '请填写非负整数，UV不能大于PV';
    }
  }
  return confirmed?dependencyIssue(items):'';
}

// Calibrate against a comparable cohort. Estimates have no assumed daily/monthly unit.
export function forecast(items:Work[],report:Row,config:Settings,topic=report.campaign?.topic||report.keyword){
  const data=new Map<string,{pc:number|null;mobile:number|null}>();
  const measures=report.campaign?.clusters?.length?opportunities(report):null;
  const termKey:(word:string)=>string=measures?key:clean;
  function read(v:unknown){
    if(typeof v!=='number'&&typeof v!=='string'||String(v).trim()==='')return null;
    return Number.isFinite(+v)&&+v>=0?+v:null;
  }
  function add(k:string,p:unknown,m:unknown){
    if(!k)return;
    const prev=data.get(termKey(k));
    data.set(termKey(k),{pc:prev?.pc??read(p),mobile:prev?.mobile??read(m)});
  }
  for(const g of report.keywordClusters||[])for(const r of g.keywordData||[])add(r.keyword,r.pcEstimate,r.mobileEstimate);
  for(const r of report.demand?.keywords||[])for(const d of [r.metrics?.baidutrafficwords,r.metrics?.longkeyword])add(r.keyword,d?.pcSearchVolume,d?.mobileSearchVolume);
  const used=new Set<string>();
  const calibrated=numeric(config.factor)&&+config.factor>0;
  const rows=items.map(w=>{
    const words=[...new Set(w.article.keywords.split(/[、,，\n]/).map(termKey))];
    const keys=words.filter(k=>k&&!invalidCore(k,topic)&&(!measures||measures.get(k)?.selected));
    const unique=keys.filter(k=>!used.has(k));
    unique.forEach(k=>used.add(k));
    let pc=0,mobile=0,count=0;
    for(const key of unique){
      const d=data.get(key);
      if(d&&d.pc!==null&&d.mobile!==null){pc+=d.pc;mobile+=d.mobile;count++;}
    }
    const pv=count&&calibrated?Math.round((pc+mobile)*+config.factor):null;
    return {pc,mobile,count,missing:unique.length-count,shared:keys.length-unique.length,pv,
      uv:pv!==null&&numeric(config.depth)&&+config.depth>=1?Math.round(pv/+config.depth):null};
  });
  const pv=rows.some(r=>r.pv!==null)?rows.reduce((n,r)=>n+(r.pv??0),0):null;
  return {rows,pv,uv:pv!==null&&numeric(config.depth)&&+config.depth>=1?Math.round(pv/+config.depth):null,
    missing:rows.reduce((n,r)=>n+r.missing,0),total:used.size};
}
