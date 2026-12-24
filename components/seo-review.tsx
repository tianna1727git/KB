'use client';
import {useMemo,useState,useEffect,useRef} from 'react';
import {Check,ChevronDown,ArrowUpRight} from 'lucide-react';
import {today,official,type Board,type Work} from '../lib/studio/seo-board';
import {opportunityRows,categoryLabels} from '../lib/studio/seo-opportunities.mjs';
import {noData,seoMetric,seoText} from './seo-display';
import {backlinkTasks,hasReviewData,parseReviewId,reviewCalibration,reviewEvents,reviewIssue,reviewOutcome,reviewTargets,reviewWindows} from '../lib/studio/seo-review.mjs';
import './seo-review.css';

type Props={
  board: Board;
  onChange:(work:Work,changes:Partial<Work>)=>void;
  focus?:string;
  onSave?:()=>void;
};
type Target=ReturnType<typeof reviewTargets>[number];
const metrics=[['rank','主词平均排名'],['clicks','自然点击'],['uv','自然UV'],['conversions','转化数'],['pv','自然PV']] as const;
const format=(value?:string|number|null)=>value==null||value===''?noData:seoMetric(Number(value));

function ReviewRow({board,work,target,onChange,onSave,focus,now}:Props & {work:Work;target:Target;now:string}){
  const windows=reviewWindows(work,now);
  const checks=backlinkTasks(work,board.items);
  const todo=checks.filter(v=>v.url&&!v.completed);
  const due=windows.filter(v=>v.ready&&!v.completed);
  const next=due[0]||windows.find(v=>!v.ready);
  const [period,choose]=useState(next?.period||(windows.length?90:30));
  const [publication,showPublication]=useState(!work.published||!work.live);
  const selection=windows.find(v=>v.period===period) || next;
  const [open,toggle]=useState(!!focus);
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const from=parseReviewId(focus);
    if(!from)return;
    toggle(true);
    if(from.period)choose(from.period);
    const id=requestAnimationFrame(()=>ref.current?.scrollIntoView({block:'start'}));
    return ()=>cancelAnimationFrame(id);
  },[focus]);
  const locked=hasReviewData(work);
  const outcome=selection && reviewOutcome(target,selection.values);
  const problem=reviewIssue(work,now);
  const editable=!!official(work.live)&&windows.length>0;
  function change(name:string,value:string){
    if(!selection)return;
    const row:Record<string,string>={...selection.values,[name]:value};
    // Fold the original one-period data into the new shape on first edit.
    // Empty periods are removed so a cleared review can be rescheduled.
    const reviews={...work.reviews};
    if(Object.values(row).some(Boolean))reviews[selection.period]=row;
    else delete reviews[selection.period];
    onChange(work,selection.period===30?{reviews,pv:'',uv:''}:{reviews});
  }
  function check(i:number,done:boolean){
    const links={...work.reviews?.links};
    if(done)links[i]='1';else delete links[i];
    onChange(work,{reviews:{...work.reviews,links}});
  }
  const latest=windows.filter(w=>w.completed).at(-1);
  const summary=!work.published?'登记发布':todo.length?'待补内链'+todo.length:due.length?'待复盘'+due.length:next?next.date+'复盘':'已复盘';
  return <div className="sr-article" ref={ref} data-active={open}>
    <button type="button" className="sr-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      <span>{work.article.title}<small>{work.published?'发布'+work.published:'计划'+work.date}
        {latest&&' · 第'+latest.period+'天UV'+format(latest.values.uv)}</small></span>
      <span>{summary}</span><ChevronDown aria-hidden size={16}/>
    </button>
    {open&&<div className="sr-content">
      <button type="button" aria-expanded={publication} className="sb-text" onClick={()=>showPublication(!publication)}>
        上线信息<ChevronDown size={14}/>
      </button>
      {publication&&<><div className="sr-publication">
        <label>上线链接<input type="url" readOnly={locked} value={work.live} placeholder={work.url||'https://www.payoneer.cn/…'}
          onChange={e=>onChange(work,{live:e.target.value})}/></label>
        <label>实际发布日期<input type="date" readOnly={locked} max={now} value={work.published} onChange={e=>onChange(work,{published:e.target.value})}/></label>
      </div>
      {work.url&&!work.live&&!locked&&<button type="button" className="sb-text" onClick={()=>onChange(work,{live:work.url})}>沿用原页面链接</button>}
      {locked&&<small>如需修改上线信息，请先清空复盘数据和内链勾选并保存。</small>}</>}
      {editable&&checks.length>0&&<div className="sr-links">
        <span>补充内链 · {checks.filter(v=>v.completed).length}/{checks.length}</span>
        <small>在下列页面添加指向本篇的链接，建议锚文本「{target.primary||work.article.title}」。</small>
        {checks.map(v=><div className="sb-line" key={v.index}>
          <label className="intent-choice"><input type="checkbox" disabled={!v.url} checked={v.completed} onChange={e=>check(v.index,e.target.checked)}/>
            {v.title}</label>
          {v.url?<a href={v.url} target="_blank" rel="noopener noreferrer">打开页面<ArrowUpRight size={14}/></a>:<small>待对方上线</small>}
        </div>)}
      </div>}
      {editable&&selection&&<div className="sr-performance">
        <div className="term-filters" role="group" aria-label="复盘周期">
          {windows.map(w=><button type="button" key={w.period} aria-pressed={selection.period===w.period}
            onClick={()=>choose(w.period)}>{w.completed&&<Check size={14}/>}<span>第{w.period}天</span><span>{w.status}</span></button>)}
        </div>
        <small>百度自然搜索 · {selection.start}至{selection.end}{!selection.ready&&<span> · {selection.date}起可录入</span>}</small>
        <div className="sr-target">
          <span>主词 · {seoText(target.primary)||noData}{target.target&&'（目标'+target.target+'）'}</span>
          <span>预计点击{format(target.forecastClicks)}</span>
          <span>预计UV{format(target.forecastUV)}</span>
          <span>达标UV{format(target.targetUV)}</span>
        </div>
        {target.months.length>1&&<small>关键词跨月，暂不合计。请按单月对照。</small>}
        {(!!target.shared||!!target.missing)&&<small>可预测{target.measured}词 · 缺少数据{target.missing}词 · 已分配给其他页面{target.shared}词</small>}
        {selection.ready&&<>
          <div className="sr-metrics">
            {metrics.map(([key,label])=><label key={key}>{label}
              <input type="text" inputMode={key==='rank'?'decimal':'numeric'} maxLength={key==='rank'?8:9}
                value={selection.values[key]||''} placeholder={key==='uv'?'填写后完成':'选填'}
                onChange={e=>change(key,e.target.value.trim())}/>
            </label>)}
          </div>
          {problem?<small role="alert">{problem}</small>:outcome&&<>
            <div className="sr-results" aria-live="polite">
              {outcome.rankMet!=null&&<span>排名{outcome.rankMet?'已达标':'未达标'}</span>}
              {outcome.delta!=null&&<span>UV较预估{outcome.delta>0?'+':''}{format(outcome.delta)}</span>}
              {outcome.completion!=null&&<span>UV达成{outcome.completion}%</span>}
              {outcome.conversion!=null&&<span>转化/UV{outcome.conversion}%</span>}
              {outcome.visitors!=null&&<span>UV/点击{outcome.visitors}%</span>}
            </div>
            {outcome.advice&&<small>{outcome.advice}</small>}
          </>}
        </>}
        {windows.some(w=>w.completed)&&<details><summary>查看各期表现<ChevronDown size={14}/></summary><div className="sr-history">
          <table aria-label="每30天复盘对比"><thead><tr><th>周期</th><th>主词排名</th><th>点击</th><th>UV</th><th>转化</th></tr></thead>
            <tbody>{windows.filter(w=>w.ready).map(w=><tr key={w.period}><td>{w.period}天</td>
              {['rank','clicks','uv','conversions'].map(k=><td key={k}>{format(w.values[k])}</td>)}
            </tr>)}</tbody></table>
        </div></details>}
      </div>}
      {onSave&&<button type="button" className="launch-primary" onClick={onSave}>保存修改</button>}
    </div>}
  </div>;
}

