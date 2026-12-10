'use client';
import {useEffect,useRef,useState} from 'react';
import {INSIGHT_DAYS} from '../lib/studio/insights-policy.mjs';
import {ArrowUp, ChevronDown, Square, ArrowRight, Search, Sparkles, X} from 'lucide-react';
import './seo-launch-dialog.css';
import {spring} from './sidebar-springs';

type Row = Record<string,any>;
type Props = {request:(path:string,body?:Row,signal?:AbortSignal)=>Promise<Row>;modelReady:boolean;onTask:(task:Row)=>void;onClose:()=>void};
const promptMotion = {
  '--prompt-height': spring(420,34),
  '--prompt-status': spring(380,30),
  '--prompt-icon': spring(520,30),
} as React.CSSProperties;
const headings = {
  type:'选择任务类型', geo:'GEO', origin:'从哪里开始？', saved:'选择Saved Insights',
  brief:'新建SEO任务', analysis:'关键词分析结果', sources:'查看近期信源', support:'知识库切片支持情况'
};
type Step = keyof typeof headings;

function TaskTypeChoices({onChoose}:{onChoose:(step:'origin'|'geo')=>void}){
  const [hover,setHover]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const active=hover??focus;
  return <div className="launch-types" data-side={active} onPointerLeave={()=>setHover(null)}>
    <span className="launch-type-ink" aria-hidden="true"/>
    {([{name:'SEO',description:'搜索引擎优化',icon:Search,step:'origin'},
       {name:'GEO',description:'生成式引擎优化',icon:Sparkles,step:'geo'}] as const).map(({name,description,icon:Icon,step},i)=>
      <button key={name} type="button" data-lit={active===i} aria-label={name} aria-description={description}
        onPointerEnter={()=>setHover(i)} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)}
        onKeyDown={()=>setHover(null)} onClick={()=>onChoose(step)}>
        <Icon size={18} aria-hidden="true"/><ArrowRight className="launch-type-arrow" size={16} aria-hidden="true"/>
        <strong>{name}</strong><small>{description}</small>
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
    <small>{[types[a.sourceType]||'其他信源',a.sourceName||'来源名称未提供','发布时间：'+published].join(' · ')}</small>
  </summary>
  {a.matchEvidence&&<blockquote>命中原文 · <Highlight text={a.matchEvidence} terms={terms}/></blockquote>}
  {a.content||a.body?<p><Highlight text={a.content||a.body} terms={terms}/></p>:<><p>尚未采集全文。</p>{a.excerpt&&<p>摘要 · <Highlight text={a.excerpt} terms={terms}/></p>}{a.provider==='mangyun'&&a.url&&<button onClick={fetchFull}>获取全文（按实时价格计费）</button>}</>}
  {a.url&&<a href={a.url} target="_blank" rel="noreferrer">打开原文</a>}</details>;
}

