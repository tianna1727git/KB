'use client';
import {noData,seoMetric,seoText} from './seo-display';
import {useEffect,useId,useRef,useState} from 'react';
import {INSIGHT_DAYS} from '../lib/studio/insights-policy.mjs';
import {CircleHelp, ArrowUp, ArrowLeft, Bookmark, Plus, LoaderCircle, ChevronDown, Square, ArrowRight, Search, Sparkles, X} from 'lucide-react';
import './seo-launch-dialog.css';
import {SeoBoard} from './seo-board';
import type {Board} from '../lib/studio/seo-board';
import {SeoOpportunities} from './seo-opportunities';
import {ManualVolumes} from './manual-volumes';
import {parseManualVolumes} from '../lib/studio/manual-volumes.mjs';
import {normalizedKeyword} from '../lib/studio/seo-keywords.mjs';
import {opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {SiteAudit} from './plan-placement';
import {PlanEditor} from './seo-plan-editor';
import {invalidCore} from '../lib/studio/campaign.mjs';
import {clusterScope,expandClusterTerms,maxClusters,maxCandidates,queryKey,selectClusters} from '../lib/studio/cluster-selection.mjs';
import {queryIntentKey} from '../lib/studio/research-clusters.mjs';
import {SeoClusterList,SeoKeywordRouting,priorityTerms,type ClusterChoice,type KeywordRouting,type RoutingTerm} from './seo-cluster-list';
import {readerLabel} from '../lib/studio/article-reader.mjs';
import {rankIntents} from '../lib/studio/intent-ranking.mjs';
import {insightAddress} from '../lib/studio/source-scope.mjs';
import {IntentScore} from './intent-score';
import {placementFor,preparePlan,propose,planError,type Plan} from '../lib/studio/content-plan';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {spring} from './sidebar-springs';
import {GeoFlow,type GeoDraft} from './geo-flow';
import {UIFeedback} from './ui-feedback';

function TopicHelp(){
  const [open,setOpen]=useState(false);
  return <div className="topic-help">
    <div className="prompt-question">想为哪个Campaign规划系列内容？
      <button type="button" className="topic-help-toggle" aria-label="关键词簇推荐说明"
        aria-expanded={open} aria-controls="topic-help-text" onClick={()=>setOpen(!open)}>
        <CircleHelp size={16} aria-hidden="true"/>
      </button>
    </div>
    <div className="topic-help-text" id="topic-help-text" hidden={!open}>根据Campaign和目标读者推荐关键词簇，用户确认业务方向和具体关键词后，开始关键词数据分析。</div>
  </div>;
}

function SelectFrame({children}:{children:React.ReactNode}){
  return <span className="launch-select">{children}<ChevronDown size={16} aria-hidden="true"/></span>;
}

type Row = Record<string,any>;
const researchServices=(data:Row)=>({baiduMarketing:!!data.baiduMarketing,chinazEnabled:!!data.chinazEnabled,rankEnabled:!!data.rankEnabled});
const thisMonth=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,7);
const canPlanKeyword=(r:Row)=>!r.filtered&&!r.reviewOnly&&r.planningEligible!==false;
const selectedClusters=(rows:ClusterChoice[])=>rows.filter(r=>r.picked.length)
  .map(({name,scenario,picked})=>({name,scenario,terms:picked}));

// A pasted term follows the same review rules as the inline assignment button.
// A pending term without any eligible destination can still be placed manually.
function checkPlacement(routing:KeywordRouting|undefined,term:string,name:string){
  if(!routing)return;
  const id=queryIntentKey(term);
  const filtered=routing.filtered.find(t=>queryIntentKey(t.keyword)===id);
  if(filtered&&!filtered.targets?.length)throw Error('「'+term+'」'+filtered.reason);
  const review=filtered||routing.pending.find(t=>queryIntentKey(t.keyword)===id);
  if(review?.targets?.length&&!review.targets.includes(name))
    throw Error('「'+term+'」请加入推荐的目标簇：'+review.targets.join('、')+'。');
}

// A pair of distinct clusters may have the same subset of priority terms.
// Keep the first valid selection and leave any overlap available to adjust.
function addPriorityTerms(rows:ClusterChoice[],topic:string,brand?:Row){
  const next=[...rows];
  let skipped=0;
  rows.forEach((row,index)=>{
    const priority=priorityTerms(row);
    const picked=row.terms.filter(t=>row.picked.includes(t)||priority.includes(t));
    if(picked.length===row.picked.length)return;
    next[index]={...row,picked};
    try{selectClusters(selectedClusters(next),topic,brand)}
    catch{next[index]=row;skipped++}
  });
  return {next,skipped};
}
type Reader = {id:string;name:string;title:string};
function usePicker(trigger:React.RefObject<HTMLButtonElement|null>){
  const id=useId(),panel=useRef<HTMLDivElement>(null);
  // Fit the top-layer picker to either the scrolling modal or the research workspace.
  useEffect(()=>{
    const menu=panel.current!,button=trigger.current!;
    function position(){
      const {left,width,top,bottom}=button.getBoundingClientRect();
      const below=window.innerHeight-bottom-16,above=top-16;
      const up=below<424&&above>below;
      Object.assign(menu.style,{left:left+'px',width:width+'px',maxHeight:Math.min(424,up?above:below)+'px',
        top:up?'auto':bottom+6+'px',bottom:up?window.innerHeight-top+6+'px':'auto'});
    }
    const resize=new ResizeObserver(position);
    resize.observe(button);
    const onScroll=(event:Event)=>{if(menu.matches(':popover-open')&&!menu.contains(event.target as Node))position();};
    menu.addEventListener('beforetoggle',position);
    window.addEventListener('resize',position);
    document.addEventListener('scroll',onScroll,true);
    return ()=>{
      resize.disconnect();
      menu.removeEventListener('beforetoggle',position);
      window.removeEventListener('resize',position);
      document.removeEventListener('scroll',onScroll,true);
    };
  },[trigger]);
  return {id,panel};
}
type ReferenceSource={id:string;name:string;type:string;canCite?:boolean};
const articleKey=(a:Row)=>insightAddress(a.url)?.href||a.url||a.id;
const supportsGuides=(s:ReferenceSource)=>s.type==='website'||s.type==='faq';
function SourcePicker({options,selected,onChange}:{
  options:ReferenceSource[];selected:string[];onChange:(ids:string[])=>void;
}){
  const trigger=useRef<HTMLButtonElement>(null);
  const {id,panel}=usePicker(trigger);
  const [draft,setDraft]=useState<string[]>([]);
  const names=options.filter(s=>selected.includes(s.id)).map(s=>s.name).join('、');
  const all=options.length>0&&draft.length===options.length;
  function close(apply:boolean){
    panel.current?.hidePopover();
    trigger.current?.focus();
    if(apply)onChange(options.filter(s=>draft.includes(s.id)).map(s=>s.id));
  }
  return <div className="reader-picker source-picker">
    <label htmlFor={id+'-trigger'}>1. 选择信源（可多选）</label>
    <button type="button" id={id+'-trigger'} className="reader-trigger" ref={trigger} popoverTarget={id} aria-describedby={id+'-selection'}
      disabled={!options.length} title={names||undefined} onClick={()=>setDraft(selected)}>
      <span id={id+'-selection'}>{names||'请选择信源'}</span>
      {selected.length>1&&<small>已选{selected.length}个</small>}<ChevronDown size={16} aria-hidden="true"/>
    </button>
    <div id={id} ref={panel} popover="auto" className="reader-options" role="group" aria-label="选择参考信源"
      onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();close(true);}}}>
      <div className="reader-bulk">
        <label><input type="checkbox" checked={all} ref={el=>{if(el)el.indeterminate=!!draft.length&&!all;}}
          onChange={()=>setDraft(all?[]:options.map(s=>s.id))}/>{all?'取消全选':'全选'}</label>
        <small aria-live="polite">已选{draft.length}/{options.length}</small>
      </div>
      <div className="source-choice-list">{options.map(s=><label key={s.id}>
        <input type="checkbox" checked={draft.includes(s.id)}
          onChange={e=>setDraft(e.target.checked?[...draft,s.id]:draft.filter(x=>x!==s.id))}/>
        <span>{s.name}</span><small>{s.canCite?'可核验后引用':'仅供学习'}</small>
      </label>)}</div>
      <div className="source-choice-actions">
        <button type="button" onClick={()=>close(false)}>取消</button>
        <button type="button" className="launch-primary" onClick={()=>close(true)}>确定</button>
      </div>
    </div>
  </div>;
}
function ReaderPicker({options,selected,onChange,trigger,invalid,disabled,guide}:{
  options:Reader[];selected:Reader[];onChange:(ids:string[])=>void;
  trigger:React.RefObject<HTMLButtonElement|null>;invalid:boolean;disabled:boolean;guide?:string;
}){
  const {id,panel}=usePicker(trigger);
  const allSelected=options.length>0&&selected.length===options.length;
  const labels=selected.map(readerLabel).join('、');
  return <div className="reader-picker" onBlur={e=>{
    // Clicking a label briefly moves focus to the dialog before its checkbox.
    if(e.relatedTarget&&!(e.relatedTarget instanceof HTMLDialogElement)&&!e.currentTarget.contains(e.relatedTarget))panel.current?.hidePopover();
  }}>
    <button type="button" className="reader-trigger" ref={trigger} popoverTarget={id}
      data-guide={guide} data-guide-text="选出文章要帮助的读者，可多选。"
      aria-label={'目标读者（可多选）'+(labels?'，已选'+selected.length+'类：'+labels:'')} title={labels||undefined}
      aria-invalid={invalid} aria-describedby={invalid?'persona-error':undefined} disabled={disabled||!options.length}>
      <span>{selected.length>1?selected.map(p=>p.title).join('、'):labels||'选择目标读者（可多选）'}</span>
      {selected.length>1&&<small>已选{selected.length}类</small>}<ChevronDown size={16} aria-hidden="true"/>
    </button>
    <div id={id} ref={panel} popover="auto" className="reader-options" role="group" aria-label="目标读者（可多选）"
      onKeyDown={e=>{
        if(e.key==='Enter'){e.preventDefault();panel.current?.hidePopover();trigger.current?.focus();}
      }}>
      <div className="reader-bulk">
        <label>
          <input type="checkbox" disabled={disabled||!options.length} checked={allSelected}
            ref={el=>{if(el)el.indeterminate=selected.length>0&&!allSelected}}
            onChange={()=>onChange(allSelected?[]:options.map(p=>p.id))}/>
          {allSelected?'取消全选':'全选'}
        </label>
        <small aria-live="polite">已选{selected.length}/{options.length}</small>
      </div>
      {options.map(p=><label key={p.id}>
        <input type="checkbox" checked={selected.includes(p)} disabled={disabled}
          onChange={e=>onChange(options.filter(option=>option===p?e.target.checked:selected.includes(option)).map(option=>option.id))}/>
        <span>{p.title}<small>{p.name}</small></span>
      </label>)}
    </div>
  </div>;
}
type Props = {onHelp?:()=>void;calendarTarget?:{board:string;item?:string};onOpenTask?:(id:string)=>void;onScheduleChange?:()=>void;calendarOnly?:boolean;leaveGuard?:{current:(()=>boolean)|null};draft?:GeoDraft;onGeoSettings:(draft:GeoDraft)=>void;request:(path:string,body?:Row,signal?:AbortSignal)=>Promise<Row>;modelReady:boolean;onTask:(task:Row)=>void;onClose:()=>void};
const promptMotion = {
  '--prompt-height': spring(420,34),
  '--prompt-status': spring(380,30),
  '--prompt-icon': spring(520,30),
} as React.CSSProperties;
const researchSteps = [
  ['seeds','关键词簇'], ['analysis','关键词研究'], ['intent','搜索意图'], ['sources','官网与素材'], ['plan','内容规划'], ['board','发布排期']
] as const;
const manualSteps=[researchSteps[0],['volumes','月均搜索量'],...researchSteps.slice(1)] as const;
const progressMotion = {
  '--progress-line':spring(160,22), '--progress-fill':spring(260,24),
  '--progress-check':spring(140,20), '--progress-pop':spring(500,14),
  '--progress-active':spring(300,26),
} as React.CSSProperties;

