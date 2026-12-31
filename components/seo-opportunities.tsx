'use client';
import {noData,seoMetric as num,seoText} from './seo-display';
import {Fragment,useRef,useState,useMemo} from 'react';
import {ArrowDown,ArrowUp,ArrowUpDown,ChevronDown,ChevronLeft,ChevronRight,CircleHelp,Download,LoaderCircle,Pencil,Search,Settings2,Upload} from 'lucide-react';
import {categoryLabels,defaultSettings,normalizeOpportunities,opportunityRows} from '../lib/studio/seo-opportunities.mjs';
import {researchLabels} from '../lib/studio/research-category.mjs';
import {baiduWordLength} from '../lib/studio/seo-keywords.mjs';
import {flowLabels} from '../lib/studio/cluster-selection.mjs';
import {key} from '../lib/studio/campaign.mjs';
import {UIFeedback} from './ui-feedback';
import './seo-opportunities.css';

type Row=Record<string,any>;
type Props={report:Row;onSave:(changes:Row)=>Promise<void>;onRanks:(keywords:string[])=>Promise<void>;onVolumes?:(keywords:string[])=>Promise<void>;busy:boolean;rankEnabled:boolean};
const labels:Record<string,string>=categoryLabels;
const fit:Record<string,string>={A:'核心业务',B:'场景相关',C:'间接相关',D:'泛词',E:'无关词'};
const rankText=(r:Row)=>r.state==='outside'?'前50外':r.state==='ranked'?num(r.rank):r.state==='failed'?'查询失败':'未查询';
const rankValue=(r:Row)=>r.state==='outside'?51:r.rank??r.averageRank;
const message=(e:unknown)=>e instanceof Error?e.message:'操作失败，请稍后重试';
function estimate(r:Row,device:'pc'|'mobile'){
  const field=device+'SearchVolume';
  const raw=r.metrics?.baidutrafficwords?.[field]??r.metrics?.longkeyword?.[field];
  return (typeof raw==='number'||typeof raw==='string'&&raw.trim())&&Number.isFinite(+raw)&&+raw>=0?+raw:null;
}
const sourceLabel=(r:Row)=>r.filtered?'已过滤':r.seed?'种子词':r.expanded?'拓展词':'候选词';
const wordLabel=(r:Row)=>seoText(r.displayKeyword||r.keyword);
const marketingSource=(snapshot?:Row)=>snapshot?.transport==='browser'?'百度关键词规划师·浏览器':'百度营销API·智能匹配·全部设备';
const volumeText=(r:Row)=>r.belowFive?'<5':num(r.volume);
const missingVolume=(r:Row)=>!r.filtered&&r.volume==null&&!r.belowFive;
function volumeBatch(rows:Row[]){
  const unique=new Map<string,string>();
  for(const row of rows)if(missingVolume(row)){
    const id=key(row.keyword);
    if(id&&!unique.has(id))unique.set(id,row.keyword);
  }
  const eligible=[...unique.values()].filter(word=>baiduWordLength(word)<=40);
  return {count:unique.size,skipped:unique.size-eligible.length,words:eligible.slice(0,1000)};
}
function volumeSource(r:Row){
  if(r.automatic){
    const timestamp=Date.parse(r.metrics?.baiduMarketing?.queriedAt);
    const date=Number.isFinite(timestamp)?new Date(timestamp+8*36e5).toISOString().slice(0,10):'';
    return marketingSource(r.metrics?.baiduMarketing)+(date?' · 查询于'+date:'');
  }
  return r.entry.volume!=null?[r.entry.source,r.entry.period].join(' · '):'';
}
const researchOnly=(r:Row)=>!r.filtered&&(r.reviewOnly||r.planningEligible===false);
export function ForecastSettings({value,onSave}:{value?:Row|null;onSave:(settings:Row)=>Promise<void>}){
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const [reset,setReset]=useState(false);
  return <form className="seo-parameters" onChange={()=>setSaved(false)} onSubmit={async e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const settings=Object.fromEntries(Object.keys(labels).map(id=>[id,{ctr:Number(data.get(id+'ctr')),uv:Number(data.get(id+'uv'))}]));
    setSaving(true);setError('');setSaved(false);
    try{await onSave(settings);setSaved(true);}
    catch(err){setError(message(err));}finally{setSaving(false);}
  }}>
    <div className="seo-rates" key={reset?'default':JSON.stringify(value)}>
      <span>预测参数组</span><span>目标</span><span>CTR(%)</span><span>UV/点击(%)</span>
      {Object.keys(labels).map(id=><Fragment key={id}>
        <strong>{labels[id]}</strong><span>{id==='scenario'?'4–10':id==='brand'||id==='product'?'1–3':'10+'}</span>
        {['ctr','uv'].map(field=><input key={field} name={id+field} aria-label={labels[id]+(field==='ctr'?'点击率':'访客比例')} type="number" required min="0" max="100" step="any"
          defaultValue={(!reset&&value?.[id]|| (defaultSettings as Row)[id])[field]}/>)}
      </Fragment>)}
    </div>
    <div className="seo-actions">
      <button type="submit" disabled={saving} className="launch-primary">{saving?'保存中…':'保存参数'}</button>
      <button type="button" disabled={saving} onClick={e=>{e.currentTarget.form?.reset();setReset(true);setSaved(false);}}>恢复默认值</button>
      {saved&&<span role="status">已保存</span>}
    </div>
    {error&&<UIFeedback tone="error">{error}</UIFeedback>}
  </form>;
}