export function SeoLaunchDialog({request,modelReady,onTask,onClose}:Props){
  const dialog=useRef<HTMLDialogElement>(null), lock=useRef(false);
  const [step,setStep]=useState<Step>('type'),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const [saved,setSaved]=useState<Row[]|null>(null),[personas,setPersonas]=useState<Row[]>([]);
  const [keyword,setKeyword]=useState(''),[personaId,setPersonaId]=useState(''),[audience,setAudience]=useState('');
  const [report,setReport]=useState<Row>({}),[topic,setTopic]=useState(-1),[fromSaved,setFromSaved]=useState(false);
  const [days,setDays]=useState(15),[scope,setScope]=useState<'all'|'related'>('related'),[articles,setArticles]=useState<Row|null>(null);
  const [chunks,setChunks]=useState<Row[]>([]),[selected,setSelected]=useState<string[]>([]);
  useEffect(()=>{const node=dialog.current!;node.showModal();return ()=>node.close();},[]);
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
      setFromSaved(savedMode);setArticles(null);setKeyword('');setPersonaId('');setAudience('');setDays(15);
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
    void run('正在分析关键词…',async()=>{
      const controller=new AbortController();
      analysisRequest.current=controller;
      try {
        const result=await request('insightsResearch',{keyword:keyword.trim(),audience,days},controller.signal);
        if(!controller.signal.aborted){setReport(result);setTopic(-1);go('analysis');}
      } catch(e){if(!controller.signal.aborted)throw e;}
      finally{analysisRequest.current=null;}

    });
  }
  async function loadArticles(page:number){
    const params=new URLSearchParams({q:scope==='all'?'':keyword.trim(),days:String(days),page:String(page)});
    setArticles(await request('insights?'+params));
  }
  function browse(page=1){void run('正在读取信源…',()=>loadArticles(page));}
  function fetchFull(article:Row){void run('正在获取全文…',async()=>{
    await request('insightsArticleContent',{url:article.url});
    await loadArticles(articles?.page||1);
  });}
  function checkSupport(){
    void run('正在检索知识切片…',async()=>{
      const items:Row[]=(await request('writingSupport',{keyword:keyword.trim()})).items;
      setChunks(items);setSelected(items.map(item=>item.id));go('support');
    });
  }
  function write(){
    void run('正在创建写作任务…',async()=>{
      const chosen=report.topics?.[topic];
      const task=await request('createTask',{keyword:keyword.trim(),topic:chosen?.title||keyword.trim(),audience,
        personaId:personaId||undefined,platform:'官网',autoProduce:true,titleSelection:true,
        researchSelection:chosen?{id:report.savedId,savedAt:report.savedAt,index:topic}:undefined,
        supportSnapshots:chunks.filter(c=>selected.includes(c.id)).map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}))});
      onTask(task);
    });
  }
  const back:Partial<Record<Step,Step>>={geo:'type',origin:'type',brief:'origin',saved:'origin',analysis:fromSaved?'saved':'brief',sources:'analysis',support:'sources'};
  return <dialog ref={dialog} className="seo-launch" data-step={step} aria-labelledby="seo-launch-title" onCancel={e=>{e.preventDefault();if(!lock.current)onClose();}}>
    <header><h2 id="seo-launch-title">{headings[step]}{step==='saved'&&saved&&<span className="inna-count">{saved.length}</span>}</h2><button type="button" className="launch-close" disabled={!!busy} aria-label="关闭" onClick={onClose}><X size={18} aria-hidden="true"/></button></header>
    <fieldset disabled={!!busy&&step!=='brief'}>
      {step==='type'&&<TaskTypeChoices onChoose={go}/>}
      {step==='geo'&&<p>GEO写作暂未开放。</p>}
      {step==='origin'&&<div className="launch-choices launch-origins"><button disabled={saved===null&&!countFailed} onClick={()=>begin(true)}>Saved Insights<span className={saved!==null?"inna-count":undefined} aria-live="polite">{saved!==null?saved.length:countFailed?'重试':'…'}</span></button><button onClick={()=>begin(false)}>新的SEO任务</button></div>}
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
      {step==='analysis'&&<><strong>{keyword}</strong>{audience&&<small>{audience}</small>}
        <p>相关关键词{report.researchBasis?.keywordCount??0}个 · 匹配文章{report.articleCount??0}篇</p>
        {report.demand?.note&&<p>{report.demand.note}</p>}
        {(report.keywordClusters||[]).map((c:Row,i:number)=><details key={i}><summary>{c.name||c.coreKeyword}</summary><p>{[c.coreKeyword,...(c.relatedKeywords||[])].filter(Boolean).join('、')}</p><p>{c.reason}</p></details>)}
        {!report.keywordClusters?.length&&<p>当前数据不足以形成关键词簇，可按原关键词继续。</p>}
        {!!report.topics?.length&&<label>写作方向<select value={topic} onChange={e=>setTopic(Number(e.target.value))}><option value={-1}>沿用关键词「{keyword}」</option>{report.topics.map((t:Row,i:number)=><option key={i} value={i}>{t.title}</option>)}</select></label>}
        <button className="launch-primary" onClick={()=>go('sources')}>下一步：信源内容</button></>}
      {step==='sources'&&<><div className="launch-controls"><label>时间范围<select value={days} onChange={e=>{setDays(Number(e.target.value));setArticles(null);}}>{INSIGHT_DAYS.map(d=><option key={d} value={d}>近{d}天</option>)}</select></label>
        <label>内容范围<select value={scope} onChange={e=>{setScope(e.target.value as typeof scope);setArticles(null);}}><option value="related">与「{keyword}」相关</option><option value="all">全部信源内容</option></select></label></div>
        <button onClick={()=>browse()}>查看信源内容</button>
        {articles&&<><p>共{articles.total}篇</p>{articles.items.map((a:Row)=><SourceResult key={a.id} article={a} fetchFull={()=>fetchFull(a)}/>)}
        {articles.pages>1&&<div><button disabled={articles.page<=1} onClick={()=>browse(articles.page-1)}>上一页</button><span>{articles.page}/{articles.pages}</span><button disabled={articles.page>=articles.pages} onClick={()=>browse(articles.page+1)}>下一页</button></div>}</>}
        <button className="launch-primary" onClick={checkSupport}>{articles?'下一步：检查知识切片':'跳过查看，检查知识切片'}</button></>}
      {step==='support'&&<><p>{chunks.length?'请选择支持本次写作的切片，已选'+selected.length+'/'+chunks.length+'条。':'当前没有匹配且可用于写作的知识切片。请补充资料后重新检查，或返回调整关键词。'}</p>
        {chunks.map(c=><div className="launch-chunk" key={c.id}><input type="checkbox" aria-label={'选用 '+c.title} checked={selected.includes(c.id)} onChange={e=>setSelected(e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/><details><summary>{c.title}</summary><small>{c.sourceName}</small><p>{c.excerpt}</p></details></div>)}
        <button onClick={checkSupport}>重新检查</button>{!modelReady&&<p>请先在设置中配置文稿生成服务。</p>}
        <button className="launch-primary" disabled={!selected.length||!modelReady} onClick={write}>开始写作</button></>}
    </fieldset>
    {busy&&step!=='brief'&&<p role="status">{busy}</p>}{error&&<p role="alert">{error}</p>}
    {back[step]&&<footer><button className="launch-back" disabled={!!busy} onClick={()=>go(back[step]!)}>上一步</button></footer>}
  </dialog>;
}
