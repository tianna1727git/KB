import {PRODUCT_REGISTRY} from './organization-policy.mjs';
const cn='https://www.payoneer.cn/', globalCN='https://www.payoneer.com/zh-hans/';
export const defaults={name:'Payoneer',localName:'派安盈',aliases:'Payo、P卡',market:'中国大陆',language:'简体中文',sites:[cn,globalCN],revision:0};

export async function readBrand(db,uid){
 const row=await db.prepare("SELECT payload,revision FROM studio_records WHERE owner=? AND kind='brandSettings' AND id=?").bind(uid,'brand-settings:'+uid).first();
 return row?{...JSON.parse(row.payload),revision:row.revision}:defaults;
}
export async function brandSettings(req,db,{uid,json,fail}){
 if(req.method==='GET')return json(await readBrand(db,uid));
 if(req.method!=='POST')fail('请求方法无效',405);
 const body=await req.json(),data={};
 for(const field of ['name','localName','market','language','aliases']){
  const value=body?.[field];
  if(typeof value!=='string'||value.length>100||(!value.trim()&&field!=='aliases'))fail('请检查品牌信息');
  data[field]=value.trim();
 }
 const sites=body.sites;
 if(!Array.isArray(sites)||!sites.length||sites.length>8)fail('请设置 1 至 8 个官网');
 data.sites=sites.map(s=>{
  let url;
  try{url=new URL(s)}catch{fail('请输入完整的官网网址')}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!url.hostname.includes('.'))fail('请填写不含参数的 HTTPS 官网地址');
  return url.origin+url.pathname.replace(/\/+$/,'')+'/';
 });
 if(new Set(data.sites).size!==sites.length)fail('官网地址重复');
 if(!Number.isSafeInteger(body.revision)||body.revision<0)fail('品牌版本无效');
 const id='brand-settings:'+uid,stamp=new Date().toISOString(),payload=JSON.stringify(data);
 const stmt=body.revision===0?
 db.prepare("INSERT OR IGNORE INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,'brandSettings',?,'saved',1,?,?,?)").bind(id,uid,payload,stamp,stamp):
 db.prepare("UPDATE studio_records SET payload=?,revision=revision+1,updated=? WHERE id=? AND owner=? AND kind='brandSettings' AND revision=?").bind(payload,stamp,id,uid,body.revision);
 if((await stmt.run()).meta.changes!==1)fail('品牌设置已变更，请刷新后重试',409);
 return json({...data,revision:body.revision+1});
}