function VolumeEditor({row,volumeLabel,save,cancel}:{row:Row;volumeLabel:string;save:(changes:Row)=>Promise<boolean>;cancel:()=>void}){
  const entry=row.entry;
  const snapshot=row.metrics?.baiduMarketing;
  const shared=[entry.clicks,entry.currentUV,entry.averageRank].some(value=>value!=null);
  return <div className="seo-evidence">
    {snapshot?.volume!=null&&<small>{marketingSource(snapshot)}：{num(snapshot.volume)}。{row.automatic?'填写后优先使用手动值。':'清空手动值并保存，可恢复自动查询数据。'}</small>}
    <form className="seo-edit" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();cancel();}}}
      onSubmit={async e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        const value=data.get('volume');
        if(await save(value===''?{volume:undefined}:{volume:value==='<5'?'<5':Number(value),period:data.get('period'),source:data.get('source')}))cancel();
      }}>
      <label>{snapshot?.volume!=null&&'手动'}{volumeLabel}<input autoFocus required={snapshot?.volume==null||entry.volume==null} name="volume" type="text" pattern={'[0-9]+|<5'} placeholder="整数或&lt;5" defaultValue={entry.volume??''}/></label>
      <label>数据月份<input required name="period" type="month" readOnly={shared} defaultValue={entry.period}/></label>
      <label>数据来源<input required name="source" readOnly={shared} maxLength={100} defaultValue={entry.source}/></label>
      <div className="seo-actions"><button type="button" onClick={cancel}>取消</button><button type="submit" className="launch-primary">保存</button></div>
    </form>
    {shared&&<small>沿用本词已有月度数据的月份和来源。如需更改，请展开关键词编辑月度数据。</small>}
  </div>;
}

function RelatedTerms({items,volumeLabel,select}:{items:Row[];volumeLabel:string;select:(row:Row,on:boolean)=>void}){
  const [all,setAll]=useState(false);
  return <div className="seo-related" data-all={all}>
    <strong>相关词</strong><span>{volumeLabel}</span><span>排名</span>
    {(all?items:items.slice(0,5)).map(item=><Fragment key={item.keyword}>
      <label><input type="checkbox" checked={item.selected} aria-label={'纳入'+wordLabel(item)} onChange={e=>select(item,e.target.checked)}/>
        <span>{wordLabel(item)}{researchOnly(item)&&<small title={item.reason}> · 仅研究</small>}</span></label>
      <span title={volumeSource(item)}>{volumeText(item)}</span><span>{rankText(item)}</span>
    </Fragment>)}
    {items.length>5&&<button type="button" aria-expanded={all} onClick={()=>setAll(!all)}>{all?'收起':'查看全部'+items.length+'个相关词'}<ChevronDown size={14}/></button>}
  </div>;
}