const headings = {
  volumes:'批量查询月均搜索量',
  type:'选择任务类型', geo:'GEO内容研究', origin:'从哪里开始？', saved:'选择Saved Insights',
  seeds:'选择要研究的关键词簇', brief:'新建SEO任务', pending:'分析关键词', analysis:'研究并选择关键词', intent:'确认搜索意图', sources:'核对官网与素材', plan:'规划主题内容', board:'发布排期'
};
type Step = keyof typeof headings;

type LaunchOption = {
  name:string; description:string; icon:typeof Search; onChoose:()=>void;
  disabled?:boolean; count?:number; guide?:string; hint?:string;
};

function LaunchChoices({options}:{options:[LaunchOption,LaunchOption]}){
  const [hover,setHover]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const active=hover??focus;
  return <div className="launch-types" data-side={active} onPointerLeave={()=>setHover(null)}>
    <span className="launch-type-ink" aria-hidden="true"/>
    {options.map(({name,description,icon:Icon,onChoose,disabled,count,guide,hint},i)=>
      <button key={name} data-guide={guide} data-guide-text={hint} type="button" disabled={disabled} data-lit={active===i} aria-label={name}
        aria-description={count===undefined?description:description+'，共'+count+'条'}
        onPointerMove={()=>setHover(disabled?null:i)} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)}
        onKeyDown={()=>setHover(null)} onClick={onChoose}>
        <Icon size={18} aria-hidden="true"/><ArrowRight className="launch-type-arrow" size={16} aria-hidden="true"/>
        <strong>{name}</strong><small aria-live="polite">{description}{count!==undefined&&<span className="inna-count">{count}</span>}</small>
      </button>)}
  </div>;
}

const savedDate=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Shanghai'});

function Highlight({text,terms}:{text:string;terms:string[]}){
  if(!terms.length)return <>{text}</>;
  const escaped=[...terms].sort((a,b)=>b.length-a.length).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  return <>{text.split(new RegExp('('+escaped.join('|')+')','gi')).map((part,i)=>i%2?<mark key={i}>{part}</mark>:part)}</>;
}
function SourceResult({article:a}:{article:Row}){
  const types:Record<string,string>={website:a.isOwned?'官网':'网站或栏目',rss:'RSS/Atom',faq:'FAQ'};
  const terms:string[]=a.matched||[];
  const time=Date.parse(a.publishedAt);
  const published=Number.isFinite(time)?new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(time)+'（北京时间）':'未提供';
  return <details className="launch-source"><summary>
    <span className="launch-source-title"><Highlight text={a.title||'无标题'} terms={terms}/></span>
    <small>{[types[a.sourceType]||'其他信源',a.sourceName||'来源名称未提供',a.insightUsage,'发布时间：'+published,...(a.snapshotDate?['官网正文快照 · '+a.snapshotDate]:[])].filter(Boolean).join(' · ')}</small>
  </summary>
  {a.matchEvidence&&<blockquote>命中原文 · <Highlight text={a.matchEvidence} terms={terms}/></blockquote>}
  {a.content||a.body?<p><Highlight text={a.content||a.body} terms={terms}/></p>:a.excerpt&&<p>摘要 · <Highlight text={a.excerpt} terms={terms}/></p>}
  {a.url&&<a href={a.url} target="_blank" rel="noreferrer">打开原文</a>}</details>;
}

