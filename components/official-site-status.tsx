'use client';
import {useRef,useState} from 'react';

type Inventory={required?:{url:string,state:string,message?:string}[],total:number,counts:{state:string,count:number}[],rows:{url:string,state:string,message?:string}[],hasMore:boolean};
export function OfficialSiteStatus({sourceId}:{sourceId:string}){
 const [url,setUrl]=useState(''),[state,setState]=useState(''),[page,setPage]=useState(1);
 const [data,setData]=useState<Inventory|null>(null),[error,setError]=useState('');
 const current=useRef(0);
 async function load(filter='',number=1,address=''){
  const id=++current.current;
  try{
   const params=new URLSearchParams({source:sourceId,url:address,state:filter,page:String(number)});
   const response=await fetch('/api/studio/insightsSiteStatus?'+params);
   const result=await response.json() as Inventory & {error?:string};
   if(id!==current.current)return;
   if(!response.ok)throw Error(result.error||'读取采集记录失败');
   setData(result);setPage(number);setState(filter);setError('');
  }catch(e){if(id===current.current)setError(e instanceof Error?e.message:'读取失败');}
 }
 return <details onToggle={e=>{if(e.currentTarget.open)void load();}}>
  <summary>查看官网采集记录</summary>
  <label className="field"><span>原文网址</span><input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="粘贴官网原文链接"/></label>
  <button type="button" onClick={()=>load('',1,url)}>查询网址</button>
  {error&&<p role="alert">{error}</p>}
  {data&&<><p>库内共{data.total}篇</p>{!!data.required?.length&&<details><summary>1688采集清单 · 已入库{data.required.filter(row=>row.state==='已入库').length}/{data.required.length}页</summary><ul>{data.required.map(row=><li key={row.url}><a href={row.url} style={{overflowWrap:'anywhere'}} target="_blank" rel="noreferrer">{row.url}</a> · {row.state}{row.message&&' · '+row.message}</li>)}</ul></details>}<div className="actions">{data.counts.map(group=><button type="button" key={group.state} onClick={()=>{setUrl('');void load(group.state);}}>{group.state} {group.count}</button>)}</div>
  <ul>{data.rows.map(row=><li key={row.url}><a href={row.url} target="_blank" rel="noreferrer" style={{overflowWrap:'anywhere'}}>{row.url}</a> · {row.state}{row.message&&' · '+row.message}</li>)}</ul>
  {page>1&&<button type="button" onClick={()=>load(state,page-1)}>上一页</button>}
  {data.hasMore&&<button type="button" onClick={()=>load(state,page+1)}>下一页</button>}</>}
 </details>;
}