function Evidence({row:r,save,clusters}:{row:Row;save:(changes:Row)=>Promise<void>;clusters:Row[]}){
  const latest=r.history[0];
  const origins=clusters.filter(c=>r.clusters?.includes(c.name)).map(c=>{
    const flow=(flowLabels as Record<string,string>)[c.flow];
    return seoText(c.name)+(flow?'（'+flow+'）':'');
  });
  const snapshots:Row[]=r.history.filter((s:Row)=>s.rank!=null&&s.state==='ranked');
  const [edit,setEdit]=useState(false);
  if(clusters.length&&r.filtered)return <div className="seo-evidence">
    <strong>{wordLabel(r)}</strong>
    <span>过滤原因：{seoText(r.fit.reason)}</span>
    {origins.length>0&&<span>来源关键词簇：{origins.join('、')}</span>}
  </div>;
  const only=researchOnly(r);
  return <div className="seo-evidence">
    <strong>{wordLabel(r)}</strong>
    {r.reason&&<div>{seoText(r.reason)}</div>}
    {!!clusters.length&&<div>{sourceLabel(r)} · {origins.join('、')||'未分簇'}</div>}
    <div className="seo-actions">
      <label>关键词分类<select value={r.entry.category?r.researchKind:''} onChange={e=>save({category:e.target.value||undefined}).catch(()=>{})}>
        <option value="">自动 · {r.entry.category?'恢复分类':r.researchCategory}</option>
        {Object.entries(researchLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>
      {!only&&<span>{fit[r.fit.grade]} · {seoText(r.fit.reason)}</span>}
      {r.product&&<span>{r.product.url?<a href={r.product.url} target="_blank" rel="noreferrer">{seoText(r.product.title)} ↗</a>:seoText(r.product.title)}</span>}
    </div>
    <details className="fit-reason seo-metric-details"><summary>排名与流量依据<ChevronDown size={14} aria-hidden="true"/></summary>
    <div>百度PC排名 · {rankText(r)} {r.url&&<a href={r.url} target="_blank" rel="noreferrer">{r.url} ↗</a>}</div>
    <div>站长之家·百度PC前50名 · payoneer.cn{latest?.queriedAt&&' · '+latest.queriedAt.slice(0,10)}</div>
    <div>PC预估{num(estimate(r,'pc'))}　移动预估{num(estimate(r,'mobile'))}　月均排名{num(r.averageRank)}</div>
    {!only&&<>
    {!!clusters.length&&<div>排名目标{r.target}</div>}
    <div>预测参数组：{labels[r.category]} · CTR{r.ctr}% · UV/点击{r.uv}% · 难度{num(r.difficulty)} · 达标月UV{num(r.targetUV)} · 预估月UV{num(r.forecastUV)} · 预估月点击{num(r.forecastClicks)}</div>
    <div>新增UV机会{num(r.gain)}{r.achieved?' · 已达标，建议维护':''}</div>
    </>}
    <div>月均搜索量{volumeText(r)}{volumeSource(r)&&' · '+volumeSource(r)}</div>
    <div>当前月UV{num(r.currentUV)}{r.derivedUV?'（按点击折算）':''} · 月自然点击{num(r.clicks)}{r.entry.period?' · '+r.entry.period+' · '+r.entry.source:''}</div>
    {!only&&r.difficulty==null&&<small>{r.target==='10+'?'目标为10+，仅展示达标潜力。':'补充排名后可计算预估月UV。'}</small>}
    </details>
    <div className="seo-actions">
      <button type="button" aria-expanded={edit} onClick={()=>setEdit(!edit)}>{edit?'取消编辑':'填写月度数据'}</button>
      {!!latest&&<details><summary>排名记录 · {r.history.length}</summary>
        {snapshots.length>1&&<small>进入前50的{snapshots.length}次均值：{num(snapshots.reduce((n,s)=>n+s.rank,0)/snapshots.length)}</small>}
        {r.history.map((s:Row,i:number)=><div key={i}>{s.queriedAt?.slice(0,10)} · {rankText(s)}</div>)}
      </details>}
      {!!latest?.results?.length&&<details><summary>百度PC前10</summary>
        {latest.results.map((site:Row,i:number)=><div key={i}>{site.rank} · {site.url?<a target="_blank" rel="noreferrer" href={site.url}>{site.title||site.url} ↗</a>:site.title}</div>)}
      </details>}
    </div>
    {edit&&<form className="seo-edit" onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const changes:Row={source:data.get('source'),period:data.get('period')};
      for(const field of ['volume','currentUV','clicks','averageRank'])changes[field]=data.get(field)===''?undefined:field==='volume'&&data.get(field)==='<5'?'<5':Number(data.get(field));
      try{await save(changes);setEdit(false);}catch{/* The parent keeps the editor open on failure. */}
    }}>
      <label>月份<input type="month" name="period" defaultValue={r.entry.period} required/></label>
      <label>数据来源<input name="source" defaultValue={r.entry.source} required maxLength={100}/></label>
      {Object.entries({volume:'月均搜索量',averageRank:'平均排名',clicks:'月自然点击',currentUV:'当前月UV'}).map(([id,label])=>
        <label key={id}>{label}<input name={id} type={id==='volume'?'text':'number'} pattern={id==='volume'?'[0-9]+|<5':undefined} min={id==='averageRank'?1:0} step={id==='averageRank'?'any':1} defaultValue={r.entry[id]}/></label>)}
      <button type="submit" className="launch-primary">保存数据</button>
    </form>}
  </div>;
}

