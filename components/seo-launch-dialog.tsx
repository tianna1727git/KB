'use client';
import {useEffect,useRef,useState} from 'react';
import {researchGaps,lookupIssue} from '../lib/studio/research-recovery.mjs';
import {INSIGHT_DAYS} from '../lib/studio/insights-policy.mjs';
import {ArrowUp, ArrowLeft, Bookmark, Plus, ChevronDown, Square, ArrowRight, Search, Sparkles, X} from 'lucide-react';
import './seo-launch-dialog.css';
import {spring} from './sidebar-springs';

type Row = Record<string,any>;
type Props = {onSettings?:()=>void;request:(path:string,body?:Row,signal?:AbortSignal)=>Promise<Row>;modelReady:boolean;onTask:(task:Row)=>void;onClose:()=>void};
const promptMotion = {
  '--prompt-height': spring(420,34),
  '--prompt-status': spring(380,30),
  '--prompt-icon': spring(520,30),
} as React.CSSProperties;
const researchSteps = [
  ['analysis','关键词'], ['intent','搜索意图'], ['sources','内容依据'], ['support','写作方向']
] as const;
const progressMotion = {
  '--progress-line':spring(160,22), '--progress-fill':spring(260,24),
  '--progress-check':spring(140,20), '--progress-pop':spring(500,14),
  '--progress-active':spring(300,26),
} as React.CSSProperties;