// First-party navigation snapshot for workspaces without a Sources import.
// Scope it to the exact site; never transfer a local offering to a different market.
// Identifies questions about paying for AI tools, not vendor/card acceptance.
export const aiPayments=/(?:(?:^|[^a-z])(?:ai|openai|chatgpt|claude|token)|人工智能|大模型).{0,18}(?:订阅|扣款|账单|支出|付款|刷卡|支付|付费|费用|绑卡|充值|续费|计费|对账|报销)|(?:支付|付款|订阅|刷卡|绑卡|充值).{0,8}(?:ai平台|ai工具|人工智能|大模型|openai|chatgpt|claude)/i;
const brandAccount=/(?:派安盈|payoneer|^payo)(?:企业|个人|公司)?(?:注册|开户|开通|账户申请|账号申请)|^(?:派安盈|payoneer|payo)$/i;
export const cardAlias=/(?:^|[^a-z])p卡/i;
const navigation=[
 // This page describes the use case, not eligibility for a particular vendor.
 ['commercial-card/subscribe-ai','AI 平台支付',aiPayments],
 ['commercial-card','随心付解决方案',{test:s=>cardAlias.test(s)||/^(?:派安盈|payoneer|payo)随心付$|随心付(?:解决方案|卡|与ai订阅|怎么订阅ai工具)|境外软件订阅|海外软件订阅|payoneercards?/i.test(s)}],
 ['currency-exchange','优汇解决方案',/优汇|换汇|汇兑|汇损|汇率|货币兑换|币种转换|外币兑换/i],
 ['1688','1688跨境直采',/1688.{0,8}(?:直采|付款|支付|跨境采购|采购结算|结算币种|先采后付|采购.{0,4}退款|采购对账|开通资格|账户选型|备货周转)|跨境直采/],
 ['global-pay','全球付款',/全球付款|供应商.{0,4}(?:付款|打款)|支付货款/],
 ['local-payment-service','本地收款账户',/本地收款|电商收款|亚马逊收款|店铺收款/],
 ['payment-request','快速收款请求',/收款请求|请求付款/],
 ['pay-vat','支付VAT税款',/vat.{0,4}(缴|支付|税款)|缴纳增值税/i],
 ['tax-refund','退税服务',/出口退税|退税服务/],
 ['make-a-payment','派安盈账户互转',/账户互转|账号互转/]
];
const norm=value=>String(value||'').normalize('NFKC').replace(/[\s\u200b]/g,'').toLowerCase();
// Reapply the same rules after the trusted index is serialized for the editor.
export function productMatches(product,text){
 const value=norm(text);
 if(!product.title||!value)return false;
 if(product.url===cn&&product.title==='派安盈账户')return brandAccount.test(value);
 const registered=PRODUCT_REGISTRY.find(p=>p.name===product.title);
 if(registered&&product.source)return registered.aliases.some(alias=>value.includes(norm(alias)));
 const known=navigation.find(([slug,title])=>title===product.title&&
   (product.source||String(product.url).split(/[?#]/)[0].replace(/\/?$/,'/')===cn+'product/'+slug+'/'));
 return known?known[2].test(value):value.includes(norm(product.title));
}
export function brandIndex(brand,pages,chunks){
 const entries=[];
 const names=[brand.name,brand.localName,...brand.aliases.split(/[,，、]/)].map(norm).filter(n=>n.length>=2);
 const payo=names.includes('payoneer')||names.includes('派安盈');
 function add(title,url,priority,test,source=''){
  const name=norm(title);
  if(name.length<3||name.length>40)return;
  entries.push({title,url,priority,source,match:test||((text)=>text.includes(name))});
 }
 for(const page of pages){
  let url;
  try{url=new URL(page.url)}catch{continue}
  if(url.username||url.password||url.protocol!=='https:')continue;
  const i=brand.sites.findIndex(s=>url.href.startsWith(s));
  if(i<0||!/(^|\/)(products?|solutions?|services?|marketplace)\//i.test(url.pathname))continue;
  const item=payo&&url.href.startsWith(cn+'product/')&&navigation.find(([slug])=>url.pathname.endsWith('/'+slug+'/')||url.pathname.endsWith('/'+slug));
  const title=item?.[1]||String(page.title||'').split(/[|｜_–—]/)[0].trim();
  add(title,url.href,i,item?(s)=>item[2].test(s):undefined);
 }
 for(const c of chunks){
  const title=String(c.title||'').trim();
  const text=norm(title+' '+String(c.body||c.excerpt||'').slice(0,1000));
  if(!names.some(n=>text.includes(n)))continue;
  const label=title.split(/[|｜_：:]/).find(s=>/解决方案$|服务$|账户$|收款请求$/.test(s.trim()));
  if(label)add(label.trim(),'',99,undefined,title);
  // Use a registry alias only when a current, branded knowledge source
  // actually names the product. A generic keyword alone isn't evidence.
  if(payo&&title)for(const product of PRODUCT_REGISTRY){
   if(!text.includes(norm(product.name)))continue;
   add(product.name,'',99,value=>product.aliases.some(alias=>value.includes(norm(alias))),title);
  }
 }
 if(payo){
  const i=brand.sites.indexOf(cn);
  if(i>=0)add('派安盈账户',cn,i,s=>brandAccount.test(s));
  if(i>=0)for(const [slug,title,re] of navigation)add(title,cn+'product/'+slug+'/',i,s=>re.test(s));
  for(const [slug,title,re] of navigation){
   const chunk=chunks.find(c=>{
    const body=norm(c.title+' '+(c.body||c.excerpt||'').slice(0,1000));
    return body.includes(norm(title))&&names.some(n=>body.includes(n));
   });
   if(chunk)add(title,'',99,s=>re.test(s),chunk.title);
  }
 }
 return entries.sort((a,b)=>a.priority-b.priority);
}
export function matchBrand(report,index){
 for(const group of report?.keywordClusters||[]){
  const terms=[group.coreKeyword,...(group.relatedKeywords||[])];
  const choices=index.map(({match,...entry})=>({...entry,terms:terms.filter(t=>match(norm(t))),named:match(norm(group.name))}))
   .filter(x=>x.named||x.terms.length)
   .sort((a,b)=>Number(b.named)-Number(a.named)||a.priority-b.priority||b.terms.length-a.terms.length);
  // Retain one result per product and source tier until term grades are known.
  const seen=new Set();
  group.brandMatches=choices.filter(x=>{
   const id=norm(x.title)+':'+x.priority;
   if(seen.has(id))return false;
   seen.add(id);
   return true;
  }).slice(0,24);
  group.brandMatch=group.brandMatches[0]||null;
 }
}
