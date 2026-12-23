'use client';
import {useEffect,useState} from 'react';
import {Plus,X,ArrowUp} from 'lucide-react';
import {UIFeedback} from './ui-feedback';
import './brand-settings.css';

type Brand={name:string;localName:string;aliases:string;market:string;language:string;sites:string[];revision:number};
const labels={name:'品牌名称',localName:'中文名称',market:'目标市场',language:'内容语言',aliases:'品牌别名'};
export function BrandSettings({request}:{request:(path:string,body?:Brand)=>Promise<any>}){
 const [saved,setSaved]=useState<Brand>(),[draft,setDraft]=useState<Brand>();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[ok,setOk]=useState(false);
 useEffect(()=>{
  let alive=true;
  request('brandSettings').then(data=>{if(alive){setDraft(data);setSaved(data)}}).catch(e=>{if(alive)setError(e.message)});
  return ()=>{alive=false};
 },[request]);
 if(!draft)return error?<UIFeedback tone="error">{error}</UIFeedback>:<p role="status">正在读取品牌设置…</p>;
 function edit(update:Partial<Brand>){setDraft(current=>current&&({...current,...update}));setOk(false);setError('')}
 const dirty=JSON.stringify(saved)!==JSON.stringify(draft);
 return <form className="brand-form" onSubmit={async event=>{
  event.preventDefault();if(!dirty||busy)return;
  setBusy(true);setError('');
  try{const data=await request('brandSettings',draft);setSaved(data);setDraft(data);setOk(true)}
  catch(err){setError(err instanceof Error?err.message:'保存失败')}
  finally{setBusy(false)}
 }}>
  <fieldset disabled={busy}>
   <legend>品牌信息</legend>
   <div className="brand-fields">{(Object.keys(labels) as Array<keyof typeof labels>).map(key=>
    <label key={key}>{labels[key]}<input maxLength={100} required={key!=='aliases'} value={draft[key]} onChange={e=>edit({[key]:e.target.value})}/></label>)}</div>
  </fieldset>
  <fieldset disabled={busy}>
   <legend>品牌官网</legend>
   <p>优先匹配主站产品和服务，补充站用于核对。仅使用所填网址及其子目录，网页采集在 Sources 管理。</p>
   {draft.sites.map((url,i)=><div key={i} className="brand-site">
    <label htmlFor={'site-'+i}>{i?'补充站 '+i:'主站'}</label>
    <input id={'site-'+i} type="url" placeholder="https://" required value={url} onChange={e=>edit({sites:draft.sites.map((v,j)=>i===j?e.target.value:v)})}/>
    {i>0&&<><button type="button" onClick={()=>{const sites=draft.sites.slice();[sites[0],sites[i]]=[sites[i],sites[0]];edit({sites})}}><ArrowUp size={15}/>设为主站</button>
    <button type="button" aria-label={'删除补充站 '+i} onClick={()=>edit({sites:draft.sites.filter((_,j)=>i!==j)})}><X size={16}/></button></>}
   </div>)}
   <button type="button" disabled={draft.sites.length>=8} onClick={()=>edit({sites:[...draft.sites,'']})}><Plus size={16}/>添加官网</button>
  </fieldset>
  {error&&<UIFeedback tone="error">{error}</UIFeedback>}
  {ok&&<UIFeedback tone="success">品牌设置已保存</UIFeedback>}
  <footer><button type="submit" disabled={busy||!dirty}>{busy?'保存中…':'保存更改'}</button>
   {dirty&&<button type="button" disabled={busy} onClick={()=>{setDraft(saved);setError('')}}>取消</button>}</footer>
 </form>;
}
