'use client';
import {useEffect, useId, useRef, useState} from 'react';
import {ChevronDown, X} from 'lucide-react';
import {KnowledgeAgentDialog} from './knowledge-agent-dialog';
import {QualityBands} from './editorial-audit';
import {DIMENSIONS as dimensions} from '../lib/studio/editorial-defaults.mjs';
import {SEO_QUALITY} from '../lib/studio/seo-quality.mjs';
import './editorial-profile.css';

export const channels = ['seo', 'geo'] as const;
export const roles = ['research', 'writer', 'checker'] as const;
export const roleNames = {research:'研究策划', writer:'内容写作', checker:'内容审核'};
export type AgentSelection = {channel:typeof channels[number], role:typeof roles[number]};
export const descriptions = {
  seo: {
    research:'结合栏目定位、目标读者和搜索意图，确定关键词、选题与稿型。',
    writer:'根据栏目和读者需求撰写官网文章，交稿前按八项标准自检并修正。',
    checker:'独立评估文章质量，逐项说明得分依据，核对标题承诺、稿型与合规要求。',
  },
  geo: {
    research:'拆解目标提示词，分析已引用的内容，规划系列和发布渠道。',
    writer:'直接回答本篇问题，按渠道要求组织答案和引用。',
    checker:'检查问题覆盖、品牌提及、引用依据和渠道要求。',
  },
};
const layers = {general:'通用规则',brand:'Payo专属规则'};
type Layer = keyof typeof layers;
type Rules = Record<Layer,string[]>;
type Profile = Rules & {
  revision:number;
  defaults:Rules;
  rubrics?:{genre:string,general:string,brand:string}[];
};
const endpoint = '/api/studio/editorialProfile';
const sections:Layer[] = ['general','brand'];
const isComplete = (profile:Rules) => sections.every(key => Array.isArray(profile?.[key])
  && profile[key].length===dimensions.length && profile[key].every(line=>typeof line==='string'));

function firstLine(text:string) {
  const sentence = text.trim().split(/[。；\n]/,1)[0];
  return sentence.length>42 ? sentence.slice(0,42)+'…' : sentence || '请补充规则';
}

function Rubrics({items}:{items:NonNullable<Profile['rubrics']>}) {
  return <section aria-label="策划、写作与审核共用验收标准">
    <h3>SEO 内容质量评分</h3>
    <p>写作 Agent 逐项自检并修正。审核 Agent 独立阅读本版文稿，给出各项得分和依据。</p>
    <details className="rule-row">
      <summary><strong>评分标准与分值</strong><span>八项 · 100 分</span><ChevronDown aria-hidden size={16}/></summary>
      <dl className="audit-list">
        {SEO_QUALITY.map(({id,name,max,criteria})=><div key={id}>
          <dt>{name}</dt><dd><b>{max} 分</b><span>{criteria}</span></dd>
        </div>)}
      </dl>
    </details>
    <details className="rule-row">
      <summary><strong>分数与审核结果</strong><ChevronDown aria-hidden size={16}/></summary>
      <QualityBands/>
    </details>
    <h3>标题承诺清单</h3>
    <p>策划列出标题承诺和验收要求，写作标明正文位置与依据，审核独立核对。同一项承诺只列一次。</p>
    <p>判定为已兑现、部分兑现、缺失或证据不适用。材料不足时标注待核验。</p>
    <h3>稿型验收标准</h3>
    <p>按本篇要解决的问题选择主稿型。同一栏目可以采用不同稿型，专属标准只核对与本文相关的内容。</p>
    {items.map(item=><details className="rule-row" key={item.genre}>
      <summary><strong>{item.genre}</strong><ChevronDown aria-hidden size={16}/></summary>
      <div className="rule-body"><b>通用标准</b><p>{item.general}</p><b>Payo专属标准</b><p>{item.brand}</p></div>
    </details>)}
  </section>;
}

