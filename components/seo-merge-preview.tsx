'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronDown,X} from 'lucide-react';
import {combine,terms,titleReview,type Article,type PlanReader} from '../lib/studio/content-plan';
import {planFit} from '../lib/studio/plan-fit.mjs';
import {invalidCore} from '../lib/studio/campaign.mjs';
import {isQuoteOnly} from '../lib/studio/campaign-intent.mjs';
import {UIFeedback} from './ui-feedback';

type Fields=Pick<Article,'title'|'keywords'|'intent'|'readerId'>;
type Props={
  selected:Article[]; initial:string[]; keyword:string; report:Record<string,any>;
  names:Record<number,string>; cancel:()=>void; confirm:(joined:Article,ids:string[])=>void;
};
export function ReaderChoice({readers,value,change}:{readers:PlanReader[];value?:string;change:(v:string)=>void}){
  if(readers.length<2)return null;
  return <label>主读者<span className="launch-select">
    <select value={value||''} onChange={e=>change(e.target.value)}>
      <option value="" disabled>请选择主读者</option>
      {readers.map(r=><option key={r.id} value={r.id}>{r.name}｜{r.title}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true"/>
  </span></label>;
}
export function KeywordFields({value,change}:{value:string;change:(v:string)=>void}){
  const main=value.split(/[、,，\n]/)[0],others=value.slice(main.length+1);
  return <>
    <label>核心关键词<input value={main} maxLength={Math.max(0,800-(others?others.length+1:0))} placeholder="请输入"
      onChange={e=>change(e.target.value.replace(/[、,，]/g,'')+(others?'、'+others:''))}/></label>
    <label>其他关键词<textarea rows={2} value={others} maxLength={Math.max(0,799-main.length)} placeholder="多个词用顿号分隔"
      onChange={e=>change(main+(e.target.value?'、'+e.target.value:''))}/></label>
  </>;
}

export function MergePreview({selected,initial,keyword,report,names,cancel,confirm}:Props){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  const [ids,setIds]=useState(initial);
  // Changes belong to this exact combination, never to an article left out later.
  const [drafts,setDrafts]=useState<Record<string,Partial<Fields>>>({});
  const sources=selected.filter(a=>ids.includes(a.id));
  const readers:PlanReader[]=report.campaign?.readers||[];
  const key=JSON.stringify(sources.map(a=>a.id));
  const base=sources.length>=2?combine(sources):null;
  const intents=sources.flatMap(a=>a.intent?[a.intent]:a.groups.map(n=>names[n]||keyword));
  const draft=base&&{...base,intent:[...new Set(intents)].join('；'),...drafts[key]};
  function edit(field:keyof Fields,value:string){
    setDrafts(prev=>({...prev,[key]:{...prev[key],[field]:value}}));
  }
  const words=terms(draft?.keywords||'');
  const joined=draft&&{...draft,title:draft.title.trim(),intent:draft.intent.trim(),keywords:words.join('、')};
  const fit=report.planning&&draft?planFit(draft,keyword,report):null;
  const issue=joined&&(fit&&!fit.verified?fit.reason:titleReview(joined,selected.filter(a=>!ids.includes(a.id)),keyword,report).error||
    (!words.length||joined.keywords.length>800?'请填写覆盖关键词，最多800字。':
    words.some(t=>invalidCore(t,keyword))?'请移除与业务无关的关键词。':
    isQuoteOnly(joined.intent,keyword)?'请将搜索意图改为具体业务问题。':
    !joined.intent||joined.intent.length>300?'请填写搜索意图，最多300字。':''));
  return <dialog className="seo-launch plan-merge" ref={ref} aria-labelledby="merge-title"
    onCancel={e=>{e.preventDefault();e.stopPropagation();cancel();}}>
    <header><h2 id="merge-title">合并选题</h2>
      <button type="button" className="launch-close" aria-label="关闭预览" onClick={cancel}><X size={18}/></button>
    </header>
    <fieldset>
      <legend>选择要合并的选题（{sources.length}/{selected.length}）</legend>
      <div className="merge-sources">{selected.map(a=><label className="intent-choice" key={a.id}>
        <input type="checkbox" checked={ids.includes(a.id)} onChange={e=>setIds(e.target.checked?[...ids,a.id]:ids.filter(id=>id!==a.id))}/>
        {a.title||'待填写标题'}
      </label>)}</div>
      <small>未勾选的文章将单独保留。合并后默认沿用首篇的{readers.length>1?'主读者、':''}类型和优先级。</small>
    </fieldset>
    {draft?<div className="plan-fields">
      <label>文章标题<input maxLength={200} value={draft.title} onChange={e=>edit('title',e.target.value)}/></label>
      <ReaderChoice readers={readers} value={draft.readerId} change={v=>edit('readerId',v)}/>
      <KeywordFields value={draft.keywords} change={v=>edit('keywords',v)}/>
      {fit?.verified&&<small>{fit.product?'关联产品 · '+fit.product.title:'选题依据 · '+fit.reason} · {fit.site.reason}</small>}
      <label>搜索意图<textarea rows={2} value={draft.intent} onChange={e=>edit('intent',e.target.value)}/></label>
      {issue&&<UIFeedback tone="error">{issue}</UIFeedback>}
    </div>:<p role="status">请至少选择两篇。</p>}
    <footer><small aria-live="polite">{joined&&sources.length+'篇合为1篇 · '+words.length+'个关键词'}</small>
      <div className="plan-tools"><button type="button" onClick={cancel}>取消</button>
        <button type="button" className="launch-primary" disabled={!joined||!!issue}
          onClick={()=>{if(joined&&!issue)confirm(joined,ids);}}>确认合并</button>
      </div>
    </footer>
  </dialog>;
}
