import {isQuoteOnly} from './campaign-intent.mjs';
import {related} from './sourcing-editorial.mjs';
import type {Article,Plan} from './content-plan';
type Row=Record<string,any>;
export type Page={title:string;url:string;excerpt:string};
export type Mode='待核对'|'新增'|'优化'|'保留';
export type Work={article:Article;mode:Mode;url:string;date:string;published:string;live:string;pv:string;uv:string;brief?:Record<string,string>};
export type Settings={factor:string;depth:string;start:string;interval:string};
export type Board={id:string;researchId:string;revision:number;keyword:string;items:Work[];config:Settings;confirmed:boolean;report:Row;support:Row[];audience:string;updated:string};
export function official(value:string){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.port||u.password||u.username||!['payoneer.cn','www.payoneer.cn'].includes(u.hostname))return '';
    u.hash='';
    for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key))u.searchParams.delete(key);
    return u.href;
  }catch{return '';}
}
const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s，。！？、,.!?]/g,'');
const words=(a:Article)=>[...new Set(a.keywords.split(/[、,，\n]/).map(clean).filter(Boolean))];
export function match(a:Article,pages:Page[]){
  const title=clean(a.title),keys=words(a).filter(k=>k.length>=2);
  const matches=related(a.title,a.keywords);
  const pool=[...pages];
  for(const x of matches)if(!pool.some(p=>p.url.replace(/\/$/,'')===x.url.slice(0,-1)))pool.push({url:x.url,title:x.question,excerpt:''});
  return pool.map(p=>{
    const t=clean(p.title),body=clean(p.excerpt);
    const hits=keys.filter(k=>t.includes(k)),other=keys.filter(k=>!hits.includes(k)&&body.includes(k));
    const exact=t===title;
    const same=matches.find(x=>x.url.slice(0,-1)===p.url.replace(/\/$/,''));
    return {...p,score:(exact?1000:0)+(same?100:0)+hits.length*5+other.length,
      reason:exact?'标题一致':same?'专题相关：'+same.name+'。核对原文后决定保留或优化。':hits.length?'标题包含：'+hits.join('、'):'正文包含：'+other.join('、')};
  }).filter(p=>p.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
}
export function seed(plan:Plan,pages:Page[]):Work[]{
  return plan.items.filter(a=>a.included).map(article=>({
    article,mode:'待核对',url:match(article,pages)[0]?.url||'',date:'',published:'',live:'',pv:'',uv:''
  }));
}
export function day(s:string){
  return /^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}
export const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export const plus=(s:string,n:number)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10);
export const actionable=(w:Work)=>w.mode==='优化'||w.mode==='新增';
export function arrange(items:Work[],config:Settings){
  const rank=['高','中','低'];
  const queue=items.filter(actionable).sort((a,b)=>rank.indexOf(a.article.priority)-rank.indexOf(b.article.priority));
  return items.map(w=>({...w,date:actionable(w)?plus(config.start,queue.indexOf(w)*Number(config.interval)):''}));
}
const numeric=(v:unknown)=>typeof v==='string'&&/^\d{1,9}(\.\d{1,6})?$/.test(v);
export function issue(items:Work[],config:Settings,confirmed:boolean){
  if(!day(config.start)||!/^([1-9]|[12]\d|30)$/.test(config.interval))return '请选择开始日期和1至30天的发文间隔';
  if(config.factor!==''&&(!numeric(config.factor)||+config.factor<=0)||config.depth!==''&&(!numeric(config.depth)||+config.depth<1))return '换算系数需大于0，人均浏览量不能低于1';
  const urls=new Set<string>();
  for(const w of items){
    if(!['待核对','新增','优化','保留'].includes(w.mode)||confirmed&&w.mode==='待核对')return '请逐篇确认新增、优化或保留';
    if(w.url&&!official(w.url)||w.live&&!official(w.live))return '请填写payoneer.cn官网的HTTPS地址';
    if(['优化','保留'].includes(w.mode)&&!w.url)return '优化或保留需要填写原页面链接';
    if(confirmed&&actionable(w)&&!day(w.date))return '请为每篇新增或优化文章选择排期';
    if(w.published&&(!day(w.published)||w.published>today()||!w.live))return '请核对实际发布日期和上线链接';
    if(w.live||w.mode==='优化'||w.mode==='保留'){
      const url=official(w.live||w.url).replace(/\/$/,'');
      if(urls.has(url))return '同一官网页面请只安排一次，避免重复计算';
      urls.add(url);
    }
    if(w.pv!==''||w.uv!==''){
      if(!w.published||!day(w.published)||plus(w.published,30)>today())return '发布满30天后再记录完整周期数据';
      if(!/^\d{1,9}$/.test(w.pv)||!/^\d{1,9}$/.test(w.uv)||+w.uv>+w.pv)return '请填写非负整数，UV不能大于PV';
    }
  }
  return '';
}

// Calibrate against a comparable cohort. Estimates have no assumed daily/monthly unit.
export function forecast(items:Work[],report:Row,config:Settings,topic=report.campaign?.topic||report.keyword){
  const data=new Map<string,{pc:number|null;mobile:number|null}>();
  function read(v:unknown){
    if(typeof v!=='number'&&typeof v!=='string'||String(v).trim()==='')return null;
    return Number.isFinite(+v)&&+v>=0?+v:null;
  }
  function add(k:string,p:unknown,m:unknown){
    if(!k)return;
    const prev=data.get(clean(k));
    data.set(clean(k),{pc:prev?.pc??read(p),mobile:prev?.mobile??read(m)});
  }
  for(const g of report.keywordClusters||[])for(const r of g.keywordData||[])add(r.keyword,r.pcEstimate,r.mobileEstimate);
  for(const r of report.demand?.keywords||[])for(const d of [r.metrics?.baidutrafficwords,r.metrics?.longkeyword])add(r.keyword,d?.pcSearchVolume,d?.mobileSearchVolume);
  const used=new Set<string>();
  const calibrated=numeric(config.factor)&&+config.factor>0;
  const rows=items.map(w=>{
    const keys=words(w.article).filter(k=>!isQuoteOnly(k,topic)),unique=keys.filter(k=>!used.has(k));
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
