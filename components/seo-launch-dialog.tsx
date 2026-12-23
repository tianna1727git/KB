'use client';
import {useEffect,useRef,useState} from 'react';
import {INSIGHT_DAYS} from '../lib/studio/insights-policy.mjs';
import {ArrowUp, ArrowLeft, Bookmark, Plus, ChevronLeft, ChevronRight, ChevronDown, Square, ArrowRight, Search, Sparkles, X} from 'lucide-react';
import './seo-launch-dialog.css';
import {PlanEditor} from './seo-plan-editor';
import {propose,planError,type Plan} from '../lib/studio/content-plan';
import {spring} from './sidebar-springs';
import {GeoFlow,type GeoDraft} from './geo-flow';
import {UIFeedback} from './ui-feedback';

function SelectFrame({children}:{children:React.ReactNode}){
  return <span className="launch-select">{children}<ChevronDown size={16} aria-hidden="true"/></span>;
}

type Row = Record<string,any>;
type Props = {draft?:GeoDraft;onGeoSettings:(draft:GeoDraft)=>void;request:(path:string,body?:Row,signal?:AbortSignal)=>Promise<Row>;modelReady:boolean;onTask:(task:Row)=>void;onClose:()=>void};
const promptMotion = {
  '--prompt-height': spring(420,34),
  '--prompt-status': spring(380,30),
  '--prompt-icon': spring(520,30),
} as React.CSSProperties;
const researchSteps = [
  ['analysis','关键词'], ['intent','搜索意图'], ['sources','内容依据'], ['plan','内容规划'], ['support','写作Brief']
] as const;
const progressMotion = {
  '--progress-line':spring(160,22), '--progress-fill':spring(260,24),
  '--progress-check':spring(140,20), '--progress-pop':spring(500,14),
  '--progress-active':spring(300,26),
} as React.CSSProperties;

const headings = {
  type:'选择任务类型', geo:'GEO内容研究', origin:'从哪里开始？', saved:'选择Saved Insights',
  brief:'新建SEO任务', pending:'分析关键词', analysis:'分析关键词', intent:'确认搜索意图', sources:'核对内容依据', plan:'规划主题内容', support:'确认写作Brief'
};
type Step = keyof typeof headings;

type LaunchOption = {
  name:string; description:string; icon:typeof Search; onChoose:()=>void;
  disabled?:boolean; count?:number;
};

