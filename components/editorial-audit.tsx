'use client';
import {AlertCircle, CheckCircle2, ChevronDown} from 'lucide-react';
import {useState} from 'react';
import {SEO_RUBRICS} from '../lib/studio/seo-editorial.mjs';
import './editorial-audit.css';

type PromiseRow = {id:string,promise:string,location:string,evidence:string,status:string,authorStatus?:string,reason?:string,supplemented?:boolean};
type Issue = {severity:'high'|'medium'|'low',quote:string,location:string,reason:string,suggestion:string,owner:string,recheck:string};
type Report = {
  genre:string,genreReview:string,genrePassed:boolean,decision:string,draftVersion:number,
  promises:PromiseRow[],dimensions:{name:string,status:string,reason:string}[],
  rechecks:{id:string,location:string,reason:string,resolved:boolean}[]
};
const priority={high:'P0阻断',medium:'P1必改',low:'P2建议'};
const order={high:0,medium:1,low:2};
function PromiseList({rows,self=false}:{rows:PromiseRow[],self?:boolean}) {
  if(!rows?.length)return null;
  return <details>
    <summary>标题承诺清单<span>{self?'写作自评':rows.filter(item=>item.status==='已兑现').length+'/'+rows.length+'项已兑现'}</span><ChevronDown size={16} aria-hidden/></summary>
    {rows.map(row=><div key={row.id} className="audit-row">
        <b>{row.promise}{row.supplemented?' · 审核补充':''}</b>
      <div className="audit-grades"><span>写作自评：{self?row.status||'待核验':row.authorStatus||'/'}</span>
        {!self&&<strong>审核判定：{row.status||'待核验'}</strong>}</div>
      {row.reason&&<p>{row.reason}</p>}
      {row.location&&<p><span>{row.status==='缺失'?'预期位置':'定位'}</span>{row.location}</p>}
      {row.evidence&&<p><span>核对依据</span>{row.evidence}</p>}
    </div>)}
  </details>;
}
export function DraftPromises({rows}:{rows:PromiseRow[]}) {
  return <section className="editorial-audit"><PromiseList rows={rows} self/></section>;
}
type Data=Record<string,any>;
export function ManualAudit({task,disabled,onUpdate}:{task:Data,disabled:boolean,onUpdate:(task:Data)=>void}) {
  const [result,setResult]=useState<Data|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function choose(file?:File){
    setResult(null);setError('');
    if(!file)return;
    setBusy(true);
    try {
      if(file.size>512*1024)throw Error('结果包最大512KB。');
      const entry=JSON.parse(await file.text());
      if(!entry||entry.id!==task.id||entry.revision!==task.revision||entry.kind!=='task'||entry.stage!=='check'||!entry.result||typeof entry.result.summary!=='string'){
        throw Error('请选择本次导出的任务对应的审核结果。');
      }
      setResult(entry);
    } catch(e){setError(e instanceof SyntaxError?'文件内容无法读取，请选择JSON结果包。':(e as Error).message);}
    finally{setBusy(false);}
  }
  async function transfer(download:boolean){
    if(busy||disabled)return;
    setError('');setBusy(true);
    try {
      const payload=download?{kind:'task',id:task.id,revision:task.revision}:{...result,reviewed:true};
      const r=await fetch('/api/studio/'+(download?'handoffExport':'handoffImport'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await r.json() as Data;
      if(!r.ok)throw Error(data.error||'处理审核包失败，请重试。');
      if(download){
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(data.package,null,2)],{type:'application/json'}));
        link.download='SEO审核-'+task.id+'.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      }
      setResult(null);onUpdate(data.record);
    } catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="editorial-audit" aria-label="离线审核">
    <header><h3>离线审核</h3></header>
    <p>下载任务包，在Codex完成审核后导入结果。重新下载会使上一次的结果失效。</p>
    <div className="actions">
      <button disabled={busy||disabled} onClick={()=>transfer(true)}>下载审核任务包</button>
      {task.handoff?.stage==='check'&&<label>选择审核结果<input type="file" accept=".json,application/json" disabled={busy||disabled} onChange={e=>choose(e.target.files?.[0])}/></label>}
    </div>
    {result&&<><details><summary>检查待导入内容</summary><pre>{JSON.stringify(result.result,null,2)}</pre></details>
      <button className="primary" disabled={busy||disabled} onClick={()=>transfer(false)}>已核对，导入审核结果</button></>}
    {error&&<p className="banner error" role="alert">{error}</p>}
  </section>;
}
export function EditorialAudit({report,summary,issues,pending,blocked,archivedRubric}:{
  report:Report,summary:string,issues:Issue[],pending:string[],blocked:boolean,archivedRubric?:{general:string;brand:string}|null
}) {
  const rubric=archivedRubric===undefined?SEO_RUBRICS.find(item=>item.genre===report.genre):archivedRubric;
  const required=issues.filter(i=>i.severity!=='low').length;
  return <section className="editorial-audit" aria-label="SEO内容审核">
    <header>
      {blocked?<AlertCircle size={18} aria-hidden/>:<CheckCircle2 size={18} aria-hidden/>}
      <h3>{report.decision}</h3>
      <span>第{report.draftVersion}版 · {report.genre||'稿型待确认'}</span>
    </header>
    {summary&&<p>{summary}</p>}
    {!!issues.length&&<details open={required>0}>
      <summary>修改意见<span>{required}项必改 · {issues.length-required}项建议</span><ChevronDown size={16} aria-hidden/></summary>
      {[...issues].sort((a,b)=>order[a.severity]-order[b.severity]).map((issue,index)=><div className="audit-row" key={index}>
        <b><strong>{priority[issue.severity]}</strong>{issue.reason}</b>
        {issue.location&&<p><span>位置</span>{issue.location}</p>}
        {issue.quote&&<blockquote>{issue.quote}</blockquote>}
        <p><span>建议{issue.owner&&' · '+issue.owner}</span>{issue.suggestion||'/'}</p>
        {issue.recheck&&<p><span>复核条件</span>{issue.recheck}</p>}
      </div>)}
    </details>}
    {!!pending.length&&<details>
      <summary>待核实事项<span>{pending.length}项</span><ChevronDown size={16} aria-hidden/></summary>
      <ul>{pending.map(line=><li key={line}>{line}</li>)}</ul>
    </details>}
    <PromiseList rows={report.promises}/>
    <details>
      <summary>稿型验收<span>{report.genrePassed?'通过':'待核对'}</span><ChevronDown size={16} aria-hidden/></summary>
      <div className="audit-row"><b>{report.genreReview||'暂缺验收说明'}</b>
        {rubric&&<><p><span>通用标准</span>{rubric.general}</p><p><span>Payo专属标准</span>{rubric.brand}</p></>}
      </div>
    </details>
    <details>
      <summary>内容质量<span>{report.dimensions.filter(d=>d.status==='待核实'||d.status==='需修订').length||0}项待处理</span><ChevronDown size={16} aria-hidden/></summary>
      {report.dimensions.map(d=><div key={d.name} className="audit-row"><b>{d.name} · {d.status}</b><p>{d.reason}</p></div>)}
    </details>
    {!!report.rechecks?.length&&<details>
      <summary>上轮问题复核<span>{report.rechecks.filter(item=>item.resolved).length}/{report.rechecks.length}项已解决</span><ChevronDown size={16} aria-hidden/></summary>
      {report.rechecks.map(row=><div key={row.id} className="audit-row">
        <b>{row.id} · {row.resolved?'已解决':'待复核'}</b><p>{row.reason}</p>{row.location&&<p><span>定位</span>{row.location}</p>}
      </div>)}
    </details>}
  </section>;
}
