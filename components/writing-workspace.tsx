'use client';
import './writing-task.css';
import {geoFocus} from '../lib/studio/content-rules.mjs';
import {canApproveSeo, SEO_EDITORIAL_VERSION} from '../lib/studio/seo-editorial.mjs';
import {PASS_SCORE} from '../lib/studio/seo-quality.mjs';
import {DraftPromises, EditorialAudit, ManualAudit} from './editorial-audit';
import {PencilSave} from './pencil-save';
import {useMemo,useRef,useState} from 'react';
import {ArrowLeft,LoaderCircle,Check,RefreshCw,Sparkles,AlertCircle,BookOpen,ShieldCheck,Download,} from 'lucide-react';
import {TitleSelection,ArticleBatch} from './title-selection';
import {PublishingDialog} from './publishing';
import {ArticleCanvas} from './article-canvas';
import {ArticleOutput} from './article-output';
import {SeoPublication} from './seo-publication';
import {DraftHistory} from './writing-sources';
type R=Record<string,any>;
export function WritingWorkspace({task,busy,modelReady,auto,title,body,onTitle,onBody,onBack,onSettings,onLibrary,onContinue,onRestart,onSave,onComplete,onRevision,onDocument,onUpdate,onOpenTask}:R){
 const [publishing,setPublishing]=useState(false);
 const [confirmation,setConfirmation]=useState(''),[editing,setEditing]=useState(false),[localError,setLocalError]=useState('');
 const [rechecking,setRechecking]=useState(false);
 const editButton=useRef<HTMLButtonElement>(null);
 const scoreRef=useRef<HTMLDetailsElement>(null);
 const ready=['check','review','done'].includes(task.stage)&&!!task.markdown,review=task.stage==='review',done=task.stage==='done',changed=title!==task.title||body!==task.markdown;
 const choosing=task.stage==='titles',batch=task.stage==='batch';
 const geo=task.taskType==='GEO'?geoFocus(task):null;
 const seo=task.writingBrief?.seo;
 const audit=!geo&&(review||done)&&!task.seoReviewOutdated&&task.seoReview?.version===SEO_EDITORIAL_VERSION&&task.seoReview.draftVersion===(task.draftVersion??0)&&task.seoReview.title===task.title?.trim()&&task.seoReview.taskId===task.id?task.seoReview:null;
 const needsReview=!geo&&review&&(!audit||!canApproveSeo(task));
 const quality=!changed&&audit?.quality;
 const selfCheck=!changed&&task.editorial?.draftVersion===task.draftVersion?task.editorial?.selfCheck:null;
 const lowScore=typeof quality?.total==='number'&&quality.total<PASS_SCORE;
 const canRevise=!!task.issues?.length||lowScore||audit?.genrePassed===false||audit?.promises?.some((row:R)=>row.status!=='已兑现')||audit?.dimensions?.some((row:R)=>row.status==='需修订');
 const prioritizeRevision=lowScore&&task.round<2&&modelReady&&!audit?.specialReview;
 function showScore(){
   const details=scoreRef.current;
   if(!details)return;
   details.open=true;
   details.querySelector('summary')?.focus({preventScroll:true});
   (details.closest('section')||details).scrollIntoView({block:'start'});
 }
 const token=task.id+':'+task.revision;
 const confirmed=confirmation===token&&!needsReview&&!changed;
 function setConfirmed(value:boolean){setConfirmation(value?token:'');}
 const reviewLocked=busy||changed||rechecking||!!task.stale?.length;
 const draft=useMemo(()=>!geo&&ready?{
   ...task,title,markdown:body,seoTitle:title!==task.title?title:(task.seoTitle||title),
   selectedTitle:title!==task.title?{...task.selectedTitle,title}:task.selectedTitle
 }:null,[geo,ready,task,title,body]);
 const pending=Array.from(new Set<string>([...task.missing||[],...(geo?task.geoMissing:task.seoMissing)||[]]));
 const position=done?5:review?4:choosing?2:['sources','research','outline'].includes(task.stage)?1:3,stages=[geo?'确认提示词':'输入关键词','组织素材','选择标题','生成文稿','人工审核','导出'];
 const phases=geo?[
  ['sources','匹配知识切片与引用素材'],['research','组织回答逻辑与内容结构'],
  ['write','按GEO策略及渠道规范起草'],['check','检查事实、引用与GEO表现']
 ]:[['sources','匹配写作素材'],['research','核对搜索意图与推荐标题'],['write','起草、自检并修正文稿'],['check','独立评分并核对事实与合规性']];
 const phase=task.stage==='outline'?1:task.stage==='revise'?2:Math.max(0,phases.findIndex(([key])=>key===task.stage));
 const legacyReferenceBlock=/未找到能够核实所选素材的公开参考引用|没有核实通过的公开参考引用/.test(task.error||'');
 const blocked=task.state==='failed'||!!task.error||!!task.stale?.length||!modelReady||task.stage==='sources'&&!auto;
 const manual=done||review||choosing||batch;
 const running=!manual&&!blocked&&(task.state==='running'||(busy&&auto&&['sources','outline'].includes(task.stage)));
 const actionName:Record<string,string>={...Object.fromEntries(phases),outline:'确认文章大纲',revise:'按意见修改文稿'};
 const status=done?'可导出':review?needsReview?'审核待处理':'等待人工审核':choosing?'等待选择标题':batch?'批量生成':blocked?'等待处理':running?'正在'+(actionName[task.stage]||'生成文稿'):auto?'等待执行':'等待继续';
 const reviewHelp=task.seoReviewOutdated?'审核规则已更新，请按最新规则重新审核。':
   !audit?'当前稿件还没有有效的 SEO 审核结果，请先重新审核。':
   audit.specialReview?'请先取得相关负责人的确认，补齐依据后重新审核。':
   quality?.total===null?'部分得分或依据不完整，请重新审核。':
   task.round>=2?'已完成两轮自动修改，请手动编辑文稿后重新审核。':
   lowScore?'请查看各项扣分依据，按检查意见修改或手动编辑文稿。':
   '请按审核意见处理问题，修改后重新审核。';
 async function goPublish(){setLocalError('');try{if(!done){const r=await fetch('/api/studio/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:task.id,revision:task.revision,confirmed})});const result=await r.json() as Record<string,any>;if(!r.ok)throw Error(result.error||'审核失败');onUpdate(result);}setPublishing(true);}catch(e:any){setLocalError(e.message);}}
 async function action(fn:()=>Promise<any>){setLocalError('');try{await fn();}catch(e:any){setLocalError(e.message);}}
 function cancelEdit(){
   if(changed&&!window.confirm('放弃未保存的修改，恢复原文吗？'))return;
   onTitle(task.title);onBody(task.markdown);setEditing(false);
   requestAnimationFrame(()=>editButton.current?.focus());
 }
 async function recheck(){
   setRechecking(true);setConfirmed(false);
   try {
     const response=await fetch('/api/studio/recheck',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:task.id,revision:task.revision})});
     const next=await response.json() as R;
     if(!response.ok)throw Error(next.error||'重新审核失败，请重试。');
     onUpdate(next);
   } finally {setRechecking(false);}
 }
 return <>{publishing&&<PublishingDialog task={task} onClose={()=>setPublishing(false)}/>}<button className="text-btn back" onClick={onBack}><ArrowLeft size={15}/>返回内容生产工作台</button>
  <header className="page-heading"><div><h1>{task.title||task.keyword}</h1>{geo?<p className="writing-geo-tag"><span className="inna-status">GEO</span>{task.audience}</p>:<p>{task.platform} · {task.audience}</p>}</div><span className="inna-status" data-guide={done?'article-done':!review?'article-write':undefined} data-guide-text={done?undefined:blocked?'查看下方提示，处理后再继续生成。':choosing?'核对标题，选择要写的文章。':batch?'在批次中打开一篇文稿，查看生成进度。':!auto&&!running?'检查任务状态，准备好后继续生成。':undefined}>{running?'正在生成':done?'已审核，可导出':status}</span></header>
  <nav className="writing-journey" aria-label="文章生产流程">{stages.map((label,i)=><div key={label} className={i<position?'finished':i===position?'current':''} aria-current={i===position?'step':undefined}><span>{i<position?<Check size={14}/>:i===position&&running?<LoaderCircle className="writing-wait" size={16} aria-hidden/>:i+1}</span><div className="writing-step-copy">{label}</div></div>)}</nav>
  {!manual&&<div className="writing-live" role="status" aria-atomic="true">
   第{position+1}/{stages.length}步 · {status}
   {!geo&&running&&['write','revise'].includes(task.stage)&&'。如需补正，写作 Agent 最多再修订一次。'}
  </div>}
  {geo?<dl className="writing-geo-summary">
   <dt>目标提示词</dt><dd>{geo.prompt}</dd>
   <dt>本篇子问题</dt><dd>{geo.question===geo.prompt?'直接回答主问题':geo.question}</dd>
   <dt>决策阶段</dt><dd>{geo.stage||'未设置'}</dd>
   <dt>发文渠道</dt><dd>{geo.channel}</dd>
  </dl>:<div className="writing-summary">{!ready&&<span>核心词 <b>{seo?.coreKeyword||task.keyword}</b></span>}{seo&&<><span>系列 <b>{task.keyword}</b></span><span>{seo.mode}</span></>}<span>发文平台 <b>官网</b></span><span>输出 <b>排版文稿 / HTML / Markdown</b></span></div>}
  {localError&&<p className="banner error" role="alert">{localError}</p>}
  {choosing?<TitleSelection task={task} onUpdate={onUpdate}/>:batch?<ArticleBatch task={task} autoRun={false} modelReady={modelReady} onOpen={onOpenTask}/>:!ready?<section className="panel writing-generation" aria-label="生成文稿">{blocked?<div className="writing-generation-title"><h2>生成暂未完成</h2></div>:<h2>生成进度</h2>}
   <ol className="writing-phases">{phases.map(([key,label],i)=><li key={key} className={i<phase?'finished':i===phase?'current':''}><span>{i<phase?<Check size={15}/>:i+1}</span><div><b>{label}</b><small>{i<phase?'已完成':i===phase?blocked?'等待处理':running?'正在执行':'等待执行':'待执行'}</small></div>{i===phase&&running&&<LoaderCircle className="writing-wait" aria-hidden size={16}/>}</li>)}</ol>
   {blocked&&<div className="writing-blocker" role="alert"><AlertCircle size={19}/><div><h3>{!modelReady?'请先配置文稿生成服务':task.stale?.length?'参考来源已变化':/公开|来源|素材|资料|引用/.test(task.error||'')||task.stage==='sources'?'需要补充或核实写作依据':'生成过程中遇到问题'}</h3><p>{!modelReady?'当前未配置可用的生成服务，暂时无法自动生成。任务和已有内容已保留。':(legacyReferenceBlock?'引用规则已更新，可直接继续生成。':task.error)||task.stale?.join('、')||'当前没有可用于本次写作的有效素材。请补充资料后继续。'}</p><div className="actions">{!modelReady?<button className="primary" onClick={onSettings}>配置生成服务</button>:<><button onClick={onLibrary}>查看资料库</button><button className="primary" disabled={busy} onClick={()=>action(onContinue)}>处理后继续生成</button></>}</div></div></div>}
   {!blocked&&task.state!=='running'&&!auto&&<button className="primary" disabled={busy} onClick={()=>action(onContinue)}><Sparkles size={15}/>继续生成文稿</button>}

  </section>:<div className="writing-review-layout canvas-layout"><section className="panel writing-review-main"><div className="panel-heading">
   <h2>{done?'审核完成 · 导出文稿':review?'人工审核':'文稿检查中'}</h2>
   {quality&&<button type="button" className="audit-shortcut" onClick={showScore}>
     {quality.total==null?'评分不完整':'SEO 评分 '+quality.total+' / 100'} · 查看依据
   </button>}
  </div>
   {draft&&<SeoPublication task={draft} changed={changed}/>}
   {task.error&&<p className="banner error" role="alert">{task.error}</p>}{task.stale?.length>0&&<p className="banner error" role="alert">参考来源已变化：{task.stale.join('、')}。请重新生成。</p>}
   {editing&&review&&<div className="writing-editor" data-guide="article-review" data-guide-text="核对修改内容，保存后重新审核。">
     <label className="field"><span>文章标题</span><input autoFocus aria-label="文章标题" value={title} maxLength={200} onChange={e=>{onTitle(e.target.value);setConfirmed(false);}}/></label>
     <label className="field"><span>文章正文（Markdown）</span><textarea aria-label="文章正文" className="body-editor" value={body} onChange={e=>{onBody(e.target.value);setConfirmed(false);}}/></label>
     <div className="actions">
       <button type="button" disabled={busy} onClick={cancelEdit}>取消编辑</button>
       <button className="primary" disabled={busy||!changed||!title.trim()||!body.trim()||!!task.stale?.length} onClick={()=>action(onSave)}><PencilSave/>保存修改并重新检查</button>
     </div>
   </div>}
   {!editing&&body?.trim()&&(done?<ArticleOutput task={task} markdown={body} title={title} allowExport={true}/>:<ArticleCanvas task={{...task,markdown:body,title}} disabled={busy||rechecking||!modelReady||changed} onUpdate={onUpdate}/>)}
   {!geo&&task.stage==='check'&&<>
     {!changed&&task.editorial?.draftVersion===task.draftVersion&&<DraftPromises rows={task.editorial?.promises} check={selfCheck}/>}
     {(!modelReady||task.offlineOrigin)&&task.state!=='running'&&<ManualAudit key={task.revision} task={task} disabled={reviewLocked} onUpdate={onUpdate}/>}
     {(blocked||!auto||task.offlineOrigin)&&task.state!=='running'&&<div className="human-review">
       {!modelReady?<button onClick={onSettings}>配置生成服务</button>:<button className="primary" disabled={reviewLocked} onClick={()=>action(onContinue)}>继续审核</button>}
     </div>}
   </>}
   {audit&&!changed&&<EditorialAudit report={audit} summary={task.checkSummary} issues={task.issues||[]} pending={pending} blocked={needsReview||audit.blocked} check={selfCheck} scoreRef={scoreRef}/>}
   {done&&<div className="human-review"><button className="primary" disabled={reviewLocked} onClick={goPublish}>去发布</button></div>}
   {review&&!editing&&<div className="human-review" data-guide="article-review" data-guide-text={needsReview?'先处理审核中标出的问题，修改后重新审核。':confirmed?'确认内容可以交付，再进入导出。':undefined}>
     <h3><ShieldCheck size={18}/>{needsReview?'审核待处理':'确认审核'}</h3>
     {needsReview?<p className="audit-help">{reviewHelp}</p>:
       <label className="check-label"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={reviewLocked}/>我已核对正文、公开引用及适用条件，并处理待补充项</label>}
     <div className="actions">
       {!geo&&<button ref={editButton} disabled={reviewLocked} onClick={()=>{setConfirmed(false);setEditing(true);}}>编辑文稿</button>}
       {(canRevise||!!pending.length)&&<button className={prioritizeRevision?'primary':''} disabled={reviewLocked||task.round>=2||!modelReady} onClick={()=>action(onRevision)}><RefreshCw size={15}/>按检查意见修改</button>}
       {!geo&&<button className={needsReview&&!prioritizeRevision?'primary':''} disabled={reviewLocked} onClick={()=>action(recheck)}><RefreshCw size={15}/>{rechecking?'正在提交…':'重新审核'}</button>}
       {!needsReview&&<><button className="primary" disabled={reviewLocked||!confirmed} onClick={()=>action(()=>onComplete(confirmed))}><Check size={15}/>确认审核，进入导出</button>
         <button disabled={reviewLocked||!confirmed} onClick={goPublish}>去发布</button></>}
     </div>
   </div>}
  </section><aside className="writing-review-aside canvas-checks">
    {seo&&<details className="panel"><summary>{seo.mode}要点 · {seo.coreKeyword}</summary>
      {seo.original?.url&&<a href={seo.original.url} target="_blank" rel="noreferrer">核对原页 ↗</a>}
      <p style={{whiteSpace:'pre-line'}}>{seo.actions}</p>
      {seo.links?.map((l:R)=><p key={l.anchor+l.url}>{l.position} · <a target="_blank" rel="noreferrer" href={l.url}>{l.anchor} ↗</a></p>)}
    </details>}
    {!audit&&(geo||task.stage!=='check')&&<details className="panel"><summary>{geo?'GEO检查结果':'历史检查结果'}{task.issues?.length?' · '+task.issues.length+'项':''}</summary><p style={{whiteSpace:'pre-line'}}>{task.stage==='check'?'检查中…':task.checkSummary||'暂无检查记录'}</p>{(task.issues||[]).map((issue:R,i:number)=><div className="writing-review-issue" key={i}><b>{issue.reason}</b><p>{issue.suggestion}</p></div>)}{(review?pending:task.missing||[]).map((line:string,i:number)=><p className="risk-note" key={i}>{line}</p>)}</details>}</aside></div>}
  <details className="panel writing-details"><summary>生成记录与历史版本</summary><div>{(task.events||[]).map((e:R,i:number)=><p key={i}><b>{e.name}</b> · {e.detail||'结果已保存'} {e.time&&new Date(e.time).toLocaleString('zh-CN')}</p>)}{task.parentTaskId&&<button onClick={()=>onOpenTask(task.parentTaskId)}>返回本次文稿</button>}{task.outline&&<details><summary>生成的大纲</summary><pre>{task.outline}</pre></details>}<button disabled={busy||!!task.demoFlow} onClick={()=>{if(window.confirm('重新生成会保留历史版本，是否继续？'))action(onRestart);}}><RefreshCw size={14}/>重新生成</button></div><DraftHistory task={task}/></details>
 </>;
}
