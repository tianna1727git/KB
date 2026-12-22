'use client';
import {useEffect,useState} from 'react';
import {Globe,MessagesSquare} from 'lucide-react';
import {ServiceRow} from './service-row';

type Data=Record<string,any>;
type Props={
  service:'aidso'|'mangyun'; request:(path:string,body?:Data)=>Promise<Data>;
  initialOpen?:boolean; onReturn?:()=>void;
};
export function ResearchService({service,request,initialOpen,onReturn}:Props){
  const geo=service==='aidso';
  const [config,setConfig]=useState<Data>(),[key,setKey]=useState('');
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  async function load(){
    setError('');
    try{setConfig(await request(geo?'geoSettings':'insightsMangyunSettings',geo?{}:undefined));}
    catch(e:any){setError(e.message);}
  }
  useEffect(()=>{void load();},[service]);
  async function save(){
    if(!config||busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const result=geo?await request('geoKey',{token:key.trim()}):
        await request('insightsMangyunSettings',{revision:config.revision||0,apiKey:key.trim()});
      setConfig(geo?{configured:true}:result);
      setNotice(geo?'密钥已保存，当前余额：'+result.total+'积分。':result.message||'曼格云连接成功。');
    }catch(e:any){setError(e.message);}
    finally{setKey('');setBusy(false);}
  }
  const ready=config?.configured;
  return <ServiceRow initialOpen={initialOpen} icon={geo?Globe:MessagesSquare}
    title={geo?'爱搜':'曼格云'} description={geo?'GEO研究与AI平台引用分析':'微信公众号文章采集'}
    ready={ready} status={config?(ready?'已配置':'待配置'):error?'读取失败':'读取中'}>
    {!config&&error&&<button type="button" onClick={load}>重新加载</button>}
    {config&&<form onSubmit={e=>{e.preventDefault();void save();}}>
      <label className="field"><span>{geo?'爱搜密钥':'曼格云API Key'}</span>
        <input type="password" autoComplete="new-password" disabled={busy||config.storageReady===false}
          value={key} onChange={e=>{setKey(e.target.value);setNotice('');setError('');}}
          placeholder={ready?'已保存，输入新密钥可替换':'请输入密钥'}/>
      </label>
      {config.storageReady===false&&<div className="banner error">安全存储未就绪，请联系管理员。</div>}
      <small>{geo?<>验证时仅查询积分余额。<a href="https://geo.aidso.com/setting?type=apiKeyManage" target="_blank" rel="noreferrer">获取密钥</a></>:'首次读取文章信息用于去重，后续采集新文章正文。'}</small>
      <div className="actions">
        <button className="primary" disabled={busy||config.storageReady===false||(!key.trim()&&(geo||!ready))}>{busy?'正在验证…':'验证并保存'}</button>
        {onReturn&&<button type="button" disabled={busy} onClick={onReturn}>返回GEO研究</button>}
      </div>
    </form>}
    {error&&<div role="alert" className="banner error">{error}</div>}
    {notice&&<div role="status" className="banner">{notice}</div>}
  </ServiceRow>;
}
