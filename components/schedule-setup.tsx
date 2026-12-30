import {useState} from 'react';
import {CalendarDays,ChevronDown,RotateCcw} from 'lucide-react';
import {schedule,type ScheduleRule} from '../lib/studio/schedule';
import {actionable,day,plus,today,type Board,type Work} from '../lib/studio/seo-board';
import {holidays,knownYear} from '../lib/studio/publication-days.mjs';
import {UIFeedback} from './ui-feedback';

const week=['日','一','二','三','四','五','六'];
export const sortedWork=(items:Work[])=>items.filter(actionable).sort((a,b)=>a.date.localeCompare(b.date));
export const shortDay=(date:string)=>date.slice(5).replace('-','/')+'周'+week[new Date(date).getUTCDay()];
export const dayRange=(dates:string[])=>{
 if(!dates.length)return '';
 const a=dates[0],b=dates[dates.length-1];
 return a===b?a:a+'至'+b;
};
function defaultRule(board:Board):ScheduleRule{
 const now=today();
 const saved=board.config.rule;
 const start=plus(now,(4-new Date(now).getUTCDay()+7)%7);
 if(saved)return {...saved,start:saved.start<now?now:saved.start};
 return {start,frequency:'weekly',weekdays:[4],interval:7,order:'recommended',skip:true};
}
export function ScheduleSetup({board,initial,onGenerate,onCancel}:{
 board:Board;initial?:ScheduleRule;onGenerate:(v:Board)=>void;onCancel?:()=>void
}){
 const geo=board.taskType==='GEO';
 const [rule,set]=useState<ScheduleRule>(()=>{
   const rule=initial||defaultRule(board);
   return geo?{...rule,order:'original'}:rule;
 });
 const [custom,setCustom]=useState('');
 const [showMore,expand]=useState(false);
 const weekly=rule.frequency==='weekly';
 const blocked=rule.excluded||[];
 const settings={...rule,holidays:rule.skip?holidays:[]};
 let items:Work[]=[],error='';
 try{
   if(rule.start<today()&&day(rule.start))throw Error('开始日期不能早于今天');
   items=schedule(board.items,settings,board.report);
 }catch(e){error=e instanceof Error?e.message:'请检查排期设置'}
 const queue=sortedWork(items).filter(w=>!w.published);
 const dates=queue.map(w=>w.date);
 const unknown=rule.skip&&dates.some(d=>!knownYear(d));
 const duration=dates.length?Math.floor((Date.parse(dates[dates.length-1])-Date.parse(dates[0]))/604800000)+1:0;
 function update(patch:Partial<ScheduleRule>){set({...rule,...patch})}
 function startAt(start:string){
   const auto=rule.weekdays.length===1&&day(start);
   update(auto?{start,weekdays:[new Date(start).getUTCDay()]}:{start});
 }
 function generate(){
   if(error||!queue.length)return;
   const config={...board.config,rule:{...rule,holidays:undefined},start:rule.start,interval:String(weekly?7:rule.interval)};
   onGenerate({...board,items,config});
 }
 return <section className="term-panel sb-setup" aria-label="排期设置">
  <div className="sb-grid">
   <label data-guide={geo?'geo-schedule':'seo-schedule'}>开始日期<input type="date" min={today()} max="2099-12-31" value={rule.start} onChange={e=>startAt(e.target.value)}/></label>
   <label>发布频率<span className="launch-select">
    <select value={rule.frequency} onChange={e=>update({frequency:e.target.value==='weekly'?'weekly':'interval',interval:rule.interval||7})}>
     <option value="weekly">每周</option><option value="interval">自定义间隔</option>
    </select><ChevronDown size={15}/></span></label>
   {!geo&&<label>发布顺序<span className="launch-select">
    <select value={rule.order} onChange={e=>update({order:e.target.value==='original'?'original':'recommended'})}>
     <option value="recommended">推荐顺序</option><option value="original">按内容规划顺序</option>
    </select><ChevronDown size={15}/></span></label>}
  </div>
  {geo&&<small>按已选子问题的顺序排期，先发布前置文章。可在预览中拖动改期。</small>}
  {weekly?<div className="sb-days" role="group" aria-label="每周发布日">
   <div className="sb-line"><span>发布日</span><small>每周{rule.weekdays.length}篇 · 可多选</small></div>
   <div>{[1,2,3,4,5,6,0].map(d=><button key={d} type="button" aria-pressed={rule.weekdays.includes(d)}
     onClick={()=>update({weekdays:rule.weekdays.includes(d)?rule.weekdays.filter(n=>n!==d):[...rule.weekdays,d]})}>周{week[d]}</button>)}</div>
  </div>:<label>间隔天数（1至30）<input type="number" min="1" max="30" step="1" value={rule.interval||''} onChange={e=>update({interval:Number(e.target.value)})}/></label>}
  <div className="sb-line">
   <label className="intent-choice"><input type="checkbox" checked={!!rule.skip} onChange={e=>update({skip:e.target.checked})}/>避开中国大陆节假日</label>
   <button type="button" className="sb-text" aria-expanded={showMore} onClick={()=>expand(!showMore)}>排期规则{blocked.length?' · 另避开'+blocked.length+'天':''}<ChevronDown size={15}/></button>
  </div>
  {showMore&&<div className="sb-rules">
   {rule.order==='recommended'&&<small>先排主题指南，再排专题文章和常见问题。同类按优先级、业务相关性和PC预估流量排序。</small>}
   <small>采用2026、2027年公布的放假安排。{weekly?'遇到假期，顺延至下一个选中的发布日。':'遇到假期，顺延至下一可用日期，再按间隔天数安排。'}已发布的文章不改期。</small>
   <div className="sb-line"><label>另外避开的日期<input type="date" value={custom} onChange={e=>setCustom(e.target.value)}/></label>
    <button type="button" disabled={!day(custom)||blocked.includes(custom)||blocked.length>=120} onClick={()=>{update({excluded:[...blocked,custom].sort()});setCustom('')}}>添加日期</button>
   </div>
   {!!blocked.length&&<div className="sb-line">{blocked.map(d=><button type="button" key={d} aria-label={'移除'+d} onClick={()=>update({excluded:blocked.filter(s=>s!==d)})}>{d} ×</button>)}</div>}
  </div>}
  {unknown&&<small>部分日期超出已公布的假期范围，请手动核对。</small>}
  <div className="sb-line sb-summary">
   <span role="status">{error?<UIFeedback tone="error">{error}</UIFeedback>:<>预计{dayRange(dates)}<small>{queue.length}篇 · 共{duration}周 · 确认后写入日历，不会自动发布</small></>}</span>
   {onCancel&&<button type="button" onClick={onCancel}>取消</button>}
   <button type="button" className="launch-primary" disabled={!!error||!queue.length} onClick={generate}>
    {initial?<RotateCcw size={16}/>:<CalendarDays size={16}/>}{initial?'重新生成排期':'生成排期'}
   </button>
  </div>
 </section>
}