function LaunchChoices({options}:{options:[LaunchOption,LaunchOption]}){
  const [hover,setHover]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const active=hover??focus;
  return <div className="launch-types" data-side={active} onPointerLeave={()=>setHover(null)}>
    <span className="launch-type-ink" aria-hidden="true"/>
    {options.map(({name,description,icon:Icon,onChoose,disabled,count},i)=>
      <button key={name} type="button" disabled={disabled} data-lit={active===i} aria-label={name}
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
function SourceResult({article:a,fetchFull}:{article:Row;fetchFull:()=>void}){
  const types:Record<string,string>={wechat:'微信公众号',website:a.isOwned?'官网':'网站或栏目',rss:'RSS/Atom',faq:'FAQ'};
  const terms:string[]=a.matched||[];
  const time=Date.parse(a.publishedAt);
  const published=Number.isFinite(time)?new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(time)+'（北京时间）':'未提供';
  return <details className="launch-source"><summary>
    <span className="launch-source-title"><Highlight text={a.title||'无标题'} terms={terms}/></span>
    <small>{[types[a.sourceType]||'其他信源',a.sourceName||'来源名称未提供','发布时间：'+published,...(a.snapshotDate?['官网正文快照 · '+a.snapshotDate]:[])].join(' · ')}</small>
  </summary>
  {a.matchEvidence&&<blockquote>命中原文 · <Highlight text={a.matchEvidence} terms={terms}/></blockquote>}
  {a.content||a.body?<p><Highlight text={a.content||a.body} terms={terms}/></p>:<><p>尚未采集全文。</p>{a.excerpt&&<p>摘要 · <Highlight text={a.excerpt} terms={terms}/></p>}{a.provider==='mangyun'&&a.url&&<button onClick={fetchFull}>获取全文（按实时价格计费）</button>}</>}
  {a.url&&<a href={a.url} target="_blank" rel="noreferrer">打开原文</a>}</details>;
}

function ChunkPicker({chunks,selected,change,recheck}:{chunks:Row[],selected:string[],change:(ids:string[])=>void,recheck:()=>void}){
  const [query,setQuery]=useState(''),[only,setOnly]=useState(false);
  const visible=chunks.filter(c=>(!only||selected.includes(c.id))&&[c.title,c.sourceName,c.excerpt].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const visibleIds=visible.map(c=>c.id);
  const all=visible.length>0&&visible.every(c=>selected.includes(c.id));
  return <section className="term-panel evidence-picker">
    <div className="term-heading"><strong>知识切片<span>已选{selected.length}/{chunks.length}</span></strong>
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

const briefFields=[
  ['title','文章标题',200,1],['intent','搜索意图',300,2],['angle','核心问题',500,2],
  ['secondaryKeywords','次级关键词',400,2],['outline','文章结构（每行一个小标题）',1800,6],
  ['brand','品牌切入点',500,3],['requirements','补充要求',800,3]
] as const;

const fitLabels:Record<string,string>={A:'核心业务词',B:'场景相关词',C:'间接相关',D:'泛词',E:'无关词'};
function IntentGroup({group,rows,active,choose}:{group:Row,rows:Row[],active:boolean,choose:()=>void}){
  const terms=[...new Set<string>([group.coreKeyword,...(group.relatedKeywords||[])].filter(Boolean))];
  const evidence=terms.map(keyword=>{
    const row=rows.find(r=>r.keyword===keyword);
    const metric=group.keywordData?.find((m:Row)=>m.keyword===keyword);
    const traffic=row?.metrics?.baidutrafficwords,long=row?.metrics?.longkeyword;
    return {keyword,grade:row?.fit?.grade,
      pc:metric?.pcEstimate??traffic?.pcSearchVolume??long?.pcSearchVolume,
      mobile:metric?.mobileEstimate??traffic?.mobileSearchVolume??long?.mobileSearchVolume};
  });
  const recommended=evidence.filter(r=>r.grade==='A'||r.grade==='B').length;
  const graded=evidence.every(r=>r.grade);
  return <section className="term-panel intent-group">
    <label className="intent-choice"><input type="checkbox" name="seo-intent" checked={active} onChange={choose}/><strong>{group.name||group.coreKeyword}</strong></label>
    <p>{group.reason}</p>
    <small>核心词：{group.coreKeyword} · 共{terms.length}个词{graded&&'，其中'+recommended+'个推荐词'}</small>
    <details>
      <summary>查看关键词与百度数据<ChevronDown size={15} aria-hidden="true"/></summary>
      <div className="candidate-scroll"><table className="inna-records candidate-table" aria-label={group.coreKeyword+'分组依据'}>
        <thead><tr><th>关键词</th><th>业务相关性</th><th>PC预估</th><th>移动预估</th></tr></thead>
        <tbody>{evidence.map(r=><tr key={r.keyword}><td>{r.keyword}</td><td>{fitLabels[r.grade]||'—'}</td>
          <td>{r.pc==null||r.pc===''?'—':r.pc}</td><td>{r.mobile==null||r.mobile===''?'—':r.mobile}</td></tr>)}</tbody>
      </table></div>
      <small>预估流量不等于月搜索量。0表示返回值为零，—表示缺少数据。</small>
    </details>
  </section>;
}

function CandidateTerms({rows,note}:{rows:Row[],note?:string}){
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const graded=rows.some(row=>row.fit);
  const recommended=rows.filter(row=>['A','B'].includes(row.fit?.grade));
  const excluded=rows.filter(row=>['D','E'].includes(row.fit?.grade));
  const [filter,setFilter]=useState(recommended.length?'推荐':'全部');
  const groups:Record<string,Row[]>={'推荐':recommended,'核心业务词':rows.filter(row=>row.fit?.grade==='A'),'场景相关词':rows.filter(row=>row.fit?.grade==='B'),'间接相关':rows.filter(row=>row.fit?.grade==='C'),'全部':rows,'已过滤':excluded};
  const term=query.trim().toLocaleLowerCase();
  const matches=groups[filter].filter(row=>row.keyword.toLocaleLowerCase().includes(term));
  const [size,setSize]=useState(5);
  const pages=Math.ceil(matches.length/size);
  const current=Math.min(page,Math.max(0,pages-1));
  const start=current*size;
  const visiblePages=Array.from({length:pages},(_,i)=>i).filter(i=>
    pages<=7||i===0||i===pages-1||
    (current<4?i<=4:current>=pages-4?i>=pages-5:Math.abs(i-current)<=1));
  const sources:Record<string,string>={longkeyword:'长尾词',baidutrafficwords:'流量词'};
  return <section className="term-panel candidate-panel" aria-label="候选关键词">
    <div className="term-heading"><strong>候选关键词<span>{rows.length}</span></strong>
      <label className="term-search"><Search size={15} aria-hidden="true"/>
        <input type="search" aria-label="搜索候选词" placeholder="搜索候选词" value={query}
          onChange={e=>{setQuery(e.target.value);setPage(0);}}/>
      </label>
    </div>
    {graded&&<>
      <small>推荐词按业务相关性筛选。切换分类只影响列表，不改变搜索意图分组。</small>
      <div className="term-filters" role="group" aria-label="业务相关性">{Object.entries(groups).map(([name,list])=>
        <button type="button" key={name} aria-pressed={filter===name} onClick={()=>{setFilter(name);setPage(0);}}>{name}<span>{list.length}</span></button>)}</div>
    </>}
    {note&&<p>{note}</p>}
    {matches.length?<div className="candidate-scroll"><table className="inna-records candidate-table"><thead><tr><th>关键词</th>{graded&&<th>业务相关性与依据</th>}<th>百度来源</th><th>PC预估</th><th>移动预估</th></tr></thead>
      <tbody>{matches.slice(start,start+size).map(row=>{
        const traffic=row.metrics?.baidutrafficwords,long=row.metrics?.longkeyword;
        return <tr key={row.keyword}><td title={row.keyword}>{row.keyword}</td>
          {graded&&<td>{row.fit?<details className="fit-reason"><summary>{fitLabels[row.fit.grade]||row.fit.grade}<ChevronDown size={13} aria-hidden="true"/></summary><small>{row.fit.reason}</small></details>:'—'}</td>}<td>{(row.sources||[]).map((id:string)=>sources[id]||id).join('、')}{row.expandedFrom&&<small>拓词自「{row.expandedFrom}」</small>}</td>
          <td>{traffic?.pcSearchVolume??long?.pcSearchVolume??'—'}</td><td>{traffic?.mobileSearchVolume??long?.mobileSearchVolume??'—'}</td></tr>;
      })}</tbody></table></div>:<p>{!rows.length?'暂无候选词':filter==='推荐'&&!recommended.length?'暂无核心或场景相关词，可查看间接相关词或尝试业务拓词。':'没有匹配的候选词'}</p>}
    {matches.length>0&&<nav className="candidate-pages" aria-label="候选关键词分页">
      <div className="page-info">
        <span aria-live="polite">{start+1}–{Math.min(start+size,matches.length)}条，共{matches.length}条</span>
        <SelectFrame><select aria-label="每页条数" value={size} onChange={e=>{setSize(Number(e.target.value));setPage(0);}}>
          {[5,10,20,50].map(n=><option key={n} value={n}>{n}条/页</option>)}
        </select></SelectFrame>
      </div>
      {pages>1&&<div className="page-links">
        <button type="button" aria-label="上一页" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
        {visiblePages.map((i,index)=><span key={i}>
          {index>0&&i-visiblePages[index-1]>1&&<span aria-hidden="true">…</span>}
          <button type="button" aria-label={'第'+(i+1)+'页'} aria-current={current===i?'page':undefined} onClick={()=>setPage(i)}>{i+1}</button>
        </span>)}
        <button type="button" aria-label="下一页" disabled={current+1>=pages} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
      </div>}
    </nav>}
  </section>;
}

function ExpansionIdeas({ideas,used,onQuery}:{ideas:string[],used:number,onQuery:(idea:string)=>void}){
  const [selected,setSelected]=useState('');
  return <section className="term-panel" aria-label="待验证的业务拓词">
    <div className="term-heading"><strong>待验证的业务拓词<span>可选</span></strong><small>还可查询{3-used}次</small></div>
    <small>以下是AI建议，尚无百度数据。无需拓词时，直接点击「下一步」即可。</small>
    <div className="term-filters">{ideas.map(idea=>
      <button key={idea} type="button" aria-pressed={selected===idea} onClick={()=>setSelected(selected===idea?'':idea)}>{idea}</button>)}</div>
    <div className="term-heading"><small>每次查询会调用百度长尾词接口并重新分析，可能产生费用。</small>
      <button className="term-query" type="button" disabled={!ideas.includes(selected)} onClick={()=>onQuery(selected)}><Search size={15} aria-hidden="true"/>查询并更新分析</button>
    </div>
  </section>;
}

export function SeoLaunchDialog({draft,onGeoSettings,request,modelReady,onTask,onClose}:Props){
  const dialog=useRef<HTMLDialogElement>(null), lock=useRef(false);
  const [step,setStep]=useState<Step>(draft?'geo':'type'),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const [saved,setSaved]=useState<Row[]|null>(null),[personas,setPersonas]=useState<Row[]>([]);
  const [fieldErrors,setFieldErrors]=useState<{keyword?:string;persona?:string}>({});
  const keywordInput=useRef<HTMLTextAreaElement>(null),personaInput=useRef<HTMLSelectElement>(null);
  const [keyword,setKeyword]=useState(''),[personaId,setPersonaId]=useState(''),[audience,setAudience]=useState('');
  const [report,setReport]=useState<Row>({}),[fromSaved,setFromSaved]=useState(false);
  const [chosen,setChosen]=useState<number[]>([]);
  const [plans,setPlans]=useState<Record<string,Plan>>({});
  const [version,setVersion]=useState(''),[savedPlan,setSavedPlan]=useState('');
  function resetPlan(item?:Row){
    const plan:Plan|undefined=item?.contentPlan;
    setChosen(plan?.groups||[item?.report?.keywordClusters?.[item.workflow?.selectedCluster]?item.workflow.selectedCluster:0]);
    setPlans(plan?{[plan.groups.join(',')]:plan}:{});
    setVersion(item?.planVersion||'');setSavedPlan(plan?JSON.stringify(plan):'');
    setBriefKey('');setPrevious(null);
  }
  const [brief,setBrief]=useState<Row>({}),[briefKey,setBriefKey]=useState(''),[previous,setPrevious]=useState<Row|null>(null);
  const [siteNotice,setSiteNotice]=useState('');
  const [guides,setGuides]=useState(false);
  const [sources,setSources]=useState<Row[]>([]),[sourceId,setSourceId]=useState(''),[period,setPeriod]=useState(0);
  const [picked,setPicked]=useState<Row[]>([]),[notes,setNotes]=useState('');
  const [suggestion,setSuggestion]=useState('');
  const [chunks,setChunks]=useState<Row[]>([]),[selected,setSelected]=useState<string[]>([]);
  const [sourceError,setSourceError]=useState('');
  const dirty=notes.trim()!==(report.learningNotes||'');
  function resetLearning(text=''){
    setBrief({});setBriefKey('');setPrevious(null);setNotes(text);setSuggestion('');setPicked([]);setSourceId('');setPeriod(0);setGuides(false);
    setScope('related');setArticles(null);setSiteNotice('');
  }
  useEffect(()=>{
    if(step!=='sources')return;
    let active=true;
    setSourceError('');
    request('insightsSourceList').then(data=>{
      if(active)setSources(data.sources);
    }).catch(()=>{if(active)setSourceError('信源加载失败，请重新检查。');});
    return ()=>{active=false;};
  },[step,request,chunks]);
  const [days,setDays]=useState(15),[scope,setScope]=useState<'all'|'related'>('related'),[articles,setArticles]=useState<Row|null>(null);
  const [feedback,setFeedback]=useState('');
  const workspace=step==='geo'||step==='pending'||researchSteps.some(([id])=>id===step);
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
  useEffect(()=>{
    if(step!=='origin')return;
    let active=true;
    setSaved(null);
    setCountFailed(false);
    request('insightsSavedResearch').then(result=>{
      if(active)setSaved(result.items||[]);
    }).catch(()=>{if(active)setCountFailed(true);});
    return ()=>{active=false;};
  },[step,request]);
  function go(next:Step){setError('');setFieldErrors({});setStep(next);}
  async function run(label:string,operation:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(label);setError('');
    try{await operation();}catch(e){setError(e instanceof Error?e.message:'请求失败，请重试');}
    finally{lock.current=false;setBusy('');}
  }
  function begin(savedMode:boolean){
    void run('正在加载…',async()=>{
      if(savedMode && saved===null)setSaved((await request('insightsSavedResearch')).items||[]);
      if(!savedMode)setPersonas(((await request('personaSettings')).personas||[]).filter((p:Row)=>p.enabled));
      setFeedback('');setScope('related');setFromSaved(savedMode);setArticles(null);setKeyword('');setPersonaId('');setAudience('');setDays(15);
      go(savedMode?'saved':'brief');
    });
  }
  function restore(item:Row){
    setChunks([]);resetLearning(item.report.learningNotes);setKeyword(item.keyword);setAudience(item.audience||'');setDays(item.days||15);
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
  function analyze(){
    if(lock.current)return;
    const invalid={...(!keyword.trim()?{keyword:'请输入关键词'}:{}),...(!personaId?{persona:'请选择目标读者'}:{})};
    setFieldErrors(invalid);
    if(invalid.keyword||invalid.persona){(invalid.keyword?keywordInput.current:personaInput.current)?.focus();return;}
    go('pending');
    void run('正在分析关键词…',async()=>{
      const controller=new AbortController();
      analysisRequest.current=controller;
      try {
        const result=await request('insightsResearch',{keyword:keyword.trim(),audience,days},controller.signal);
        if(controller.signal.aborted){go('brief');}else{setChunks([]);resetLearning();setReport(result);resetPlan();go('analysis');}
      } catch(e){if(controller.signal.aborted)go('brief');else throw e;}
      finally{analysisRequest.current=null;}

    });
  }
  async function loadArticles(page:number,windowDays=period,mode=scope,include=guides){
    const params=new URLSearchParams({view:'seo-browser',sourceId,q:mode==='all'?'':keyword.trim(),days:String(windowDays),page:String(page),includeGuides:include?'1':'0'});
    setArticles(await request('insights?'+params));
  }
  function browse(page=1,windowDays=period,mode=scope,include=guides){
    setSiteNotice('');setArticles(null);setPeriod(windowDays);setScope(mode);
    void run('正在读取信源…',()=>loadArticles(page,windowDays,mode,include));
  }
  function learn(){
    void run('正在分析所选文章…',async()=>{
      const result=await request('insightsLearn',{savedId:report.savedId,savedAt:report.savedAt,ids:picked.map(a=>a.id)});
      if(notes.trim())setSuggestion(result.notes);else setNotes(result.notes);
    });
  }
  async function saveNotes(){
    if(!dirty)return;
    const result=await request('insightsLearnSave',{savedId:report.savedId,savedAt:report.savedAt,previous:report.learningNotes||'',notes});
    setReport({...report,learningNotes:result.notes});setNotes(result.notes);
  }
  function collectRelatedSites(){void run('正在采集官网内容…',async()=>{
    setSiteNotice('');
    const result=await request('insightsRefresh',{officialKeyword:keyword.trim(),sourceId});
    const errors=result.details.filter((d:Row)=>d.error).map((d:Row)=>d.name+'：'+d.error);
    setSiteNotice(['本轮读取'+result.readCount+'篇官网文章',...errors].join(' · '));
    await loadArticles(1);
  });}
  function fetchFull(article:Row){void run('正在获取全文…',async()=>{
    await request('insightsArticleContent',{url:article.url});
    await loadArticles(articles?.page||1);
  });}
  function checkSupport(){
    void run('正在检索知识切片…',async()=>{
      const items:Row[]=(await request('writingSupport',{keyword:keyword.trim()})).items;
      setChunks(items);setSelected(items.filter(item=>!chunks.length||selected.includes(item.id)).map(item=>item.id));go('sources');
    });
  }
  function expandTerm(expand:string){
    void run('正在查询百度长尾词并更新研究…',async()=>{
      await saveNotes();
      const next=await request('insightsResearch',{keyword:keyword.trim(),audience,days,expand,savedAt:report.savedAt});
      setReport(next);resetPlan();setArticles(null);setChunks([]);setSelected([]);
    });
  }
  function revise(){
    if(!feedback.trim()||lock.current)return;
    void run('正在根据补充要求调整…',async()=>{
      await saveNotes();
      const next=await request('insightsResearch',{keyword:keyword.trim(),audience,days,feedback:feedback.trim(),savedAt:report.savedAt});
      setReport(next);resetPlan();setFeedback('');setArticles(null);
      if(step==='analysis'||step==='sources')go('intent');
    });
  }
  const groups:Row[]=report.keywordClusters||[];
  const indices=groups.length?groups.map((_,i)=>i).filter(i=>chosen.includes(i)):[-1];
  const key=indices.join(',');
  const initial=step==='plan'?propose(report,keyword,indices):undefined;
  const plan=plans[key]||initial;
  const problem=step==='plan'?planError(plan,groups.length):'';
  const article=plan?.items.find(a=>a.id===plan.current);
  const briefResearch={id:report.savedId,savedAt:report.savedAt,cluster:article?.groups[0]??-1,notes:notes.trim(),articleId:article?.id};
  const clean=!!version&&savedPlan===JSON.stringify(plan);
  async function persist(){
    if(clean)return version;
    const result=await request('saveContentPlan',{id:report.savedId,savedAt:report.savedAt,version,plan});
    setVersion(result.version);setSavedPlan(JSON.stringify(plan));
    setSaved(prev=>prev?.map(s=>s.id===report.savedId?{...s,contentPlan:plan,planVersion:result.version,report:{...s.report,learningNotes:notes.trim()}}:s)??null);
    return result.version as string;
  }
  const selectedChunks=chunks.filter(c=>selected.includes(c.id));
  const supportSnapshots=selectedChunks.map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}));
  const inputKey=JSON.stringify([briefResearch,supportSnapshots,article]);
  const reusable=briefKey===inputKey;
  const complete=['title','intent','angle','outline'].every(k=>brief[k]?.trim());
  function generate(regenerate=false){
    if(!article||problem)return;
    if(reusable&&clean&&!regenerate){go('support');return;}
    void run('正在根据搜索意图和所选切片生成Brief…',async()=>{
      await saveNotes();
      const savedVersion=await persist();
      setPlans(prev=>({...prev,[key]:plan}));
      const result=await request('generateWritingBrief',{keyword:keyword.trim(),briefResearch:{...briefResearch,version:savedVersion},supportSnapshots,previous:regenerate&&complete?brief:undefined});
      setPrevious(regenerate?brief:null);setBrief(result.brief);setBriefKey(inputKey);go('support');
    });
  }
  function write(){
    if(!complete||!reusable)return;
    void run('正在创建写作任务…',async()=>{
      const writingRules=[...(report.dialogue||[]).map((turn:Row)=>turn.user),brief.requirements].filter(Boolean).join('\n');
      if(writingRules.length>5000)throw Error('补充要求过长，请精简后重试');
      const task=await request('createTask',{keyword:keyword.trim(),topic:brief.title.trim(),audience,
        writingRules,personaId:personaId||undefined,platform:'官网',autoProduce:true,titleSelection:true,
        briefResearch:{...briefResearch,version},confirmedBrief:brief,supportSnapshots});
      if(mounted.current)onTask(task);
    });
  }
  const back:Partial<Record<Step,Step>>={pending:'brief',geo:'type',origin:'type',brief:'origin',saved:'origin',analysis:fromSaved?'saved':'brief',intent:'analysis',sources:'intent',plan:'sources',support:'plan'};
  const stageIndex=researchSteps.findIndex(([id])=>id===step);
  const candidates:Row[]=report.demand?.keywords||[];

  const nextStep=()=>{if(step==='analysis')go('intent');else if(step==='intent')checkSupport();else if(step==='sources')go('plan');else if(step==='plan')generate();else write();};
  const content=<>
    <header><h2 ref={heading} tabIndex={workspace?-1:undefined} id="seo-launch-title">{headings[step]}{step==='saved'&&saved&&<span className="inna-count">{saved.length}</span>}</h2><button type="button" className="launch-close" disabled={!!busy} aria-label="关闭" onClick={onClose}><X size={18} aria-hidden="true"/></button></header>
    <fieldset disabled={!!busy&&step!=='brief'}>
      {workspace&&step!=='geo'&&keyword&&<div className="research-prompt"><strong>{keyword}</strong>{audience&&<small>目标读者 · {audience}</small>}</div>}
      {step==='pending'&&!busy&&error&&<button className="launch-primary" onClick={analyze}>重新分析</button>}
      {step==='type'&&<LaunchChoices options={[
        {name:'SEO',description:'搜索引擎优化',icon:Search,onChoose:()=>go('origin')},
        {name:'GEO',description:'生成式引擎优化',icon:Sparkles,onChoose:()=>go('geo')}
      ]}/>}
      {step==='geo'&&<GeoFlow busy={!!busy} draft={draft} onSettings={onGeoSettings} request={request} modelReady={modelReady} run={run} onTask={onTask} Picker={ChunkPicker}/>}
      {step==='origin'&&<LaunchChoices options={[
        {name:'Saved Insights',icon:Bookmark,onChoose:()=>begin(true),count:saved?.length,
          disabled:saved===null&&!countFailed,description:saved?'已保存的分析':countFailed?'加载失败，点击重试':'正在加载…'},
        {name:'新的SEO任务',description:'从关键词开始分析',icon:Plus,onChoose:()=>begin(false)}
      ]}/>}
      {step==='saved'&&(saved?.length?<div className="launch-saved-list">{saved.map(s=>{
        const timestamp=Date.parse(s.savedAt);
        return <button className="launch-saved-row" key={s.id} onClick={()=>restore(s)}>
          <span className="launch-saved-text"><strong>{s.keyword}</strong>{s.audience&&<small>{s.audience}</small>}</span>
          <time dateTime={Number.isFinite(timestamp)?s.savedAt:undefined}>{Number.isFinite(timestamp)?savedDate.format(timestamp):'—'}</time>
          <ArrowRight size={14} aria-hidden="true"/>
        </button>;
      })}</div>:<p>还没有保存的关键词研究。<button onClick={()=>begin(false)}>新建任务</button></p>)}
      {step==='brief'&&<>
        <p className="prompt-question">为哪个SEO关键词规划内容写作任务？</p>
        <form noValidate className="keyword-prompt" style={promptMotion} data-busy={!!busy} onSubmit={e=>{e.preventDefault();analyze();}}>
          <div className="prompt-field">
            <div className="prompt-measure" aria-hidden="true" ref={mirror}>{keyword+'\u200b'}</div>
            <textarea ref={keywordInput} autoFocus rows={1} aria-label="关键词" aria-invalid={!!fieldErrors.keyword} aria-describedby={fieldErrors.keyword?'keyword-error':undefined} required placeholder="请输入关键词" maxLength={200}
              value={keyword} disabled={!!busy} style={{height:fieldHeight+16}} onChange={e=>{const value=e.currentTarget.value;setKeyword(value);if(value.trim())setFieldErrors(current=>({...current,keyword:undefined}));}}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();if(!busy)e.currentTarget.form?.requestSubmit();}}}/>
          </div>
          {saved?.some(s=>s.keyword===keyword.trim()&&s.contentPlan)&&<UIFeedback tone="error">重新分析会替换此关键词的研究和规划。要继续编辑，请从Saved Insights打开。</UIFeedback>}
          {fieldErrors.keyword&&<UIFeedback id="keyword-error" tone="error">{fieldErrors.keyword}</UIFeedback>}
          <div className="prompt-actions">
            <SelectFrame><select ref={personaInput} aria-label="目标读者" aria-invalid={!!fieldErrors.persona} aria-describedby={fieldErrors.persona?'persona-error':undefined} required disabled={!!busy} value={personaId} onChange={e=>{setPersonaId(e.target.value);if(e.target.value)setFieldErrors(current=>({...current,persona:undefined}));const p=personas.find(x=>x.id===e.target.value);setAudience(p?p.name+'｜'+p.title:'');}}>
              <option value="">选择目标读者</option>{personas.map(p=><option key={p.id} value={p.id}>{p.name}｜{p.title}</option>)}</select></SelectFrame>
            <button className="launch-primary prompt-send" type={busy?'button':'submit'}
              aria-label={busy?'停止等待分析':'发送关键词分析'} title={busy?'停止等待分析':'发送关键词分析'}
              onClick={e=>{if(busy){e.preventDefault();analysisRequest.current?.abort();}}}>
              <ArrowUp size={17} aria-hidden="true"/><Square size={11} fill="currentColor" aria-hidden="true"/>
            </button>
          </div>
          {fieldErrors.persona&&<UIFeedback id="persona-error" tone="error">{fieldErrors.persona}</UIFeedback>}
          <div className="prompt-status" role="status">
            {busy&&<><span className="prompt-thinking-dot" aria-hidden="true"/><span className="prompt-thinking-label">正在分析关键词…</span></>}
          </div>
        </form>
        {!personas.length&&<p>请先在设置中启用目标读者Persona。</p>}
      </>}
      {stageIndex>=0&&<ol className="research-progress" style={progressMotion} aria-label="SEO研究进度">
        {researchSteps.map(([id,label],i)=><li key={id} data-state={i<stageIndex?'done':i===stageIndex?'current':'pending'} aria-current={i===stageIndex?'step':undefined}>
          <span className="progress-node" aria-hidden="true"><b>{i+1}</b><svg viewBox="0 0 24 24"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          <span>{label}</span>
        </li>)}
      </ol>}
      {stageIndex>=0&&stageIndex<3&&(version||Object.keys(plans).length>0)&&<small>重新拓词或发送补充要求会重做研究并替换原规划。仅切换步骤不会重做研究。</small>}
      {step==='analysis'&&<>
        <p><small>Innatia</small>{report.observations?.[0]?.replace(/A\s*[/／]\s*B级(?:长尾词)?/g,'核心业务词和场景相关词')||'本轮研究返回了'+candidates.length+'个候选词。'}</p>
        <CandidateTerms key={report.savedAt} rows={candidates} note={report.demand?.note}/>
        {report.demand?.expansions?.map((item:Row)=><small key={item.keyword}>「{item.keyword}」返回 {item.count} 个长尾词，已合并去重。</small>)}
        {!!report.expansionIdeas?.length&&(report.demand?.expansions?.length||0)<3&&<ExpansionIdeas key={report.savedAt} ideas={report.expansionIdeas} used={report.demand?.expansions?.length||0} onQuery={expandTerm}/>}
        {report.importedKeywords?.length>0&&<details><summary>查看导入词表</summary><p>{report.importedKeywords.map((r:Row)=>r.keyword).join('、')}</p></details>}
      </>}
      {step==='intent'&&<>
        {!!report.keywordClusters?.length&&<small>已选{indices.length}/{groups.length}个意图，可多选。核对内容依据后将按意图规划文章。</small>}
        {(report.keywordClusters||[]).map((c:Row,i:number)=><IntentGroup active={chosen.includes(i)} choose={()=>setChosen(chosen.includes(i)?chosen.filter(n=>n!==i):[...chosen,i])} group={c} rows={candidates} key={i}/>)}
        {!report.keywordClusters?.length&&<p>当前数据不足以形成关键词分组，可补充意图或继续核对内容依据。</p>}
      </>}
      {step==='sources'&&<>
        <small>{groups.length?'已选'+indices.length+'个方向，共用以下内容依据。':'按原关键词规划。'}生成Brief时仅采用与当前篇相关的素材。</small>
        <ChunkPicker chunks={chunks} selected={selected} change={setSelected} recheck={checkSupport}/>
        <section className="term-panel evidence-picker">
          <div className="term-heading"><strong>信源文章<span>可选</span></strong><small>按发布时间或更新时间筛选</small></div>
          <div className="launch-controls">
            <label>1. 选择信源<SelectFrame><select value={sourceId} onChange={e=>{setSourceId(e.target.value);setPeriod(0);setScope('related');setArticles(null);setGuides(false);setSiteNotice('');}}>
              <option value="">请选择信源</option>
              {sources.map(source=><option key={source.id} value={source.id}>{source.name}</option>)}
            </select></SelectFrame></label>
            <label>2. 选择时间<SelectFrame><select disabled={!sourceId} value={period} onChange={e=>browse(1,Number(e.target.value))}>
              <option value={0} disabled>请选择时间范围</option>
              {INSIGHT_DAYS.map(d=><option key={d} value={d}>近{d}天</option>)}
            </select></SelectFrame></label>
          </div>
          {sourceError&&<UIFeedback tone="error">{sourceError}</UIFeedback>}
          {!sourceError&&!sources.length&&<small>请在Settings的Sources中启用信源。</small>}
          {!!period&&<>
            <div className="term-filters">
              <button aria-pressed={scope==='related'} onClick={()=>browse(1,period,'related')}>与「{keyword}」相关</button>
              <button aria-pressed={scope==='all'} onClick={()=>browse(1,period,'all')}>全部文章</button>
              {period<180&&<button onClick={()=>browse(1,INSIGHT_DAYS.find(d=>d>period))}>扩大到近{INSIGHT_DAYS.find(d=>d>period)}天</button>}
              {sources.some(s=>s.id===sourceId&&s.type==='website')&&<button aria-pressed={guides} onClick={()=>{setGuides(!guides);browse(1,period,scope,!guides);}}>包含更早或无日期的官网参考页</button>}
              <button onClick={()=>browse()}>重新检索</button>
            </div>
            {articles&&<>
              <small aria-live="polite">找到{articles.total}篇文章 · {scope==='all'?'包含与当前关键词无关的文章':'仅显示关键词相关内容'}</small>
              {!articles.total&&scope==='related'&&sources.some(s=>s.id===sourceId&&s.type==='website')&&<button onClick={collectRelatedSites}>采集当前官网并重新检索</button>}
              {siteNotice&&<small role="status">{siteNotice}</small>}
              <div className="evidence-list">{articles.items.map((a:Row)=>{
                const checked=picked.some(item=>item.id===a.id),ready=!!(a.content||a.body)?.trim();
                return <div className="evidence-row" key={a.id}>
                  <input type="checkbox" aria-label={'学习'+a.title} disabled={!ready||(!checked&&picked.length>=5)} checked={checked} onChange={()=>setPicked(checked?picked.filter(item=>item.id!==a.id):[...picked,{id:a.id,title:a.title}])}/>
                  <div><SourceResult article={a} fetchFull={()=>fetchFull(a)}/>{!ready&&<small>暂无正文，不能用于学习</small>}</div>
                </div>;
              })}</div>
              {articles.pages>1&&<div className="term-heading"><button disabled={articles.page<=1} onClick={()=>browse(articles.page-1)}>上一页</button><small>第{articles.page}/{articles.pages}页</small><button disabled={articles.page>=articles.pages} onClick={()=>browse(articles.page+1)}>下一页</button></div>}
            </>}
          </>}
          {busy==='正在分析所选文章…'&&<small role="status">{busy}</small>}
          <div className="term-heading"><strong>学习文章<span>已选{picked.length}/5</span></strong>
            <button className="launch-primary" disabled={!picked.length||!modelReady||!!suggestion} onClick={learn}><Sparkles size={15}/>学习所选文章</button></div>
          <small>可跨信源勾选。点击学习会将每篇最多8000字的正文发送至模型，消耗API额度。</small>
          {picked.map(a=><div className="picked-source" key={a.id}><span>{a.title}</span><button aria-label={'移除'+a.title} onClick={()=>setPicked(picked.filter(item=>item.id!==a.id))}><X size={14}/></button></div>)}
          {suggestion&&<div className="research-evidence"><strong>新建议</strong><p>{suggestion}</p><div className="evidence-tools"><button onClick={()=>{setNotes(suggestion);setSuggestion('');}}>替换现有笔记</button><button onClick={()=>setSuggestion('')}>保留原笔记</button></div></div>}
          <label>学习笔记<textarea rows={notes?8:3} value={notes} maxLength={2400} onChange={e=>setNotes(e.target.value)} placeholder="学习后可在这里修改文章结构、关键词布局和表达建议，也可直接填写。"/></label>
          <div className="term-heading"><small>{notes.length}/2400 · {dirty?'未保存，继续下一步时自动保存':notes?'已保存至本次研究':'可选'}，仅供后续写作参考。</small>
            <button disabled={!dirty} onClick={()=>void run('正在保存…',saveNotes)}>保存笔记</button></div>
        </section>
        <details className="research-evidence"><summary>研究采用{report.articleCount??0}篇外部文章 · 查看匹配过程</summary>
          <p>按「{keyword}」匹配已启用外部信源的标题、正文或摘要，研究窗口为近{report.days||15}天{report.researchBasis?.officialDocumentsIncluded?'，官网产品文档可跨时段匹配':''}，最多采用16篇。</p>
          {(report.researchBasis?.sources||[]).filter((r:Row)=>!r.isOwned).map((r:Row)=><p key={r.id}>{r.name} · {r.inventoryCount!=null?'库内'+r.inventoryCount+'篇 · 匹配'+r.matchedArticleCount+'篇 · ':''}本轮采集{r.collectedArticleCount??'—'}篇 · 本次采用{r.analyzedArticleCount??0}篇{r.lastError?' · '+r.lastError:''}</p>)}
          {report.researchBasis?.matches?.map((a:Row)=><details key={a.url}><summary>{a.title} · {a.used?'已采用':'超出本次采用上限'}</summary><p>{a.excerpt}</p><a href={a.url} target="_blank" rel="noreferrer">{a.source} · 查看原文</a></details>)}
        </details>
        {!modelReady&&<p>请先在设置中配置文稿生成服务。</p>}
        </>}
      {step==='plan'&&initial&&<PlanEditor plan={plan} change={v=>setPlans(prev=>({...prev,[key]:v}))}
        names={Object.fromEntries(indices.map(i=>[i,groups[i]?.name||groups[i]?.coreKeyword||keyword]))}
        initial={initial.items.length} error={problem}/>}
      {step==='support'&&<section className="term-panel brief-editor">
        <div className="term-heading"><strong>官网SEO文章</strong><small>确认后按以下内容写作</small></div>
        <div className="brief-context"><span>核心关键词：{keyword}</span><span>目标读者：{audience||'未指定'}</span></div>
        {briefFields.map(([key,label,max,rows])=><label key={key}>{label}
          <textarea rows={rows} maxLength={max} value={brief[key]||''} onChange={e=>setBrief({...brief,[key]:e.target.value})}/>
        </label>)}
        <details><summary>内容依据 · {selectedChunks.length}条知识切片</summary>
          {selectedChunks.map(c=><details key={c.id}><summary>{c.title}</summary><small>{c.sourceName}</small><p>{c.excerpt}</p></details>)}
        </details>
        {notes.trim()&&<details><summary>信源学习笔记 · 仅参考结构与表达</summary><p>{notes}</p></details>}
        {!complete&&<UIFeedback tone="error">请填写文章标题、搜索意图、核心问题和文章结构。</UIFeedback>}
      </section>}
      {stageIndex>=0&&<>
        {!!report.dialogue?.length&&<section className="research-chat" aria-label="本次讨论">{report.dialogue.map((turn:Row,i:number)=><div key={i}><p className="research-user"><small>你的补充</small>{turn.user}</p><p><small>Innatia</small>{turn.reply}</p></div>)}</section>}
        {stageIndex>0&&<div className="brief-actions">
          {step==='plan'&&<button type="button" disabled={clean||!!problem} onClick={()=>void run('正在保存规划…',async()=>{await saveNotes();await persist();})}>{clean?'规划已保存':'保存规划'}</button>}
          {step==='support'&&<>
            {previous&&<button type="button" onClick={()=>{setBrief(previous);setPrevious(null);}}>恢复上一版</button>}
            <button type="button" disabled={!modelReady} onClick={()=>generate(true)}>重新生成Brief</button>
          </>}
          <button className="launch-primary" disabled={!!feedback.trim()||!indices.length||(stageIndex>=2&&(!selected.length||!!suggestion))||(step==='plan'&&(!!problem||!modelReady))||(step==='support'&&(!complete||!reusable||!modelReady))} onClick={nextStep}>
            {stageIndex===1?'核对内容依据':stageIndex===2?'规划内容':step==='plan'?(reusable&&clean?'继续编辑Brief':'确认并生成Brief'):'确认并开始写作'}<ArrowRight size={16}/>
          </button>
        </div>}
      </>}
    </fieldset>
    {busy&&step!=='brief'&&<p role="status">{step==='pending'?<span className="prompt-thinking-label">{busy}</span>:busy}{step==='pending'&&<button type="button" onClick={()=>analysisRequest.current?.abort()}>停止等待分析</button>}</p>}{error&&<UIFeedback tone="error">{error}</UIFeedback>}
    {back[step]&&<footer><button className="launch-back" disabled={!!busy} onClick={()=>go(back[step]!)}><ArrowLeft size={16} aria-hidden="true"/>上一步</button>
      {step==='analysis'&&<button type="button" className="launch-primary intent-next" disabled={!!busy} onClick={nextStep}>下一步：查看搜索意图<ArrowRight size={16} aria-hidden="true"/></button>}
    </footer>}
    {stageIndex>=0&&stageIndex<3&&<form className="research-reply" onSubmit={e=>{e.preventDefault();revise();}}>
          <textarea aria-label="补充写作要求" placeholder="给Innatia发消息…" rows={2} disabled={!!busy} maxLength={800} value={feedback} onChange={e=>setFeedback(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();revise();}}}/>
          <button className="launch-primary" disabled={!!busy||!feedback.trim()} aria-label="发送补充要求"><ArrowUp size={16}/></button>
        </form>}
  </>;
  if(workspace)return <section className="seo-launch research-workspace" data-step={step} aria-labelledby="seo-launch-title">{content}</section>;
  return <dialog ref={dialog} className="seo-launch" data-step={step} aria-labelledby="seo-launch-title" onCancel={e=>{e.preventDefault();if(!lock.current)onClose();}}>{content}</dialog>;
}
