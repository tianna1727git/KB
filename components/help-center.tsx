'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,ChevronRight,Search,X} from 'lucide-react';
import {helpArticles,searchHelp} from '../lib/studio/help-wiki.mjs';
import {changeGuide,guideNames,guides,guideStorageKey,restoreGuide} from '../lib/studio/inna-guide.mjs';
import {InnaGuide,type GuideName,type Progress} from './inna-guide';
import './help-center.css';

const tabs={wiki:'Help Wiki',guide:'Inna Guide',example:'Try an Example',news:'What’s New'};
type Tab=keyof typeof tabs;
type Props={userId:string;view:string;taskType:string;open:boolean;setOpen:(open:boolean)=>void};
const articles=new Map(helpArticles.map(a=>[a.id,a]));
const categories=['全部','快速入门','资料与知识','SEO','GEO','指标与评分','排期与写作','设置','问题排查','版本更新'];
const suggested:Record<string,string>={library:'upload',document:'chunks',ingestion:'chunks',knowledge:'search-chunks',settings:'sources',calendar:'schedule',task:'review'};

function Article({id,go,guide}:{id:string;go:(id:string)=>void;guide:()=>void}){
  const article=articles.get(id)!;
  return <article className="ih-article">
    <small>{article.category}</small>
    <h3>{article.title}</h3>
    <p>{article.summary}</p>
    <ol>{article.steps.map((text:string)=><li key={text}>{text}</li>)}</ol>
    <p className="ih-tip">{article.tip}</p>
    {['guide','start','seo-start','geo-start','upload'].includes(id)&&<button type="button" className="ih-action" onClick={guide}>查看任务指引 <ArrowRight/></button>}
    <h4>相关文档</h4>
    {article.related.map((key:string)=><button type="button" className="ih-related" key={key} onClick={()=>go(key)}>{articles.get(key)?.title}<ChevronRight/></button>)}
  </article>;
}

function Wiki({view,guide,news}:{view:string;guide:()=>void;news:boolean}){
  const [query,search]=useState(''),[category,filter]=useState('全部');
  const [trail,setTrail]=useState<string[]>(news?['updates']:[]);
  const id=trail.at(-1);
  const results=searchHelp(query,category);
  const first=suggested[view]||'start';
  const list=category==='全部'&&!query.trim()?[articles.get(first)!,...results.filter(a=>a.id!==first)]:results;
  const scroll=useRef(0);
  const box=useRef<HTMLDivElement>(null);
  function go(next:string){
    if(!id)scroll.current=box.current?.scrollTop||0;
    setTrail(old=>[...old,next]);
    requestAnimationFrame(()=>{box.current?.focus();box.current?.scrollTo(0,0);});
  }
  function reset(value:string,section:string){
    setTrail([]);filter(section);search(value);box.current?.scrollTo(0,0);
  }
  return <div className={'ih-wiki'+(news?' ih-news':'')}>
    {!news&&<>
      <label className="ih-search" data-slot="input-group"><Search/><input autoFocus type="search" aria-label="搜索帮助文档" placeholder="搜索帮助，如「月均搜索量」" value={query} onChange={e=>reset(e.target.value,category)}/></label>
      <nav className="ih-topics" aria-label="Wiki 分类">{categories.map(c=><button type="button" key={c} aria-pressed={c===category} onClick={()=>reset(query,c)}>{c}</button>)}</nav>
    </>}
    <div ref={box} className="ih-results" tabIndex={-1} aria-label="帮助文档">
      {id?<>{(!news||trail.length>1)&&<button type="button" className="ih-back" onClick={()=>{
        setTrail(old=>old.slice(0,-1));
        requestAnimationFrame(()=>{box.current?.focus();box.current?.scrollTo(0,trail.length===1?scroll.current:0);});
      }}><ArrowLeft/>{trail.length>1?'上一篇':'返回目录'}</button>}
        <Article id={id} go={go} guide={guide}/></>:
      <><div className="ih-result-head" role="status">{query.trim()?'搜索结果':category==='全部'?'帮助文档':category} · {list.length} 篇</div>
        {list.map(a=><button className="ih-result" type="button" key={a.id} onClick={()=>go(a.id)}>
          <span><strong>{a.title}</strong><small>{a.category}</small></span>
          <span>{a.summary}</span>
        </button>)}
        {!list.length&&<div className="ih-empty"><h3>没有找到相关文档</h3><p>试试更短的关键词，或切换到全部分类。</p>
          <button type="button" onClick={()=>reset(query,'全部')} hidden={category==='全部'}>搜索所有分类</button>
          <button type="button" onClick={()=>reset('','全部')}>查看全部文档</button></div>}
      </>}
    </div>
  </div>;
}

const sample=[
  {name:'对话式 AI 订阅',words:[['ChatGPT订阅',980],['Claude订阅',350]]},
  {name:'编程工具订阅',words:[['Cursor订阅',210],['GitHub Copilot订阅',12]]},
] as const;

