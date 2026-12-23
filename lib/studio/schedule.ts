import type {Work} from './seo-board';
import {actionable,day,plus} from './schedule-dates.mjs';
import {coreDemand} from './plan-fit.mjs';

export type ScheduleRule={
  start:string;
  frequency:'weekly'|'interval';
  weekdays:number[]; // Sunday = 0; first publication is on or after start.
  interval:number;
  order:'recommended'|'original';
  skip?:boolean;
  holidays?:string[];
  excluded?:string[];
};

export function ruleIssue(rule:ScheduleRule){
  if(!rule||!day(rule.start))return '请填写有效的排期开始日期';
  if(!['weekly','interval'].includes(rule.frequency))return '请选择发布频率';
  if(!Array.isArray(rule.weekdays)||rule.weekdays.length>7||
    (rule.frequency==='weekly'&&!rule.weekdays.length)||
    rule.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)||
    new Set(rule.weekdays).size!==rule.weekdays.length)return '请按周选择发布日';
  if(!Number.isInteger(rule.interval)||rule.interval<1||rule.interval>30)return '请填写1至30天的发文间隔';
  if(!['recommended','original'].includes(rule.order))return '请选择发布顺序';
  if(rule.skip!==undefined&&typeof rule.skip!=='boolean')return '请检查节假日选项';
  for(const dates of [rule.holidays,rule.excluded]){
    if(dates!==undefined&&(!Array.isArray(dates)||dates.length>1000||!dates.every(day)))return '请核对需要避开的日期';
  }
  return '';
}

function checked(date:string){
  if(!day(date))throw Error('请使用2000至2099年之间的有效日期');
  return date;
}
const eligible=(w:Work)=>actionable(w)&&w.article.included!==false;
const movable=(w:Work)=>eligible(w)&&!w.published;

// Establish the guide before narrower articles and FAQs. Within each role,
// respect the editor's priority, business fit, then measured PC traffic.
function recommend(queue:Work[],report:Record<string,any>){
  const role={'主题指南':0,'专题文章':1,'常见问题':2};
  const priority={'高':0,'中':1,'低':2};
  const demand=new Map(queue.map(w=>[w,coreDemand(w.article,report)]));
  queue.sort((a,b)=>{
    const left=demand.get(a)!,right=demand.get(b)!;
    return role[a.article.kind]-role[b.article.kind]
      ||priority[a.article.priority]-priority[b.article.priority]
      ||right.business-left.business||right.pc-left.pc;
  });
}

// Only change date fields: the API matches each row by its original position
// and article ID. A different publication order must not reorder saved work.
export function schedule(items:Work[],rule:ScheduleRule,report:Record<string,any>={}):Work[]{
  const error=ruleIssue(rule);
  if(error)throw Error(error);
  const queue=items.filter(movable);
  if(rule.order==='recommended')recommend(queue,report);
  const blocks=new Set([...(rule.holidays||[]),...(rule.excluded||[])]);
  for(const w of items)if(eligible(w)&&w.published)blocks.add(w.date);
  const weekly=rule.frequency==='weekly';
  const dates=new Map<Work,string>();
  let next=rule.start;
  for(const item of queue){
    while(blocks.has(next)||(weekly&&!rule.weekdays.includes(new Date(next).getUTCDay()))){
      next=checked(plus(next,1));
    }
    dates.set(item,checked(next));
    next=plus(next,weekly?1:rule.interval);
  }
  return items.map(w=>dates.has(w)?{...w,date:dates.get(w)!}:w);
}

function requiredDate(items:Work[],id:string){
  const row=items.find(w=>w.article.id===id);
  if(!row||!movable(row))throw Error('只能调整已排期且尚未发布的文章');
  return checked(row.date);
}

export function moveDate(items:Work[],id:string,date:string,following=false):Work[]{
  const from=requiredDate(items,id);
  const delta=(Date.parse(checked(date))-Date.parse(from))/86400000;
  return items.map(w=>{
    if(w.article.id===id)return {...w,date};
    if(following&&movable(w)&&w.date>from)return {...w,date:checked(plus(checked(w.date),delta))};
    return w;
  });
}

export function swapDates(items:Work[],id:string,otherId:string):Work[]{
  const from=requiredDate(items,id),to=requiredDate(items,otherId);
  return items.map(w=>w.article.id===id?{...w,date:to}:w.article.id===otherId?{...w,date:from}:w);
}

// The caller supplies only other campaigns. Two unrelated series sharing a
// date should not trigger a warning unless the current series also uses it.
export function conflictDates(items:Work[],otherEvents:{date:string}[]=[]):string[]{
  const occupied=new Set(otherEvents.map(e=>e.date));
  const conflicts=new Set<string>();
  for(const w of items){
    if(!eligible(w)||!day(w.date))continue;
    if(occupied.has(w.date))conflicts.add(w.date);
    occupied.add(w.date);
  }
  return [...conflicts].sort();
}