export function SeoOpportunities({report,onSave,onRanks,onVolumes,busy,rankEnabled}:Props){
  const rows:Row[]=useMemo(()=>opportunityRows(report),[report]);
  const clusters:Row[]=report.campaign?.clusters||[];
  const clustered=clusters.length>0;
  const [scope,setScope]=useState('');
  const [view,setView]=useState(clustered?'核心词':'全部');
  const [allTerms,setAllTerms]=useState(false);
  const [category,setCategory]=useState('');
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const [size,setSize]=useState(10);
  const [sort,setSort]=useState({field:clustered?'':'gain',asc:false});
  const [expanded,setExpanded]=useState('');
  const [editingVolume,setEditingVolume]=useState('');
  const [tool,setTool]=useState('');
  const [error,setError]=useState('');
  const [imported,setImported]=useState<Row|null>(null);
  const [working,setWorking]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  const locked=busy||working;
  const selected=rows.filter(r=>r.selected);
  const planning=clustered?selected.filter(r=>!r.filtered&&!researchOnly(r)):selected;
  const pending=(r:Row)=>r.state==='missing'||r.state==='failed';
  const active=selected.filter(pending);
  const found=selected.filter(r=>r.state==='ranked');
  const manual=clustered&&report.demand?.provider==='manual';
  const metric=manual?'targetUV':clustered?'gain':'forecastUV';
  const estimates=planning.filter(r=>r[metric]!=null);
  const months=new Set(estimates.map(r=>r.volumePeriod||r.entry.period));
  const marketing=report.demand?.provider==='baidu-marketing';
  const canQueryVolumes=!!onVolumes;
  const batch=useMemo(()=>canQueryVolumes?volumeBatch(rows):null,[canQueryVolumes,rows]);
  const volumeLabel='月均搜索量';
  const lookup=report.demand?.volumeLookup;
  const total=estimates.length&&months.size===1?num(estimates.reduce((a,r)=>a+r[metric],0)):noData;
  const usable=clustered?rows.filter(r=>!r.filtered):rows;
  const core=clustered?usable.filter(r=>r.core):usable;
  const inScope=(r:Row)=>!scope||(scope==='-'?!r.clusters?.length:r.clusters?.includes(scope));
  const related=new Map<string,Row[]>();
  for(const r of usable)if(r.parentKeyword&&inScope(r)){
    if(!related.has(r.parentKeyword))related.set(r.parentKeyword,[]);
    related.get(r.parentKeyword)!.push(r);
  }
  const groups:Record<string,Row[]>={[clustered?'核心词':'全部']:core,'已选':selected,
    ...(clustered?{'可规划':planning,'仅研究':usable.filter(researchOnly)}:{}),'待查排名':core.filter(pending),'缺搜索量':core.filter(missingVolume),'已达标':usable.filter(r=>r.achieved)};
  if(clustered){
    groups['优先推荐']=usable.filter(r=>r.recommended);
    groups['已过滤']=rows.filter(r=>r.filtered);
    groups['全部']=rows;
  }
  const value=(r:Row)=>sort.field==='rank'?rankValue(r):
    sort.field==='pc'||sort.field==='mobile'?estimate(r,sort.field):r[sort.field];
  const search=key(query);
  const matches=groups[view].filter(r=>(!category||r.researchKind===category)&&key(r.keyword).includes(search));
  const counts=new Map<string,number>();
  if(clustered)for(const r of matches)for(const name of r.clusters?.length?r.clusters:[''])
    counts.set(name,(counts.get(name)||0)+1);
  const filtered=matches.filter(inScope).sort((a,b)=>{
    if(!sort.field)return 0;
    const va=value(a),vb=value(b);
    if(va==null||vb==null)return Number(va==null)-Number(vb==null);
    return (sort.asc?1:-1)*(va-vb);
  });
  const current=Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));
  const start=current*size;
  const visible=filtered.slice(start,start+size);
  const selectable=visible.filter(r=>!r.filtered);
  const checked=selectable.filter(r=>r.selected).length;
  function switchView(name:string){
    setView(name);setPage(0);setExpanded('');setEditingVolume('');
    if(name==='已选'||name==='可规划'){
      setCategory('');setScope('');setQuery('');
    }
  }
  const toggle=(name:string)=>{setTool(tool===name?'':name);setError('');setImported(null)};
  async function run(action:()=>Promise<void>){
    if(locked)return false;
    setWorking(true);setError('');
    try{await action();return true;}
    catch(err){setError(message(err));return false;}
    finally{setWorking(false);}
  }
  async function patch(items:Row[],changes:Row){
    const ok=await run(async()=>{
      const entries=new Map<string,Row>((report.opportunities?.entries||[]).map((e:Row)=>[key(e.keyword),e]));
      for(const r of items)entries.set(key(r.keyword),{...r.entry,keyword:r.keyword,...changes});
      await onSave(normalizeOpportunities({entries:[...entries.values()]},report));
    });
    if(!ok)return false;
    return true;
  }
  async function download(format:string){
    await run(async()=>{
      const {opportunitySheet}=await import('../lib/studio/seo-opportunity-sheet.mjs');
      const bytes=opportunitySheet(allTerms||!core.length?usable:core,format);
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
      link.download=(marketing||manual?'百度关键词机会.':'百度PC关键词机会.')+format;link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    });
  }
  const heading=(id:string,title:string,cls='')=>{
    const active=id===sort.field;
    const Icon=active?(sort.asc?ArrowUp:ArrowDown):ArrowUpDown;
    return <th className={cls} aria-sort={active?(sort.asc?'ascending':'descending'):'none'}>
      <button type="button" style={id==='volume'?{whiteSpace:'normal',lineHeight:'16px',textWrap:'balance'}:undefined} onClick={()=>{
        setPage(0);
        const reset=clustered&&active&&sort.asc!==(id==='rank');
        setSort({field:reset?'':id,asc:active?!sort.asc:id==='rank'});
      }}>{title}<Icon size={13}/></button>
    </th>;
  };
  const title=clustered?'关键词研究':'关键词机会';
  return <section className="term-panel seo-ops" aria-label={title} aria-busy={locked}>
    <div className="term-heading">
      <div className="seo-actions"><strong>{title}</strong><button type="button" className="seo-icon" aria-label="数据口径说明" aria-expanded={tool==='help'} onClick={()=>toggle('help')}><CircleHelp size={16}/></button></div>
      <div className="seo-actions">
        <button type="button" aria-expanded={tool==='data'} onClick={()=>toggle('data')}><Upload size={15}/>导入/导出</button>
        <button type="button" aria-expanded={tool==='settings'} onClick={()=>toggle('settings')}><Settings2 size={15}/>参数</button>
        {!!batch?.words.length&&<button type="button" disabled={locked||!!imported} aria-expanded={tool==='volumes'} onClick={()=>toggle('volumes')}><Search size={15}/>补查搜索量</button>}
        {rankEnabled&&<button type="button" disabled={!selected.length||locked} aria-expanded={tool==='ranks'} onClick={()=>toggle('ranks')}>
          {locked&&tool==='ranks'?<LoaderCircle size={15} className="seo-spin"/>:<Search size={15}/>}查询排名</button>}
      </div>
    </div>
    {tool==='help'&&<div className="seo-info">
      {clustered&&<div>展开核心词查看相关词。「仅研究」中的词可查量和排名，不计入规划和流量预测。</div>}
      <div>品牌相关词含自有产品。行业大热词指行业、平台和品类，热度以实际搜索量为准。</div>
      {(marketing||canQueryVolumes)&&<div>百度营销API使用智能匹配、全部设备。手动填写或导入的数据优先，清空手动值并保存即可恢复自动数据。</div>}
      <div>点击{volumeLabel}可填写整数或&lt;5，也可批量导入。「/」表示暂无数据。{clustered&&'「待查排名」和「缺搜索量」仅统计核心词。'}</div>
      <div>排名取站长之家百度PC前50名中payoneer.cn的最高名次。未查询或失败时参考导入的月均排名。</div>
      <div>达标月UV=月均搜索量×CTR×访客比例。预估月UV=达标月UV÷难度。新增月UV按达标与当前UV之差除以难度计算，最低为0，跨词未去重。</div>
    </div>}
    {tool==='settings'&&<div className="seo-info"><strong>本次研究的预测参数</strong><ForecastSettings value={report.opportunities?.settings} onSave={settings=>onSave({settings})}/></div>}
    {tool==='data'&&<div className="seo-info">
      <div>导出{clustered&&core.length&&!allTerms?'核心词':clustered?'全部可选关键词':'全部关键词'}，按需补充月份和{manual||marketing||canQueryVolumes?'月均搜索量':'百度PC月度数据'}，再导入。仅更新匹配词。</div>
      <div className="seo-actions">
        {clustered&&!!core.length&&core.length<usable.length&&<label><input type="checkbox" checked={allTerms} onChange={e=>setAllTerms(e.target.checked)}/>包含其他关键词</label>}
        <button type="button" disabled={locked} onClick={()=>download('xlsx')}><Download size={15}/>Excel</button>
        <button type="button" disabled={locked} onClick={()=>download('csv')}><Download size={15}/>CSV</button>
        <button type="button" disabled={locked} onClick={()=>file.current?.click()}><Upload size={15}/>选择文件</button>
        <input hidden type="file" ref={file} accept=".xlsx,.csv" onChange={e=>{
          const source=e.target.files?.[0];e.target.value='';setImported(null);
          if(source)run(async()=>{
            const {parseOpportunityImport}=await import('../lib/studio/seo-opportunity-sheet.mjs');
            setImported(await parseOpportunityImport(source,report));
          });
        }}/>
      </div>
      {imported&&<div className="seo-actions" role="status">匹配{imported.matched}个 · 含已有数据{imported.replaced}个 · 未匹配{imported.skipped}个
        <button type="button" disabled={locked} className="launch-primary" onClick={async()=>{
          if(await run(()=>onSave({entries:imported.entries}))){setImported(null);setTool('');}
        }}>确认导入</button>
        <button type="button" onClick={()=>setImported(null)}>取消</button>
      </div>}
      {imported&&imported.replaced>0&&<small>月份或来源改变时，将替换该词整行月度数据。</small>}
    </div>}
    {tool==='volumes'&&onVolumes&&!!batch?.words.length&&<div className="seo-info">
      <div>全部可选词中有{batch.count}个缺少月均搜索量。{batch.skipped>0&&'跳过'+batch.skipped+'个超长词。'}调用百度营销API1次，补查{batch.words.length}个词，不重新拓词。</div>
      <div className="seo-actions">
        <button type="button" className="launch-primary" disabled={locked||!!imported} onClick={async()=>{
          if(await run(()=>onVolumes(batch.words)))setTool('');
        }}>{locked&&<LoaderCircle size={15} className="seo-spin"/>}确认补查</button>
        <button type="button" disabled={locked} onClick={()=>setTool('')}>取消</button>
      </div>
    </div>}
    {tool==='ranks'&&<div className="seo-info">
      <div>按词调用站长之家百度PC前50接口，可能产生费用。</div>
      <div className="seo-actions">{[active,selected].map((group,i)=>
        <button type="button" key={i} disabled={locked||!group.length} onClick={async()=>{
          if(await run(()=>onRanks(group.map(r=>r.keyword))))setTool('');
        }}>{i?'刷新全部已选':'只查缺失与失败'} · {group.length}</button>)}</div>
    </div>}
    {error&&<UIFeedback tone="error" onDismiss={()=>setError('')}>{error}</UIFeedback>}
    {marketing&&lookup&&<small role="status">{marketingSource(lookup)} · {lookup.requested>0?'本轮已获取'+lookup.received+'/'+lookup.requested+'个词的月均搜索量':'本轮没有可查询的新词'}
      {lookup.skipped>0&&'，'+lookup.skipped+'个词超长'}{lookup.failures?.length>0&&'。请展开「查询结果」查看异常。'}</small>}
    {clustered&&report.demand?.provider!=='manual'&&!!report.campaign?.seeds?.length&&!report.demand?.keywords?.length&&<small role="status">暂未获取到百度拓词数据，仍可核对关键词的搜索量和排名。</small>}
    {batch&&batch.skipped>0&&!batch.words.length?<small>剩余{batch.skipped}个关键词超出百度查询长度限制，可手动填写或批量导入。</small>:
      clustered&&view==='核心词'&&core.length>0&&groups['缺搜索量'].length===core.length&&<small>点击「/」填写{volumeLabel}，也可批量导入。</small>}
    <dl className="seo-stats" aria-live="polite">
      <div><dt>已选关键词</dt><dd>{selected.length}{!clustered&&<small>/{usable.length}</small>}</dd></div>
      {clustered?<><div><dt>可用于规划</dt><dd>{planning.length}</dd></div>
      <div><dt>优先推荐</dt><dd>{groups['优先推荐'].length}</dd></div></>:<><div><dt>官网进前50</dt><dd>{found.length}<small>/{selected.length-active.length}</small></dd></div>
      <div><dt>已选可预测</dt><dd>{estimates.length}<small>/{selected.length}</small></dd></div>
      </>}
      <div><dt>{manual?'达标月UV合计':clustered?'预计新增月UV':'预估月UV合计'}</dt><dd>{total}<small>{months.size>1?'跨月未合计':estimates.length?(clustered?'计入'+estimates.length+'词':'未去重'):''}</small></dd></div>
    </dl>
    {manual&&<small>达标月UV按月均搜索量、CTR和访客比例计算，跨词未去重。补充排名后可查看预估月UV，再补充当前月UV或点击量可估算增量。</small>}
    <div className={clustered?'term-heading seo-cluster-controls':'term-heading'}>
      <div className="term-filters" data-guide="seo-keywords"
        data-guide-text={!clustered?'勾选符合主题的词，核对数据，再查看搜索意图。':!planning.length?'勾选符合主题的业务词。「仅研究」的词不能单独用于规划。':undefined}>
        {Object.keys(groups).map(name=><button type="button" key={name} aria-pressed={name===view} onClick={()=>switchView(name)}>{name}{clustered&&['核心词','缺搜索量','已过滤','全部'].includes(name)&&groups[name].length>0&&<span>{groups[name].length}</span>}</button>)}</div>
      <div className="seo-actions">
        <label className="term-search"><Search size={14}/><input type="search" aria-label="搜索关键词" value={query} placeholder="搜索关键词" onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
        {clustered&&<span className="launch-select">
          <select aria-label="筛选关键词簇" value={scope} onChange={e=>{setScope(e.target.value);setPage(0);setExpanded('');setEditingVolume('')}}>
            <option value="">全部关键词簇</option>
            {clusters.map(({name})=><option key={name} value={name}>{seoText(name)}（{counts.get(name)||0}）</option>)}
            {(counts.has('')||scope==='-')&&<option value="-">未分簇（{counts.get('')||0}）</option>}
          </select>
          <ChevronDown size={16} aria-hidden="true"/>
        </span>}
        <span className={clustered?'launch-select':undefined}>
          <select aria-label="筛选关键词分类" value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}>
            <option value="">全部分类</option>{Object.entries(researchLabels).map(([id,text])=><option key={id} value={id}>{text}</option>)}
          </select>
          {clustered&&<ChevronDown size={16} aria-hidden="true"/>}
        </span>
      </div>
    </div>
    <div className="candidate-scroll">
      <table className={clustered?'inna-records seo-table seo-cluster-table':'inna-records seo-table'} aria-label={clustered?'关键词研究结果':'百度PC关键词机会'}>
        <thead><tr>
          <th><input type="checkbox" aria-label="选择本页" disabled={!selectable.length||locked||!!imported} ref={el=>{if(el)el.indeterminate=checked>0&&checked<selectable.length}}
            checked={!!selectable.length&&checked===selectable.length} onChange={e=>patch(selectable,{selected:e.target.checked})}/></th>
          <th>关键词</th>
          {clustered?<><th className="seo-pc">分类</th><th className="seo-mobile">规划建议</th></>:<th className="seo-cat">分类</th>}
          {heading('volume',volumeLabel,'seo-vol')}
          {heading('rank','排名','seo-rank')}{!clustered&&<th className="seo-target">目标</th>}
          {manual?heading('targetUV','达标月UV','seo-est'):heading('forecastUV','月UV','seo-est')}
          {heading('gain',clustered?'新增月UV':'新增机会','seo-gain')}
        </tr></thead>
        <tbody>{visible.map(r=>{
          const open=expanded===r.keyword;
          const editing=editingVolume===r.keyword;
          const children=related.get(r.keyword);
          return <Fragment key={r.keyword}>
            <tr data-open={open||editing}>
              <td><input type="checkbox" aria-label={'纳入'+wordLabel(r)} title={r.filtered?'已过滤 · '+r.fit.reason:undefined} checked={r.selected} disabled={r.filtered||locked||!!imported} onChange={e=>patch([r],{selected:e.target.checked})}/></td>
              <td><button type="button" aria-expanded={open} title={wordLabel(r)} onClick={()=>{setEditingVolume('');setExpanded(open?'':r.keyword)}}>
                <span>{wordLabel(r)}</span>{children&&view==='核心词'&&<span className="seo-related-count">{children.length}个相关词</span>}<ChevronDown size={14}/></button>
                {clustered?(r.filtered&&<span className="seo-filtered">{seoText(r.fit.reason).split(/[，。·]/)[0]}</span>):<small>{r.filtered?'已过滤':r.researchCategory} · 目标{r.target}</small>}</td>
              {clustered?<><td className="seo-pc">{r.filtered?noData:r.researchCategory}</td><td className="seo-mobile" title={r.reason}>{r.recommended?<strong>{r.tier}</strong>:r.tier}</td></>:<td className="seo-cat">{r.filtered?'已过滤':r.researchCategory}</td>}
              <td className="seo-vol">{clustered&&r.filtered?volumeText(r):<button type="button" className="seo-volume-button" disabled={locked||!!imported}
                title={volumeSource(r)||'编辑'+volumeLabel} aria-label={wordLabel(r)+'：编辑'+volumeLabel+'，'+(r.belowFive||r.volume!=null?volumeText(r)+'，'+volumeSource(r):'暂无数据')} aria-expanded={editing}
                onClick={()=>{setExpanded('');setEditingVolume(editing?'':r.keyword)}}>
                <Pencil size={12} aria-hidden="true"/><span>{volumeText(r)}</span></button>}</td>
              <td className="seo-rank" title={"站长之家·百度PC前50名 · payoneer.cn · "+rankText(r)}>{pending(r)&&r.averageRank!=null?'均'+num(r.averageRank):rankText(r)}</td>
              {!clustered&&<td className="seo-target">{r.target}</td>}
              <td className="seo-est">{num(manual?r.targetUV:r.forecastUV)}</td><td className="seo-gain">{num(r.gain)}</td>
            </tr>
            {editing&&<tr><td colSpan={8}><fieldset disabled={locked||!!imported}>
              <VolumeEditor row={r} volumeLabel={volumeLabel} cancel={()=>setEditingVolume('')} save={changes=>patch([r],changes)}/>
            </fieldset></td></tr>}
            {open&&<tr><td colSpan={8}><fieldset disabled={locked||!!imported}>
              {children&&view==='核心词'&&<RelatedTerms items={children} volumeLabel={volumeLabel} select={(item,on)=>patch([item],{selected:on})}/>}
              <Evidence row={r} clusters={clusters} save={async changes=>{
              if(!await patch([r],changes))throw Error('保存失败');
            }}/></fieldset></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>
    </div>
    {!visible.length?<small>{clustered&&view==='核心词'&&!usable.length&&rows.length?'本次关键词均已过滤，可切换到「已过滤」查看原因。':
      view==='核心词'?'暂无匹配的核心词，可切换到「全部」查看。':
      view==='可规划'&&!planning.length?'请先勾选与当前业务场景匹配的关键词。':'没有符合条件的关键词'}</small>:<nav className="candidate-pages" aria-label="关键词分页">
      <div className="page-info">{start+1}–{start+visible.length}/{filtered.length}
        <span className="launch-select">
          <select aria-label="每页条数" value={size} onChange={e=>{setSize(+e.target.value);setPage(0)}}>{[5,10,20,50].map(n=><option value={n} key={n}>{n}条/页</option>)}</select>
          <ChevronDown size={16} aria-hidden="true"/>
        </span>
      </div>
      <div className="page-links">
        <button type="button" disabled={!current} aria-label="上一页" onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
        {current+1}/{Math.ceil(filtered.length/size)}
        <button type="button" disabled={start+size>=filtered.length} aria-label="下一页" onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
      </div>
    </nav>}
  </section>;
}