function ChunkPicker({chunks,selected,change,recheck,guide}:{guide?:string,chunks:Row[],selected:string[],change:(ids:string[])=>void,recheck:()=>void}){
  const [query,setQuery]=useState(''),[only,setOnly]=useState(false);
  const visible=chunks.filter(c=>(!only||selected.includes(c.id))&&[c.title,c.sourceName,c.excerpt].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const visibleIds=visible.map(c=>c.id);
  const all=visible.length>0&&visible.every(c=>selected.includes(c.id));
  return <section className="term-panel evidence-picker">
    <div className="term-heading"><strong data-guide={guide} data-guide-text={!chunks.length?'暂未找到依据，请补充相关资料再重新检查。':!selected.length?'至少勾选一条能支持文章内容的知识切片。':undefined}>品牌知识依据<span>已选{selected.length}/{chunks.length}</span></strong>
      <button type="button" onClick={recheck}>重新检查</button></div>
    <div className="evidence-tools">
      <input type="search" aria-label="搜索知识切片" placeholder="搜索标题、来源或内容" value={query} onChange={e=>setQuery(e.target.value)}/>
      <button type="button" aria-pressed={only} onClick={()=>setOnly(!only)}>只看已选</button>
      <button type="button" disabled={!visible.length} onClick={()=>change(all?selected.filter(id=>!visibleIds.includes(id)):[...new Set([...selected,...visibleIds])])}>{all?'取消选中当前结果':'全选当前结果'}</button>
    </div>
    <small>至少选择一条作为写作依据。点击标题展开内容。</small>
    {!visible.length&&<p>{chunks.length?'没有符合筛选条件的切片。':'没有匹配当前关键词的可用切片。请返回调整关键词，或补充相关资料后重新检查。'}</p>}
    {!!visible.length&&<div className="evidence-list">{visible.map(c=><div key={c.id} className="evidence-row">
      <input type="checkbox" aria-label={'选用'+c.title} checked={selected.includes(c.id)} onChange={e=>change(e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/>
      <details><summary><span>{c.title}{c.matchReason&&<small className="chunk-match">{c.matchReason}</small>}</span><ChevronDown size={16} aria-hidden="true"/></summary>
        <small>{c.sourceName}</small><p>{c.excerpt}</p>
      </details></div>)}</div>}
  </section>;
}

const fitLabels:Record<string,string>={A:'核心业务词',B:'场景相关词',C:'间接相关',D:'泛词',E:'无关词'};
function IntentGroup({result,active,choose}:{result:Row,active:boolean,choose:()=>void}){
  const {group,score,product,reason,source,gap,useMonthly}=result;
  const evidence:Row[]=result.evidence;
  const fmt=(v:number|null)=>seoMetric(v,1);
  const relevanceStyle=useMonthly?{textAlign:'left' as const,width:'auto',whiteSpace:'normal' as const}:undefined;
  return <section className="term-panel intent-group">
    <div className="intent-head">
      <label className="intent-choice"><input type="checkbox" name="seo-intent" disabled={result.excluded} checked={active} onChange={choose}/><span>{seoText(group.name||group.coreKeyword)}</span></label>
      <IntentScore result={result}/>
    </div>
    <div className="intent-metrics"><span>{useMonthly?'最高月均搜索量':'PC预估'}<b>{fmt(useMonthly?result.monthly:result.pc)}</b></span><span>预测月UV<b>{fmt(result.forecastUV)}</b></span><span>增量机会<b>{fmt(result.gain)}</b></span><span>计入关键词<b>{evidence.filter(r=>!r.ignored).length}/{evidence.length}</b></span></div>
    <dl className="intent-info">
      {(product||result.match)&&<><dt>产品或服务</dt><dd>{result.match?.url?<a className="intent-official" target="_blank" rel="noopener noreferrer" href={result.match.url}>{seoText(product)} · {result.match.priority===0?'品牌主站':'补充站'} ↗</a>:seoText(product)}{result.match&&!result.qualified&&'（候选）'}</dd></>}
      <dt>{result.qualified?'推荐理由':'判断依据'}</dt><dd>{seoText(result.shortReason)}</dd>
    </dl>
    <details>
      <summary>查看关键词依据<ChevronDown size={15} aria-hidden="true"/></summary>
      {result.mixed&&<small>关键词跨月，暂不合计。</small>}
      {result.qualified&&<small>{seoText(reason)}</small>}
      {group.clusterNames?.length?<small>关键词簇：{seoText(group.clusterNames.join('、'))}</small>:!!group.seeds?.length&&<small>核心词 · {seoText(group.seeds.join("、"))}</small>}
      <dl className="intent-info">
      {result.match&&<><dt>匹配依据</dt><dd>{result.match.terms.length?'关键词「'+result.match.terms.join('、')+'」':'意图标题「'+group.name+'」'}{!result.qualified&&result.match.source&&' · 知识切片：'+result.match.source}</dd></>}
      {result.qualified&&gap&&<><dt>内容机会</dt><dd>{seoText(gap)}</dd></>}
      </dl>
      {score!=null&&source&&<small className="intent-detail">知识切片：{source}</small>}
      <div className="candidate-scroll"><table className="inna-records candidate-table" aria-label={group.coreKeyword+'分组依据'}>
        <thead><tr><th>关键词</th><th style={relevanceStyle}>业务相关性</th>{useMonthly?<th style={{width:'22%'}}>月均搜索量</th>:<><th>PC预估</th><th>移动预估</th></>}</tr></thead>
        <tbody>{evidence.map(r=><tr key={r.keyword}><td>{seoText(r.keyword)}</td><td style={relevanceStyle}>{seoText(r.reason)||fitLabels[r.grade]||noData}{r.ignored&&' · 未计入'}</td>
          {useMonthly?<td>{r.belowFive?'<5':seoMetric(r.monthly)}</td>:<><td>{seoMetric(r.pc)}</td><td>{seoMetric(r.mobile)}</td></>}</tr>)}</tbody>
      </table></div>
      <small>仅计入与本组产品或读者任务匹配的已选关键词。{!useMonthly&&'PC和移动预估不等于月搜索量。'}0为实际返回值，「/」表示暂无数据。</small>
    </details>
  </section>;
}

function ExpansionIdeas({ideas,used,onQuery}:{ideas:string[],used:number,onQuery:(idea:string)=>void}){
  const [selected,setSelected]=useState('');
  return <section className="term-panel" aria-label="待验证的业务拓词">
    <div className="term-heading"><strong>待验证的业务拓词<span>可选</span></strong><small>还可查询{3-used}次</small></div>
    <small>以下是AI建议，尚无百度数据。无需拓词时，直接点击「下一步」即可。</small>
    <div className="term-filters">{ideas.map(idea=>
      <button key={idea} type="button" aria-pressed={selected===idea} onClick={()=>setSelected(selected===idea?'':idea)}>{idea}</button>)}</div>
    <div className="term-heading"><small>每次拓词会调用关键词API并重新分析，可能产生费用。</small>
      <button className="term-query" type="button" disabled={!ideas.includes(selected)} onClick={()=>onQuery(selected)}><Search size={15} aria-hidden="true"/>查询并更新分析</button>
    </div>
  </section>;
}

export function SeoLaunchDialog({onHelp,calendarTarget,onOpenTask,onScheduleChange,calendarOnly,leaveGuard,draft,onGeoSettings,request,modelReady,onTask,onClose}:Props){
  const dialog=useRef<HTMLDialogElement>(null), lock=useRef(false);
  const [step,setStep]=useState<Step>(calendarOnly?'board':draft?'geo':'type'),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const [saved,setSaved]=useState<Row[]|null>(null),[personas,setPersonas]=useState<Reader[]>([]);
  const [fieldErrors,setFieldErrors]=useState<{keyword?:string;persona?:string}>({});
  const keywordInput=useRef<HTMLTextAreaElement>(null),personaInput=useRef<HTMLButtonElement>(null);
  const [keyword,setKeyword]=useState(''),[personaIds,setPersonaIds]=useState<string[]>([]),[savedAudience,setSavedAudience]=useState('');
  const [report,setReport]=useState<Row>({}),[fromSaved,setFromSaved]=useState(false);
  const readers:Reader[]=fromSaved?report.campaign?.readers||[]:personas.filter(p=>personaIds.includes(p.id));
  const audience=savedAudience||readers.map(readerLabel).join('、');
  const researchInput={keyword:keyword.trim(),audience,...(personaIds.length?{personaIds}:{})};
  const [intentQuery,searchIntents]=useState('');
  const [intentLimit,showIntents]=useState(8);
  const [chosen,setChosen]=useState<number[]>([]);
  const [plans,setPlans]=useState<Record<string,Plan>>({});
  const [version,setVersion]=useState(''),[savedPlan,setSavedPlan]=useState('');
  function resetPlan(item?:Row,data:Row=item?.report||{}){
    const plan:Plan|undefined=item?.contentPlan;
    const ranked:Row[]=rankIntents(data,item?.keyword||data.campaign?.topic||data.keyword);
    const defaults=ranked.filter(r=>r.qualified).slice(0,data.campaign?.seeds?.length>1?6:1).map(r=>r.index);
    const saved=plan?.groups??[];
    const retained=saved.filter((i:number)=>ranked.some(r=>r.index===i&&!r.excluded&&!r.skipped));
    setChosen(retained.length?retained:defaults);
    setPlans(plan?{[plan.groups.join(',')]:plan}:{});
    setVersion(item?.planVersion||'');setSavedPlan(plan?JSON.stringify(plan):'');

  }
  const [board,setBoard]=useState<Board>(),[unsaved,setUnsaved]=useState(false);
  // Calendar reads lock the form, not the sidebar. Writes still use busy and the leave guard.
  const [calendarRead,setCalendarRead]=useState('');
  const stopping=useRef(false);
  const groups:Row[]=report.keywordClusters||[];
  const indices=groups.length?groups.map((_,i)=>i).filter(i=>chosen.includes(i)):[-1];
  const key=indices.join(',');
  const planDirty=step==='plan'&&!!plans[key]&&JSON.stringify(plans[key])!==savedPlan;
  function leave(fn:()=>void){
    if(!(unsaved||planDirty||dirty||suggestion)||window.confirm('还有未保存的修改，确定离开吗？')){setUnsaved(false);fn();}
  }
  const [siteNotice,setSiteNotice]=useState('');
  const [guides,setGuides]=useState(false);
  const [sources,setSources]=useState<ReferenceSource[]>([]),[sourceIds,setSourceIds]=useState<string[]>([]),[period,setPeriod]=useState(0);
  const selectedSources=sources.filter(s=>sourceIds.includes(s.id));
  const websites=selectedSources.filter(s=>s.type==='website');
  const [picked,setPicked]=useState<Row[]>([]),[notes,setNotes]=useState('');
  const [suggestion,setSuggestion]=useState('');
  const [chunks,setChunks]=useState<Row[]>([]),[selected,setSelected]=useState<string[]>([]);
  const [sourceError,setSourceError]=useState(''),[loadingSources,setLoadingSources]=useState(false);
  const [learnedIds,setLearnedIds]=useState<string[]>([]);
  const pickedIds=picked.map(a=>a.id);
  const same=(x:string[],y:string[])=>JSON.stringify(x)===JSON.stringify(y);
  const different=!!learnedIds.length&&!same(learnedIds,pickedIds);
  const dirty=notes.trim()!==(report.learningNotes||'')||!same(pickedIds,(report.learningArticles||[]).map((a:Row)=>a.id))
    ||!same(learnedIds,report.learnedIds||[])||!!chunks.length&&!same(selected,report.supportIds||[]);
  const pickerRef=useRef<HTMLDivElement>(null);
  const [editRefs,setEditRefs]=useState(false);
  useEffect(()=>{if(editRefs&&step==='intent'){const panel=pickerRef.current?.closest('details');if(panel)panel.open=true;pickerRef.current?.scrollIntoView({block:'start'});setEditRefs(false)}},[editRefs,step]);
  function resetLearning(data:Row={}){
    setNotes(data.learningNotes||'');setSuggestion('');setPicked(data.learningArticles||[]);setLearnedIds(data.learnedIds||[]);
    setSourceIds([...new Set<string>((data.learningArticles||[]).map((a:Row)=>a.sourceId).filter(Boolean))]);
    setPeriod(0);setGuides(false);
    setScope('related');setArticles(null);setSiteNotice('');
  }
  useEffect(()=>{
    if(step!=='intent')return;
    let active=true;
    setSourceError('');setSources([]);setLoadingSources(true);
    request('insightsSourceList').then(data=>{
      if(!active)return;
      const available:ReferenceSource[]=data.sources;
      setSources(available);
      setSourceIds(ids=>available.filter(s=>ids.includes(s.id)).map(s=>s.id));
      setArticles(prev=>prev?.items.every((a:Row)=>available.some(s=>s.id===a.sourceId&&s.canCite===a.canCite))?prev:null);
    }).catch(()=>{if(active)setSourceError('信源加载失败，请重新检查。');})
      .finally(()=>{if(active)setLoadingSources(false);});
    return ()=>{active=false;};
  },[step,request,chunks]);
  const [days,setDays]=useState(15),[scope,setScope]=useState<'all'|'related'>('related'),[articles,setArticles]=useState<Row|null>(null);
  const [feedback,setFeedback]=useState('');
  const workspace=step==='geo'||step==='pending'||step==='volumes'||researchSteps.some(([id])=>id===step);
  useEffect(()=>{
    if(!leaveGuard||!workspace)return;
    leaveGuard.current=()=>!busy&&(!(unsaved||planDirty||dirty||suggestion)||window.confirm('还有未保存的修改，确定离开吗？'));
    return ()=>{leaveGuard.current=null;};
  },[leaveGuard,workspace,busy,unsaved,planDirty,dirty,suggestion]);
  const heading=useRef<HTMLHeadingElement>(null);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(workspace){heading.current?.focus();return;}
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[workspace]);
  useEffect(()=>{if(workspace)heading.current?.closest('main')?.scrollTo(0,0);},[step,workspace]);
  const [countFailed,setCountFailed]=useState(false);
  const [{baiduMarketing,chinazEnabled,rankEnabled},setServices]=useState(()=>researchServices({}));
  const [useApi,setUseApi]=useState(false);
  const [volumeText,setVolumeText]=useState(''),[volumeMonth,setVolumeMonth]=useState(thisMonth);
  const [submittedBatch,setSubmittedBatch]=useState('');
  const api=baiduMarketing?'baidu-marketing':chinazEnabled?'chinaz':null;
  const keywordSource=useApi&&api?api:'manual';
  const manual=keywordSource==='manual';
  function resetBatch(){
    setVolumeText('');setVolumeMonth(thisMonth());setSubmittedBatch('');setUseApi(false);
  }
  useEffect(()=>{
    if(step!=='origin')return;
    let active=true;
    setSaved(null);
    setCountFailed(false);
    request('insightsSavedResearch').then(result=>{
      if(active){setSaved(result.items||[]);setServices(researchServices(result));}
    }).catch(()=>{if(active)setCountFailed(true);});
    return ()=>{active=false;};
  },[step,request]);
  function go(next:Step){searchIntents('');showIntents(8);setError('');setFieldErrors({});setStep(next);}
  async function run(label:string,operation:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(label);setError('');
    try{await operation();}catch(e){setError(e instanceof Error?e.message:'请求失败，请重试');}
    finally{lock.current=false;setBusy('');}
  }
  function begin(savedMode:boolean){
    void run('正在加载…',async()=>{
      if(savedMode&&saved===null){
        const result=await request('insightsSavedResearch');
        setSaved(result.items||[]);setServices(researchServices(result));
      }
      if(!savedMode)setPersonas(((await request('personaSettings')).personas||[]).filter((p:Row)=>p.enabled));
      resetBatch();setFeedback('');setScope('related');setFromSaved(savedMode);setContext('');setSuggestion('');setReport({});resetLearning();setChunks([]);resetPlan();setIdeas([]);setRouting(undefined);setResearchBrand(undefined);setEditing(null);setArticles(null);setKeyword('');setPersonaIds([]);setSavedAudience('');setDays(15);
      go(savedMode?'saved':'brief');
    });
  }
  function restore(item:Row){
    if(item.id!==report.savedId)setFeedback('');
    setChunks([]);setSelected([]);resetLearning(item.report);setKeyword(item.keyword);setSavedAudience(item.audience||'');setDays(item.days||15);
    setPersonaIds(item.report?.campaign?.readers?.map((r:Reader)=>r.id)||[]);
    setReport({...item.report,savedId:item.id,savedAt:item.savedAt});
    resetPlan(item);go('analysis');
  }
  const analysisRequest=useRef<AbortController|null>(null);
  const mirror=useRef<HTMLDivElement>(null);
  const [fieldHeight,setFieldHeight]=useState(22);
  useEffect(()=>{
    if(step!=='brief'||!mirror.current)return;
    const observer=new ResizeObserver(([entry])=>setFieldHeight(Math.min(88,Math.max(22,entry.contentRect.height))));
    observer.observe(mirror.current);
    return ()=>observer.disconnect();
  },[step]);
  useEffect(()=>()=>analysisRequest.current?.abort(),[]);
  const [ideas,setIdeas]=useState<ClusterChoice[]>([]),[routing,setRouting]=useState<KeywordRouting>();
  const [researchBrand,setResearchBrand]=useState<Row>();
  const [editing,setEditing]=useState<{name:string,queries:string,original?:string}|null>(null);
  const [showClusterHelp,setShowClusterHelp]=useState(false);
  const [context,setContext]=useState('');
  const identity=JSON.stringify(researchInput);
  const clusters=selectedClusters(ideas);
  const selection=(step==='seeds'||step==='volumes')&&clusters.length?selectClusters(clusters,keyword.trim(),researchBrand):null;
  const currentScope=!manual&&selection?clusterScope(keyword.trim(),selection.clusters):null;
  const paid=selection?.seeds.filter((term:string)=>currentScope?.canExpand({keyword:term}))||[];
  // The expansion seed budget must never truncate the manual list.
  const words=[...new Set<string>(selection?.clusters.flatMap((c:Row)=>c.terms)||[])];
  const termCount=words.length;
  const parsed=parseManualVolumes(step==='volumes'?volumeText:'',words);
  const batch={period:volumeMonth,entries:parsed.entries};
  const batchValid=parsed.entries.length>0&&!parsed.errors.length&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(volumeMonth);
  const signature=(items:Row[])=>JSON.stringify(items.map(r=>[r.name,r.terms.map(normalizedKeyword)]));
  const reuse=report.campaign?.topic===keyword.trim()&&!!report.campaign.clusters&&
    signature(report.campaign.clusters)===signature(clusters)&&context===identity;
  const reuseResult=reuse&&(manual?submittedBatch===JSON.stringify(batch):
    !submittedBatch&&(report.demand?.provider??'chinaz')===keywordSource);
  const hasMorePriority=ideas.some(r=>priorityTerms(r).some(t=>!r.picked.includes(t)));
  const editingTerms=editing?.queries.split(/[、,，;；\t\n]/).map(s=>s.trim()).filter(Boolean)||[];
  const originalCluster=editing?.original?ideas.find(r=>r.name===editing.original):undefined;
  const suggestions=(()=>{
    if(!editing||!editingTerms.length||editingTerms.length>=10)return [];
    const known=new Set([...editingTerms,...ideas.flatMap(row=>row.terms)].map(queryIntentKey));
    for(const entry of [...routing?.pending||[],...routing?.filtered||[]])known.add(queryIntentKey(entry.keyword));
    return expandClusterTerms(editingTerms,keyword,editing.name.trim(),originalCluster?.scenario,researchBrand)
      .filter((term:string)=>!known.has(queryIntentKey(term)));
  })();
  function choose(row:ClusterChoice,picked:string[]){
    setError('');
    try{
      const next=ideas.map(r=>r===row?{...r,picked}:r);
      const list=selectedClusters(next);
      if(list.length)selectClusters(list,keyword.trim(),researchBrand);
      setIdeas(next);
    }catch(e){setError((e as Error).message)}
  }
  function chooseRecommended(){
    const {next,skipped}=addPriorityTerms(ideas,keyword.trim(),researchBrand);
    setIdeas(next);
    setError(skipped?skipped+'个簇未能补选，请检查重复词或选择上限。':'');
  }
  function assignTerm(term:RoutingTerm,target:string){
    const row=ideas.find(r=>r.name===target);
    if(editing||!row||!term.targets?.includes(target))return false;
    if(ideas.some(r=>r.terms.some(t=>queryIntentKey(t)===queryIntentKey(term.keyword)))){
      setError('该关键词已在推荐列表，可展开对应关键词簇勾选。');return false;
    }
    return saveCluster(row.name,[...row.terms,term.keyword],row);
  }
  function saveCluster(name:string,terms:string[],original?:ClusterChoice){
    if(!original&&ideas.some(r=>queryKey(r.name)===queryKey(name))){setError('该关键词簇已存在，可直接编辑关键词。');return false}
    try{
      const {clusters:[checked]}=selectClusters([{name,terms,scenario:original?.scenario}],keyword.trim(),researchBrand);
      const previous=new Set(original?.terms.map(queryKey));
      for(const term of terms)if(!previous.has(queryKey(term)))checkPlacement(routing,term,name);
      const retained=new Set(original?.picked.map(queryKey));
      const picked=terms.filter(t=>!previous.has(queryKey(t))||retained.has(queryKey(t)));
      // New wording must not inherit another query's measured demand or product evidence.
      const wording=new Map(terms.map(t=>[normalizedKeyword(t),t]));
      const keywords=original?.keywords?.flatMap(k=>{
        const keyword=wording.get(normalizedKeyword(k.keyword));
        return keyword?[{...k,keyword}]:[];
      });
      const row={...(original&&keywords?.length?original:{reason:'手动补充，待研究验证。'}),...checked,picked,keywords,
        label:keywords?.length?keywords.some(k=>k.label==='优先研究')?'优先研究':'建议研究':'自定义'};
      const rows=original?ideas.map(r=>r===original?row:r):[...ideas,row];
      const list=selectedClusters(rows);
      if(list.length)selectClusters(list,keyword.trim(),researchBrand);
      setIdeas(rows);setEditing(null);setError('');return true;
    }catch(e){setError((e as Error).message);return false}
  }
  function recommend(){
    if(lock.current)return;
    const invalid={...(!keyword.trim()?{keyword:'请输入Campaign名称'}:{}),...(!personaIds.length?{persona:'请至少选择一类目标读者'}:{})};
    setFieldErrors(invalid);
    if(invalid.keyword||invalid.persona){(invalid.keyword?keywordInput.current:personaInput.current)?.focus();return;}
    if(context===identity){go('seeds');return}
    void run('正在生成关键词簇…',async()=>{
      const controller=new AbortController();
      analysisRequest.current=controller;
      try{
        const data=await request('campaignSeeds',{...researchInput,mode:'clusters'},controller.signal);
        if(controller.signal.aborted)return;
        const rows:ClusterChoice[]=(data.clusters||[]).map((row:ClusterChoice)=>({...row,picked:[]}));
        setServices(researchServices(data));
        setReport({});setFeedback('');resetPlan();resetLearning();setSelected([]);setChunks([]);
        resetBatch();setResearchBrand(data.researchBrand);
        setIdeas(addPriorityTerms(rows,keyword.trim(),data.researchBrand).next);
        setRouting({reassigned:data.reassigned||[],pending:data.pending||[],filtered:data.filtered||[]});
        setContext(identity);setEditing(null);setShowClusterHelp(false);go('seeds');
      }catch(e){if(!controller.signal.aborted)throw e}
      finally{analysisRequest.current=null}
    });
  }
  function analyze(){
    if(!clusters.length||editing||lock.current)return;
    if(manual&&step==='seeds'){go('volumes');return}
    if(manual&&!batchValid)return;
    if(reuseResult){go('analysis');return}
    go('pending');
    const progress=manual?'正在根据月均搜索量和业务相关性分析关键词…':baiduMarketing
      ?paid.length?'正在拓展'+paid.length+'个关键词并查询月均搜索量…':'正在查询'+termCount+'个关键词的月均搜索量…'
      :paid.length?'正在拓展'+paid.length+'个关键词…':'正在整理'+termCount+'个关键词…';
    void run(progress,async()=>{
      const controller=new AbortController();
      analysisRequest.current=controller;
      try{
        const result=await request('insightsResearch',{...researchInput,days,clusters,keywordSource,
          ...(manual?{manualVolumes:batch}:{})},controller.signal);
        if(controller.signal.aborted){go(manual?'volumes':'seeds');return}
        setSubmittedBatch(manual?JSON.stringify(batch):'');
        setChunks([]);setSelected([]);resetLearning();setReport(result);resetPlan(undefined,result);setSaved(null);go('analysis');
      }catch(e){
        go(manual?'volumes':'seeds');
        if(!controller.signal.aborted)throw e;
      }finally{analysisRequest.current=null}
    });
  }
  async function loadArticles(page:number,windowDays=period,mode=scope,include=guides,ids=sourceIds){
    if(!ids.length||!windowDays)return;
    const params=new URLSearchParams({view:'seo-browser',q:mode==='all'?'':keyword.trim(),days:String(windowDays),page:String(page),includeGuides:include?'1':'0'});
    for(const id of ids)params.append('sourceId',id);
    if(mode!=='all')for(const s of report.campaign?.seeds||[])if(!invalidCore(s,keyword))params.append('seed',s);
    setArticles(await request('insights?'+params));
  }
  function browse(page=1,windowDays=period,mode=scope,include=guides,ids=sourceIds){
    setSiteNotice('');setArticles(null);setPeriod(windowDays);setScope(mode);setGuides(include);
    if(ids.length&&windowDays)void run('正在读取信源…',()=>loadArticles(page,windowDays,mode,include,ids));
  }
  function changeSources(ids:string[]){
    if(same(ids,sourceIds))return;
    setSourceIds(ids);
    browse(1,period,scope,guides&&sources.some(s=>ids.includes(s.id)&&supportsGuides(s)),ids);
  }
  function learn(){
    void run('正在分析所选文章…',async()=>{
      const result=await request('insightsLearn',{savedId:report.savedId,savedAt:report.savedAt,ids:picked.map(a=>a.id)});
      const panel=document.getElementById('seo-learning');
      if(panel instanceof HTMLDetailsElement)panel.open=true;
      if(notes.trim())setSuggestion(result.notes);
      else {setNotes(result.notes);setLearnedIds(pickedIds);await saveNotes(result.notes,pickedIds);}
    });
  }
  async function saveNotes(text=notes,learned=learnedIds){
    if(suggestion)throw Error('请先选择是否采用新建议');
    if(!dirty&&text===notes&&learned===learnedIds)return;
    const result=await request('insightsLearnSave',{savedId:report.savedId,savedAt:report.savedAt,previous:report.learningNotes||'',notes:text,
      ids:pickedIds,learnedIds:learned,learningVersion:report.learningVersion||0,supportIds:chunks.length?selected:report.supportIds});
    setReport({...report,...result.patch});setNotes(result.notes);setPicked(result.patch.learningArticles);
    setSaved(prev=>prev?.map(s=>s.id===report.savedId?{...s,report:{...s.report,...result.patch}}:s)??null);
  }
  function collectRelatedSites(){void run('正在采集官网内容…',async()=>{
    setSiteNotice('');
    let count=0;
    const errors:string[]=[];
    // Refresh jobs share a per-user lease. Read the combined result only once.
    for(const [i,site] of websites.entries()){
      setBusy('正在采集网站 '+(i+1)+'/'+websites.length+' · '+site.name);
      try{
        const result=await request('insightsRefresh',{officialKeyword:keyword.trim(),sourceId:site.id});
        count+=result.readCount;
        for(const d of result.details)if(d.error)errors.push(d.name+'：'+d.error);
      }catch(e){errors.push(site.name+'：'+(e instanceof Error?e.message:'采集失败'));}
    }
    setSiteNotice(['本轮读取'+count+'篇网站文章',...errors].join(' · '));
    await loadArticles(1);
  });}
  const stopRanks=useRef(false);
  async function updateOpportunities(changes?:Row,words?:string[],action:'seoRanks'|'seoVolumes'='seoRanks'){
    if(lock.current)throw Error('请等待当前操作完成。');
    lock.current=true;stopRanks.current=false;setError('');
    const volumes=action==='seoVolumes';
    const batchSize=volumes?1000:6;
    let latest=report;
    try{
      for(let i=0;i<(words?.length??1)&&!stopRanks.current;i+=batchSize){
        setBusy(volumes?'正在补查月均搜索量…':words?'查询百度排名 · 已完成'+i+'/'+words.length:'正在保存关键词…');
        const keywords=words?.slice(i,i+batchSize);
        const source=volumes?{keywordSource:'baidu-marketing'}:{};
        const patch=await request(words?action:'seoMeasures',{
          savedId:report.savedId,savedAt:report.savedAt,version:latest.opportunities?.version||0,
          ...(keywords?{keywords,...source}:{changes})
        });
        latest={...latest,...patch};
        setReport(prev=>({...prev,...patch}));
        setSaved(prev=>prev?.map(s=>s.id===report.savedId?{...s,report:{...s.report,...patch}}:s)??null);
        if(volumes||changes?.entries||words&&latest.campaign?.clusters){
          const eligible:Row[]=rankIntents(latest,keyword).filter((r:Row)=>!r.excluded&&!r.skipped);
          setChosen(prev=>{
            const retained=prev.filter(i=>eligible.some(r=>r.index===i));
            return retained.length?retained:eligible.filter(r=>r.qualified).slice(0,6).map(r=>r.index);
          });
        }
      }
    }finally{lock.current=false;setBusy('');}
  }
  function checkSupport(){
    void run('正在核对官网和知识切片…',async()=>{
      await saveNotes();
      const [support,planning]=await Promise.all([request('writingSupport',{keyword:keyword.trim()}),request('seoInventory',{})]);
      if(!Array.isArray(planning?.pages)||!Array.isArray(planning?.products))throw Error('官网索引读取失败，请重试。');
      setReport(prev=>({...prev,planning}));
      const items:Row[]=support.items;
      setChunks(items);setSelected(items.filter(item=>chunks.length?selected.includes(item.id):!report.supportIds||report.supportIds.includes(item.id)).map(item=>item.id));go('sources');
    });
  }
  function expandTerm(expand:string){
    void run('正在拓展关键词并更新研究…',async()=>{
      await saveNotes();
      if(!api)throw Error('请先配置关键词API。');
      const next=await request('insightsResearch',{...researchInput,days,seeds:report.campaign?.seeds,savedId:report.savedId,expand,savedAt:report.savedAt,keywordSource:api});
      setSaved(prev=>prev?.map(item=>item.id===next.savedId?{...item,report:next,savedAt:next.savedAt,contentPlan:undefined,planVersion:undefined}:item)??null);
      setReport(next);resetPlan(undefined,next);setArticles(null);setChunks([]);setSelected([]);
    });
  }
  function revise(){
    if(!feedback.trim()||lock.current)return;
    void run('正在根据补充要求调整…',async()=>{
      await saveNotes();
      const next=await request('insightsResearch',{...researchInput,days,seeds:report.campaign?.seeds,savedId:report.savedId,feedback:feedback.trim(),savedAt:report.savedAt});
      setSaved(prev=>prev?.map(item=>item.id===next.savedId?{...item,report:next,savedAt:next.savedAt,contentPlan:undefined,planVersion:undefined}:item)??null);
      setReport(next);resetPlan(undefined,next);setFeedback('');setArticles(null);
      if(next.campaign?.clusters&&!opportunityRows(next).some((r:Row)=>r.selected&&canPlanKeyword(r))){go('analysis');return}
      if(step==='analysis'||step==='sources')go('intent');
    });
  }
  const uncovered:string[]=report.campaign?.clusters?[]:report.campaign?.seeds.filter((s:string)=>!groups.some(g=>g.seeds?.includes(s)))||[];
  const ranked:Row[]=step==='intent'?rankIntents(report,keyword).filter((r:Row)=>!r.skipped):[];
  const searchTerm=seoText(intentQuery).trim().toLowerCase();
  const matchingIntents=ranked.filter(r=>!searchTerm||[r.group.name,r.product,...r.evidence.map((e:Row)=>e.keyword)].some(value=>seoText(value).toLowerCase().includes(searchTerm)));
  const plan=plans[key]||(step==='plan'?propose(report,keyword,indices):undefined);
  const problem=step==='plan'?planError(plan,groups.length,keyword,report):'';
  const retainOnly=step==='plan'&&!problem&&plan?.items.every(a=>!a.included||
    (a.placement||placementFor(a,planFit(a,keyword,report).site)).mode==='保留');
  const clean=!!version&&savedPlan===JSON.stringify(plan);
  async function persist(){
    if(clean)return version;
    if(!plan)throw Error('请先确认内容规划');
    const prepared=preparePlan(plan,keyword,report);
    const result=await request('saveContentPlan',{opportunityVersion:report.opportunities?.version||0,id:report.savedId,savedAt:report.savedAt,version,plan:prepared});
    setVersion(result.version);setSavedPlan(JSON.stringify(prepared));setPlans(prev=>({...prev,[key]:prepared}));
    setSaved(prev=>prev?.map(s=>s.id===report.savedId?{...s,contentPlan:prepared,planVersion:result.version,report:{...s.report,learningNotes:notes.trim()}}:s)??null);
    return result.version as string;
  }
  const selectedChunks=chunks.filter(c=>selected.includes(c.id));
  const supportSnapshots=selectedChunks.map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}));
  function refreshPlanning(update:boolean){
    void run(update?'正在更新官网索引…':'正在核对官网页面…',async()=>{
      const errors:string[]=[];
      if(update)for(const sourceId of report.planning.sources||[]){
        const data=await request('insightsRefresh',{sourceId,officialKeyword:keyword});
        for(const row of data.details||[])if(row.state==='failed')errors.push(row.name+'：'+row.error);
      }
      const planning=await request('seoInventory',{});
      if(!Array.isArray(planning?.pages)||!Array.isArray(planning?.products))throw Error('官网索引读取失败，请重试。');
      setPlans(prev=>plan?{...prev,[key]:plan}:prev);
      setReport(prev=>({...prev,planning}));
      if(errors.length)setError(errors.join('；'));
    });
  }
  function schedule(){
    if(!plan||problem)return;
    void run('正在保存选题和页面分配…',async()=>{
      await saveNotes();
      const savedVersion=await persist();
      const result=await request('seoBoardCreate',{opportunityVersion:report.opportunities?.version||0,id:report.savedId,savedAt:report.savedAt,version:savedVersion,supportSnapshots});
      setBoard(result.board);go('board');
    });
  }
  const geoBoard=!calendarOnly&&step==='board'&&board?.taskType==='GEO';
  const back:Partial<Record<Step,Step>>={pending:manual?'volumes':'seeds',volumes:'seeds',seeds:'brief',geo:'type',origin:'type',brief:'origin',saved:'origin',analysis:fromSaved?'saved':submittedBatch?'volumes':'seeds',intent:'analysis',sources:'intent',plan:'sources',board:board&&!board.confirmed?(geoBoard?'geo':'plan'):undefined};
  const stageIndex=researchSteps.findIndex(([id])=>id===step);
  const progressSteps=(step==='seeds'||step==='volumes'?manual:fromSaved?report.demand?.provider==='manual':!!submittedBatch)?manualSteps:researchSteps;
  const progressIndex=progressSteps.findIndex(([id])=>id===step);
  const candidates:Row[]=step==='analysis'?opportunityRows(report):[];
  const selectedWords=candidates.filter(r=>r.selected&&!r.filtered);
  const marketingReport=report.demand?.provider==='baidu-marketing';
  const comparisonOnly=(marketingReport||report.demand?.provider==='manual'||report.demand?.state==='skipped')&&report.campaign?.seeds?.length===0;
  const volumeLookup=report.demand?.volumeLookup;
  const marketingErrors=marketingReport?[...new Set<string>([...volumeLookup?.failures||[],...report.demand?.failures||[]])]:[];
  const hasPlanTerms=selectedWords.some(canPlanKeyword);
  const needsSelection=!!(report.campaign?.clusters?.length||candidates.length)&&!hasPlanTerms;

  const campaignScope=clusterScope(keyword,report.campaign?.clusters);
  const expansionIdeas=(report.expansionIdeas||[]).filter((s:string)=>!invalidCore(s,keyword)&&campaignScope.canExpand({keyword:s}));
  const nextStep=()=>{if(step==='analysis'){
    if(needsSelection)return;
    const needsGroups=hasPlanTerms&&!rankIntents(report,keyword).some((r:Row)=>!r.excluded&&!r.skipped);
    if(needsGroups){
      void updateOpportunities({entries:report.opportunities?.entries||[]}).then(()=>go('intent')).catch(err=>setError(err.message));
    }else go('intent');
  }else if(step==='intent')checkSupport();else if(step==='sources')void run('正在准备内容规划…',async()=>{
    await saveNotes();
    go('plan');
  });else if(step==='plan')schedule();};
  const clusterForm=editing&&<form className="seed-add" data-guide="seo-clusters" data-guide-text="核对词簇名称和关键词，保存后再继续。" onSubmit={e=>{e.preventDefault();saveCluster(editing.name.trim(),editingTerms,originalCluster)}}>
    {!editing.original&&<label>关键词簇名称<input autoFocus required maxLength={60} placeholder="填写具体业务场景" value={editing.name}
      onChange={e=>setEditing({...editing,name:e.target.value})}/></label>}
    <label>关键词<textarea rows={2} autoFocus={!!editing.original} required maxLength={810} placeholder="1至10个词，用逗号或换行分隔" value={editing.queries}
      onChange={e=>setEditing({...editing,queries:e.target.value})}/></label>
    {editing.original&&<small>新增词自动勾选，原有词保留勾选状态。</small>}
    {!!suggestions.length&&<div className="term-filters" role="group" aria-label="建议单独研究的关键词">
      <small>建议单独研究</small>
      {suggestions.map((term:string)=><button type="button" key={queryKey(term)} aria-label={'添加关键词'+term}
        onClick={()=>{setEditing({...editing,queries:[...editingTerms,term].join('、')});setError('')}}><Plus size={14} aria-hidden="true"/>{seoText(term)}</button>)}
    </div>}
    {error&&<UIFeedback tone="error">{error}</UIFeedback>}
    <div className="term-filters">
      <button className="launch-primary" disabled={!editing.name.trim()||!editing.queries.trim()}>{editing.original?'保存关键词':'添加并选中'}</button>
      <button type="button" onClick={()=>{setEditing(null);setError('')}}>取消</button>
    </div>
  </form>;
  const content=<>
    {calendarOnly?<h2 className="sb-accessible-title" ref={heading} tabIndex={-1} id="seo-launch-title">内容日历与任务</h2>:<header><h2 ref={heading} tabIndex={workspace?-1:undefined} id="seo-launch-title">{geoBoard?'GEO发布排期':headings[step]}{step==='saved'&&saved&&<span className="inna-count">{saved.length}</span>}</h2>
    {!workspace&&onHelp&&<button type="button" className="launch-close launch-help-entry" aria-label="Help Center" aria-haspopup="dialog" title="Help Center" onClick={onHelp}><CircleHelp size={17} aria-hidden/></button>}
    <button type="button" className="launch-close" disabled={!!busy} aria-label="关闭" onClick={()=>leave(onClose)}><X size={18} aria-hidden="true"/></button></header>}
    {busy.startsWith('查询百度排名')&&<div className="rank-status" role="status"><LoaderCircle size={16}/>{busy}<button type="button" onClick={()=>{stopRanks.current=true;setBusy('查询百度排名 · 本批完成后停止')}}>停止后续查询</button></div>}
    <fieldset disabled={!!calendarRead||(!!busy&&step!=='brief')}>
      {workspace&&step!=='geo'&&step!=='board'&&keyword&&<details className="research-evidence seo-summary">
        <summary><span>{seoText(keyword.trim())}{audience&&<span className="campaign-readers">｜{readers.length||1}类目标读者</span>}</span><ChevronDown size={16} aria-hidden="true"/></summary>
        {audience&&<small>目标读者：{readers.length>1?readers.map(p=>p.title).join('、'):audience}</small>}
        {stageIndex>0&&report.campaign&&<small>{report.campaign.clusters?'关键词簇：':'研究词：'}{seoText((report.campaign.clusters?.map((c:Row)=>c.name)||report.campaign.seeds).join('、'))}</small>}
      </details>}
      {step==='type'&&<LaunchChoices options={[
        {name:'SEO',guide:'seo-type',description:'搜索引擎优化',icon:Search,onChoose:()=>go('origin')},
        {name:'GEO',guide:'geo-type',description:'生成式引擎优化',icon:Sparkles,onChoose:()=>go('geo')}
      ]}/>}
      {(step==='geo'||geoBoard)&&<div style={{display:step==='geo'?'contents':'none'}}><GeoFlow busy={!!busy} inactive={step!=='geo'} dirty={setUnsaved} draft={draft} onSettings={onGeoSettings} request={request} modelReady={modelReady} run={run} onBoard={v=>{setBoard(v);setUnsaved(false);go('board')}} Picker={ChunkPicker}/></div>}
      {step==='origin'&&<LaunchChoices options={[
        {name:'Saved Insights',guide:saved?.length?'seo-saved':undefined,icon:Bookmark,onChoose:()=>begin(true),count:saved?.length,
          disabled:saved===null&&!countFailed,description:saved?'已保存的分析':countFailed?'加载失败，点击重试':'正在加载…'},
        {name:'新的SEO任务',guide:'seo-campaign',hint:'从新任务开始，也可以在 Saved Insights 继续已有研究。',description:'从Campaign开始规划',icon:Plus,onChoose:()=>begin(false)}
      ]}/>}
      {step==='saved'&&(saved?.length?<div className="launch-saved-list">{saved.map((s,i)=>{
        const timestamp=Date.parse(s.savedAt);
        return <button className="launch-saved-row" data-guide={i===0?'seo-campaign':undefined} data-guide-text="选择一份已保存的研究，接着上次的进度。" key={s.id} onClick={()=>restore(s)}>
          <span className="launch-saved-text"><strong>{seoText(s.keyword)}</strong>{s.report?.campaign&&<small>{seoText((s.report.campaign.clusters?.map((c:Row)=>c.name)||s.report.campaign.seeds).join('、'))}</small>}{s.audience&&<small>{seoText(s.audience)}</small>}</span>
          <time dateTime={Number.isFinite(timestamp)?s.savedAt:undefined}>{Number.isFinite(timestamp)?savedDate.format(timestamp):noData}</time>
          <ArrowRight size={14} aria-hidden="true"/>
        </button>;
      })}</div>:<p>还没有保存的关键词研究。<button data-guide="seo-campaign" data-guide-text="还没有研究，先创建一个 SEO 任务。" onClick={()=>begin(false)}>新建任务</button></p>)}
      {step==='brief'&&<>
        <TopicHelp/>
        <form noValidate className="keyword-prompt" style={promptMotion} data-busy={!!busy} onSubmit={e=>{e.preventDefault();recommend();}}>
          <div className="prompt-field">
            <div className="prompt-measure" aria-hidden="true" ref={mirror}>{keyword+'\u200b'}</div>
            <textarea ref={keywordInput} data-guide={!busy&&personas.length&&!keyword.trim()?'seo-campaign':undefined} autoFocus rows={1} aria-label="Campaign名称" aria-invalid={!!fieldErrors.keyword} aria-describedby={fieldErrors.keyword?'keyword-error':undefined} required placeholder="请输入" maxLength={200}
              value={keyword} disabled={!!busy} style={{height:fieldHeight+16}} onChange={e=>{const value=e.currentTarget.value;setKeyword(value);if(value.trim())setFieldErrors(current=>({...current,keyword:undefined}));}}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();if(!busy)e.currentTarget.form?.requestSubmit();}}}/>
          </div>
          {fieldErrors.keyword&&<UIFeedback id="keyword-error" tone="error">{fieldErrors.keyword}</UIFeedback>}
          <div className="prompt-actions">
            <ReaderPicker guide={!busy&&personas.length&&keyword.trim()&&!readers.length?'seo-campaign':undefined}
              options={personas} selected={readers} trigger={personaInput} invalid={!!fieldErrors.persona} disabled={!!busy}
              onChange={ids=>{setPersonaIds(ids);if(ids.length)setFieldErrors(current=>({...current,persona:undefined}));}}/>
            <button className="launch-primary prompt-send" data-guide={!busy&&keyword.trim()&&readers.length?'seo-campaign':undefined}
              data-guide-text="确认主题和读者后，点箭头生成关键词簇。" type={busy?'button':'submit'}
              aria-label={busy?'停止等待推荐':'生成关键词簇'} title={busy?'停止等待推荐':'生成关键词簇'}
              onClick={e=>{if(busy){e.preventDefault();analysisRequest.current?.abort();}}}>
              <ArrowUp size={17} aria-hidden="true"/><Square size={11} fill="currentColor" aria-hidden="true"/>
            </button>
          </div>
          {fieldErrors.persona&&<UIFeedback id="persona-error" tone="error">{fieldErrors.persona}</UIFeedback>}
          <div className="prompt-status" role="status">
            {busy&&<><span className="prompt-thinking-dot" aria-hidden="true"/><span className="prompt-thinking-label">正在生成关键词簇…</span></>}
          </div>
        </form>
        {!personas.length&&<p data-guide="seo-campaign" data-guide-text="请先在 Settings → Persona 启用目标读者。">请先在设置中启用目标读者Persona。</p>}
      </>}
      {progressIndex>=0&&!geoBoard&&(step!=='board'||board)&&<ol className="research-progress" style={{...progressMotion,gridTemplateColumns:`repeat(${progressSteps.length-1},minmax(0,1fr)) 28px`}} aria-label="SEO研究进度">
        {progressSteps.map(([id,label],i)=><li key={id} data-state={i<progressIndex?'done':i===progressIndex?'current':'pending'} aria-current={i===progressIndex?'step':undefined}>
          <span className="progress-node" aria-hidden="true"><b>{i+1}</b><svg viewBox="0 0 24 24"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          <span>{label}</span>
        </li>)}
      </ol>}
      {stageIndex>0&&stageIndex<4&&(version||Object.keys(plans).length>0)&&<small>重新拓词或发送补充要求会重做研究并替换原规划。仅切换步骤不会重做研究。</small>}
      {step==='seeds'&&<section className="term-panel campaign-panel">
        <div className="term-heading"><strong>推荐关键词簇<span aria-live="polite">已选{clusters.length}簇·{termCount}个词</span>
          <button type="button" className="topic-help-toggle" aria-expanded={showClusterHelp} aria-label="关键词与调用次数说明" onClick={()=>setShowClusterHelp(!showClusterHelp)}><CircleHelp size={16}/></button></strong>
          {!!ideas.length&&<div className="term-filters">
            <button disabled={!!editing||!hasMorePriority} onClick={chooseRecommended}>补选优先词</button>
            <button disabled={!!editing||!clusters.length} onClick={()=>{setIdeas(ideas.map(row=>({...row,picked:[]})));setError('')}}>清空</button>
          </div>}
        </div>
        <small>{ideas.length?'默认勾选优先研究词。勾选簇可全选，展开可逐词调整。':'暂无匹配的关键词簇。可手动补充，或返回调整Campaign和目标读者。'}</small>
        {showClusterHelp&&<small>先按搜索需求选词，内容规划时再核对业务关联和产品依据。历史数据不代表本月搜索量。最多选择{maxClusters}个簇，每簇1至10个词，去重后最多{maxCandidates}个词。
          {manual?'下一步复制已选关键词，手动查询月均搜索量。':baiduMarketing?'每个种子词最多保留50个拓展词。符合条件的关键词去重后统一查量。'+(rankEnabled?'每个种子词最多查4次站长之家排名。':'未配置站长之家排名接口。'):'每词最多调用2次拓词接口和4次排名接口。'}</small>}
        {!!ideas.length&&<SeoClusterList rows={ideas} readers={readers} brand={researchBrand} editor={clusterForm} editing={editing?.original}
          onPick={choose} onEdit={row=>{setEditing({name:row.name,original:row.name,queries:row.terms.join('、')});setError('')}}/>}
        {routing&&<SeoKeywordRouting routing={routing} rows={ideas} disabled={!!editing} onAssign={assignTerm}/>}
        {editing&&!editing.original?clusterForm:<div className="term-filters"><button data-guide={!editing&&!ideas.length?'seo-clusters':undefined} data-guide-text="暂无推荐，可手动补充关键词簇，或返回调整主题。" disabled={!!editing||clusters.length>=maxClusters}
          onClick={()=>{setEditing({name:'',queries:''});setError('')}}><Plus size={15}/>补充关键词簇</button></div>}
        {api&&<div className="term-filters source-options" role="group" aria-label="关键词查询方式">
          <span>查询方式</span>
          <button type="button" aria-pressed={manual} onClick={()=>{setUseApi(false);setError('')}}>手动查量</button>
          <button type="button" aria-pressed={!manual} onClick={()=>{setUseApi(true);setError('')}}>{baiduMarketing?'百度营销API':'站长之家API'}</button>
        </div>}
        <small aria-live="polite">{editing?'请先保存或取消编辑。':
          !clusters.length?'最多选择'+maxClusters+'个簇，去重后最多保留'+maxCandidates+'个关键词。':
          manual?'去重后'+termCount+'个关键词。下一步复制到百度关键词规划师查量。':
          reuseResult?'选择未变，可直接查看已有研究。':
          baiduMarketing?'去重后'+termCount+'个关键词。'+(paid.length?
            '最多拓词'+paid.length+'次、查询月均搜索量1次'+(rankEnabled?'、查询排名'+paid.length*4+'次':'')+'，模型分析1次，可能产生费用。':
            '仅查询月均搜索量1次，不拓词、不查排名、不调用模型。'):
          !paid.length?'去重后'+termCount+'个关键词。仅核对搜索量和排名，不自动拓词。':
          '去重后'+termCount+'个关键词，选取'+paid.length+'个拓词。最多调用'+paid.length*6+'次百度数据接口和1次模型，可能产生费用。'}</small>
        {!manual&&!editing&&!reuseResult&&paid.length>0&&termCount>paid.length&&<details className="seed-details"><summary>查看拓词名单<ChevronDown size={14}/></summary><small>{seoText(paid.join('、'))}。其余关键词仍可核对搜索量和排名。</small></details>}
      </section>}
      {step==='volumes'&&<ManualVolumes words={words} parsed={parsed} text={volumeText} month={volumeMonth}
        onText={text=>{setVolumeText(text);setError('')}} onMonth={month=>{setVolumeMonth(month);setError('')}}/>}
      {step==='analysis'&&<>
        <SeoOpportunities key={report.savedAt} report={report} rankEnabled={rankEnabled} busy={!!busy} onSave={updateOpportunities} onRanks={words=>updateOpportunities(undefined,words)}
          onVolumes={baiduMarketing?words=>updateOpportunities(undefined,words,'seoVolumes'):undefined}/>
        {needsSelection&&<small role="status">{!candidates.some(canPlanKeyword)
          ?fromSaved?comparisonOnly?'本次仅研究独立关键词。请新建研究并补充具体业务场景。':'暂无可用于规划的关键词。可补充业务需求重新分析。':'暂无可用于规划的关键词。请返回「关键词簇」补充具体业务场景。'
          :selectedWords.length?'已选词仅供研究。请再勾选与当前业务场景匹配的关键词。':marketingReport||report.demand?.provider==='manual'?'请勾选与业务场景匹配的关键词。':'请勾选与业务场景匹配的关键词，或导入月搜索量获取推荐。'}</small>}
        {(report.campaign||marketingReport)&&<details className="research-evidence"><summary>查询结果 · {candidates.length}个去重词{marketingErrors.length||report.demand?.failures?.length?' · 部分查询异常':''}<ChevronDown size={16}/></summary>
          {report.demand?.provider==='manual'&&<small>已手动录入{candidates.filter(r=>r.entry.volume!=null).length}/{candidates.length}个词的月均搜索量，可在表格中补充或修改。</small>}
          {marketingReport&&volumeLookup&&<small>{volumeLookup.transport==='browser'?'百度关键词规划师·浏览器':'百度营销API'}·本轮查询{volumeLookup.requested}个词，返回{volumeLookup.received}个词的月均搜索量
            {volumeLookup.missing>0&&'，未返回'+volumeLookup.missing+'个词'}{volumeLookup.skipped>0&&'，另有'+volumeLookup.skipped+'个词超出长度限制'}。</small>}
          {marketingErrors.slice(0,3).map(msg=><small key={msg}>{seoText(msg)}</small>)}
          {report.demand?.coverage?.map((v:Row)=><small key={v.seed}>{v.seed} · 返回{v.count}个词{v.partial?' · 数据不完整':''}</small>)}
          {report.demand?.note&&<small>{seoText(report.demand.note)}</small>}
        </details>}
        {report.demand?.expansions?.map((item:Row)=><small key={item.keyword}>「{item.keyword}」返回{item.count}个相关词，已合并去重。</small>)}
        {api&&!!expansionIdeas.length&&(report.demand?.expansions?.length||0)<3&&<details className="research-evidence"><summary>补充业务词 · {expansionIdeas.length}个建议<ChevronDown size={16}/></summary>
          <ExpansionIdeas key={report.savedAt} ideas={expansionIdeas} used={report.demand?.expansions?.length||0} onQuery={expandTerm}/>
        </details>}
        {report.importedKeywords?.length>0&&<details><summary>查看导入词表</summary><p>{report.importedKeywords.map((r:Row)=>r.keyword).join('、')}</p></details>}
      </>}
      {step==='intent'&&<>
        {!!report.keywordClusters?.length&&<small data-guide="seo-intent">已选{indices.length}/{ranked.length}个意图，可多选。通过验证的意图优先，再按增量机会、综合得分排序。点击问号查看评分明细。</small>}
        {!!uncovered.length&&<small>未形成独立或合并意图的核心词：{uncovered.join('、')}。可返回查看查询结果，或补充业务需求。</small>}
        {ranked.length>8&&<div className="term-heading"><label className="term-search"><Search size={14}/><input type="search" aria-label="搜索意图" placeholder="搜索意图、产品或词" value={intentQuery} onChange={e=>{searchIntents(e.target.value);showIntents(8)}}/></label>
          <small>{matchingIntents.length}个结果</small></div>}
        {matchingIntents.slice(0,intentLimit).map(result=>{
          const i=result.index;
          return <IntentGroup result={result} key={i} active={chosen.includes(i)} choose={()=>setChosen(chosen.includes(i)?chosen.filter(n=>n!==i):[...chosen,i])}/>;
        })}
        {matchingIntents.length>intentLimit&&<button type="button" onClick={()=>showIntents(n=>n+8)}>查看更多意图 · 余{matchingIntents.length-intentLimit}个<ChevronDown size={14}/></button>}
        {!!ranked.length&&!indices.length&&<small>请选择需要规划的意图，或在下方补充业务需求重新分析。</small>}
        {!report.keywordClusters?.length&&<p data-guide="seo-intent" data-guide-text="还没形成搜索意图。先补充需求，或返回调整选词。">当前数据不足以形成关键词分组，可补充意图或继续核对内容依据。</p>}
      </>}
      {step==='sources'&&<>
        <div className="term-heading"><strong>官网索引 · {report.planning?.pages?.length||0}页</strong>
          <button type="button" onClick={()=>refreshPlanning(!!report.planning?.sources?.length)}>{report.planning?.sources?.length?'更新索引':'重新读取'}</button>
        </div>
        <SiteAudit report={report} indices={indices} keyword={keyword}/>
        <ChunkPicker guide="seo-sources" chunks={chunks} selected={selected} change={setSelected} recheck={checkSupport}/>
      </>}
      {(step==='intent'||step==='sources')&&<>
        {step==='intent'&&<details className="research-evidence"><summary>参考文章 · 已选{picked.length}篇<ChevronDown size={16}/></summary><section className="term-panel evidence-picker">
          <div ref={pickerRef} className="term-heading"><strong>选择参考文章<span>可选</span></strong><small>多个信源合并检索，相同网页只显示一次。引用权限沿用各信源的SEO设置。</small></div>
          <div className="launch-controls">
            <SourcePicker options={sources} selected={sourceIds} onChange={changeSources}/>
            <label>2. 选择时间<SelectFrame><select disabled={!selectedSources.length} value={period} onChange={e=>browse(1,Number(e.target.value))}>
              <option value={0} disabled>请选择时间范围</option>
              {INSIGHT_DAYS.map(d=><option key={d} value={d}>近{d}天</option>)}
            </select></SelectFrame></label>
          </div>
          {sourceError&&<UIFeedback tone="error">{sourceError}</UIFeedback>}
          {loadingSources?<small role="status">正在加载信源…</small>:!sourceError&&!sources.length&&<small>请在Settings的Sources中启用SEO信源。</small>}
          {!!period&&!!selectedSources.length&&<>
            <div className="term-filters">
              <button aria-pressed={scope==='related'} onClick={()=>browse(1,period,'related')}>{report.campaign?'主题与核心词相关':'与「'+keyword+'」相关'}</button>
              <button aria-pressed={scope==='all'} onClick={()=>browse(1,period,'all')}>全部文章</button>
              {period<180&&<button onClick={()=>browse(1,INSIGHT_DAYS.find(d=>d>period))}>扩大到近{INSIGHT_DAYS.find(d=>d>period)}天</button>}
              {selectedSources.some(supportsGuides)&&<button aria-pressed={guides} onClick={()=>browse(1,period,scope,!guides)}>包含更早或无日期的官网参考页</button>}
              <button onClick={()=>browse()}>重新检索</button>
            </div>
            {articles&&<>
              <small aria-live="polite">已检索{selectedSources.length}个信源 · 找到{articles.total}篇文章 · {scope==='all'?'包含与当前关键词无关的文章':'仅显示主题或核心词相关内容'}</small>
              {!articles.total&&scope==='related'&&!!websites.length&&<button onClick={collectRelatedSites}>采集所选的{websites.length}个网站并重新检索</button>}
              {siteNotice&&<small role="status">{siteNotice}</small>}
              <div className="evidence-list">{articles.items.map((a:Row)=>{
                const pickedArticle=picked.find(item=>item.id===a.id||articleKey(item)===articleKey(a));
                const checked=!!pickedArticle,ready=!!(a.content||a.body)?.trim();
                return <div className="evidence-row" key={a.id}>
                  <input type="checkbox" aria-label={'学习'+a.title} disabled={!!suggestion||(!checked&&(!ready||picked.length>=5))} checked={checked} onChange={()=>setPicked(pickedArticle?picked.filter(item=>item.id!==pickedArticle.id):[...picked,{id:a.id,title:a.title,url:a.url,sourceName:a.sourceName,sourceId:a.sourceId}])}/>
                  <div><SourceResult article={a}/>{!ready&&<small>暂无正文，不能用于学习</small>}</div>
                </div>;
              })}</div>
              {articles.pages>1&&<div className="term-heading"><button disabled={articles.page<=1} onClick={()=>browse(articles.page-1)}>上一页</button><small>第{articles.page}/{articles.pages}页</small><button disabled={articles.page>=articles.pages} onClick={()=>browse(articles.page+1)}>下一页</button></div>}
            </>}
          </>}
          {busy==='正在分析所选文章…'&&<small role="status">{busy}</small>}
          <div className="term-heading"><strong>学习文章<span>已选{picked.length}/5</span></strong>
            <button className="launch-primary" disabled={!picked.length||!modelReady||!!suggestion} onClick={learn}><Sparkles size={15}/>{notes?'重新学习':'学习所选文章'}</button></div>
          <small>跨信源最多选5篇，更换筛选条件会保留已选文章。点击学习会将每篇最多8000字的正文发送至模型，消耗API额度。</small>
          {picked.map(a=><div className="picked-source" key={a.id}><span>{a.title}</span><small>{a.sourceName}</small><button type="button" disabled={!!suggestion} aria-label={'移除'+a.title} onClick={()=>setPicked(picked.filter(item=>item.id!==a.id))}><X size={14}/></button></div>)}
        </section></details>}
        {step==='sources'&&<section className="term-panel evidence-picker">
          <div className="term-heading"><strong>已选参考文章<span>{picked.length}篇</span></strong>
            <button type="button" onClick={()=>{setEditRefs(true);go('intent')}}><ArrowLeft size={15}/>修改选择</button></div>
          {picked.map(a=><div className="reference-item" key={a.id}>
            <small>{a.sourceName||'参考文章'}</small>
            {/^https?:\/\//i.test(a.url||'')?<a href={a.url} target="_blank" rel="noopener noreferrer">{a.title} ↗</a>:<span>{a.title}</span>}
          </div>)}
          {!picked.length&&<small>{notes?'本次笔记未关联文章，已保留原有内容。':'未选择参考文章，可直接使用品牌知识依据。'}</small>}
        </section>}
        <details className="research-evidence" id="seo-learning" open={!!suggestion||!!notes&&different}><summary>学习笔记 · {suggestion?'待确认':notes?'已填写':'可选'}<ChevronDown size={16}/></summary>
        <section className="term-panel evidence-picker">
          <div className="term-heading"><strong>内容学习成果</strong>
            {step==='sources'&&!!picked.length&&<button disabled={!modelReady||!!suggestion} onClick={learn}><Sparkles size={15}/>重新学习</button>}</div>
          {step==='sources'&&!!picked.length&&<small>仅在点击重新学习时调用模型，消耗API额度。</small>}
          {notes&&different&&<small role="status">参考文章已变更，现有笔记尚未按新选择更新。可重新学习或手动编辑。</small>}
          {suggestion&&<div className="research-evidence"><strong>新建议</strong><p>{suggestion}</p><div className="evidence-tools"><button onClick={()=>{setNotes(suggestion);setLearnedIds(pickedIds);setSuggestion('');}}>替换现有笔记</button><button onClick={()=>setSuggestion('')}>保留原笔记</button></div></div>}
          <label><textarea aria-label="学习成果" rows={notes?8:3} value={notes} maxLength={2400} onChange={e=>{setNotes(e.target.value);if(different)setLearnedIds([])}} placeholder="学习后可在这里修改文章结构、关键词布局和表达建议，也可直接填写。"/></label>
          <div className="term-heading"><small>{notes.length}/2400 · {dirty?'未保存，继续下一步时自动保存':notes||picked.length?'已保存至本次研究':'可选'}，仅供后续写作参考。</small>
            <button disabled={!dirty} onClick={()=>void run('正在保存…',saveNotes)}>保存参考资料</button></div>
        </section></details>
        {!modelReady&&<p>请先在设置中配置文稿生成服务。</p>}
        </>}
      {step==='plan'&&<details className="research-evidence match-history"><summary>已确认依据 · {selected.length}条切片 · {picked.length}篇参考文章{notes?' · 含学习成果':''}<ChevronDown size={15}/></summary>
          {chunks.filter(t=>selected.includes(t.id)).map(t=><p key={t.id}>{t.title}</p>)}
          {picked.map(a=><div className="reference-item" key={a.id}>
            <small>{a.sourceName||'参考文章'}</small>
            {/^https?:\/\//i.test(a.url||'')?<a href={a.url} target="_blank" rel="noopener noreferrer">{a.title} ↗</a>:<span>{a.title}</span>}
          </div>)}
          {notes&&<p className="learning-copy">{notes}</p>}
        </details>}
      {step==='plan'&&plan&&<PlanEditor refresh={refreshPlanning} report={report} keyword={keyword} plan={plan} change={v=>setPlans(prev=>({...prev,[key]:v}))}
        names={Object.fromEntries(indices.map(i=>[i,groups[i]?.name||groups[i]?.coreKeyword||keyword]))}
        error={problem}/>}
      {step==='board'&&<SeoBoard key={calendarTarget?JSON.stringify(calendarTarget):board?.id} calendarTarget={calendarTarget} onScheduleChange={onScheduleChange} onOpenTask={onOpenTask} onConfirmed={setBoard} initial={board} request={request} modelReady={modelReady} onTask={onTask} busy={setBusy} reading={calendarOnly?setCalendarRead:setBusy} dirty={setUnsaved} stop={stopping}/>}
      {stageIndex>0&&step!=='board'&&<>
        {!!report.dialogue?.length&&<details className="research-evidence"><summary>补充要求 · {report.dialogue.length}条<ChevronDown size={16}/></summary><section className="research-chat" aria-label="本次讨论">{report.dialogue.map((turn:Row,i:number)=><div key={i}><p className="research-user"><small>你的补充</small>{turn.user}</p><p><small>Innatia</small>{turn.reply}</p></div>)}</section></details>}
        {stageIndex>1&&<div className="brief-actions">
          {step==='plan'&&<button type="button" disabled={clean||!!problem} onClick={()=>void run('正在保存规划…',async()=>{await saveNotes();await persist();})}>{clean?'规划已保存':'保存规划'}</button>}
          <button className="launch-primary" disabled={!!suggestion||!!feedback.trim()||!indices.length||(stageIndex>=3&&(!selected.length||!!suggestion))||(step==='plan'&&!!problem)} onClick={nextStep}>
            {stageIndex===2?'核对内容依据':stageIndex===3?'规划内容':retainOnly?'下一步：确认保留':'下一步：发布排期'}<ArrowRight size={16}/>
          </button>
        </div>}
      </>}
    </fieldset>
    {step==='board'&&busy==='准备生成…'&&<button style={{position:'sticky',bottom:12,zIndex:3}} type="button" onClick={()=>{stopping.current=true;setBusy('停止中')}}>完成当前篇后停止</button>}
    {busy&&!busy.startsWith('查询百度排名')&&step!=='brief'&&step!=='board'&&!(step==='geo'&&/^(正在拆解|正在保存系列|正在学习引用)/.test(busy))&&<p role="status">{step==='pending'?<span className="prompt-thinking-label">{busy}</span>:busy}{step==='pending'&&<button type="button" onClick={()=>analysisRequest.current?.abort()}>停止等待分析</button>}</p>}
    {error&&(step!=='seeds'?<UIFeedback tone="error">{error}</UIFeedback>:!editing&&<UIFeedback tone="error" variant="toast" onDismiss={()=>setError('')}>{error}</UIFeedback>)}
    {back[step]&&<footer><button className="launch-back" disabled={!!busy} onClick={()=>step==='sources'||step==='intent'?void run('正在保存参考资料…',async()=>{await saveNotes();go(back[step]!) }):leave(()=>go(back[step]!))}><ArrowLeft size={16} aria-hidden="true"/>上一步</button>
      {step==='seeds'&&<button className="launch-primary intent-next" disabled={!!busy||!clusters.length||!!editing} onClick={analyze}>
        {manual?'下一步：查询月均搜索量':reuseResult?'查看研究结果':'开始关键词研究'}<ArrowRight size={16}/></button>}
      {step==='volumes'&&<button type="button" className="launch-primary intent-next" disabled={!!busy||!batchValid} onClick={analyze}>
        {reuseResult?'查看研究结果':batchValid&&parsed.missing.length?'用已匹配的'+parsed.entries.length+'个词分析':'确认并分析关键词'}<ArrowRight size={16}/></button>}
      {step==='analysis'&&<button type="button" className="launch-primary intent-next" disabled={!!busy||needsSelection||!!feedback.trim()} onClick={nextStep}>下一步：查看搜索意图<ArrowRight size={16} aria-hidden="true"/></button>}
    </footer>}
    {!comparisonOnly&&stageIndex>0&&stageIndex<4&&<details className="research-evidence seo-extra"><summary>补充需求，重新分析<ChevronDown size={16}/></summary><form className="research-reply" onSubmit={e=>{e.preventDefault();revise();}}>
          <textarea aria-label="补充写作要求" placeholder="给Innatia发消息…" rows={2} disabled={!!busy} maxLength={800} value={feedback} onChange={e=>setFeedback(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();revise();}}}/>
          <button className="launch-primary" disabled={!!busy||!feedback.trim()} aria-label="发送补充要求"><ArrowUp size={16}/></button>
        </form></details>}
  </>;
  if(workspace)return <section className="seo-launch research-workspace" data-step={step} aria-labelledby="seo-launch-title">{content}</section>;
  return <dialog ref={dialog} className="seo-launch" data-step={step} aria-labelledby="seo-launch-title" onCancel={e=>{e.preventDefault();if(!lock.current)onClose();}}>{content}</dialog>;
}