function Example({start}:{start:()=>void}){
  const [group,setGroup]=useState(0),[word,select]=useState('');
  const current=sample[group],pick=current.words.find(([name])=>name===word);
  return <div className="ih-section">
    <h3>练习：从关键词簇中选择一个选题</h3>
    <p>主题为「企业如何订阅 AI 工具」。以下是模拟数据，不会创建任务或消耗模型额度。</p>
    <h4>1. 选择关键词簇</h4>
    <div className="ih-row">{sample.map((item,i)=><button type="button" key={item.name} aria-pressed={group===i} onClick={()=>{setGroup(i);select('');}}>{item.name}</button>)}</div>
    <h4>2. 比较月均搜索量，选择核心词</h4>
    {current.words.map(([name,n])=><label key={name} className="ih-word"><input type="radio" name="practice-word" checked={name===word} onChange={()=>select(name)}/>{name}<span>月均 {n} 次</span></label>)}
    <div role="status" className="ih-tip">{pick?<><strong>选题示例：企业如何管理 {pick[0]}？</strong><br/>这个词的模拟月均搜索量为 {pick[1]} 次。正式规划时，还要核对读者意图、现有官网内容与可引用的依据。</>:'选中一个关键词，在这里预览它如何转化为选题。'}</div>
    <div className="ih-row"><button type="button" className="ih-action" onClick={start}>打开 SEO 任务指引 <ArrowRight/></button>
      <button type="button" onClick={()=>{setGroup(0);select('');}}>重新练习</button></div>
  </div>;
}

function GuideList({state,start,stored}:{state:Progress;start:(name:GuideName,restart?:boolean)=>void;stored:boolean}){
  return <div className="ih-section">
    <h3>选择一个想完成的任务</h3>
    <p>跟着箭头在工作台上操作。暂停或跳过只影响指引，实际任务会保留。{stored?'进度保存在本浏览器的当前账号下。':'浏览器存储不可用，进度仅在本次访问中保留。'}</p>
    {(guideNames as GuideName[]).map(name=>{
      const {title,steps}=guides[name],saved=state.records[name],done=saved?.status==='done';
      const index=steps.findIndex(s=>s.id===saved?.step);
      const status=done?'已完成':state.active===name?'进行中':saved?.status==='skipped'?'已跳过':'已暂停';
      return <div className="ih-task" key={name}>
        <div><strong>{title}</strong>
          <p>{saved?status+(done?'':' · '+(index+1)+' / '+steps.length+' · '+steps[index].label):
            steps.length+' 步 · '+steps[0].label+' → '+steps.at(-1)!.label}</p>
          {saved&&<progress aria-label={title+'指引进度'} value={done?steps.length:index+1} max={steps.length}/>}
        </div>
        <div className="ih-row">
          {saved&&!done&&<button type="button" onClick={()=>start(name,true)}>重新开始</button>}
          <button type="button" aria-label={title+'：'+(done?'重新开始':saved?'继续':'开始')} className="ih-action" onClick={()=>start(name,done)}>{done?'重新开始':saved?'继续':'开始'} <ArrowRight/></button>
        </div>
      </div>;
    })}
  </div>;
}

function HelpDialog({tab,show,close,view,state,start,stored}:{tab:Tab;show:(tab:Tab)=>void;close:()=>void;view:string;state:Progress;start:(name:GuideName,restart?:boolean)=>void;stored:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog className="inna-help" ref={ref} aria-labelledby="ih-title" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="ih-frame">
      <div className="ih-header"><h2 id="ih-title">Help Center</h2><button type="button" aria-label="关闭帮助中心" onClick={close}><X/></button></div>
      <nav className="ih-tabs" aria-label="帮助中心">{(Object.keys(tabs) as Tab[]).map(t=><button type="button" key={t} aria-pressed={t===tab} onClick={()=>show(t)}>{tabs[t]}</button>)}</nav>
      {tab==='guide'?<GuideList state={state} start={start} stored={stored}/>:tab==='example'?<Example start={()=>start('seo')}/>:
      <Wiki key={tab} news={tab==='news'} view={view} guide={()=>show('guide')}/>}
    </div>
  </dialog>;
}

export function HelpCenter({userId,view,taskType,open,setOpen}:Props){
  const key=guideStorageKey(userId);
  const [tab,show]=useState<Tab>('wiki');
  const [stored,canStore]=useState(true);
  const [state,setState]=useState<Progress>(()=>{
    try{return restoreGuide(localStorage.getItem(key));}catch{return restoreGuide(null);}
  });
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify(state.active==='welcome'?{...state,active:''}:state));}catch{queueMicrotask(()=>canStore(false));}
  },[key,state]);
  const act=useCallback((action:'pause'|'skip'|'visit'|'finish'|'seo'|'geo',step?:string)=>{
    setState(prev=>{
      if(action==='seo'||action==='geo')return changeGuide(prev,action,'resume');
      if(prev.active==='welcome')return {...prev,active:''};
      return changeGuide(prev,prev.active,action,step);
    });
  },[]);
  function start(name:GuideName,restart=false){
    setState(prev=>changeGuide(prev,name,restart||prev.records[name]?.status==='done'?'start':'resume'));
    setOpen(false);
  }
  if(open)return <HelpDialog tab={tab} show={show} close={()=>setOpen(false)} state={state} view={view} start={start} stored={stored}/>;
  if(!state.active)return null;
  const active=state.active as GuideName|'welcome';
  return <InnaGuide key={active} active={active} saved={active==='welcome'?'':state.records[active]?.step||''} view={view} taskType={taskType} onAction={act} onMenu={()=>{show('guide');setOpen(true);}}/>;
}
