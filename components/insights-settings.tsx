'use client';
import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,ChevronDown,Plus,RefreshCw,Search,Trash2} from 'lucide-react';
import {INSIGHT_DAYS,sourceChannels,sourceIdentity} from '../lib/studio/insights-policy.mjs';
import {isSocialSource,sourceBrandSite,suggestedChannels,legacyCollector,sourcePaused,SOURCE_ATTRIBUTES} from '../lib/studio/source-scope.mjs';
import {SourceInsights} from './source-insights';
import {OfficialSiteStatus} from './official-site-status';
import {UIFeedback} from './ui-feedback';
import {WorkspaceLoading} from './workspace-loading';
import './insights-settings.css';

const INTERVALS=[1,3,7,14,30];
const CHANNELS=['seo','geo','smo'] as const;
const FILTERS=['all',...CHANNELS] as const;
type Channel=typeof CHANNELS[number];
type Rule={enabled:boolean;canCite:boolean;citationPriority:number|''};
type Source=Record<string,any>&{id:string;channels:Partial<Record<Channel,Rule>>;autoSuggest?:boolean};
const TYPES={website:'官网或栏目',faq:'FAQ',rss:'RSS/Atom',wechat:'微信公众号',social:'其他社媒公开页'};
const MODES={off:'不使用',learn:'仅学习',cite:'可引用'};
const HINTS={
 all:'展开信源可编辑网址、信源属性和引用优先级。',
 seo:'SEO关注搜索意图和内容缺口，不使用公众号或社媒信源。',
 geo:'GEO关注用户问题、答案结构和事实依据。',
 smo:'SMO关注读者痛点、讨论话题和表达方式。',
};
const mode=(rule?:Rule,reset=false)=>!rule?.enabled?'off':rule.canCite&&!reset?'cite':'learn';
const assigned=(s:Source)=>CHANNELS.filter(c=>s.channels[c]);
const inUse=(s:Source,c:Channel)=>!sourcePaused(s)&&s.channels[c]?.enabled&&!(c==='seo'&&isSocialSource(s));
const drafts=(rows:Source[])=>rows.map(s=>({...s,channels:sourceChannels(s)})) as Source[];
function suggestions(s:Source,sites:string[]){
 const channels:Source['channels']=suggestedChannels(s,sites);
 for(const c of CHANNELS){
  if(channels[c]&&s.channels[c]?.citationPriority)channels[c]!.citationPriority=s.channels[c]!.citationPriority;
 }
 return channels;
}
async function request(path:string,body?:any){
 const r=await fetch('/api/studio/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
 const data=await r.json() as Record<string,any>;
 if(!r.ok)throw Error(data.error||'请求失败，请重试');
 return data;
}
function checkSource(s:Source){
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
 const [filter,setFilter]=useState<typeof FILTERS[number]>('all'),[open,setOpen]=useState('');
 const [days,setDays]=useState(15),[weekly,setWeekly]=useState(false),[interval,setInterval]=useState(7);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [results,setResults]=useState<Record<string,any>>({}),[run,setRun]=useState<any>(null),[mangyun,setMangyun]=useState<any>(null);
 const urlField=useRef<HTMLInputElement>(null);
 const displayed=sources.filter(s=>filter==='all'||inUse(s,filter));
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
   setNotice('');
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
  const next={...s,...fields};
  // Once someone customizes a draft, don't re-grant permissions on the next keystroke.
  if(next.autoSuggest)next.channels=suggestions(next,config.brandSites);
  if(filter!=='all'&&!inUse(next,filter))setFilter('all');
  setSources(rows=>rows.map(item=>item.id===s.id?next:item));
 }
 function editRule(s:Source,c:Channel,fields:Partial<Rule>){
  const rule={enabled:false,canCite:false,citationPriority:100,...s.channels[c],...fields};
  patch(s,{autoSuggest:false,channels:{...s.channels,[c]:rule}});
 }
 function add(){
  clearFeedback();
  const source:Source={id:crypto.randomUUID(),type:'website',attribute:'unknown',name:'',url:'',channels:{},autoSuggest:true};
  source.channels=suggestions(source,config.brandSites);
  setFilter('all');setSources(rows=>[source,...rows]);setOpen(source.id);
  requestAnimationFrame(()=>urlField.current?.focus());
 }
 function remove(s:Source){
  if(saved(s)&&!window.confirm('从全部渠道移除「'+s.name+'」？保存后停止采集和使用，已采集的文章会保留。'))return;
  clearFeedback();setSources(rows=>rows.filter(item=>item.id!==s.id));setOpen('');
  if(saved(s))setNotice('已移除「'+s.name+'」，保存后生效。');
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
 function invalid(s:Source,message:string,c?:Channel){
  setFilter('all');setOpen(s.id);
  requestAnimationFrame(()=>urlField.current?.scrollIntoView({block:'center'}));
  throw Error((s.name||'新增信源')+(c?' · '+c.toUpperCase():'')+'：'+message);
 }
 async function save(update=false){
  setBusy(true);clearFeedback();
  try{
   const normalized=[];
   for(let s of sources){
    if(legacyCollector(s)){normalized.push(s);continue;}
    const issue=checkSource(s);
    if(issue)invalid(s,issue);
    if((!saved(s)||changed(s))&&sources.some(row=>row.id!==s.id&&sourceIdentity(row)===sourceIdentity(s)))
     invalid(s,'该网址已存在，请在原信源上调整渠道权限。');
    if(s.type==='wechat'&&!s.collectorSourceId&&(!saved(s)||changed(s))&&(!s.accountOriginalId||!s.account)){
     try{s=await identify(s);}catch(e:any){invalid(s,e.message);}
    }
    if(!s.name?.trim())invalid(s,'请填写信源名称或识别公众号。');
    const channels:Source['channels']={};
    for(const key of assigned(s)){
     if(key==='seo'&&isSocialSource(s))continue;
     const rule=s.channels[key]!;
     const canCite=rule.canCite&&!changed(s);
     const priority=rule.citationPriority;
     if(canCite&&(!priority||!Number.isInteger(priority)||priority<1||priority>999))invalid(s,'引用优先级须为1至999的整数。',key);
     channels[key]={...rule,canCite,citationPriority:priority&&priority>=1&&priority<=999&&Number.isInteger(priority)?priority:100};
    }
    // A previously SEO-only entry can become social. Never enable another channel by accident.
    if(!Object.keys(channels).length)channels.geo={enabled:false,canCite:false,citationPriority:100};
    const row:Source={...s,channels,enabled:CHANNELS.some(c=>inUse(s,c))};
    // These values are derived by the server, not user input.
    delete row.canCite;delete row.citationPriority;delete row.isOwned;delete row.autoSuggest;
    normalized.push(row);
   }
   const data=await request('insightsSettings',{revision:config.revision,sources:normalized,defaultDays:days,weeklyEnabled:weekly,autoUpdateDays:interval});
   setConfig(data);setSources(drafts(data.sources));
   if(update){
    const result=await request('insightsRefresh',{}).catch(e=>{throw Error('设置已保存，更新内容失败：'+e.message);});
    setRun(result);
    if(result.state==='failed'||result.state==='partial')setError('设置已保存，'+(result.state==='partial'?'部分信源':'内容')+'更新失败。请查看更新记录。');
    else setNotice(`已保存并更新，近${result.days}天纳入${result.count}篇内容。`);
   }else setNotice('信源设置已保存。');
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 }
 if(!config&&!error)return <WorkspaceLoading/>;
 return <section className="panel insights-settings" id="insights-settings">
  <div className="panel-heading">
   <div><h2>信源管理</h2><p>同一信源只需添加一次。“仅学习”用于分析，“可引用”允许在核实后标注出处。</p></div>
   <button type="button" disabled={busy} onClick={load}><RefreshCw size={15}/>重新加载设置</button>
  </div>
  <form noValidate onSubmit={e=>{e.preventDefault();void save();}}>
   <fieldset className="source-settings-fields" disabled={busy||!config}>
    <div className="source-toolbar">
     <div className="source-tabs" role="group" aria-label="按使用渠道筛选">
      {FILTERS.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>{setFilter(c);setOpen('');clearFeedback();}}>
       {c==='all'?'全部':c.toUpperCase()}<span>{c==='all'?sources.length:sources.filter(s=>inUse(s,c)).length}</span>
      </button>)}
     </div>
     <button className="primary" type="button" disabled={sources.length>=12} onClick={add}><Plus size={15}/>添加信源</button>
    </div>
    <p className="source-hint">{HINTS[filter]}{sources.length>=12&&'已达12个信源上限。'}</p>
    {!displayed.length?<div className="source-empty">{filter==='all'?'暂无信源，点击“添加信源”开始。':'暂无启用的'+filter.toUpperCase()+'信源，请在“全部”中设置渠道权限。'}</div>:
     <div className="source-line source-head" aria-hidden="true">
      <span>信源</span>{CHANNELS.map(c=><span key={c}>{c.toUpperCase()}</span>)}<span>状态</span>
     </div>}
    {displayed.map(s=>{
     const reset=changed(s),legacy=legacyCollector(s),paused=sourcePaused(s);
     const wechat=s.type==='wechat',editing=open===s.id;
     const name=s.name||'新增信源',result=results[s.id];
     const address=s.type==='website'?s.url||s.feedURL:s.feedURL||s.url;
     const site=sourceBrandSite(s,config.brandSites);
     const social=isSocialSource(s);
     const cited=CHANNELS.filter(c=>mode(s.channels[c],reset)==='cite'&&!(social&&c==='seo'));
     const recommended=suggestions(s,config.brandSites);
     const different=CHANNELS.some(c=>mode(s.channels[c])!==mode(recommended[c]));
     const savedChannels=CHANNELS.filter(c=>inUse(s,c)&&saved(s)&&inUse(saved(s),c));
     const active=CHANNELS.some(c=>inUse(s,c));
     return <section key={s.id} className="source-entry" aria-label={name}>
      <div className="source-line">
       <button className="source-expand" type="button" title={address} aria-expanded={editing} onClick={()=>setOpen(editing?'':s.id)}>
        <ChevronDown size={16}/>
        <span className="source-summary">
         <span className="source-name">
          <strong>{name}</strong>
          {legacy&&<span className="badge">旧采集方式</span>}
         </span>
         <small>{TYPES[s.type as keyof typeof TYPES]} · {site>=0?'自有官网·'+(site===0?'主站':'补充站'):SOURCE_ATTRIBUTES[s.attribute as keyof typeof SOURCE_ATTRIBUTES]||'未分类'}</small>
        </span>
       </button>
       {CHANNELS.map(c=>{
        const blocked=c==='seo'&&social;
        return <label className="source-mode" key={c} title={blocked?'SEO不使用社媒信源':undefined}>
         <span>{c.toUpperCase()}</span>
         <select aria-label={name+'的'+c.toUpperCase()+'权限'} disabled={legacy||blocked}
          value={blocked?'off':mode(s.channels[c],reset)}
          onChange={e=>editRule(s,c,{enabled:e.target.value!=='off',canCite:e.target.value==='cite'})}>
          {Object.entries(MODES).map(([key,label])=><option key={key} value={key} disabled={key==='cite'&&reset}>{label}</option>)}
         </select>
        </label>;
       })}
       <div className="source-state">
        {!paused&&!active?<span>未使用</span>:
         <label className="check-label" title={paused?'恢复后按原权限采集和使用':'取消勾选可暂停采集和所有渠道的使用'}>
          <input type="checkbox" aria-label={'启用'+name} checked={!paused} disabled={legacy} onChange={e=>patch(s,{paused:!e.target.checked})}/>
          {paused?'已暂停':'启用'}
         </label>}
       </div>
      </div>
      {reset&&<UIFeedback>网址或来源形式已修改。保存后请重新设置引用权限。</UIFeedback>}
      {editing&&<div className="source-editor">
       {legacy?<p>此公众号使用旧采集方式，已暂停。历史文章已保留，可通过公开文章链接重新添加。</p>:<>
       <div className="source-inputs">
        <label className="field"><span>来源形式</span>
         <select aria-label="来源形式" value={s.type} onChange={e=>patch(s,{type:e.target.value})}>
          {Object.entries(TYPES).map(([type,label])=><option key={type} value={type}>{label}</option>)}
         </select>
        </label>
        <label className="field"><span>信源属性</span>
         {site>=0?<input value="自有品牌" readOnly/>:<select aria-label="信源属性" value={s.attribute||'unknown'} onChange={e=>patch(s,{attribute:e.target.value})}>
          {Object.entries(SOURCE_ATTRIBUTES).map(([key,label])=><option key={key} value={key}>{label}</option>)}
         </select>}
        </label>
        {wechat&&s.collectorSourceId?<label className="field"><span>旧采集来源</span><input readOnly value={s.name+' · '+s.collectorSourceId}/></label>:
         <label className="field"><span>{wechat?'公众号公开文章链接':s.type==='faq'?'FAQ页面网址':'信源网址'}</span>
          <input type="url" ref={urlField} placeholder={wechat?'https://mp.weixin.qq.com/s/…':'https://'} required={!s.feedURL}
           value={s.url||''} onChange={e=>patch(s,{url:e.target.value})}/>
         </label>}
        {wechat?!s.collectorSourceId&&<button type="button" disabled={!s.url||!mangyun?.configured} onClick={()=>void resolve(s)}><Search size={15}/>识别公众号</button>:
         <label className="field"><span>信源名称</span><input value={s.name} required maxLength={100} onChange={e=>patch(s,{name:e.target.value})}/></label>}
       </div>
       {paused&&<small>已暂停采集和使用，重新启用后按各渠道权限生效。</small>}
       {site>=0&&<small>已根据Brands识别自有官网。只有主站页面可推荐为内链。</small>}
       {social&&<small>公众号和社媒信源仅供GEO、SMO使用。</small>}
       {!reset&&different&&<div className="source-advice">
        <small>建议权限：{CHANNELS.filter(c=>recommended[c]).map(c=><span key={c}>{c.toUpperCase()}{MODES[mode(recommended[c])]}</span>)}</small>
        <button type="button" onClick={()=>patch(s,{channels:recommended,autoSuggest:false})}>应用建议</button>
       </div>}
       {!!cited.length&&<div className="source-rank">
        <span>引用优先级<small>数字越小越优先</small></span>
        {cited.map(c=><label key={c}>{c.toUpperCase()}<input type="number" min={1} max={999} step={1} value={s.channels[c]!.citationPriority}
         aria-label={name+'的'+c.toUpperCase()+'引用优先级'} onChange={e=>editRule(s,c,{citationPriority:e.target.value===''?'':Number(e.target.value)})}/></label>)}
       </div>}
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
       {!reset&&savedChannels.length>0&&<SourceInsights key={run?.id} sourceId={s.id} revision={config.revision} channels={savedChannels} days={days}/>}
       </>}
       <button type="button" className="source-remove" onClick={()=>remove(s)}><Trash2 size={15}/>{saved(s)?'移除信源':'取消添加'}</button>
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
   {error&&<UIFeedback tone="error" variant={config?'toast':'inline'} onDismiss={config?()=>setError(''):undefined}>{error}</UIFeedback>}
   {notice&&<UIFeedback tone="success" onDismiss={()=>setNotice('')}>{notice}</UIFeedback>}
   <div className="actions">
    <button className="primary" disabled={busy||!config} type="submit">{busy?'处理中…':'保存设置'}</button>
    <button disabled={busy||!config||!sources.some(s=>CHANNELS.some(c=>inUse(s,c)))} type="button" onClick={()=>void save(true)}>保存并更新内容</button>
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
