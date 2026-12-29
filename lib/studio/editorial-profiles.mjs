import {DIMENSIONS, defaultsFor} from './editorial-defaults.mjs';
import {SEO_RUBRICS,SEO_EDITORIAL_VERSION} from './seo-editorial.mjs';

const idFor=(owner,channel,role)=>'editorial:'+channel+':'+role+':'+owner;
function validateLayer(values) {
  if(!Array.isArray(values)||values.length!==DIMENSIONS.length||
    values.some(v=>typeof v!=='string'||!v.trim()||v.length>1200)) throw Error('每层需填写8项规则，每项不超过1200字。');
  return values.map(v=>v.trim());
}

export async function readProfile(db,owner,channel,role){
  const defaults=defaultsFor(channel,role);
  const row=await db.prepare("SELECT revision,payload FROM studio_records WHERE id=? AND owner=? AND kind=?")
    .bind(idFor(owner,channel,role),owner,'editorialProfile').first();
  const {general,brand}=row?JSON.parse(row.payload):defaults;
  return {channel,role,revision:row?.revision||0,general,brand};
}

export async function profileAPI(req,env,{uid,fail,json}){
  const write=req.method==='POST';
  if(!write&&req.method!=='GET')fail('请求方法无效',405);
  let data,defaults,profile;
  try{
    data=write?await req.json():Object.fromEntries(new URL(req.url).searchParams);
    defaults=defaultsFor(data.channel,data.role);
    if(write){
      if(!Number.isSafeInteger(data.revision)||data.revision<0)throw Error('请重新打开规则并核对版本。');
      profile={general:validateLayer(data.general),brand:validateLayer(data.brand)};
    }
  }catch(e){fail(e.message,400);}
  const {channel,role,revision}=data;
  if(write){
    const id=idFor(uid,channel,role),payload=JSON.stringify(profile),time=new Date().toISOString();
    const saved=revision===0
      ?await env.DB.prepare("INSERT OR IGNORE INTO studio_records(id,kind,owner,state,revision,payload,created,updated) VALUES(?,?,?,'active',1,?,?,?)")
        .bind(id,'editorialProfile',uid,payload,time,time).run()
      :await env.DB.prepare("UPDATE studio_records SET payload=?,revision=revision+1,updated=? WHERE id=? AND owner=? AND kind=? AND revision=?")
        .bind(payload,time,id,uid,'editorialProfile',revision).run();
    if(!saved.meta.changes)fail('规则已被更新，请重新打开后核对。',409);
  }
  const value=write?{channel,role,revision:revision+1,...profile}:await readProfile(env.DB,uid,channel,role);
  return json({...value,defaults,dimensions:DIMENSIONS,...(channel==='seo'&&role!=='research'?{rubrics:SEO_RUBRICS,rubricVersion:SEO_EDITORIAL_VERSION}:{})});
}

export function profileRole(stage){
  return stage==='check'?'checker':['write','revise'].includes(stage)?'writer':'research';
}
