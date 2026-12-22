'use client';
import {ServiceRow} from './service-row';
import {Search} from 'lucide-react';
import {WorkspaceLoading} from './workspace-loading';
import {PencilSave} from './pencil-save';
import {useEffect,useState} from 'react';
import {KeyRound,} from 'lucide-react';

export function BaiduKeywordSettings(){
 const slots=[['longkeyword','百度长尾词挖掘'],['baidutrafficwords','百度流量词'],['baidupc_keywordtop50','百度PC前50名']];
 const [config,setConfig]=useState<any>(null),[apiKeys,setApiKeys]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){try{const r=await fetch('/api/studio/insightsBaiduSettings',{cache:'no-store'}),d=await r.json() as Record<string,any>;if(!r.ok)throw Error(d.error||'读取关键词 API 设置失败');setConfig(d);}catch(e:any){setError(e.message);}}
 useEffect(()=>{void load();},[]);
 async function save(e:React.FormEvent){e.preventDefault();if(!config||busy)return;setBusy(true);setError('');setNotice('');try{const r=await fetch('/api/studio/insightsBaiduSettings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:config.revision,apiKeys})}),d=await r.json() as Record<string,any>;if(!r.ok)throw Error(d.error||'保存失败');setConfig(d);setApiKeys({});setNotice('三个百度接口的APIKey已分别加密保存，研究策划Agent会按需使用。');}catch(err:any){setError(err.message);}finally{setBusy(false);}}
 const allConfigured=slots.every(([slot])=>config?.configured?.[slot]);
 return <ServiceRow title="百度关键词" icon={Search} description="SEO长尾词、流量词与搜索排名" ready={allConfigured} status={config?slots.filter(([key])=>config.configured?.[key]).length+'/3已配置':error?'读取失败':'读取中'}>
 {!config?error?<div role="alert" className="banner error">{error}<button onClick={load}>重新加载</button></div>:<WorkspaceLoading/>:<form onSubmit={save}><div className="baidu-api-key-fields">{slots.map(([slot,label])=><label className="field" key={slot}><span>{label}密钥{config?.configured?.[slot]&&<small>已配置</small>}</span><input required={!config?.configured?.[slot]} type="password" autoComplete="new-password" maxLength={512} value={apiKeys[slot]||''} onChange={e=>setApiKeys(prev=>({...prev,[slot]:e.target.value}))} placeholder={config?.configured?.[slot]?'已配置；留空保留原密钥':'粘贴此接口的APIKey'}/></label>)}<button className="primary" type="submit" disabled={!config||busy||!config.storageReady}><PencilSave/>{busy?'保存中…':'保存API配置'}</button></div>{!config?.storageReady&&<p className="banner error">安全存储未配置，暂不能保存APIKey。</p>}{error&&<p className="banner error" role="alert">{error}</p>}{notice&&<p className="banner" role="status"><KeyRound size={15}/>{notice}</p>}<small>三个接口分别使用独立密钥。已配置的字段留空即可保留原密钥。</small></form>}</ServiceRow>;
}