export function EditorialProfileDialog({channel,role,onClose}:AgentSelection & {onClose:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const heading = useId();
  const [profile,setProfile] = useState<Profile|null>(null);
  const [draft,setDraft] = useState<Rules|null>(null);
  const [tab,setTab] = useState<Layer|'rubrics'>('general');
  const [reload,setReload] = useState(0);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState(false);
  const [conflict,setConflict] = useState(false);
  const [legacy,setLegacy] = useState(false);
  const dirty = sections.some(key=>draft?.[key].some((text,i)=>text!==profile?.[key][i]));
  const missing = sections.find(key=>draft?.[key].some(text=>!text.trim()));
  const rubrics = channel==='seo' ? profile?.rubrics : undefined;

  useEffect(()=>{
    dialog.current?.showModal();
    const controller = new AbortController();
    async function load() {
      const response = await fetch(endpoint+'?'+new URLSearchParams({channel,role}),{signal:controller.signal,cache:'no-store'});
      const result = await response.json() as Profile & {error?:string};
      if (!response.ok || !isComplete(result) || !isComplete(result.defaults)) throw Error(result.error||'暂时无法读取规则，请重试。');
      if (!controller.signal.aborted) {
        setProfile(result);
        setDraft({general:result.general,brand:result.brand});
      }
    }
    load().catch(e=>{if(!controller.signal.aborted)setError(e.message || '暂时无法读取规则，请重试。');});
    return ()=>controller.abort();
  },[channel,role,reload]);

  function mayDiscard() {
    return !saving && (!dirty || window.confirm('还有未保存的规则，确定放弃这些修改吗？'));
  }
  function refresh() {
    if(!mayDiscard())return;
    setError('');setProfile(null);setDraft(null);setSaved(false);setConflict(false);setTab('general');setReload(n=>n+1);
  }
  function edit(layer:Layer,index:number,value:string) {
    if(!draft)return;
    setDraft({...draft,[layer]:draft[layer].map((text,i)=>i===index?value:text)});
    setSaved(false);
    if(!conflict)setError('');
  }
  async function save() {
    if(!draft||!profile||saving||!dirty||missing||conflict)return;
    setSaving(true);setError('');
    try {
      const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({channel,role,revision:profile.revision,...draft})});
      if(response.status===409){
        setConflict(true);
        throw Error('其他窗口已更新规则。请先复制需要保留的修改，再读取最新版本。');
      }
      const result = await response.json() as Profile & {error?:string};
      if(!response.ok||!isComplete(result))throw Error(result.error||'未能保存规则，请重试。');
      setProfile({...profile,...result});
      setDraft({general:result.general,brand:result.brand});
      setSaved(true);
    } catch(e) {
      setError(e instanceof Error?e.message:'未能保存规则，请重试。');
    } finally {setSaving(false);}
  }
  return <dialog ref={dialog} className="editorial-profile" data-channel={channel} aria-labelledby={heading}
    onCancel={e=>{if(e.target===e.currentTarget&&!mayDiscard())e.preventDefault();}} onClose={e=>{if(e.target===e.currentTarget)onClose();}}>
    <header>
      <div><h2 id={heading}>{channel.toUpperCase()}{roleNames[role]}Agent</h2><p>{descriptions[channel][role]}</p></div>
      <button type="button" className="profile-close" aria-label="关闭" disabled={saving} onClick={()=>{if(mayDiscard())dialog.current?.close();}}><X size={18}/></button>
    </header>
    {profile&&draft?<><div className="profile-tabs" role="group" aria-label="规则分组">
      {sections.map(key=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>{setTab(key);if(scrollArea.current)scrollArea.current.scrollTop=0;}}>
        {layers[key]}{draft[key].some((text,i)=>text!==profile[key][i])&&<span aria-label="有修改"> •</span>}
      </button>)}
      {!!rubrics?.length&&<button type="button" aria-pressed={tab==='rubrics'} onClick={()=>{setTab('rubrics');if(scrollArea.current)scrollArea.current.scrollTop=0;}}>共用验收标准</button>}
    </div>
    <div className="profile-scroll" ref={scrollArea} key={tab}>
      {tab==='rubrics'?<Rubrics items={rubrics||[]}/>:<>
        <p className="profile-tip">{channel==='seo'
          ? tab==='general'?'通用规则与Payo专属规则同时生效。展开可编辑，保存后只影响当前Agent。':'根据栏目、读者、搜索意图和稿型补充通用规则。只在文章涉及相应业务时核对产品条件。'
          : tab==='general'?'展开任一项查看和编辑。修改只应用于当前Agent。':'这些规则与通用规则一起使用，补充Payo的业务和品牌要求。'}</p>
        {dimensions.map((label,i)=><details key={label} className="rule-row">
          <summary>
            <strong>{label}{profile[tab][i]!==draft[tab][i]&&<span aria-label="已修改"> •</span>}</strong>
            <span>{firstLine(draft[tab][i])}</span><ChevronDown aria-hidden size={16}/>
          </summary>
          <div className="rule-body">
            <textarea aria-label={layers[tab]+'：'+label} rows={channel==='seo'?7:5} maxLength={1200} readOnly={saving} value={draft[tab][i]}
              aria-invalid={!draft[tab][i].trim()} onChange={e=>edit(tab,i,e.target.value)}/>
            {channel==='seo'&&draft[tab][i]!==profile.defaults[tab][i]&&<details className="rule-default">
              <summary>查看本项默认规则</summary>
              <p>{profile.defaults[tab][i]}</p>
            </details>}
            <div className="profile-actions"><small>{draft[tab][i].length}/1200</small>
              {channel==='seo'&&profile[tab][i]!==draft[tab][i]&&profile[tab][i]!==profile.defaults[tab][i]&&
                <button type="button" className="text-btn" disabled={saving} onClick={()=>edit(tab,i,profile[tab][i])}>撤销本项修改</button>}
              <button type="button" className="text-btn" disabled={saving||draft[tab][i]===profile.defaults[tab][i]} onClick={()=>edit(tab,i,profile.defaults[tab][i])}>恢复本项默认值</button>
            </div>
          </div>
        </details>)}
        {channel==='seo'&&role==='research'&&<details className="profile-legacy">
          <summary>高级设置</summary><p>历史自定义规则会继续参与关键词筛选。</p>
          <button type="button" aria-haspopup="dialog" disabled={saving} onClick={()=>setLegacy(true)}>历史自定义规则</button>
        </details>}
      </>}
    </div></>:<div className="profile-scroll">{!error&&<p role="status">正在读取规则…</p>}</div>}
    <footer>
      {error?<span role="alert">{error}</span>:<span role="status">{missing?layers[missing]+'的“'+dimensions[draft![missing].findIndex(text=>!text.trim())]+'”不能为空。':saved?'已保存，下次执行时生效。':dirty?'有未保存的修改':profile?.revision?'版本'+profile.revision:profile?'当前为默认版本':''}</span>}
      {(conflict||(!profile&&error))?<button type="button" onClick={refresh}>{conflict?'读取最新版本':'重新加载'}</button>:
        profile&&<button type="button" className="primary" disabled={!dirty||!!missing||saving} onClick={save}>{saving?'正在保存…':'保存规则'}</button>}
    </footer>
    {legacy&&<KnowledgeAgentDialog research onClose={()=>setLegacy(false)}/>}
  </dialog>;
}
