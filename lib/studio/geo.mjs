import {encrypt,decrypt,resolveModelEnv} from './model-settings';
import {modelJSON,messages} from './agent.mjs';
import {publicReferenceURL} from './usage-scope.mjs';
import {fetchPublicResource,parsePage,visibleText} from './insights.mjs';

const platforms={DB:'豆包',DP:'DeepSeek',KIMI:'Kimi',TXYB:'腾讯元宝',TYQW:'通义千问',WXYY:'文心一言',BDAI:'百度AI',DYAI:'抖音AI'};
const clean=(value,n=500)=>typeof value==='string'?value.trim().slice(0,n):'';
function array(value){
 if(!value)return [];
 const data=typeof value==='string'?JSON.parse(value):value;
 if(!Array.isArray(data))throw Error('爱搜返回格式异常');
 return data;
}
async function aidso(token,path,body){
 const res=await fetch('https://openapi.aidso.com/geo_api/'+path,{
  method:body?'POST':'GET',headers:{'aidso-token':token,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(18000)
 });
 const data=await res.json().catch(()=>({}));
 const code=res.ok?Number(data.code):res.status;
 if(code!==200||data.data==null)throw Error(({401:'爱搜密钥无效',406:'爱搜积分不足',429:'查询过于频繁，请稍后再试',405:'爱搜参数错误'})[code]||'爱搜请求未成功，请稍后查看');
 return data.data;
}
function result(data){
 const fields=Object.assign({},...array(data.result));
 const refs=new Map();
 for(const q of array(fields.quote)){
  try{
   const url=publicReferenceURL(q.url);
   if(url.length>1500||refs.has(url))continue;
   refs.set(url,{url,domain:new URL(url).hostname,title:clean(q.title,160),snippet:clean(q.snippet,400),site:clean(q.site_name,60)});
  }catch{}
  if(refs.size>=40)break;
 }
 return {answer:clean(fields.context,8000),refs:[...refs.values()],queries:array(fields.search_word).map(v=>clean(v,100)).filter(Boolean).slice(0,12)};
}
function citations(rows){
 const map=new Map();
 for(const row of rows)for(const ref of row.refs||[]){
  if(!map.has(ref.url))map.set(ref.url,{...ref,platforms:[]});
  map.get(ref.url).platforms.push(platforms[row.code]);
 }
 return [...map.values()].sort((a,b)=>b.platforms.length-a.platforms.length);
}
async function sample(ref){
 try{
  const page=await fetchPublicResource(ref.url);
  const article=parsePage(page.body,page.url);
  const main=page.body.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2];
  if(main&&article.content.length>160){
   const headings=[...main.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi)].slice(0,16).map(m=>visibleText(m[1]).slice(0,100));
   return {...ref,mode:'原文节选',headings,text:article.content.slice(0,3200)};
  }
 }catch{}
 return {...ref,mode:ref.snippet?'仅摘要':'仅标题'};
}

