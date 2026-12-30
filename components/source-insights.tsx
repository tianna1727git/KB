'use client';
import {useState,useEffect,useRef} from 'react';
import {UIFeedback} from './ui-feedback';
import './source-insights.css';

type Article={id:string;title:string;url:string};
type Preview={settingsRevision:number;total:number;samples:Article[];focus:string};
type Note={label:string;text:string;articleIds:string[]};
type Props={sourceId:string;revision:number;channels:string[];days:number};

async function request<T>(path:string,signal:AbortSignal,body?:object){
 const res=await fetch('/api/studio/'+path,{signal,...(body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{})});
 const data=await res.json() as T&{error?:string};
 if(!res.ok)throw Error(data.error||'读取失败，请重试。');
 return data;
}

export function SourceInsights({channels,sourceId,revision,days}:Props){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState('');
 const channel=channels.includes(selected)?selected:channels[0];
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>写作洞察</summary>
  {open&&channel&&<div className="source-insight">
   <div className="source-tabs" role="group" aria-label="查看不同渠道的洞察">
    {channels.map(c=><button key={c} type="button" aria-pressed={c===channel} onClick={()=>setSelected(c)}>{c.toUpperCase()}</button>)}
   </div>
   <PreviewPanel key={[sourceId,channel,revision,days].join(':')} {...{sourceId,revision,channel,days}}/>
  </div>}
 </details>;
}

function PreviewPanel({sourceId,channel,revision,days}:Omit<Props,'channels'>&{channel:string}){
 const [preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState('');
 const [notes,setNotes]=useState<Note[]>([]),[running,setRunning]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>{
  const load=new AbortController();
  const params=new URLSearchParams({channel,sourceId,days:String(days),view:'source-preview'});
  request<Preview>('insights?'+params,load.signal).then(data=>{
   if(data.settingsRevision!==revision)throw Error('信源设置已变化，请重新加载。');
   if(!load.signal.aborted)setPreview(data);
  }).catch(e=>{if(!load.signal.aborted)setError(e.message);});
  return ()=>load.abort();
 },[sourceId,channel,days,revision]);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function analyze(){
  if(!preview?.samples.length||running)return;
  const controller=new AbortController();
  pending.current=controller;
  setError('');setRunning(true);
  try{
   const result=await request<{notes:Note[]}>('insightsAnalyze',controller.signal,
    {channel,sourceId,revision,ids:preview.samples.map(a=>a.id)});
   setNotes(result.notes);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'分析失败');}
  finally{setRunning(false);}
 }
 return <div className="source-insight-lines" aria-live="polite">
  {!preview&&!error&&<small>正在读取已采集内容…</small>}
  {preview&&<>
   <p>{preview.focus}</p>
   {preview.samples.length?<><small>按已保存的权限预览，近{days}天及常用指南共{preview.total}篇，选取以下{preview.samples.length}篇有正文的内容。</small>
    <ol>{preview.samples.map(a=><li key={a.id}><a href={a.url} target="_blank" rel="noreferrer">{a.title||a.url}</a></li>)}</ol>
    {!notes.length?<div className="actions"><button type="button" disabled={running} onClick={analyze}>{running?'分析中…':'分析写作方向'}</button><small>调用1次模型，仅供选题参考。</small></div>:
     notes.map(note=><p key={note.label}><strong>{note.label}</strong>　{note.text} <small>依据：{note.articleIds.map(id=>preview.samples.findIndex(a=>a.id===id)+1).join('、')}</small></p>)}
   </>:<small>暂无可分析的正文。可更新内容或调整展示范围。</small>}
  </>}
  {error&&<UIFeedback tone="error">{error}</UIFeedback>}
 </div>;
}
