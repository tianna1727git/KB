'use client';
import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,ChevronDown,Plus,RefreshCw,Search,X} from 'lucide-react';
import {INSIGHT_DAYS,sourceChannels,sourceIdentity} from '../lib/studio/insights-policy.mjs';
import {isSocialSource,sourceBrandSite} from '../lib/studio/source-scope.mjs';
import {OfficialSiteStatus} from './official-site-status';
import {UIFeedback} from './ui-feedback';
import {WorkspaceLoading} from './workspace-loading';
import './insights-settings.css';

const INTERVALS=[1,3,7,14,30];
const CHANNELS=['seo','geo','smo'] as const;
type Channel=typeof CHANNELS[number];
type Rule={enabled:boolean;canCite:boolean;citationPriority:number|''};
type Source=Record<string,any>&{id:string;channels:Partial<Record<Channel,Rule>>};
const TYPES={website:'官网或栏目',faq:'FAQ',rss:'RSS/Atom',wechat:'微信公众号',social:'其他社媒公开页'};
const HINTS={
 seo:'根据Brands自动识别自有官网。只有主站页面可推荐为内链，引用权限单独设置。',
 geo:'添加官网和公开文章等信源。可单独设置GEO内容的引用权限。',
 smo:'添加微信公众号、社媒公开页等信源。可单独设置SMO内容的引用权限。',
};
const defaults=():Rule=>({enabled:true,canCite:false,citationPriority:100});
const assigned=(s:Source)=>CHANNELS.filter(c=>s.channels[c]);
const drafts=(rows:Source[])=>rows.map(s=>({...s,channels:sourceChannels(s)})) as Source[];
async function request(path:string,body?:any){
 const r=await fetch('/api/studio/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
 const data=await r.json() as Record<string,any>;
 if(!r.ok)throw Error(data.error||'请求失败，请重试');
 return data;
}
function checkSource(s:Source){
 if(s.channels.seo&&isSocialSource(s))return 'SEO不使用社媒信源，请填写官网或其他公开网页。';
 if(s.type==='wechat'&&s.collectorSourceId)return '';
 if(!s.url?.trim()&&!s.feedURL?.trim())return '请填写信源网址。';
 for(const url of [s.url,s.feedURL].filter(Boolean)){
  try{if(new URL(url).protocol!=='https:')throw Error();}
  catch{return '请填写以https://开头的公开网址。';}
 }
 if(s.type!=='wechat'&&!s.name?.trim())return '请填写信源名称。';
 return '';
}

export function InsightsSettings({onConnect}:{onConnect:()=>void}){
 const [config,setConfig]=useState<any>(null),[sources,setSources]=useState<Source[]>([]);
 const [channel,setChannel]=useState<Channel>('seo'),[open,setOpen]=useState('');
 const [days,setDays]=useState(15),[weekly,setWeekly]=useState(false),[interval,setInterval]=useState(7);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [results,setResults]=useState<Record<string,any>>({}),[run,setRun]=useState<any>(null),[mangyun,setMangyun]=useState<any>(null);
 const urlField=useRef<HTMLInputElement>(null);
 const title=channel.toUpperCase();
 const displayed=sources.filter(s=>s.channels[channel]);
 const reusable=sources.filter(s=>!s.channels[channel]&&(channel!=='seo'||!isSocialSource(s))&&s.name&&!!(s.url||s.feedURL||s.collectorSourceId));
 const saved=(s:Source)=>config?.sources.find((item:Source)=>item.id===s.id);
 const changed=(s:Source)=>!!saved(s)&&sourceIdentity(saved(s))!==sourceIdentity(s);

 function clearFeedback(){setNotice('');setError('');}
 async function load(){
  setBusy(true);
  try{
   const [data,keyState]=await Promise.all([request('insightsSettings'),request('insightsMangyunSettings')]);
   setConfig(data);setSources(drafts(data.sources));setOpen('');
   setDays(data.defaultDays);setWeekly(data.weeklyEnabled);setInterval(data.autoUpdateDays||7);
   setRun(data.lastRun);setResults({});setMangyun(keyState);setError('');
   setNotice(data.removedLegacyWechatSources?`已移除${data.removedLegacyWechatSources}个旧采集设置，已采集的文章保留。`:'');
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 }
 useEffect(()=>{
  void load();
  const refresh=()=>void load();
  window.addEventListener('insights-sources-changed',refresh);
  return()=>window.removeEventListener('insights-sources-changed',refresh);
 },[]);
 function patch(s:Source,fields:Record<string,any>){
  clearFeedback();
  if('url' in fields||'type' in fields){
   setResults(current=>({...current,[s.id]:null}));
   fields={...fields,account:null,accountOriginalId:'',collectorClientId:'',collectorSourceId:''};
   if(s.type==='wechat'||fields.type==='wechat')fields.name='';
   if('type' in fields)fields.feedURL='';
  }
  setSources(rows=>rows.map(item=>item.id===s.id?{...item,...fields}:item));
 }
 function editRule(s:Source,fields:Partial<Rule>){
  patch(s,{channels:{...s.channels,[channel]:{...s.channels[channel],...fields}}});
 }
 function add(id?:string){
  clearFeedback();
  const found=sources.find(s=>s.id===id);
  if(found){
   editRule(found,defaults());
   setOpen(found.id);
   setNotice('已复用'+found.name+'，默认仅供学习。保存后生效。');
  }else{
   const source={id:crypto.randomUUID(),type:channel==='smo'?'wechat':'website',name:'',url:'',channels:{[channel]:defaults()}};
   setSources(rows=>[source,...rows]);setOpen(source.id);
  }
  requestAnimationFrame(()=>urlField.current?.focus());
 }
 function remove(s:Source){
  const channels={...s.channels};
  delete channels[channel];
  if(Object.keys(channels).length)patch(s,{channels});
  else{clearFeedback();setSources(rows=>rows.filter(item=>item.id!==s.id));}
  if(open===s.id)setOpen('');
  setNotice('已从'+title+'移除，保存后生效。');
 }
 async function identify(s:Source){
  if(!mangyun?.configured)throw Error('请先连接曼格云，再识别公众号。');
  const data=await request('insightsResolveWechatSource',{url:s.url.trim()});
  const account=data.account;
  const next={...s,name:account.name||s.name,account,accountOriginalId:account.originalId||''};
  setSources(rows=>rows.map(item=>item.id===s.id?next:item));
  setResults(prev=>({...prev,[s.id]:data}));
  return next;
 }
 async function resolve(s:Source){
  clearFeedback();setBusy(true);
  try{await identify(s);}catch(e:any){setError(e.message);}finally{setBusy(false);}
 }
 function invalid(s:Source,message:string,c:Channel=s.channels[channel]?channel:assigned(s)[0]){
  setChannel(c);setOpen(s.id);
  requestAnimationFrame(()=>urlField.current?.scrollIntoView({block:'center'}));
  throw Error(c.toUpperCase()+' · '+(s.name||'新增信源')+'：'+message);
 }
 async function save(update=false){
  setBusy(true);clearFeedback();
  try{
   const normalized=[];
   for(let s of sources){
    const issue=checkSource(s);
    if(issue)invalid(s,issue);
    if((!saved(s)||changed(s))&&sources.some(row=>row.id!==s.id&&sourceIdentity(row)===sourceIdentity(s)))
     invalid(s,'该网址已存在，请移除重复项，使用“复用已有信源”。');
    if(s.type==='wechat'&&!s.collectorSourceId&&(!saved(s)||changed(s))&&(!s.accountOriginalId||!s.account)){
     try{s=await identify(s);}catch(e:any){invalid(s,e.message);}
    }
    if(!s.name?.trim())invalid(s,'请填写信源名称或识别公众号。');
    const channels:Source['channels']={};
    for(const key of assigned(s)){
     const rule=s.channels[key]!;
     const canCite=rule.canCite&&!changed(s);
     const priority=rule.citationPriority;
     if(canCite&&(!priority||!Number.isInteger(priority)||priority<1||priority>999))invalid(s,'引用优先级须为1至999的整数。',key);
     channels[key]={...rule,canCite,citationPriority:priority&&priority>=1&&priority<=999&&Number.isInteger(priority)?priority:100};
    }
    const row:Source={...s,channels,enabled:assigned(s).some(c=>channels[c]?.enabled)};
    // Only channel rules are editable. Ownership is derived from Brands.
    delete row.canCite;delete row.citationPriority;delete row.isOwned;
    normalized.push(row);
   }
   const data=await request('insightsSettings',{revision:config.revision,sources:normalized,defaultDays:days,weeklyEnabled:weekly,autoUpdateDays:interval});
   setConfig(data);setSources(drafts(data.sources));
   setNotice('信源设置已保存。');
   if(update){
    const result=await request('insightsRefresh',{});
    setRun(result);
    if(result.state==='failed'){setNotice('');setError('设置已保存，但本次更新失败。请查看更新记录。');}
    else setNotice(result.state==='partial'?'设置已保存，部分信源更新失败，请查看更新记录。':`已保存并更新，近${result.days}天纳入${result.count}篇内容。`);
   }
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 }
 if(!config&&!error)return <WorkspaceLoading/>;
 return <section className="panel insights-settings" id="insights-settings">
  <div className="panel-heading">
   <div><h2>信源管理</h2><p>同一信源可以在多个渠道使用，启用状态、引用权限和优先级分别设置。</p></div>
   <button type="button" disabled={busy} onClick={load}><RefreshCw size={15}/>重新加载设置</button>
  </div>
  <form noValidate onSubmit={e=>{e.preventDefault();void save();}}>
   <fieldset className="source-settings-fields" disabled={busy||!config}>
    <div className="source-toolbar">
     <div className="source-tabs" role="group" aria-label="信源分类">
      {CHANNELS.map(c=><button type="button" key={c} aria-pressed={channel===c} onClick={()=>{setChannel(c);setOpen('');clearFeedback();}}>
       {c.toUpperCase()}<span>{sources.filter(s=>s.channels[c]).length}</span>
      </button>)}
     </div>
     <div className="actions">
      {!!reusable.length&&<select aria-label="复用已有信源" value="" onChange={e=>add(e.target.value)}>
       <option value="" disabled>复用已有信源</option>
       {reusable.map(s=><option key={s.id} value={s.id}>{s.name}（{assigned(s).join('、').toUpperCase()}）</option>)}
      </select>}
      <button type="button" disabled={sources.length>=12} onClick={()=>add()}><Plus size={15}/>添加信源</button>
     </div>
    </div>
    <p className="source-hint">{HINTS[channel]}{sources.length>=12&&'已达12个信源上限。'}</p>
    {!displayed.length&&<div className="source-empty">暂无{title}信源</div>}
    {displayed.map(s=>{
     const rule=s.channels[channel]!,reset=changed(s),other=assigned(s).filter(c=>c!==channel);
     const wechat=s.type==='wechat',editing=open===s.id;
     const name=s.name||'新增信源',result=results[s.id];
     const address=s.type==='website'?s.url||s.feedURL:s.feedURL||s.url;
     const site=sourceBrandSite(s,config.brandSites);
     return <section key={s.id} className="source-entry" aria-label={name}>
      <div className="source-line">
       <button className="source-expand" type="button" aria-expanded={editing} onClick={()=>setOpen(editing?'':s.id)}>
        <ChevronDown size={16}/>
        <span className="source-summary">
         <span className="source-name">
          <strong>{name}</strong>
          {site>=0&&<span className="badge">自有官网·{site===0?'主站':'补充站'}</span>}
         </span>
         <small>{TYPES[s.type as keyof typeof TYPES]}{address&&' · '+address}</small>
        </span>
       </button>
       <label className="check-label"><input type="checkbox" checked={rule.enabled} onChange={e=>editRule(s,{enabled:e.target.checked})}/>启用</label>
       <label className="check-label"><input type="checkbox" disabled={reset} checked={!reset&&rule.canCite} onChange={e=>editRule(s,{canCite:e.target.checked})}/>允许{title}引用</label>
       <div className="source-rank">{!reset&&rule.canCite?<label title="数字越小越优先">优先级<input type="number" min={1} max={999} step={1} value={rule.citationPriority}
        aria-label={name+'的'+title+'引用优先级'} onChange={e=>editRule(s,{citationPriority:e.target.value===''?'':Number(e.target.value)})}/></label>:<small>仅供学习</small>}</div>
       <button className="icon-btn" type="button" aria-label={'从'+title+'移除'+name} title={'从'+title+'移除'} onClick={()=>remove(s)}><X size={16}/></button>
      </div>
      {reset&&<UIFeedback>网址或类型已修改，保存后各渠道的引用权限将关闭，请重新确认。</UIFeedback>}
      {editing&&<div className="source-editor">
       {!!other.length&&<small>与{other.join('、').toUpperCase()}共用信源信息。修改下方信息会同步到这些渠道。</small>}
       <div className="source-inputs">
        <label className="field"><span>信源类型</span>
         <select value={s.type} onChange={e=>patch(s,{type:e.target.value})}>
          {Object.entries(TYPES).map(([type,label])=>s.channels.seo&&['wechat','social'].includes(type)?null:<option key={type} value={type}>{label}</option>)}
         </select>
        </label>
        {wechat&&s.collectorSourceId?<label className="field"><span>旧采集来源</span><input readOnly value={s.name+' · '+s.collectorSourceId}/></label>:
         <label className="field"><span>{wechat?'公众号公开文章链接':s.type==='faq'?'FAQ页面网址':'信源网址'}</span>
          <input type="url" ref={urlField} placeholder={wechat?'https://mp.weixin.qq.com/s/…':'https://'} required={!s.feedURL}
           value={s.url||''} onChange={e=>patch(s,{url:e.target.value})}/>
         </label>}
        {wechat?!s.collectorSourceId&&<button type="button" disabled={!s.url||!mangyun?.configured} onClick={()=>void resolve(s)}><Search size={15}/>识别公众号</button>:
         <label className="field"><span>信源名称</span><input value={s.name} required maxLength={100} onChange={e=>patch(s,{name:e.target.value})}/></label>}
       </div>
       {s.feedURL&&<label className="field"><span>订阅地址</span><input type="url" value={s.feedURL} onChange={e=>patch(s,{feedURL:e.target.value})}/></label>}
       {wechat&&<div aria-live="polite" className="source-wechat">
        {!mangyun?.configured&&<p>采集公众号文章需连接曼格云。<button className="text-btn" type="button" onClick={onConnect}>前往服务设置</button></p>}
        {s.collectorSourceId?<p>旧采集方式，请通过公开文章链接重新添加公众号。</p>:
         s.account?<p><CheckCircle2 size={16}/>已识别：{s.account.name||'名称未返回'}{s.account.originalId&&'（'+s.account.originalId+'）'}</p>:<p>首次更新只记录文章列表，后续读取新增文章正文。</p>}
        {result?.items!==undefined&&<p>最新文章{result.items}篇{result.consumption!=null&&'，本次识别费用¥'+Number(result.consumption).toFixed(4)}</p>}
        {result?.article&&<p>用于识别的文章：{result.article.title}</p>}
       </div>}
       {s.type==='website'&&<>
        <details><summary>采集范围</summary><div className="source-paths">{[['includePaths','采集栏目（留空包含全站）'],['excludePaths','排除栏目']].map(([key,label])=>
         <label className="field" key={key}><span>{label}</span><input value={s[key]||''} placeholder="多个站内路径用空格分隔" onChange={e=>patch(s,{[key]:e.target.value})}/></label>)}</div>
        </details>
        {saved(s)&&!reset&&<OfficialSiteStatus sourceId={s.id}/>}
       </>}
      </div>}
     </section>;
    })}
    <details className="source-schedule">
     <summary>全部信源的更新设置<small>近{days}天 · {weekly?'每'+interval+'天自动更新':'手动更新'}</small></summary>
     <div className="insights-setting-options">
      <label className="field"><span>默认展示范围</span><select value={days} onChange={e=>{clearFeedback();setDays(Number(e.target.value));}}>{INSIGHT_DAYS.map(day=><option key={day} value={day}>近{day}天</option>)}</select></label>
      <label className="check-label"><input type="checkbox" checked={weekly} onChange={e=>{clearFeedback();setWeekly(e.target.checked);}}/>自动更新</label>
      {weekly&&<label className="field"><span>更新间隔</span><select value={interval} onChange={e=>{clearFeedback();setInterval(Number(e.target.value));}}>{INTERVALS.map(day=><option key={day} value={day}>每{day}天</option>)}</select></label>}
      <small>手动更新不重置周期。{weekly&&config?.nextRun&&config.autoUpdateDays===interval&&'下次到期：'+new Date(config.nextRun).toLocaleString('zh-CN')}</small>
     </div>
    </details>
   </fieldset>
   {error&&<UIFeedback tone="error">{error}</UIFeedback>}
   {notice&&<UIFeedback>{notice}</UIFeedback>}
   <div className="actions">
    <button className="primary" disabled={busy||!config} type="submit">{busy?'处理中…':'保存设置'}</button>
    <button disabled={busy||!config} type="button" onClick={()=>void save(true)}>保存并更新内容</button>
    <small>保存全部渠道的设置</small>
   </div>
   {run&&<details className="source-history">
    <summary>更新记录</summary>
    <div className="insights-source-status">
     {run.details?.map((d:any)=><p key={d.sourceId}><strong>{d.account?.name||d.name}</strong>：{d.state==='failed'?d.error:d.siteStats?'本轮新增'+d.siteStats.added+'篇，更新'+d.siteStats.updated+'篇，正文未变'+d.siteStats.unchanged+'篇':d.baseline?'已建立文章信息基线；尚未读取历史正文。':`新增并读取${d.storedCount??d.count}篇文章，近${d.days||run.days||14}天纳入${d.count}篇`}{d.state==='partial'&&' · '+d.error}{d.cost!=null&&`；实际费用¥${Number(d.cost).toFixed(4)}`}</p>)}
    </div>
   </details>}
  </form>
 </section>;
}
