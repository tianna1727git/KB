'use client';
import {useEffect,useState,useRef} from 'react';
import {ArrowRight,ArrowUpRight,ChevronDown,CalendarDays,LoaderCircle,RefreshCw,Sparkles} from 'lucide-react';
import {UIFeedback} from './ui-feedback';
import type {Board} from '../lib/studio/seo-board';
import './geo-series.css';

type Row=Record<string,any>;
type Edit={id:string;title:string;channel:string;reviewed?:boolean};
type Topic=Edit&{
 cluster:string;question:string;relation:string;dependsOn:string[];type:string;priority:string;
 reason:string;product:string;bridge:string;evidenceIds:string[];urls:string[];verify:string;
 fact:string;coverage:string;basis:string;originalURL:string;relevance:number|null;
 gap:number|null;score:number|null;action:string
};
type Props={
 study:Row;chunks:Row[];modelReady:boolean;blocked:boolean;
 request:(key:string,body:Row)=>Promise<Row>;operate:(label:string,fn:()=>Promise<void>)=>Promise<void>;
 action:string;mark:(changed:boolean)=>void;update:(result:Row)=>void;onBoard:(board:Board)=>void;
};
const stages=['认知','考虑','决策','采用'];
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{Cf}\s]/gu,'');
function Source({url,children}:{url:string;children:React.ReactNode}){
 if(!/^https?:\/\//i.test(url))return null;
 return <a href={url} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={14} aria-hidden/></a>;
}
function Saving({message}:{message:string}){
 return message?<span role="status" className="geo-working"><LoaderCircle size={16} className="geo-spin"/>{message}</span>:null;
}

function failureMessage(error:unknown,fallback:string){
 const message=error instanceof Error?error.message.trim():'';
 if(!/[\u4e00-\u9fff]/.test(message)||message.length>160||/主问题直答|请重新规划|子问题编号/.test(message))return fallback;
 return message;
}

export function GeoSeries(props:Props){
 const {study,update,request,modelReady,blocked,action,mark,onBoard,operate}=props;
 const {analysis,fanout:plan,mentions}=study;
 const [personas,options]=useState<string[]>([]);
 const [audience,choose]=useState<string>(plan?.audience||'');
 const [stage,setStage]=useState<string>(plan?.stage||'');
 const [failure,setFailure]=useState<{step:'read'|'plan';message:string}|null>(null);
 const heading=useRef<HTMLDivElement>(null);
 const locked=!!plan?.confirmed;
 const samples:Row[]=analysis.samples;
 const bodyCount=samples.filter(s=>s.mode==='原文节选').length;
 const retry=failure?.step==='plan';
 useEffect(()=>{setFailure(null)},[analysis.id,plan?.id,locked]);
 useEffect(()=>{
  if(locked)return;
  let active=true;
  request('personaSettings',{}).then(r=>{
   if(active)options((r.personas||[]).filter((p:Row)=>p.enabled).map((p:Row)=>p.name+'｜'+p.title));
  }).catch(()=>{}); // Manual entry works without account personas.
  return ()=>{active=false};
 },[locked,request]);
 function reread(){
  if(plan&&!window.confirm('读到新正文后会重新分析引用，并替换未确认的系列规划和选题调整。未读到新正文时保留原规划。继续吗？'))return;
  void operate('正在学习引用，重新读取缺失的正文…',async()=>{
   setFailure(null);
   try{
    const next=await request('geoAnalyze',{id:study.id,analysisId:analysis.id,fanoutId:plan?.id,
     urls:samples.map(s=>s.url),supportSnapshots:analysis.snapshots,refresh:true});
    update(next);mark(false);
   }catch(error){
    setFailure({step:'read',message:failureMessage(error,'未能重新读取正文，已保留原分析。请稍后重试。')});
   }
  });
 }
 function generate(){
  if(plan&&!window.confirm('重新规划会替换本次选题和未确认的调整，并调用模型。继续吗？'))return;
  void operate('正在拆解问题、核对已有内容并生成系列规划。校验未通过时会自动修正一次。',async()=>{
   setFailure(null);
   try{
    const next=await request('geoFanout',{id:study.id,analysisId:analysis.id,fanoutId:plan?.id,audience:audience.trim(),stage,supportSnapshots:analysis.snapshots});
    update(next);mark(false);
    requestAnimationFrame(()=>heading.current?.scrollIntoView({block:'start'}));
   }catch(error){
    setFailure({step:'plan',message:failureMessage(error,'系列规划生成失败，请重试。')});
   }
  });
 }
 const setup=<div className="geo-setup-fields">
  <div className="plan-options" data-guide={!plan&&(!stage||!audience.trim())?'geo-series':undefined}>
   <label>目标读者
    <input type="text" list="geo-readers" value={audience} maxLength={120} onChange={e=>{choose(e.target.value);if(retry)setFailure(null)}} placeholder={personas.length?'选择或输入目标读者':'输入目标读者，例如跨境电商卖家'}/>
    <datalist id="geo-readers">{personas.map(p=><option key={p} value={p}/>)}</datalist>
   </label>
   <label>决策阶段<span className="launch-select">
    <select value={stage} onChange={e=>{setStage(e.target.value);if(retry)setFailure(null)}}><option value="">选择决策阶段</option>
     {stages.map(s=><option key={s} value={s}>{s}</option>)}
    </select><ChevronDown size={15} aria-hidden/></span>
   </label>
  </div>
  <small>{modelReady?'结合已选引用与知识切片，拆解读者需要解决的问题；每个独立选题对应一篇文章。本次规划会调用模型。':'请先在设置中配置模型。'}</small>
  {retry&&<UIFeedback id="geo-plan-error" tone="error">{failure.message} {plan?'已保留原规划和本次选择。':'已保留本次选择。'}</UIFeedback>}
  <div className="brief-actions">
   <button type="button" className="launch-primary" data-guide={!plan&&stage&&audience.trim()?'geo-series':undefined}
     data-guide-text={modelReady?'确认读者和决策阶段，调用模型生成系列规划。':'先在设置中配置模型，再规划系列文章。'} aria-describedby={retry?'geo-plan-error':undefined} disabled={!modelReady||blocked||!!action||!stage||!audience.trim()} onClick={generate}>
    {retry?<><RefreshCw size={16} aria-hidden/>重试</>:<><Sparkles size={16} aria-hidden/>{plan?'重新规划系列':'生成系列规划'}</>}
   </button>
   {action.startsWith('正在拆解')&&<Saving message={action}/>}
  </div>
 </div>;
 return <div className="geo-series" ref={heading}>
  <section className="term-panel">
   <div className="term-heading">
    <strong>引用学习<span>已读取正文 {bodyCount}/{samples.length} 篇</span></strong>
    {mentions?.total>0&&<small>本次回答提及{mentions.brand||'派安盈'} {mentions.count}/{mentions.total}{mentions.platforms?.length?' · '+mentions.platforms.join('、'):''}</small>}
   </div>
   {bodyCount<samples.length&&<div className="brief-actions">
    <small>{bodyCount?'其余 '+(samples.length-bodyCount)+' 篇仅参考摘要或标题。':'未读到正文，可重新读取或继续规划。'}</small>
    {!locked&&<button type="button" disabled={!modelReady||blocked||!!action} onClick={reread}>
     <RefreshCw size={15} aria-hidden/>重新读取正文
    </button>}
    {action.startsWith('正在学习引用')&&<Saving message={action}/>}
   </div>}
   {failure?.step==='read'&&<UIFeedback tone="error">{failure.message}</UIFeedback>}
   {locked&&<div className="brief-actions">
    <button type="button" className="launch-primary" data-guide="geo-topics" data-guide-text="本系列已确认，可打开排期继续准备写作。" onClick={()=>operate('正在打开发布排期…',async()=>{
     const result=await request('seoBoardOpen',{id:plan.boardId});onBoard(result.board);
    })}><CalendarDays size={16}/>查看已确认排期</button>
   </div>}
   <details open={!plan} key={plan?.id||'initial'}>
    <summary>结构、关键词与建议渠道<ChevronDown size={15}/></summary>
    <div className="geo-note">
     <p>{analysis.learning}</p>
     {samples.map(s=>{
      const ref=study.refs.find((r:Row)=>r.url===s.url);
      const preview=s.mode==='原文节选'?s.text:s.snippet||ref?.snippet;
      return <div className="geo-sample" key={s.url}>
       <div><Source url={s.url}>{ref?.title||s.url}</Source>{s.learningOnly&&<span>仅供学习</span>}</div>
       <small>{[s.source||s.mode,s.reason,ref?.platforms?.join('、')].filter(Boolean).join(' · ')}</small>
       {preview&&<details>
        <summary>{s.mode==='原文节选'?'查看正文节选':'查看摘要'}<ChevronDown size={14} aria-hidden/></summary>
        <p>{preview}</p>
       </details>}
      </div>;
     })}
     <strong>建议发文渠道</strong>
     {analysis.channels.map((c:Row)=><p key={c.channel}><b>{c.channel}</b> · {c.reason}</p>)}
     <small>竞品官网仅供学习，不作为发文渠道。媒体投稿资格需自行核实。</small>
    </div>
   </details>
   {!plan?<><strong>规划 GEO 系列</strong>{setup}</>:!locked&&<details key={plan.id+'-setup'}>
    <summary>调整读者与阶段<ChevronDown size={15}/></summary>{setup}
   </details>}
  </section>
  {plan&&<SeriesRows key={plan.id} {...props}/>}
 </div>;
}

function SeriesRows({study,chunks,mark,blocked,operate,request,action,update,onBoard}:Props){
 const {analysis,fanout:plan}=study;
 const items:Topic[]=plan.items,skipped:Topic[]=plan.skipped||[];
 const all=[...items,...skipped];
 const locked=!!plan.confirmed;
 const channels:string[]=plan.channels||[...new Set<string>(['官网',...analysis.channels.map((v:Row)=>v.channel)])];
 const [rows,setRows]=useState(()=>
  items.map(item=>{
   const edit:Edit|undefined=plan.edits?.find((e:Edit)=>e.id===item.id);
   return {...item,...edit,selected:plan.edits?!!edit:true};
  }));
 const selected=rows.filter(w=>w.selected);
 const reviewed=selected.filter(w=>w.coverage==='待核');
 const omitted=(id:string)=>!selected.some(t=>t.id===id)&&!skipped.some(t=>t.id===id&&t.action==='复用');
 const missing=selected.find(w=>w.dependsOn.some(omitted));
 const order=(id:string)=>all.findIndex(w=>w.id===id)+1;
 const label=(id:string)=>'第 '+order(id)+' 项';
 const names=selected.map(w=>normalize(w.title));
 const problem=!selected.length?'请至少选择一篇文章。':
   names.some(s=>!s)?'请填写已选文章的标题。':
   selected.some((w,i)=>names[i]===normalize(w.cluster)||/^(?:标题|文章|选题|待定|待填写)\d*$/.test(names[i]))?'请用具体的文章标题替换主题名或占位文字。':
   new Set(names).size!==names.length?'已选标题重复，请修改标题或取消重复选题。':
   missing?label(missing.id)+' 依赖前置选题，请同时选择'+missing.dependsOn.filter(omitted).map(label).join('、')+'。':'';
 const unchecked=reviewed.some(w=>!w.reviewed);
 function change(test:(w:Topic)=>boolean,patch:Partial<Edit>&{selected?:boolean}){
  mark(true);
  setRows(prev=>prev.map(w=>test(w)?{...w,...patch}:w));
 }
 function schedule(){
  const edits=selected.map(({id,title,channel,reviewed})=>({id,title:title.trim(),channel,reviewed:!!reviewed}));
  void operate('正在保存系列选题并准备排期…',async()=>{
   const result=await request('geoBoardCreate',{id:study.id,analysisId:analysis.id,fanoutId:plan.id,boardRevision:plan.boardRevision,edits,supportSnapshots:analysis.snapshots});
   update({...study,fanout:result.fanout});mark(false);onBoard(result.board);
  });
 }
 function basis(t:Topic){
  return <dl className="intent-info">
   {t.fact&&<><dt>需核对</dt><dd>{t.fact}</dd></>}
   <dt>已有覆盖</dt><dd>{t.coverage}{t.basis&&' · '+t.basis} {t.originalURL&&<Source url={t.originalURL}>查看原文</Source>}</dd>
   {t.relation!=='直答'&&<><dt>选题评分</dt><dd>检索关联 {t.relevance??'—'} / 2 · 内容缺口 {t.gap??'—'} / 2 · 合计 {t.score??'—'} / 4</dd></>}
   {t.bridge&&<><dt>品牌切入</dt><dd>{t.bridge}</dd></>}
   {!!t.evidenceIds?.length&&<><dt>知识依据</dt><dd>{t.evidenceIds.map(id=>{
    const source=chunks.find(c=>c.id===id);
    return <p key={id}>{source?.title||'原切片当前不可用'}{source?.sourceName&&<small> · {source.sourceName}</small>}</p>;
   })}</dd></>}
   {!!t.urls?.length&&<><dt>学习来源</dt><dd>{t.urls.map(url=>{
    const ref=study.refs.find((r:Row)=>r.url===url);
    return <p key={url}><Source url={url}>{ref?.title||url}</Source></p>;
   })}</dd></>}
   {t.verify&&<><dt>写前核验</dt><dd>{t.verify}</dd></>}
  </dl>;
 }
 return <>
  <section className="term-panel">
   <div className="term-heading"><strong>系列规划<span>{items.length} 篇候选</span></strong><small>{plan.audience} · {plan.stage}阶段</small></div>
   <dl className="intent-info">
    <dt>读者判断</dt><dd>{plan.judgment}</dd>
    <dt>主问题</dt><dd>直答覆盖：{plan.directCoverage} · {plan.directBasis}</dd>
    <dt>拆分思路</dt><dd>{plan.summary}</dd>
   </dl>
   <details>
    <summary>查看查询假设与核对范围<ChevronDown size={15}/></summary>
    <div className="geo-note">
     {plan.anchors&&<p>适用条件：{plan.anchors}</p>}
     <p>以下查询方向按回答需求推演，平台返回的检索词请在「平台回答与内容依据」中查看。</p>
     {!!plan.hypotheses?.length&&<ul>{plan.hypotheses.map((q:string,i:number)=><li key={i}>{q}</li>)}</ul>}
     {plan.inventory&&<p>对照样本：已规划 {plan.inventory.planned} 篇 · 已发布 {plan.inventory.published} 篇。仅代表本次核对范围。</p>}
     {plan.excluded&&<p>已合并或排除：{plan.excluded}</p>}
     {plan.gaps&&<p>待补资料：{plan.gaps}</p>}
    </div>
   </details>
   <small>{['单独成稿','补进原稿','复用','待补证','淘汰'].map(a=>a+' '+all.filter(w=>w.action===a).length).join(' · ')}</small>
  </section>
  {!items.length&&<p role="status" data-guide={!locked?'geo-topics':undefined} data-guide-text="在「暂不排期」中查看原因，补足资料后再规划。">本次没有适合排期的文章。可展开「暂不排期」查看原因，核对资料后再规划。</p>}
  {!!items.length&&<section className="term-panel">
   <div className="term-heading">
    <strong data-guide={!locked?'geo-topics':undefined} data-guide-text={problem|| (unchecked?'检查标为「待核」的文章，核对后在底部勾选确认。':undefined)}>拟发文章<span aria-live="polite">已选 {selected.length}/{items.length}</span></strong>
    {!locked&&<button type="button" onClick={()=>change(()=>true,{selected:selected.length!==rows.length,reviewed:false})}>
     {selected.length===rows.length?'取消全选':'全选'}
    </button>}
   </div>
   {rows.map((t,i)=>{
    const match=(v:Topic)=>t.id===v.id;
    if(locked&&!t.selected)return null;
    return <article className="geo-topic" data-locked={locked} key={t.id}>
     <div className="geo-topic-top">
      <label className="intent-choice">
       {!locked&&<input type="checkbox" checked={t.selected} onChange={e=>change(match,{selected:e.target.checked,reviewed:false})}/>}
       <span>{i+1}. {t.title||'请填写文章标题'}</span>
      </label>
      <small>{t.action} · {t.channel}</small>
     </div>
     <div className="geo-fields">
      <small>{t.cluster} · {t.relation} · {t.type} · {t.priority}优先级{t.score!=null?' · '+t.score+'/4 分':''}
       {t.coverage==='待核'?' · 覆盖待核':''}</small>
      <dl className="intent-info">
       <dt>回答问题</dt><dd>{t.question}</dd>
       {t.dependsOn.length>0&&<><dt>前置条件</dt><dd>{t.dependsOn.map(id=>label(id)+'：'+all[order(id)-1]?.question).join('；')}</dd></>}
       <dt>产品服务</dt><dd>{!t.product||t.product==='不强行承接'?'暂无可确认的产品关联':t.product}</dd>
       <dt>选题理由</dt><dd>{t.reason}</dd>
      </dl>
      <details>
       <summary>查看覆盖与依据<ChevronDown size={15}/></summary>
       {basis(t)}
      </details>
      {!locked&&<details>
       <summary>编辑标题与渠道<ChevronDown size={15}/></summary>
       <div className="geo-publish">
        <label>文章标题<textarea rows={2} maxLength={200} value={t.title} onChange={e=>change(match,{title:e.target.value.replace(/[\r\n]+/g,' '),reviewed:false})}/></label>
        <label>发文渠道<span className="launch-select"><select value={t.channel} disabled={t.action==='补进原稿'} onChange={e=>change(match,{channel:e.target.value,reviewed:false})}>
         {channels.map(channel=><option key={channel} value={channel}>{channel}</option>)}
        </select><ChevronDown size={15}/></span></label>
       </div>
      </details>}
     </div>
    </article>;
   })}
  </section>}
  {!!skipped.length&&<details className="term-panel geo-skipped">
   <summary>暂不排期 · {skipped.length} 项<ChevronDown size={15}/></summary>
   {skipped.map((row,i)=><div className="geo-topic" key={row.id}>
    <div>{items.length+i+1}. {row.question}</div>
    <small>{row.relation} · {row.action} · {row.reason}</small>
    {basis(row)}
   </div>)}
  </details>}
  {!locked&&!!items.length&&<div className="geo-final">
   {!!reviewed.length&&<label className="intent-choice"><input type="checkbox" checked={!unchecked}
    onChange={e=>change(t=>t.coverage==='待核'&&selected.some(w=>w.id===t.id),{reviewed:e.target.checked})}/>
    <span>我已核对 {reviewed.length} 篇覆盖待核的选题，确认纳入排期。</span>
   </label>}
   {problem&&<UIFeedback tone="error">{problem}</UIFeedback>}
   <div className="brief-actions">
    <button type="button" className="launch-primary" disabled={blocked||!!problem||unchecked} onClick={schedule}>发布排期 · {selected.length} 篇<ArrowRight size={16}/></button>
    {action.startsWith('正在保存系列')?<Saving message={action}/>:<small>下一步预览日期，确认后再加入日历。</small>}
   </div>
  </div>}
 </>;
}