export async function geoAPI(action,b,env,{get,save,create,uid,fail,json,selectedSupport}){
 const keyId='aidso:'+uid;
 const settings=await env.DB.prepare("SELECT payload FROM studio_records WHERE id=? AND kind='aidsoKey' AND owner=?").bind(keyId,uid).first();
 if(action==='geoSettings')return json({configured:!!settings});
 if(action==='geoHome'){
  const history=await env.DB.prepare("SELECT id,created,json_extract(payload,'$.prompt') AS prompt FROM studio_records WHERE owner=? AND kind='geoStudy' ORDER BY created DESC LIMIT 50").bind(uid).all();
  return json({configured:!!settings,platforms,history:history.results});
 }
 if(action==='geoKey'){
  const token=clean(b.token,513);
  if(!token||token.length>512||/\s/.test(token))fail('请填写爱搜密钥');
  const encrypted=await encrypt(env,keyId,token);
  const points=await aidso(token,'points');
  if(!Number.isFinite(Number(points.total)))fail('未能确认爱搜积分');
  const time=new Date().toISOString();
  await env.DB.prepare("INSERT INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,'aidsoKey',?,'saved',1,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,revision=revision+1,updated=excluded.updated WHERE owner=excluded.owner AND kind='aidsoKey'").bind(keyId,uid,JSON.stringify(encrypted),time,time).run();
  return json({total:points.total});
 }
 if(!settings)fail('请先设置爱搜密钥');
 const token=await decrypt(env,keyId,JSON.parse(settings.payload));
 const view=study=>json({id:study.id,prompt:study.prompt,rows:study.rows,refs:citations(study.rows),analysis:study.analysis});
 if(action==='geoSubmit'){
  const prompt=clean(b.prompt,201);
  if(!prompt||prompt.length>200||!Array.isArray(b.codes)||!b.codes.length||b.codes.length>8||b.codes.some(c=>typeof c!=='string'||!Object.hasOwn(platforms,c))||new Set(b.codes).size!==b.codes.length)fail('请填写问题并选择平台');
  const rows=b.codes.map(code=>({code,status:'提交中'}));
  const study=await create('geoStudy',{prompt,rows},'saved');
  await Promise.all(rows.map(async row=>{
   try{
    const id=await aidso(token,'task_commit',{prompt,name:row.code,thinking_enabled:0});
    if(!clean(id,200))throw Error();
    Object.assign(row,{reqId:id,status:'处理中'});
   }catch(e){row.status=e.message?.startsWith('爱搜')?e.message:'提交未确认，请在爱搜核对后再试';}
  }));
  return view(await save(study,{rows}));
 }
 const study=await get(b.id,'geoStudy');
 if(action==='geoRead')return view(study);
 if(action==='geoRefresh'){
  const waiting=study.rows.filter(r=>r.reqId&&r.status==='处理中');
  if(!waiting.length)return view(study);
  await Promise.all(waiting.map(async row=>{
   try{
    const data=await aidso(token,'get_result?reqId='+encodeURIComponent(row.reqId));
    delete row.error;
    if(data.status==='SUCCESS')Object.assign(row,result(data),{status:'已完成'});
    else if(data.status!=='ING')row.status='未成功：'+clean(data.status,32);
   }catch(e){row.error=e.message?.startsWith('爱搜')?e.message:'结果暂不可读，请稍后刷新';}
  }));
  return view(await save(study,{rows:study.rows}));
 }
 if(action!=='geoAnalyze')fail('请求无效');
 const evidence=await selectedSupport(study.prompt);
 const refs=citations(study.rows);
 if(!Array.isArray(b.urls)||!b.urls.length||b.urls.length>5||new Set(b.urls).size!==b.urls.length)fail('请选择1至5篇参考内容');
 const chosen=b.urls.map(url=>refs.find(r=>r.url===url));
 if(chosen.some(r=>!r))fail('请选择本次查询返回的引用');
 const samples=await Promise.all(chosen.map(sample));
 const input={prompt:study.prompt,samples,answers:study.rows.filter(r=>r.status==='已完成').map(r=>({platform:platforms[r.code],answer:r.answer.slice(0,2500),queries:r.queries})),
  evidence:evidence.map(({title,excerpt})=>({title,excerpt}))};
 const output=await modelJSON(await resolveModelEnv(env,uid),messages('研究策划 Agent',input,
 '根据本次GEO样本推荐适合派安盈发布中文文章的渠道。仅从官网或样本中的可投稿媒体域名选择，不推荐竞品官网，不承诺收录或声称已确认可投稿。区分AI回答与原文；仅摘要或标题时不可推断全文结构。引用仅学习写法，不用作产品事实；事实只依据evidence。返回JSON：{learning:字符串，概括回答结构、原文结构及关键词，channels:[{channel:官网或样本域名,reason:字符串，结合平台引用与知识切片说明理由, title:文章标题,outline:字符串数组，逐条列出小标题}]，1至3个渠道}'),2800);
 const allowed=new Set(['官网',...samples.map(s=>s.domain)]);
 const channels=[];
 for(const c of array(output.channels)){
  if(!allowed.delete(c?.channel)||!clean(c.title)||!clean(c.reason)||!Array.isArray(c.outline))continue;
  const outline=c.outline.map(v=>clean(v,120)).filter(Boolean).slice(0,12);
  if(outline.length)channels.push({channel:c.channel,title:clean(c.title,180),reason:clean(c.reason),outline});
 }
 if(!channels.length||!clean(output.learning))fail('未生成有效渠道建议，请重试');
 const analysis={id:crypto.randomUUID(),learning:clean(output.learning,1600),channels:channels.slice(0,3),
  samples:samples.map(({url,mode,headings})=>({url,mode,headings})),snapshots:evidence.map(({id,revision,docRevision,usageRevision})=>({id,revision,docRevision,usageRevision}))};
 return view(await save(study,{analysis}));
}
