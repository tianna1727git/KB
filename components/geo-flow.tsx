'use client';
import {useEffect,useState,useRef} from 'react';
import {ChevronRight} from 'lucide-react';
import {GeoResults} from './geo-results';
type Row=Record<string,any>;
export type GeoDraft={prompt:string;codes:string[]};
type Props={busy:boolean;draft?:GeoDraft;onSettings:(draft:GeoDraft)=>void;request:(key:string,body:Row)=>Promise<Row>;modelReady:boolean;onTask:(t:Row)=>void;
 run:(message:string,fn:()=>Promise<void>)=>Promise<void>;
 Picker:React.ComponentType<{chunks:Row[],selected:string[],change:(ids:string[])=>void,recheck:()=>void}>};
const toggle=(values:string[],key:string)=>values.includes(key)?values.filter(v=>v!==key):[...values,key];

export function GeoFlow({busy,draft,onSettings,request,modelReady,onTask,run,Picker}:Props){
 const [home,setHome]=useState<Row>(),[error,setError]=useState('');
 const [prompt,setPrompt]=useState(draft?.prompt||''),[codes,setCodes]=useState<string[]>(draft?.codes||['DB','DP']);
 const [study,setStudy]=useState<Row>(),[urls,setUrls]=useState<string[]>([]),[chunks,setChunks]=useState<Row[]>([]);
 const [ids,setIds]=useState<string[]>([]),[channel,setChannel]=useState(''),[title,setTitle]=useState(''),[extra,setExtra]=useState('');
 const load=async()=>setHome(await request('geoHome',{}));
 useEffect(()=>{load().catch(e=>setError(e.message));},[]);
 const refs:Row[]=study?.refs||[],analysis=study?.analysis;
 const [refreshing,setRefreshing]=useState(false),[refreshError,setRefreshError]=useState('');
 const refreshingRef=useRef(false);
 const pending=study?.rows.some((r:Row)=>r.status==='处理中');
 async function refresh(){
  if(!study||!pending||refreshingRef.current||busy)return;
  refreshingRef.current=true;
  setRefreshing(true);setRefreshError('');
  try{
   const next=await request('geoRefresh',{id:study.id});
   setStudy(current=>current?.id===next.id?next:current);
   if(!refs.length&&next.refs.length){
    const items=(await request('writingSupport',{keyword:next.prompt})).items;
    setChunks(items);setIds(items.map((k:Row)=>k.id));
   }
  }catch(e:any){setRefreshError(e.message);}
  finally{refreshingRef.current=false;setRefreshing(false);}
 }
 useEffect(()=>{
  if(!pending||busy||refreshing)return;
  const timer=setInterval(()=>{if(!document.hidden)void refresh();},60000);
  return ()=>clearInterval(timer);
 },[study,busy,refreshing,pending]);
 const domains=Array.from(new Set<string>(refs.map(r=>r.domain))).map(domain=>{
  const links=refs.filter(r=>r.domain===domain);
  return {domain,links,names:[...new Set(links.flatMap(r=>r.platforms))]};
 }).sort((a,b)=>b.names.length-a.names.length||b.links.length-a.links.length);
 const snapshots=chunks.filter(k=>ids.includes(k.id)).map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}));
 const valid=analysis&&JSON.stringify(analysis.snapshots)===JSON.stringify(snapshots)&&JSON.stringify(analysis.samples.map((s:Row)=>s.url))===JSON.stringify(urls);
 function show(result:Row){
  setStudy(result);setUrls(result.analysis?.samples.map((s:Row)=>s.url)||[]);
  setChannel('');setTitle('');setExtra('');
 }
 async function open(action:string,body:Row){
  const result=await request(action,body);
  show(result);setChunks([]);setIds([]);
  if(result.refs.length){
   const items=(await request('writingSupport',{keyword:result.prompt})).items;
   setChunks(items);setIds(result.analysis?.snapshots.map((k:Row)=>k.id).filter((id:string)=>items.some((k:Row)=>k.id===id))||items.map((k:Row)=>k.id));
  }
  await load();
 }
 function write(){
  void run('正在创建GEO文章…',async()=>{
   const task=await request('createTask',{geo:{id:study!.id,analysisId:analysis.id,channel},keyword:study!.prompt,topic:title.trim(),
    platform:'官网',titleSelection:true,autoProduce:true,supportSnapshots:snapshots,
    writingRules:'按'+channel+'的文章体例写作，开篇直接回答提示词，按确认的大纲展开。学习笔记只参考组织方式，不作为事实依据，不复制原文。'+extra});
   onTask(task);
  });
 }
 if(!home)return <p>{error||'正在读取GEO任务…'}</p>;
 return <>
 {!home.configured&&<div className="geo-setup" role="status">查询前请先配置爱搜API。<button type="button" onClick={()=>onSettings({prompt,codes})}>前往服务设置 →</button></div>}
 {!study?<><section className="term-panel brief-editor evidence-picker">
  <label>你希望AI回答什么问题？<textarea className="geo-prompt-input" rows={3} maxLength={200} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="请输入"/></label>
  <div className="term-heading"><strong>选择AI平台</strong><small>已选{codes.length}个平台</small></div>
  <div className="evidence-tools">{Object.keys(home.platforms).map(code=><button key={code} aria-pressed={codes.includes(code)} onClick={()=>setCodes(toggle(codes,code))}>{home.platforms[code]}</button>)}</div>
  <small>每个平台提交一次，消耗爱搜积分。通常5–30分钟，可稍后从历史任务查看。<a href="https://geo.aidso.com/question" target="_blank" rel="noreferrer">查看计费</a></small>
  <div className="brief-actions"><button className="launch-primary" disabled={!home.configured||!codes.length||!prompt.trim()} onClick={()=>run('正在提交爱搜查询…',()=>open('geoSubmit',{prompt,codes}))}>提交{codes.length}个查询</button></div>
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
 <div className="research-prompt geo-question">{study.prompt}</div>
 <GeoResults key={study.id} rows={study.rows} platforms={home.platforms} refreshing={refreshing}
   onRefresh={refresh} selected={urls} toggle={url=>setUrls(prev=>toggle(prev,url))}
   refreshError={refreshError} onBack={()=>{setRefreshError('');setStudy(undefined);}}/>
 {!!refs.length&&<>
 <section className="term-panel brief-editor">
 <div className="term-heading"><strong>全部平台的引用域名 · {domains.length}</strong><small>已选{urls.length}/5篇</small></div>
 <small>按引用平台数排序，同一链接合并。每个平台最多显示40条，样本不代表长期引用率。</small>
 {domains.map(d=><details key={d.domain}><summary>{d.domain} · {d.links.length}篇 · {d.names.join('、')}</summary>
 {d.links.map(r=><div key={r.url} className="evidence-row"><input type="checkbox" aria-label={'学习'+r.title} checked={urls.includes(r.url)} disabled={!urls.includes(r.url)&&urls.length>=5} onChange={()=>setUrls(toggle(urls,r.url))}/>
 <div><a href={r.url} target="_blank" rel="noreferrer">{r.title||r.url}</a><small>{r.platforms.join('、')}</small><p>{r.snippet}</p>
 {analysis?.samples.filter((s:Row)=>s.url===r.url).map((s:Row)=><small key={s.url}>{s.mode} · {s.headings?.join(' → ')}</small>)}</div></div>)}</details>)}
 </section>
 <Picker chunks={chunks} selected={ids} change={setIds} recheck={()=>run('正在检查知识库…',async()=>{
 const items=(await request('writingSupport',{keyword:study.prompt})).items;setChunks(items);setIds(items.map((k:Row)=>k.id));
 })}/>
 <small>{!modelReady?'请先在设置中配置模型。':'仅分析已返回的结果。勾选1至5篇引用和至少一条知识切片。分析将调用模型，无法读取原文时只参考标题或摘要。'}</small>
 <button className="launch-primary" disabled={refreshing||!modelReady||!ids.length||!urls.length} onClick={()=>run('正在学习引用结构并推荐渠道…',async()=>{
 show(await request('geoAnalyze',{id:study.id,urls,supportSnapshots:snapshots}));
 })}>学习引用并推荐渠道</button>
 {valid&&<section className="term-panel brief-editor"><strong>结构与关键词</strong><p>{analysis.learning}</p>
 <strong>选择发文渠道</strong><small>渠道仅为建议，投稿资格需核实。只生成草稿，不自动发布。</small>
 {analysis.channels.map((c:Row)=><div key={c.channel}><label className="intent-choice"><input type="radio" name="channel" checked={channel===c.channel} onChange={()=>{setChannel(c.channel);setTitle(c.title);}}/>{c.channel}</label>
 <p>{c.reason}</p><small>{c.outline.join(' → ')}</small></div>)}
 {channel&&<><label>文章标题<input maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>补充要求<textarea rows={3} value={extra} maxLength={1200} onChange={e=>setExtra(e.target.value)}/></label>
 <button className="launch-primary" disabled={refreshing||!title.trim()||!modelReady} onClick={write}>生成GEO草稿</button></>}
 </section>}
 </>}
 </>}
 </>;
}
