'use client';
import {ForecastSettings} from './seo-opportunities';
import {ServiceRow} from './service-row';
import {KeyRound,Search} from 'lucide-react';
import {WorkspaceLoading} from './workspace-loading';
import {PencilSave} from './pencil-save';
import {useEffect,useState} from 'react';

const slots=[['baidupc_keywordtop50','百度PC前50名'],['longkeyword','百度长尾词挖掘'],['baidutrafficwords','百度流量词']];
type Config={
 revision:number; storageReady:boolean; configured:Record<string,boolean>;
 marketing?:{enabled:boolean;configured:boolean};
};
const endpoint='/api/studio/insightsBaiduSettings';

export function BaiduKeywordSettings(){
 const [config,setConfig]=useState<Config|null>(null),[apiKeys,setApiKeys]=useState<Record<string,string>>({});
 const [enabled,setEnabled]=useState(false),[userName,setUserName]=useState(''),[accessToken,setAccessToken]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setError('');
  try{
   const r=await fetch(endpoint,{cache:'no-store'}),d=await r.json() as Config & {error?:string};
   if(!r.ok)throw Error(d.error||'读取关键词API设置失败');
   setConfig(d);setEnabled(!!d.marketing?.enabled);
  }catch(e){setError(e instanceof Error?e.message:'读取失败');}
 }
 useEffect(()=>{void load();},[]);
 const saved=!!config?.marketing?.configured;
 const usingMarketing=!!config?.marketing?.enabled;
 const locked=busy||!config?.storageReady;
 const count=slots.filter(([slot])=>config?.configured?.[slot]).length;
 const ready=usingMarketing?saved:count===slots.length;
 const status=!config?(error?'读取失败':'读取中'):usingMarketing?(saved?'百度营销API已启用':'待配置'):count+'/3已配置';
 async function save(e:React.FormEvent){
  e.preventDefault();
  if(!config||locked)return;
  setError('');setNotice('');
  const marketing={enabled,userName:enabled?userName.trim():'',accessToken:enabled?accessToken.trim():''};
  if(enabled&&!saved&&(!marketing.userName||!marketing.accessToken)){
   setError('请填写百度营销用户名和访问令牌。');return;
  }
  setBusy(true);
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision:config.revision,apiKeys,marketing})});
   const d=await r.json() as Config & {error?:string};
   if(!r.ok)throw Error(d.error||'保存失败');
   setConfig(d);setEnabled(!!d.marketing?.enabled);setApiKeys({});setUserName('');setAccessToken('');
   setNotice('关键词API配置已保存。');
  }catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{setBusy(false);}
 }
 return <><ServiceRow title="百度关键词" icon={Search} description="拓词和查量可选Chrome插件或API，排名由站长之家提供" ready={ready} status={status}>
  {!config?error?<div role="alert" className="banner error">{error}<button type="button" onClick={load}>重新加载</button></div>:<WorkspaceLoading/>:
   <form onSubmit={save} onChange={()=>{setError('');setNotice('');}}>
    <label className="check-label">
     <input type="checkbox" checked={enabled} disabled={locked} onChange={e=>setEnabled(e.target.checked)}/>
     <strong>启用百度营销·关键词规划师API</strong>
    </label>
    <small>在SEO任务中可选择<a href="/payo-baidu-planner.zip" download>Chrome插件</a>查询，无需百度营销密钥。{enabled?'切换至百度营销API后，可拓词并查询月均搜索量。':'未启用时，站长之家API可用于拓词。'}</small>
    {enabled&&<div className="baidu-api-key-fields">
     <label className="field"><span>百度营销用户名</span>
      <input autoComplete="off" maxLength={256} disabled={locked} required={!saved} value={userName} onChange={e=>setUserName(e.target.value)}
       placeholder={saved?'已配置，留空保留原用户名':'请输入百度推广账户的用户名'}/>
     </label>
     <label className="field"><span>访问令牌（accessToken）</span>
      <input type="password" autoComplete="new-password" maxLength={4096} disabled={locked} required={!saved} value={accessToken} onChange={e=>setAccessToken(e.target.value)}
       placeholder={saved?'已配置，留空保留原令牌':'粘贴百度营销访问令牌'}/>
     </label>
    </div>}
    <div className="baidu-api-key-fields">
     <strong>站长之家</strong>
     {slots.map(([slot,label])=><label className="field" key={slot}>
      <span>{label}密钥{enabled&&slot!=='baidupc_keywordtop50'&&<small>（当前不使用）</small>}</span>
      <input type="password" autoComplete="new-password" maxLength={512} disabled={locked} value={apiKeys[slot]||''}
       onChange={e=>setApiKeys(prev=>({...prev,[slot]:e.target.value}))}
       placeholder={config.configured?.[slot]?'已配置，留空保留原密钥':'粘贴此接口的APIKey'}/>
     </label>)}
     <button className="primary" type="submit" disabled={locked}><PencilSave/>{busy?'保存中…':'保存API配置'}</button>
    </div>
    {!config.storageReady&&<p className="banner error">安全存储未配置，暂不能保存API配置。</p>}
    {error&&<p className="banner error" role="alert">{error}</p>}
    {notice&&<p className="banner" role="status"><KeyRound size={15}/>{notice}</p>}
   </form>}
 </ServiceRow>
 <ServiceRow title="SEO流量预测" icon={Search} description="新Campaign的点击率和访客比例"><PredictionDefaults/></ServiceRow></>;
}

function PredictionDefaults(){
 const [value,set]=useState<any>(),[error,fail]=useState('');
 async function read(body?:object){
  try{
   fail('');
   const response=await fetch('/api/studio/seoForecastSettings',body?{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}}:{cache:'no-store'});
   const data=await response.json() as any;
   if(!response.ok)throw Error(data.error||'预测设置读取失败');
   set(data);
  }catch(e){fail(e instanceof Error?e.message:'设置请求失败');if(body)throw e}
 }
 useEffect(()=>{void read()},[]);
 return <>{error&&<div role="alert">{error}<button onClick={()=>read()}>重新加载</button></div>}
  {value?<ForecastSettings value={value.settings} onSave={async(settings:any)=>read({settings,revision:value.revision})}/>:!error&&<WorkspaceLoading/>}</>;
}