export function SeoReview(props:Props){
  const {board,focus}=props;
  const now=today();
  const rows=useMemo(()=>opportunityRows(board.report),[board.report]);
  const targets=reviewTargets(board.items,rows);
  const events=reviewEvents(board,now);
  const cohorts=reviewCalibration(board.items,targets,now);
  const active=board.items.map((work,index)=>({work,target:targets[index]})).filter(({work})=>work.mode==='新增'||work.mode==='优化');
  const published=active.filter(({work})=>work.published).length;
  const due=events.filter(e=>!e.completed&&e.date<=now).length;
  const selected=parseReviewId(focus);
  return <section className="sr-review" aria-label="SEO发布与复盘">
    <div className="sb-line"><span>已发布{published}/{active.length}篇 · 到期任务{due}</span>
      <small>登记上线后，自动安排第30、60、90天复盘。</small>
    </div>
    {cohorts.length>0&&<details className="sr-calibration">
      <summary>校准参考 · UV/点击<ChevronDown size={14}/></summary>
      {cohorts.map(c=><div className="sb-line" key={c.category}>
        <span>{categoryLabels[c.category as keyof typeof categoryLabels]} · {c.pages}页 · {c.count}个周期</span>
        <span>预设{c.expected}% · 实际{c.rate}%</span>
        <small>{c.rate>100?'请核对点击与UV口径':c.pages<2?'建议积累更多同类页面':'可在设置中复核参数'}</small>
      </div>)}
      <small>仅统计同类词、数据完整的页面，按点击量加权。历史预估保持不变。</small>
    </details>}
    <div className="sr-rows">{active.map(({work,target})=><ReviewRow key={work.article.id} {...props}
      work={work} target={target} now={now} focus={selected?.id===work.article.id?focus:undefined}/>)}</div>
    {board.items.filter(w=>w.mode==='保留').map(w=><a key={w.article.id} href={official(w.url)} target="_blank" rel="noopener noreferrer">
      保留 · {w.article.title}<ArrowUpRight size={14}/></a>)}
  </section>;
}