const headings = {
  type:'选择任务类型', geo:'GEO', origin:'从哪里开始？', saved:'选择Saved Insights',
  brief:'新建SEO任务', pending:'分析关键词', analysis:'分析关键词', intent:'确认搜索意图', sources:'核对内容依据', support:'确定写作方向'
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

function TopicSources({chosen,report}:{chosen?:Row;report:Row}){
  const references=new Map<string,Row>();
  for(const source of chosen?.sourceReferences||[])if(source.url)references.set(source.url,{...source});
  for(const evidence of chosen?.evidenceDetails||[]){
    if(evidence.type==='article'&&evidence.url){
      references.set(evidence.url,{...evidence,...references.get(evidence.url),publishedAt:references.get(evidence.url)?.publishedAt||evidence.date});
    }
  }
  const used=(report.researchBasis?.matches||[]).filter((article:Row)=>article.used);
  for(const article of used){
    const ref=references.get(article.url);
    if(ref&&!ref.excerpt)ref.excerpt=article.excerpt;
  }
  const topicRefs=Array.from(references.values());
  const rows=topicRefs.length?topicRefs:used;
  return <section><small>{topicRefs.length?'本选题参考的信源':'本次研究的相关信源'}</small>
    {rows.length===0&&<p>本次研究没有记录外部信源依据。</p>}
    {rows.map((source:Row)=><details key={source.url} className="launch-source">
      <summary><span className="launch-source-title">{source.title}</span><small>{[source.source,source.publishedAt?.slice(0,10),source.snapshotDate&&'官网快照 '+source.snapshotDate].filter(Boolean).join(' · ')}</small></summary>
      {source.excerpt&&<blockquote>{source.excerpt}</blockquote>}
      {source.borrowableIdea&&<p>{source.borrowableIdea}</p>}
      {source.payoAngle&&<p>{source.payoAngle}</p>}
      <a href={source.url} target="_blank" rel="noreferrer">查看信源原文</a>
    </details>)}
  </section>;
}

const fitLabels:Record<string,string>={A:'核心',B:'场景',C:'间接',D:'泛词',E:'无关'};
function CandidateTerms({rows,note}:{rows:Row[],note?:string}){
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const graded=rows.some(row=>row.fit);
  const recommended=rows.filter(row=>['A','B'].includes(row.fit?.grade));
  const excluded=rows.filter(row=>['D','E'].includes(row.fit?.grade));
  const [filter,setFilter]=useState(recommended.length?'推荐':rows.some(row=>row.fit?.grade==='C')?'间接':'全部');
  const groups:Record<string,Row[]>={'推荐':recommended,'间接':rows.filter(row=>row.fit?.grade==='C'),'全部':rows,'已过滤':excluded};
  const term=query.trim().toLocaleLowerCase();
  const matches=groups[filter].filter(row=>row.keyword.toLocaleLowerCase().includes(term));
  const pages=Math.ceil(matches.length/10);
  const current=Math.min(page,Math.max(0,pages-1));
  const sources:Record<string,string>={longkeyword:'长尾词',baidutrafficwords:'流量词'};
  return <details className="research-evidence candidate-panel"><summary>候选词 {rows.length}{graded&&' · 业务初筛推荐 '+recommended.length+' 个'}</summary>
    {graded&&<div className="inna-filters" role="group" aria-label="业务相关性">{Object.entries(groups).map(([name,list])=>
      <button type="button" key={name} aria-pressed={filter===name} onClick={()=>{setFilter(name);setPage(0);}}>{name} {list.length}</button>)}</div>}
    {note&&<p>{note}</p>}
    <input className="candidate-search" type="search" aria-label="搜索候选词" placeholder="搜索候选词" value={query}
      onChange={e=>{setQuery(e.target.value);setPage(0);}}/>
    {matches.length?<div className="candidate-scroll"><table className="inna-records candidate-table"><thead><tr><th>关键词</th>{graded&&<th>业务相关性</th>}<th>百度来源</th><th>PC预估</th><th>移动预估</th></tr></thead>
      <tbody>{matches.slice(current*10,current*10+10).map(row=>{
        const traffic=row.metrics?.baidutrafficwords,long=row.metrics?.longkeyword;
        return <tr key={row.keyword}><td title={row.keyword}>{row.keyword}</td>
          {graded&&<td>{row.fit?<details><summary>{row.fit.grade} · {fitLabels[row.fit.grade]}</summary><small>{row.fit.reason}</small></details>:'—'}</td>}<td>{(row.sources||[]).map((id:string)=>sources[id]||id).join('、')}{row.expandedFrom&&<small>拓词自「{row.expandedFrom}」</small>}</td>
          <td>{traffic?.pcSearchVolume??long?.pcSearchVolume??'—'}</td><td>{traffic?.mobileSearchVolume??long?.mobileSearchVolume??'—'}</td></tr>;
      })}</tbody></table></div>:<p>{!rows.length?'暂无候选词':filter==='推荐'&&!recommended.length?'暂无核心或场景相关词，可查看间接相关词或尝试业务拓词。':'没有匹配的候选词'}</p>}
    {matches.length>0&&<div className="inna-pages candidate-pages"><small>{current*10+1}–{Math.min(current*10+10,matches.length)} / {matches.length.toLocaleString('zh-CN')}</small>
      {pages>1&&<><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>上一页</button><button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一页</button></>}</div>}
  </details>;
}

const issueCopy:Record<string,string>={
  empty:'百度暂未返回更多长尾词。',
  quota:'关键词接口额度不足，可先用现有资料继续。',
  config:'关键词接口配置不可用，可前往设置检查。',
  timeout:'本次查询超时，可稍后重试。',
  failed:'本次拓词未完成，请稍后重试。'
};

export function SeoLaunchDialog({onSettings,request,modelReady,onTask,onClose}:Props){
  const dialog=useRef<HTMLDialogElement>(null), lock=useRef(false);
  const [step,setStep]=useState<Step>('type'),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const [saved,setSaved]=useState<Row[]|null>(null),[personas,setPersonas]=useState<Row[]>([]);
  const [keyword,setKeyword]=useState(''),[personaId,setPersonaId]=useState(''),[audience,setAudience]=useState('');
  const [report,setReport]=useState<Row>({}),[topic,setTopic]=useState(-1),[fromSaved,setFromSaved]=useState(false);
  const [siteNotice,setSiteNotice]=useState('');
  const [guides,setGuides]=useState(true);
  const [days,setDays]=useState(15),[scope,setScope]=useState<'all'|'related'>('related'),[articles,setArticles]=useState<Row|null>(null);
  const [feedback,setFeedback]=useState('');
  const [chunks,setChunks]=useState<Row[]>([]),[selected,setSelected]=useState<string[]>([]);
  const workspace=step==='pending'||researchSteps.some(([id])=>id===step);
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
  function go(next:Step){setError('');setStep(next);}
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
    setKeyword(item.keyword);setAudience(item.audience||'');setDays(item.days||15);
    setReport({...item.report,savedId:item.id,savedAt:item.savedAt});
    setTopic(item.workflow?.selectedTopic??-1);go('analysis');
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
    if(!keyword.trim()||!personaId||lock.current)return;
    go('pending');
    void run('正在分析关键词…',async()=>{
      const controller=new AbortController();
      analysisRequest.current=controller;
      try {
        const result=await request('insightsResearch',{keyword:keyword.trim(),audience,days},controller.signal);
        if(controller.signal.aborted){go('brief');}else{setReport(result);setTopic(-1);go('analysis');}
      } catch(e){if(controller.signal.aborted)go('brief');else throw e;}
      finally{analysisRequest.current=null;}

    });
  }
  async function loadArticles(page:number,range=scope){
    const params=new URLSearchParams({view:'seo-browser',q:range==='all'?'':keyword.trim(),days:String(days),page:String(page),includeGuides:guides?'1':'0'});
    setArticles(await request('insights?'+params));
  }
  function browse(page=1){setSiteNotice('');void run('正在读取信源…',()=>loadArticles(page));}
  function collectRelatedSites(){void run('正在采集官网内容…',async()=>{
    setSiteNotice('');
    const result=await request('insightsRefresh',{officialKeyword:keyword.trim()});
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
      setChunks(items);setSelected(items.map(item=>item.id));go('sources');
    });
  }
  function expandTerm(expand:string){
    void run('正在查询百度长尾词并更新研究…',async()=>{
      const next=await request('insightsResearch',{keyword:keyword.trim(),audience,days,expand,savedAt:report.savedAt});
      setReport(next);
      if(next.lookupIssue||next.demand?.expansions?.at(-1)?.count===0)return;
      setTopic(-1);setArticles(null);setChunks([]);setSelected([]);
    });
  }
  function revise(){
    if(!feedback.trim()||lock.current)return;
    void run('正在根据补充要求调整…',async()=>{
      const next=await request('insightsResearch',{keyword:keyword.trim(),audience,days,feedback:feedback.trim(),savedAt:report.savedAt});
      setReport(next);setTopic(-1);setFeedback('');setArticles(null);
      if(step==='analysis')go('intent');
    });
  }
  function write(){
    void run('正在创建写作任务…',async()=>{
      const chosen=report.topics?.[topic];
      const task=await request('createTask',{keyword:keyword.trim(),topic:chosen?.title||keyword.trim(),audience,
        writingRules:(report.dialogue||[]).map((turn:Row)=>turn.user).join('\n'),personaId:personaId||undefined,platform:'官网',autoProduce:true,titleSelection:true,
        researchSelection:chosen?{id:report.savedId,savedAt:report.savedAt,index:topic}:undefined,
        supportSnapshots:chunks.filter(c=>selected.includes(c.id)).map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}))});
      if(mounted.current)onTask(task);
    });
  }
  const back:Partial<Record<Step,Step>>={pending:'brief',geo:'type',origin:'type',brief:'origin',saved:'origin',analysis:fromSaved?'saved':'brief',intent:'analysis',sources:'intent',support:'sources'};
  const stageIndex=researchSteps.findIndex(([id])=>id===step);
  const candidates:Row[]=report.demand?.keywords||[];
  const chosen=report.topics?.[topic];
  const gaps=researchGaps(report.demand);
  const attempts:Row[]=report.demand?.expansions||[];
  const last=attempts.at(-1);
  const diagnostic=[report.demand?.note,...(report.demand?.failures||[])].filter(Boolean).join('\n');
  const issue=report.lookupIssue||(!attempts.length&&diagnostic?{kind:lookupIssue(diagnostic),detail:diagnostic}:null);
  const limited=gaps.limited||!!issue||last?.count===0;
  const canExpand=attempts.length<3&&!!report.expansionIdeas?.length;
  const settingsNeeded=issue?.kind==='config'||issue?.kind==='quota';
  const nextStep=()=>{if(step==='analysis')go('intent');else if(step==='intent')checkSupport();else if(step==='sources')go('support');else write();};
  const content=<>
    <header><h2 ref={heading} tabIndex={workspace?-1:undefined} id="seo-launch-title">{headings[step]}{step==='saved'&&saved&&<span className="inna-count">{saved.length}</span>}</h2><button type="button" className="launch-close" disabled={!!busy} aria-label="关闭" onClick={onClose}><X size={18} aria-hidden="true"/></button></header>
    <fieldset disabled={!!busy&&step!=='brief'}>
      {workspace&&<div className="research-prompt"><strong>{keyword}</strong>{audience&&<small>目标读者 · {audience}</small>}</div>}
      {step==='pending'&&!busy&&error&&<button className="launch-primary" onClick={analyze}>重新分析</button>}
      {step==='type'&&<LaunchChoices options={[
        {name:'SEO',description:'搜索引擎优化',icon:Search,onChoose:()=>go('origin')},
        {name:'GEO',description:'生成式引擎优化',icon:Sparkles,onChoose:()=>go('geo')}
      ]}/>}
      {step==='geo'&&<p>GEO写作暂未开放。</p>}
      {step==='origin'&&<LaunchChoices options={[
        {name:'Saved Insights',icon:Bookmark,onChoose:()=>begin(true),count:saved?.length,
          disabled:saved===null&&!countFailed,description:saved?'已保存的分析':countFailed?'加载失败，点击重试':'正在加载…'},
        {name:'新的 SEO 任务',description:'从关键词开始分析',icon:Plus,onChoose:()=>begin(false)}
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
        <form className="keyword-prompt" style={promptMotion} data-busy={!!busy} onSubmit={e=>{e.preventDefault();analyze();}}>
          <div className="prompt-field">
            <div className="prompt-measure" aria-hidden="true" ref={mirror}>{keyword+'\u200b'}</div>
            <textarea autoFocus rows={1} aria-label="关键词" required placeholder="请输入关键词" maxLength={200}
              value={keyword} disabled={!!busy} style={{height:fieldHeight+16}} onChange={e=>{const value=e.currentTarget.value;e.currentTarget.setCustomValidity(value.trim()?'':'请输入关键词');setKeyword(value);}}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();if(!busy)e.currentTarget.form?.requestSubmit();}}}/>
          </div>
          <div className="prompt-actions">
            <div className="prompt-reader"><select className="prompt-reader-select" aria-label="目标读者" required disabled={!!busy} value={personaId} onChange={e=>{setPersonaId(e.target.value);const p=personas.find(x=>x.id===e.target.value);setAudience(p?p.name+'｜'+p.title:'');}}>
              <option value="">选择目标读者</option>{personas.map(p=><option key={p.id} value={p.id}>{p.name}｜{p.title}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></div>
            <button className="launch-primary prompt-send" type={busy?'button':'submit'}
              aria-label={busy?'停止等待分析':'发送关键词分析'} title={busy?'停止等待分析':'发送关键词分析'}
              onClick={e=>{if(busy){e.preventDefault();analysisRequest.current?.abort();}}}>
              <ArrowUp size={17} aria-hidden="true"/><Square size={11} fill="currentColor" aria-hidden="true"/>
            </button>
          </div>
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
      {step==='analysis'&&<>
        <p><small>Innatia</small>{report.observations?.[0]||'本轮研究返回了'+candidates.length+'个候选词。'}</p>
        {limited&&<section className="research-group recovery">
          <div role="status">
            {issue&&<p>{issue.term&&'「'+issue.term+'」'}{issueCopy[issue.kind]}</p>}
            {!issue&&last?.count===0&&<p>「{last.keyword}」没有返回新词，已保留原有研究。</p>}
            <p>{gaps.total?'目前有 '+gaps.total+' 个候选词，其中 '+gaps.recommended+' 个通过业务初筛。':'目前没有百度候选词。'}
              {gaps.traffic==='zero'?'现有流量预估为 0，仍可能存在搜索需求。':gaps.traffic==='missing'?'暂无可用流量预估。':''}</p>
          </div>
          <small>可参考的资料 · 自然搜索结果 {report.researchBasis?.serpResultCount??0} 条 · 近期文章 {report.articleCount??0} 篇 · 知识切片 {report.researchBasis?.knowledgeCount??'未统计'}</small>
          <p>建议先用现有资料分析搜索意图，证据不足的方向会标为假设。也可以在下方补充目标读者或业务场景。</p>
          <div className="recovery-actions">
            <button type="button" className="launch-primary" onClick={()=>go('intent')}>用现有资料继续分析</button>
            <button type="button" onClick={checkSupport}>查看行业信源和知识库</button>
            {settingsNeeded&&onSettings&&<button type="button" onClick={onSettings}>前往接口设置</button>}
          </div>
          {(issue?.detail||last?.detail)&&<details><summary>技术详情</summary><small>{issue?.detail||last?.detail}</small></details>}
        </section>}
        <CandidateTerms key={report.savedAt} rows={candidates}/>
        {attempts.filter(item=>item.count>0).map((item:Row)=><small key={item.keyword}>「{item.keyword}」返回 {item.count} 个长尾词，已合并去重。</small>)}
        {attempts.length>=3&&<small>本次研究已完成三次拓词，可继续使用已有资料。</small>}
        {canExpand&&!settingsNeeded&&<details key={report.savedAt} open={limited} className="research-evidence expansion-ideas">
          <summary>{limited?'扩大关键词范围':'待验证的业务拓词'} · 还可查询 {3-attempts.length} 次</summary>
          <small>以下方向尚未验证。每次调用一次百度长尾词接口，有结果时重新分析，可能计费。</small>
          {report.expansionIdeas.map((idea:string)=><button key={idea} type="button" onClick={()=>expandTerm(idea)}>{issue?.term===idea?'重试':'查询'}「{idea}」</button>)}
        </details>}
        {report.importedKeywords?.length>0&&<details><summary>查看导入词表</summary><p>{report.importedKeywords.map((r:Row)=>r.keyword).join('、')}</p></details>}
      </>}
      {step==='intent'&&<>
        {limited&&<small>搜索数据有限。以下归类是对现有资料的解读，不能据此判断需求规模。</small>}
        {(report.keywordClusters||[]).map((c:Row,i:number)=><div key={i} className="research-group"><strong>{c.name||c.coreKeyword}</strong>
          <p>{c.reason}</p><details><summary>查看分组依据</summary><small>模型归类 · 核心词「{c.coreKeyword}」</small><p>{(c.relatedKeywords||[]).join('、')}</p><small>{c.evidence}</small></details></div>)}
        {!report.keywordClusters?.length&&<div className="research-group"><strong>待验证的搜索意图 · 编辑假设</strong>
          {(report.topics||[]).map((item:Row,i:number)=><p key={i}>{item.readerProblem||item.title}</p>)}
          {!report.topics?.length&&<p>可先核实{audience?'「'+audience+'」':'读者'}希望了解「{keyword}」的哪些条件、费用或操作步骤。</p>}
          <small>尚未形成可靠的关键词分组。下一步可核对行业文章与知识库，或在下方补充要求。</small>
        </div>}
      </>}
      {step==='sources'&&<>
        <details className="research-evidence"><summary>研究采用{report.articleCount??0}篇外部文章 · 查看匹配过程</summary>
          <p>按「{keyword}」匹配已启用外部信源的标题、正文或摘要，研究窗口为近{report.days||15}天{report.researchBasis?.officialDocumentsIncluded?'，官网产品文档可跨时段匹配':''}，最多采用16篇。</p>
          {(report.researchBasis?.sources||[]).filter((r:Row)=>!r.isOwned).map((r:Row)=><p key={r.id}>{r.name} · {r.inventoryCount!=null?'库内'+r.inventoryCount+'篇 · 匹配'+r.matchedArticleCount+'篇 · ':''}本轮采集{r.collectedArticleCount??'—'}篇 · 本次采用{r.analyzedArticleCount??0}篇{r.lastError?' · '+r.lastError:''}</p>)}
          {report.researchBasis?.matches?.map((a:Row)=><details key={a.url}><summary>{a.title} · {a.used?'已采用':'超出本次采用上限'}</summary><p>{a.excerpt}</p><a href={a.url} target="_blank" rel="noreferrer">{a.source} · 查看原文</a></details>)}
        </details>
        <details open={!chunks.length} className="research-evidence"><summary>浏览信源文章</summary><div className="launch-controls"><label>时间范围<select value={days} onChange={e=>{setDays(Number(e.target.value));setArticles(null);}}>{INSIGHT_DAYS.map(d=><option key={d} value={d}>近{d}天</option>)}</select></label>
        <label>内容范围<select value={scope} onChange={e=>{setScope(e.target.value as typeof scope);setArticles(null);}}><option value="related">与「{keyword}」相关</option><option value="all">全部信源内容</option></select></label></div>
        <label style={{display:'flex',alignItems:'center',gap:8}}><input style={{width:'auto',margin:0}} type="checkbox" checked={guides} onChange={e=>{setGuides(e.target.checked);setArticles(null);}}/>包含更早及日期未知的官网参考页</label>
        <button onClick={()=>browse()}>查看信源内容</button>
        {articles&&<><p>共{articles.total}个页面</p>{articles.total===0&&scope==='related'&&<button disabled={!!busy} onClick={collectRelatedSites}>采集官网并重新检索</button>}{siteNotice&&<p role="status">{siteNotice}</p>}{articles.items.map((a:Row)=><SourceResult key={a.id} article={a} fetchFull={()=>fetchFull(a)}/>)}
        {articles.pages>1&&<div><button disabled={articles.page<=1} onClick={()=>browse(articles.page-1)}>上一页</button><span>{articles.page}/{articles.pages}</span><button disabled={articles.page>=articles.pages} onClick={()=>browse(articles.page+1)}>下一页</button></div>}</>}
        </details>
        <p>{chunks.length?'请选择支持本次写作的切片，已选'+selected.length+'/'+chunks.length+'条。':'当前没有匹配且可用于写作的知识切片。请补充资料后重新检查，或返回调整关键词。'}</p>
        {chunks.map(c=><div className="launch-chunk" key={c.id}><input type="checkbox" aria-label={'选用 '+c.title} checked={selected.includes(c.id)} onChange={e=>setSelected(e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/><details><summary>{c.title}</summary><small>{c.sourceName}</small><p>{c.excerpt}</p></details></div>)}
        {!chunks.length&&<div className="recovery-actions"><button type="button" onClick={()=>go('analysis')}>返回调整研究方向</button><button type="button" onClick={()=>{setScope('all');setSiteNotice('');void run('正在读取信源…',()=>loadArticles(1,'all'));}}>浏览全部信源</button></div>}
        <button onClick={checkSupport}>重新检查</button>{!modelReady&&<p>请先在设置中配置文稿生成服务。</p>}
        </>}
      {step==='support'&&<>
        <label>写作方向<select value={topic} onChange={e=>setTopic(Number(e.target.value))}><option value={-1}>沿用关键词「{keyword}」</option>{(report.topics||[]).map((t:Row,i:number)=><option key={i} value={i}>{t.title}</option>)}</select></label>
        <p>{chosen?.angle||'以原关键词作为写作主题。'}</p>
        {chosen&&<small>选题依据 · {[
          chosen.evidenceDetails?.some((e:Row)=>e.type==='keywordMetrics'||e.type==='import')&&'关键词数据',
          (chosen.sourceReferences?.length||chosen.evidenceDetails?.some((e:Row)=>e.type==='article'||e.type==='searchResults'))&&'公开内容',
          chosen.knowledgeIds?.length&&'业务资料'
        ].filter(Boolean).join(' · ')||'待验证假设'}</small>}
        {chosen?.businessBrief&&<div className="research-group">
          <strong>业务相关性 {chosen.businessBrief.grade} · {chosen.businessBrief.reason}</strong>
          {(['scenario','stage','product','placement','cta','verify'] as const).map((key,i)=>chosen.businessBrief[key]&&
            <p key={key}>{['客户场景','决策阶段','关联产品','切入位置','行动建议','待核实'][i]} · {chosen.businessBrief[key]}</p>)}
        </div>}
        <details className="research-evidence"><summary>查看选题依据</summary><p>{chosen?.reason||'主题来自你输入的关键词。'}</p>{(chosen?.evidence||[]).map((v:string,i:number)=><p key={i}>{v}</p>)}<small>已选知识切片</small><p>{chunks.filter(c=>selected.includes(c.id)).map(c=>c.title).join('、')}</p><TopicSources chosen={chosen} report={report}/></details>
      </>}
      {stageIndex>=0&&<>
        {!!report.dialogue?.length&&<section className="research-chat" aria-label="本次讨论">{report.dialogue.map((turn:Row,i:number)=><div key={i}><p className="research-user"><small>你的补充</small>{turn.user}</p><p><small>Innatia</small>{turn.reply}</p></div>)}</section>}
        {!(stageIndex===0&&limited)&&(!feedback.trim()||stageIndex!==0)&&<button className="launch-primary" disabled={!!feedback.trim()||(stageIndex>=2&&!selected.length)||(stageIndex===3&&!modelReady)} onClick={nextStep}>{['查看搜索意图','核对内容依据','选择写作方向','开始写作'][stageIndex]}</button>}
      </>}
    </fieldset>
    {busy&&step!=='brief'&&<p role="status">{step==='pending'?<span className="prompt-thinking-label">{busy}</span>:busy}{step==='pending'&&<button type="button" onClick={()=>analysisRequest.current?.abort()}>停止等待分析</button>}</p>}{error&&<p role="alert">{error}</p>}
    {back[step]&&<footer><button className="launch-back" disabled={!!busy} onClick={()=>go(back[step]!)}><ArrowLeft size={16} aria-hidden="true"/>上一步</button></footer>}
    {stageIndex>=0&&<form className="research-reply" onSubmit={e=>{e.preventDefault();revise();}}>
          <textarea aria-label="补充写作要求" placeholder="给Innatia发消息…" rows={2} disabled={!!busy} maxLength={800} value={feedback} onChange={e=>setFeedback(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();revise();}}}/>
          <button className="launch-primary" disabled={!!busy||!feedback.trim()} aria-label="发送补充要求"><ArrowUp size={16}/></button>
        </form>}
  </>;
  if(workspace)return <section className="seo-launch research-workspace" data-step={step} aria-labelledby="seo-launch-title">{content}</section>;
  return <dialog ref={dialog} className="seo-launch" data-step={step} aria-labelledby="seo-launch-title" onCancel={e=>{e.preventDefault();if(!lock.current)onClose();}}>{content}</dialog>;
}
