import {key} from './campaign.mjs';
import {BAIDU_ENDPOINTS,baiduWordLength} from './seo-keywords.mjs';

const expansionLimit=50, batchSize=1000;

// Never forward an upstream error string (it can echo the auth header).
async function request(auth,kind,body){
 const userName=auth?.userName?.trim(),accessToken=auth?.accessToken?.trim();
 if(!userName||!accessToken)throw Error('请先配置百度营销账号和访问令牌。');
 let response;
 try{
  response=await fetch(BAIDU_ENDPOINTS[kind],{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
   headers:{'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({header:{userName,accessToken},body})
  });
 }catch{throw Error('百度营销连接失败或超时，请稍后重试。');}
 if(!response.ok)throw Error('百度营销请求失败（HTTP '+response.status+'）。');
 let raw;
 try{raw=await response.json();}catch{throw Error('百度营销返回内容无法读取。');}
 const header=raw?.header;
 if(header&&(header.status!=null&&![0,'0'].includes(header.status)||header.failures?.length)){
  const code=String(header.failures?.[0]?.code??header.status);
  throw Error('百度营销请求被拒绝'+(/^-?\d{1,8}$/.test(code)?'（错误码'+code+'）':'')+'，请检查授权、权限和配额。');
 }
 return raw?.body?.data??raw?.data;
}

const clean=word=>typeof word==='string'&&!/[\x00-\x1f\x7f]/.test(word)?word.trim():'';
export async function expandBaidu(auth,keyword){
 const query=clean(keyword);
 if(!query||new TextEncoder().encode(query).length>64)throw Error('百度营销拓词需要1至64字节的关键词。');
 const data=await request(auth,'expand',{
  query,seedFilter:{device:0,maxNum:expansionLimit,removeDuplicate:false}
 });
 if(!Array.isArray(data))throw Error('百度营销未返回有效的拓词结果。');
 const words=new Map();
 for(const row of data){
  const word=clean(row?.word);
  if(word&&word.length<=80&&!words.has(key(word)))words.set(key(word),{keyword:word});
  if(words.size>=expansionLimit)break;
 }
 return {source:'百度营销·关键词扩展',queriedAt:new Date().toISOString(),keywords:[...words.values()]};
}

function parseVolume(raw){
 const value=typeof raw==='string'?raw.trim():raw;
 if(value==='<5')return value;
 if(typeof value!=='number'&&!(typeof value==='string'&&/^\d+$/.test(value)))return null;
 return Number.isSafeInteger(+value)&&+value>=0&&+value<=1e12?+value:null;
}

// SDK: body.data[].data[]; the developer portal also shows data.data[].
function parseBatch(data,batch,failures){
 const groups=Array.isArray(data)&&data.some(r=>r?.keywordName!=null)?[{data}]:
  Array.isArray(data)?data:[data];
 if(groups.some(group=>!Array.isArray(group?.data)&&!Array.isArray(group?.errorItems)))
  throw Error('百度营销未返回有效的月均搜索量结果。');
 const requested=new Set(batch.map(key)),measured=new Map();
 for(const group of groups){
  if(group.errorItems?.length)failures.add('百度营销部分关键词未能预估。');
  const actual=Array.isArray(group.actualWordList)?new Set(group.actualWordList.map(key)):null;
  for(const row of Array.isArray(group.data)?group.data:[]){
   const id=key(clean(row?.keywordName));
   if(!requested.has(id)||actual&&!actual.has(id))continue;
   const volume=parseVolume(row.averageMonthPv);
   if(volume!=null&&!measured.has(id))measured.set(id,volume);
  }
 }
 return measured;
}

export async function measureBaidu(auth,words){
 const unique=new Map();
 for(const input of words){
  const word=clean(input);
  if(word&&!unique.has(key(word)))unique.set(key(word),word);
 }
 const terms=[...unique.values()].filter(word=>baiduWordLength(word)<=40);
 const volumes=[],failures=new Set();
 for(let i=0;i<terms.length;i+=batchSize){
  const batch=terms.slice(i,i+batchSize);
  try{
   // Campaigns use smart matching, unlike the standalone exact-match report.
   const data=await request(auth,'metrics',{
    bidWordSource:'wordList',device:0,
    keywordList:batch.map(keywordName=>({keywordName,matchType:2,phraseType:3}))
   });
   const measured=parseBatch(data,batch,failures);
   const queriedAt=new Date().toISOString();
   for(const keyword of batch){
    const volume=measured.get(key(keyword));
    if(volume!=null)volumes.push({keyword,volume,queriedAt});
   }
  }catch(error){failures.add(error.message);}
 }
 return {volumes,requested:terms.length,skipped:unique.size-terms.length,
  missing:terms.length-volumes.length,failures:[...failures]};
}
