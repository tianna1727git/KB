'use client';
import {useEffect,useState,useRef} from 'react';
import {ChevronDown,ChevronRight,LoaderCircle,ArrowUpRight} from 'lucide-react';
import {ContentCalendar} from './content-calendar';
import {seriesOptions} from '../lib/studio/content-plan';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {forecast,match,arrange,actionable,issue,pageIssue,official,today,plus,seed,day,type Board,type Work,type Page,type Mode} from '../lib/studio/seo-board';
import {UIFeedback} from './ui-feedback';
import './seo-board.css';
type Row=Record<string,any>;
type Props={stop:React.MutableRefObject<boolean>;initial?:Board;request:(key:string,body:Row)=>Promise<Row>;onTask:(t:Row)=>void;modelReady:boolean;busy:(v:string)=>void;dirty:(v:boolean)=>void};
const fields=[['title','文章标题',200],['intent','搜索意图',300],['angle','核心问题',500],['secondaryKeywords','次级关键词',400],['outline','文章结构',1800],['brand','品牌切入点',500],['requirements','补充要求',800]] as const;
const fmt=(n:number|null)=>n==null?'—':n.toLocaleString('zh-CN');
const views=['任务','日历','复盘'];
export function SeoBoard({initial,request,onTask,modelReady,busy,dirty,stop}:Props){
 const [board,set]=useState(initial),[list,setList]=useState<Row[]>([]),[planning,setPlanning]=useState<Row>();
 const [tasks,setTasks]=useState<Row[]>([]);
 const pages:Page[]=planning?.pages||[],sources:string[]=planning?.sources||[];
 const [tab,view]=useState(0),[date,move]=useState(today),[overview,browse]=useState(today),[picked,pick]=useState<string[]>([]);
 const [focus,highlight]=useState('');
 const [err,error]=useState(''),[status,msg]=useState(''),[changed,mark]=useState(false);
 const [failed,failures]=useState<string[]>([]),[progress,notify]=useState('');
 const lock=useRef(false);
 function flag(v:boolean){mark(v);dirty(v);}
 async function run(label:string,fn:()=>Promise<void>){
  if(lock.current)return;
  lock.current=true;stop.current=false;error('');msg('');notify(label);busy(label);
  try{await fn()}catch(e){error(e instanceof Error?e.message:'操作失败，请重试')}
  finally{notify('');busy('');lock.current=false;}
 }
 async function inventory(){
  setPlanning(await request('seoInventory',{}));
 }
 async function load(){
  if(!board)setList((await request('seoBoards',{})).items);
  else if(!board.confirmed)await inventory();
  else await open(board.id);
 }
 useEffect(()=>{void run('正在读取内容规划…',load)},[]);
 async function open(id:string,item?:string){
  const {board:b,tasks:t}=await request('seoBoardOpen',{id});
  set(b);setPlanning(undefined);highlight('');setTasks(t);view(0);pick([]);failures([]);flag(false);
  move(b.items.find((w:Work)=>w.date)?.date||b.config.start);
  if(item)locate(item);else if(b.confirmed)view(1);
  document.querySelector('.inna-main')?.scrollTo(0,0);
  if(!b.confirmed)await inventory();
 }
 function locate(id:string){
  view(0);highlight(id);pick([]);
  requestAnimationFrame(()=>document.getElementById('sb-'+id)?.scrollIntoView({block:'center'}));
 }
 const events=list.flatMap(b=>(b.events||[]).map((v:Row)=>({...v,board:b.id,keyword:b.keyword})));
 const pending=list.filter(b=>!b.confirmed);
 const feedback=<>{progress&&<div role="status" className="sb-wait"><LoaderCircle size={16}/>{progress}</div>}
 {err&&<UIFeedback tone="error">{err}</UIFeedback>}{status&&<small role="status">{status}</small>}</>;
 if(!board)return <div className="sb">{feedback}
   {!!pending.length&&<div className="sb-line"><span>{pending.length}个系列待确认 · 确认后才会排入日历</span>
    <button onClick={()=>document.querySelector('.sb-plans')?.scrollIntoView({block:'center'})}>查看系列<ChevronRight size={14}/></button></div>}
   <ContentCalendar entries={events} date={overview} move={browse} open={v=>run('正在打开…',()=>open(v.board,v.id))}/>
   {!progress&&<div className="sb-line"><span>内容系列 · {list.length}个</span>
    <small>{events.length?'点击日历中的文章可调整日期或生成Brief。':'暂无已排期文章'}</small></div>}
   <div className="inna-list-panel sb-plans"><div className="table-wrap">
    <table className="inna-records" aria-label="内容规划列表">
     <thead><tr><th scope="col">主题</th><th scope="col">文章数</th><th scope="col">状态</th><th scope="col">更新日期</th><th scope="col">操作</th></tr></thead>
     <tbody>{list.map(b=><tr key={b.id} onClick={()=>{if(!progress)void run('正在打开…',()=>open(b.id))}}>
       <td title={b.keyword}>{b.keyword}</td>
       <td>{b.total}</td><td>{!b.confirmed?'待确认':b.events?.length?'已排期':'已保留'}</td>
       <td><time dateTime={b.updated}>{b.updated.slice(0,10)}</time></td>
       <td><button type="button" aria-label={'查看：'+b.keyword} disabled={!!progress}>{b.confirmed?'查看':'核对'}<ChevronRight aria-hidden="true" size={14}/></button></td>
     </tr>)}
     {!list.length&&!progress&&!err&&<tr><td colSpan={5}>暂无规划。完成SEO研究后，在内容规划中核对官网。</td></tr>}
     </tbody>
    </table>
   </div></div>
   {err&&<button onClick={()=>run('正在重试…',load)}>重试</button>}</div>;
 const b=board,{items,config,confirmed}=b;
 const queue=items.filter(actionable).sort((a,c)=>a.date.localeCompare(c.date));
 const stats=forecast(items,b.report,config,b.keyword);
 const ready=confirmed||!!planning;
 const report={...b.report,planning};
 const fits=confirmed||!planning?[]:items.map(w=>planFit(w.article,b.keyword,report));
 const invalid=items.find((w,i)=>w.mode!=='保留'&&fits[i]&&!fits[i].verified);
 const validation=issue(items,config,confirmed)||(!confirmed&&ready&&pageIssue(items,pages,b.keyword))||
   (invalid?'「'+invalid.article.title+'」未核实对应产品或服务，请返回内容规划调整核心词。':'');
 function edit(part:Partial<Board>){set({...b,...part});flag(true);msg('');error('');}
 function patch(w:Work,part:Partial<Work>){edit({items:items.map(i=>i===w?{...w,...part}:i)});}
 function field(label:string,value:string,change:(s:string)=>void,type='text'){
  return <label>{label}<input type={type} value={value} placeholder="请输入" onChange={e=>change(e.target.value)}/></label>;
 }
 async function save(data=b){
  const problem=issue(data.items,data.config,data.confirmed);
  if(problem)throw Error(problem);
  const result=await request('seoBoardSave',{id:b.id,revision:b.revision,items:data.items,config:data.config,confirmed:data.confirmed});
  set(result.board);flag(false);msg('');return result.board as Board;
 }
 const ref=(v:Board,w:Work)=>({keyword:v.keyword,supportSnapshots:v.support,
   briefResearch:{id:v.researchId,boardId:v.id,revision:v.revision,articleId:w.article.id}});
 async function batch(targets:Work[]){
  let latest=changed?await save():b;
  const bad:string[]=[];failures([]);msg('');
  let done=0;
  for(const w of targets){
    if(stop.current)break;
    notify('生成Brief（'+(done+bad.length+1)+'/'+targets.length+'） · '+w.article.title);
    try{
     const r=await request('generateWritingBrief',{...ref(latest,w),previous:w.brief});
     latest={...latest,revision:r.revision,items:latest.items.map(i=>i.article.id===w.article.id?{...i,brief:r.brief}:i)};
     set(latest);done++;
    }catch(e){bad.push(w.article.id);error(e instanceof Error?e.message:'生成失败');failures([...bad]);}
  }
  pick(targets.slice(done+bad.length).map(w=>w.article.id).concat(bad));
  msg('已保存'+done+'篇Brief'+(bad.length?' · '+bad.length+'篇失败':'')+(stop.current?' · 已停止后续生成':''));
 }
 async function write(w:Work){
  const v=changed?await save():b,article=v.items.find(i=>i.article.id===w.article.id)!;
  const task=await request('createTask',{...ref(v,article),topic:article.brief!.title,audience:v.audience,platform:'官网',
    writingRules:[...(v.report.dialogue||[]).map((t:Row)=>t.user),article.brief!.requirements].filter(Boolean).join('\n'),
    confirmedBrief:article.brief,autoProduce:true,titleSelection:true});
  onTask(task);
 }
 const targets=queue.filter(w=>picked.includes(w.article.id)&&!w.brief);
 const options=confirmed||!planning?[]:seriesOptions(b.keyword,items.map(w=>w.article))
   .filter(a=>{
    const {site,verified}=planFit(a,b.keyword,report);
    return verified&&(site.status!=='covered'||!fits.some(f=>f.site.status==='covered'&&f.site.page?.url===site.page?.url));
   });
 const actual=items.filter(w=>w.pv!==''&&w.uv!=='');
 return <div className="sb">
  <div className="sb-line">
   <button disabled={changed} onClick={()=>run('正在读取日历…',async()=>{const r=await request('seoBoards',{});setList(r.items);set(undefined);document.querySelector('.inna-main')?.scrollTo(0,0)})}>全部系列</button>
   <span>{b.keyword} · {items.length}篇{b.report?.campaign&&<small>核心词 · {b.report.campaign.seeds.join("、")}</small>}</span>
   <button disabled={!ready||!changed||!!validation} onClick={()=>run('正在保存…',async()=>{await save()})}>{changed?'保存修改':'已保存'}</button>
  </div>
  {!confirmed&&<div className="sb-note">核对系列选题 → 选择新增、优化或保留 → 确认排期
    <small>当前纳入{items.length}篇，仍有{items.filter(w=>w.mode==='待核对').length}篇待核对。仅新增和优化的文章进入日历。</small>
    {!!options.length&&<details open><summary>补充系列选题 · {options.length}个建议<ChevronDown size={16}/></summary>
     <small>以下为编辑建议，需核实搜索需求和已有页面。加入后再确认排期。</small>
     {options.map(a=><div className="sb-line" key={a.id}><span>{a.title}</span>
      <button disabled={items.length>=50} onClick={()=>edit({items:[...items,...seed({items:[{...a,included:true}],current:a.id,groups:a.groups},pages,b.keyword)]})}>加入系列</button></div>)}
    </details>}
   </div>}
  <div className="sb-feedback">{feedback}</div>
  {validation&&<UIFeedback tone="error">{validation}</UIFeedback>}
  <details className="term-panel">
   <summary>上线后30天预估 · PV {fmt(stats.pv)} · UV {fmt(stats.uv)}<ChevronDown size={16}/></summary>
   <div className="sb-stack">
    <small>按规划顺序将同一关键词只计入首篇。共{stats.total}个词，{stats.missing}个缺少双端数据，未计入。仅估算有数据部分，不代表新增流量。</small>
    <small>用同类页面的历史数据校准：系数=上线后30天百度自然搜索PV÷同期同口径关键词PC与移动预估值之和。主题UV=预估PV÷同类主题30天人均浏览量。无依据请留空。</small>
    <div className="sb-grid">{field('PV换算系数',config.factor,factor=>edit({config:{...config,factor}}))}
    {field('人均浏览量',config.depth,depth=>edit({config:{...config,depth}}))}</div>
    {items.map((w,i)=>{const r=stats.rows[i];return <div key={w.article.id}>{w.article.title}
      <small>PC {r.count?fmt(r.pc):'—'} · 移动 {r.count?fmt(r.mobile):'—'} · 重叠{r.shared}词 · PV {fmt(r.pv)} · UV {fmt(r.uv)}</small></div>})}
   </div>
  </details>
  {!confirmed?<><div className="sb-line"><span>官网索引 · 已同步{pages.length}页</span>
    <button onClick={()=>run('正在读取官网索引…',inventory)}>重新读取</button>
    {!!sources.length&&<button onClick={()=>run('正在更新官网索引…',async()=>{
      const errors:string[]=[];
      for(const sourceId of sources){
        const data=await request('insightsRefresh',{sourceId,officialKeyword:b.keyword});
        for(const s of data.details||[])if(s.state==='failed')errors.push(s.name+'：'+s.error);
      }
      await inventory();
      if(errors.length)error(errors.join('；'));else msg('官网索引已更新');
    })}>更新官网索引</button>}</div>
   <small>比对已启用的payoneer.cn信源标题及正文前600字，1688另参考已发布的专题目录。未命中时请人工核对，可手动填写官网链接。{!sources.length&&'可在Sources启用官网信源。'}</small>
   {items.map((w,i)=>{
    const candidates=ready?match(w.article,pages,b.keyword):[];
    const fit=fits[i],product=fit?.product,covered=fit?.site.status==='covered';
    const preferred=fit?.verified&&w.mode!=='保留'?'优化':'保留';
    return <section key={w.article.id} className="term-panel">
     <div className="sb-line"><span>{w.article.title}</span><small>{w.article.priority}优先级</small></div>
     {fit&&<dl className="intent-info plan-info">
       <dt>核心词</dt><dd>{fit.core||'待填写'}</dd>
       <dt>关联产品</dt><dd>{product?.url?<a className="intent-official" target="_blank" rel="noopener noreferrer" href={product.url}>{product.title}<ArrowUpRight size={14} aria-hidden="true"/></a>:
         product?product.title+' · 知识切片：'+product.source:'暂无匹配'}{!fit.verified&&' · 待核实'}</dd>
       <dt>推荐理由</dt><dd>{fit.reason}</dd>
       <dt>官网核对</dt><dd>{covered?'官网已有相同内容，请选择优化或保留。':candidates.length?'请核对相近内容，优先使用已有页面。':fit.site.reason}</dd>
     </dl>}
     {candidates.map(p=><div key={p.url} className="sb-line">
      <a target="_blank" rel="noopener noreferrer" href={p.url}>{p.title}<ArrowUpRight size={14}/></a>
      <button aria-pressed={p.url===w.url&&w.mode!=='待核对'} onClick={()=>patch(w,{url:p.url,mode:preferred})}>{p.url===w.url&&w.mode!=='待核对'?'已选':'选用并'+preferred}</button>
      <small className="sb-full">{p.reason}</small></div>)}
     <div className="sb-line">{(['新增','优化','保留'] as Mode[]).map(mode=><button key={mode} aria-pressed={mode===w.mode}
       disabled={!ready||(mode==='新增'&&covered)||(mode!=='保留'&&!fit?.verified)}
       onClick={()=>patch(w,{mode,url:mode==='新增'?'':w.url||candidates[0]?.url||''})}>{mode}</button>)}</div>
     {['优化','保留'].includes(w.mode)&&field('官网原文链接',w.url,url=>patch(w,{url}),'url')}
    </section>;
   })}
   <section className="term-panel">
    <div className="sb-grid">{field('开始日期',config.start,start=>edit({config:{...config,start}}),'date')}
      {field('间隔天数（1至30）',config.interval,interval=>edit({config:{...config,interval}}),'number')}</div>
    <small>按优先级安排新增和优化。确认后锁定页面分配，可在日历调整日期。保留页面不排期。</small>
    <button className="launch-primary" disabled={!ready||!!validation||items.some(w=>w.mode==='待核对')} onClick={()=>run('正在建立排期…',async()=>{
      await save({...b,items:arrange(items,config),confirmed:true});move(config.start);view(1);
    })}>确认并排期</button>
   </section></>:<>
   <div className="sb-line">{views.map((v,i)=><button key={v} aria-pressed={tab===i} onClick={()=>view(i)}>{v}</button>)}</div>
   {!queue.length&&tab!==2&&<small>全部保留，无需排期或生成Brief。</small>}
   {tab===1&&<>
    <ContentCalendar date={date} move={move} entries={queue.map(w=>({board:b.id,keyword:b.keyword,id:w.article.id,title:w.article.title,mode:w.mode,date:w.date}))} open={v=>locate(v.id)}/>
    {queue.map(w=><div key={w.article.id} className="sb-line"><span>{w.mode} · {w.article.title}</span>
     {field('计划发布日期',w.date,date=>{patch(w,{date});if(day(date))move(date)},'date')}</div>)}
   </>}
   {tab===0&&!!queue.length&&<>
    <div className="sb-line">
     <button onClick={()=>pick(queue.filter(w=>!w.brief).map(w=>w.article.id))}>全选未生成</button>
     <button onClick={()=>pick([])}>清空选择</button>
     <button className="launch-primary" disabled={!targets.length||!modelReady||!!validation} onClick={()=>run('准备生成…',()=>batch(targets))}>生成Brief（{targets.length}）</button>
    </div>
    <small>{modelReady?'逐篇调用模型并保存，会消耗模型额度。失败后可单独重试。':'请先配置模型服务。'}</small>
    {queue.map(w=>{
     const id=w.article.id,t=tasks.find(t=>t.item===id);
     return <section id={'sb-'+id} className="term-panel" key={id} data-focus={focus===id}>
      <div className="sb-line"><label className="intent-choice"><input type="checkbox" checked={picked.includes(id)&&!w.brief} disabled={!!w.brief}
       onChange={()=>pick(picked.includes(id)?picked.filter(k=>k!==id):[...picked,id])}/>{w.article.title}</label>
       <small>{w.mode} · {t?'已建写作任务':w.brief?'Brief已生成':failed.includes(id)?'生成失败':'待生成'}</small></div>
      <div className="sb-line">{field('计划发布日期',w.date,date=>patch(w,{date}),'date')}
       {w.url&&<a href={official(w.url)} target="_blank" rel="noopener noreferrer">查看原文↗</a>}
       {!w.brief&&<button disabled={!modelReady||!!validation} onClick={()=>run('准备生成…',()=>batch([w]))}>{failed.includes(id)?'重试':'生成Brief'}</button>}</div>
      {w.brief&&<details><summary>查看与编辑Brief<ChevronDown size={16}/></summary>
       <div className="sb-stack">{fields.map(([key,label,max])=><label key={key}>{label}
        <textarea rows={key==='outline'?6:2} value={w.brief![key]||''} maxLength={max} onChange={e=>patch(w,{brief:{...w.brief,[key]:e.target.value}})}/></label>)}
        <div className="sb-line"><button disabled={!changed} onClick={()=>run('正在保存…',async()=>{await save()})}>保存修改</button>
        {!t&&<button disabled={!modelReady} className="launch-primary" onClick={()=>run('正在创建写作任务…',()=>write(w))}>确认并开始写作</button>}</div>
       </div></details>}
     </section>;
    })}
   </>}
   {tab===2&&<>
    <small>手动记录实际上线后30天的百度自然搜索数据。已复盘{actual.length}/{queue.length}篇，UV按单页展示。</small>
    {queue.map(w=>{
      const est=stats.rows[items.indexOf(w)];
      return <section className="term-panel" key={w.article.id}>
       <span>{w.article.title}</span>
       {field('上线链接',w.live,live=>patch(w,{live}),'url')}
       {field('实际发布日期',w.published,published=>patch(w,{published}),'date')}
       {day(w.published)&&<small>统计至{plus(w.published,29)}（含当日）</small>}
       <div className="sb-grid">{field('实际PV',w.pv,pv=>patch(w,{pv}),'number')}{field('实际UV',w.uv,uv=>patch(w,{uv}),'number')}</div>
       <small>预估PV {fmt(est.pv)} · 预估UV {fmt(est.uv)}
       {w.pv!==''&&est.pv!==null?' · PV差额 '+fmt(+w.pv-est.pv):''}
       {w.uv!==''&&est.uv!==null?' · UV差额 '+fmt(+w.uv-est.uv):''}</small>
      </section>;
    })}
    {items.filter(w=>w.mode==='保留').map(w=><a key={w.article.id} href={official(w.url)} target="_blank" rel="noopener noreferrer">保留 · {w.article.title}↗</a>)}
   </>}
  </>}
  {changed&&<div className="sb-line"><button disabled={!!validation} onClick={()=>run('正在保存…',async()=>{await save()})}>保存修改</button>
    {validation&&<small>{validation}</small>}</div>}
 </div>;
}
