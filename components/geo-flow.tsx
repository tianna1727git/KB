'use client';
import {useEffect,useState,useRef} from 'react';
import {ArrowLeft,ChevronRight,ChevronDown,LoaderCircle} from 'lucide-react';
import {GeoResults} from './geo-results';
import {GeoSeries} from './geo-series';
import type {Board} from '../lib/studio/seo-board';
type Row=Record<string,any>;
export type GeoDraft={prompt:string;codes:string[]};
type Props={busy:boolean;draft?:GeoDraft;onSettings:(draft:GeoDraft)=>void;request:(key:string,body:Row)=>Promise<Row>;modelReady:boolean;onBoard:(b:Board)=>void;dirty?:(value:boolean)=>void;inactive?:boolean;
 run:(message:string,fn:()=>Promise<void>)=>Promise<void>;
 Picker:React.ComponentType<{guide?:string,chunks:Row[],selected:string[],change:(ids:string[])=>void,recheck:()=>void}>};
const toggle=(values:string[],key:string)=>values.includes(key)?values.filter(v=>v!==key):[...values,key];

export function GeoFlow({busy,draft,onSettings,request,modelReady,onBoard,dirty,inactive,run,Picker}:Props){
 const [home,setHome]=useState<Row>(),[error,setError]=useState('');
 const [prompt,setPrompt]=useState(draft?.prompt||''),[codes,setCodes]=useState<string[]>(draft?.codes||['DB','DP']);
 const [study,setStudy]=useState<Row>(),[urls,setUrls]=useState<string[]>([]),[chunks,setChunks]=useState<Row[]>([]);
 const [ids,setIds]=useState<string[]>([]);
 const [expanded,expand]=useState(true),[action,progress]=useState('');
 const modified=useRef(false);
 function mark(changed:boolean){modified.current=changed;dirty?.(changed)}
 function back(){
   if(modified.current&&!window.confirm('本次选题调整尚未保存，确定返回任务列表吗？'))return;
   mark(false);setRefreshError('');setStudy(undefined);
 }
 function operate(message:string,fn:()=>Promise<void>){
   return run(message,async()=>{
     progress(message);
     try{await fn()}finally{progress('')}
   });
 }
 const load=async()=>setHome(await request('geoHome',{}));
 useEffect(()=>{load().catch(e=>setError(e.message));},[]);
 const refs:Row[]=study?.refs||[],analysis=study?.analysis;
 const [refreshing,setRefreshing]=useState(false),[refreshError,setRefreshError]=useState('');
 const refreshingRef=useRef(false);
 const wasInactive=useRef(inactive);
 useEffect(()=>{
  const returning=wasInactive.current&&!inactive;
  wasInactive.current=inactive;
  if(!returning||!study?.fanout?.boardId)return;
  // The schedule may have been confirmed, or its revision changed, in Calendar.
  void run('正在同步系列排期…',async()=>{
   const result=await request('geoRead',{id:study.id});
   if(result.fanout?.id===study.fanout.id)setStudy(result);
   else show(result);
  });
 },[inactive]);
 const pending=study?.rows.some((r:Row)=>r.status==='处理中');
 async function refresh(){
  if(inactive||!study||!pending||refreshingRef.current||busy)return;
  refreshingRef.current=true;
  setRefreshing(true);setRefreshError('');
  try{
   const next=await request('geoRefresh',{id:study.id});
   setStudy(current=>current?.id===next.id?next:current);
   if(!refs.length&&next.refs.length){
    const items=(await request('writingSupport',{taskType:'GEO',keyword:next.prompt})).items;
    setChunks(items);setIds(items.map((k:Row)=>k.id));
   }
  }catch(e:any){setRefreshError(e.message);}
  finally{refreshingRef.current=false;setRefreshing(false);}
 }
 useEffect(()=>{
  if(inactive||!home?.configured||!pending||busy||refreshing)return;
  const timer=setInterval(()=>{if(!document.hidden)void refresh();},60000);
  return ()=>clearInterval(timer);
 },[study,busy,refreshing,pending,inactive,home]);
 const snapshots=chunks.filter(k=>ids.includes(k.id)).map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}));
 const matching=analysis&&analysis.snapshots.length===snapshots.length&&analysis.snapshots.every((s:Row)=>
   snapshots.some(v=>v.id===s.id&&v.revision===s.revision&&v.docRevision===s.docRevision&&v.usageRevision===s.usageRevision));
 const valid=matching&&!analysis.restricted&&analysis.samples.length===urls.length&&analysis.samples.every((s:Row)=>urls.includes(s.url));
 const locked=!!study?.fanout?.confirmed;
 function show(result:Row){
  setStudy(result);setUrls(result.analysis?.samples.map((s:Row)=>s.url)||[]);
  expand(!result.analysis||!!result.analysis.restricted);mark(false);
 }
 async function open(action:string,body:Row){
  const result=await request(action,body);
  show(result);setChunks([]);setIds([]);
  if(result.refs.length){
   const items=(await request('writingSupport',{taskType:'GEO',keyword:result.prompt})).items;
   setChunks(items);setIds(result.analysis?.snapshots.map((k:Row)=>k.id).filter((id:string)=>items.some((k:Row)=>k.id===id))||items.map((k:Row)=>k.id));
  }
  await load();
 }
 if(!home)return <p>{error||'正在读取GEO任务…'}</p>;
 const reviewing=!inactive&&!locked&&!valid&&(!analysis||expanded);
 const choosing=reviewing&&!!urls.length&&!!refs.length;
 return <>
 {!study&&!home.configured&&<div className="geo-setup" role="status">查询前请先配置爱搜API。<button type="button" data-guide="geo-question" data-guide-text="先在服务设置中配置爱搜 API，才能查询平台回答。" onClick={()=>onSettings({prompt,codes})}>前往服务设置 →</button></div>}
 {!study?<><section className="term-panel brief-editor evidence-picker">
  <label>你希望AI回答什么问题？<textarea className="geo-prompt-input" data-guide={home.configured&&!prompt.trim()?'geo-question':undefined} rows={3} maxLength={200} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="请输入"/></label>
  <div className="term-heading"><strong>选择AI平台</strong><small>已选{codes.length}个平台</small></div>
  <div className="evidence-tools" data-guide={home.configured&&prompt.trim()&&!codes.length?'geo-question':undefined}
       data-guide-text="选择至少一个要查询的 AI 平台。">{Object.keys(home.platforms).map(code=><button key={code} aria-pressed={codes.includes(code)} onClick={()=>setCodes(toggle(codes,code))}>{home.platforms[code]}</button>)}</div>
  <small>每个平台提交一次，消耗爱搜积分。通常5–30分钟，可稍后从历史任务查看。<a href="https://geo.aidso.com/question" target="_blank" rel="noreferrer">查看计费</a></small>
  <div className="brief-actions"><button className="launch-primary" data-guide={home.configured&&prompt.trim()&&codes.length?'geo-question':undefined}
    data-guide-text="核对已选平台再提交。每个平台都会消耗爱搜积分。" disabled={!home.configured||!codes.length||!prompt.trim()} onClick={()=>run('正在提交爱搜查询…',()=>open('geoSubmit',{prompt,codes}))}>提交{codes.length}个查询</button></div>
 </section>
 {!!home.history.length&&<section className="term-panel brief-editor geo-history">
  <strong>最近的GEO任务</strong>
  <div className="launch-saved-list">{home.history.map((h:Row)=>
   <button type="button" className="launch-saved-row" key={h.id} onClick={()=>run('正在读取研究…',()=>open('geoRead',{id:h.id}))}>
    <span className="launch-saved-text">{h.prompt}</span>
    <time dateTime={h.created}>{new Date(h.created).toLocaleString()}</time>
    <ChevronRight size={14} aria-hidden="true"/>
   </button>
  )}</div>
 </section>}</>:<>
 <div className="research-prompt geo-question" data-guide={reviewing&&!refs.length?'geo-results':undefined}
   data-guide-text={refs.length?undefined:pending?'正在等待平台回答，可稍后从最近的 GEO 任务继续。':'暂无可用引用，请查看平台状态，或返回列表调整问题。'}>{study.prompt}</div>
 {analysis&&<div className="geo-series-nav">
  <button type="button" className="launch-back" disabled={refreshing} onClick={back}><ArrowLeft size={16}/>返回任务列表</button>
  <button type="button" aria-expanded={expanded} aria-controls="geo-research-review" onClick={()=>expand(!expanded)}>
   {expanded?'收起':'查看'}平台回答与内容依据 · {urls.length} 篇引用<ChevronDown size={15}/>
  </button>
 </div>}
 <div id="geo-research-review" hidden={!!analysis&&!expanded}>
  <GeoResults guide={reviewing&&!!refs.length&&!urls.length} readOnly={locked} canRefresh={!!home.configured} hideBack={!!analysis} samples={analysis?.samples} allRefs={refs} key={study.id} rows={study.rows} platforms={home.platforms} refreshing={refreshing}
   onRefresh={refresh} selected={urls} toggle={url=>setUrls(prev=>toggle(prev,url))}
   refreshError={refreshError} onBack={back}/>
  {!locked&&!!refs.length&&<>
   <Picker guide={choosing&&!ids.length?'geo-sources':undefined} chunks={chunks} selected={ids} change={setIds} recheck={()=>run('正在检查知识库…',async()=>{
    const items=(await request('writingSupport',{taskType:'GEO',keyword:study.prompt})).items;
    setChunks(items);setIds(ids.filter(id=>items.some((k:Row)=>k.id===id)));
   })}/>
   {!valid&&<>
    <small>{!modelReady?'请先在设置中配置模型。':analysis?.restricted?'部分信源已停用，请核对可用引用并重新分析。':analysis?'引用或知识依据已变化，请重新分析后再规划。':'勾选1至5篇引用和至少1条知识切片。无法读取正文时，仅参考摘要或标题。竞品官网仅供学习。'}</small>
    <div className="brief-actions">
     <button type="button" className="launch-primary" data-guide={choosing&&ids.length?'geo-sources':undefined}
      data-guide-text={!modelReady?'先在设置中配置模型，再分析引用。':analysis?'核对资料后重新分析，会替换未确认的选题调整。':undefined}
      disabled={refreshing||!modelReady||!ids.length||!urls.length}
      onClick={()=>{
       if(study.fanout&&!window.confirm('重新分析会替换当前系列建议和未确认的选题调整，确定继续吗？'))return;
       void operate('正在学习引用，读取正文并筛选发文渠道…',async()=>{
        show(await request('geoAnalyze',{id:study.id,analysisId:analysis?.id,fanoutId:study.fanout?.id,urls,supportSnapshots:snapshots}));
        document.querySelector('.inna-main')?.scrollTo(0,0);
       });
      }}>{analysis?'重新分析引用':'分析引用'}</button>
     {analysis&&!analysis.restricted&&<button type="button" onClick={()=>{
       setIds(analysis.snapshots.map((v:Row)=>v.id));setUrls(analysis.samples.map((v:Row)=>v.url));
     }}>恢复原选择</button>}
     {!!action&&<span role="status" className="geo-working"><LoaderCircle size={16} className="geo-spin"/>{action}</span>}
    </div>
   </>}
  </>}
 </div>
 {analysis&&!valid&&!locked&&!expanded&&<div className="geo-setup" role="status">引用或知识依据已变化。<button type="button" data-guide="geo-sources" data-guide-text="展开并核对变更后的引用文章和品牌知识。" onClick={()=>expand(true)}>重新核对</button></div>}
 {analysis&&(!analysis.restricted||locked)&&<div hidden={!locked&&!valid}>
  <GeoSeries key={study.id} study={study} chunks={chunks} modelReady={modelReady} request={request}
   blocked={refreshing} operate={operate} action={action} mark={mark} update={setStudy} onBoard={onBoard}/>
 </div>}
 </>}
 </>;
}
