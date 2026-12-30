import {knowledgeSteps} from './help-knowledge.mjs';
import {seoSteps,geoSteps} from './help-campaign.mjs';

// Hints supplied by individual screens may include a space at a Chinese/Latin
// boundary. Preserve phrases such as "Saved Insights" and "GitHub Copilot".
export function compactGuideText(value){
  return value.replace(/(?<=\p{Script=Han})[ \t\u00a0\u3000]+(?=[\p{Script=Latin}\p{N}⌘])|(?<=[\p{Script=Latin}\p{N}])[ \t\u00a0\u3000]+(?=\p{Script=Han})/gu,'');
}

const launch={id:'launch',label:'创建任务',text:'点击Let’s Inna，选择任务类型。'};
const finish=[
  {id:'article-write',label:'生成初稿',text:'在这里查看写作进度。生成后请通读正文，核对引用和适用条件。'},
  {id:'article-review',label:'人工审核',text:'检查全文、引用和待补项，确认无误后再勾选审核。'},
  {id:'article-done',label:'文稿已通过审核',text:'文章已审核，可按需导出或进入发布流程。'},
];
const files={id:'files',label:'打开Files',text:'从Files进入资料库，查看或添加原始资料。'};
export const guides={
  intro:{title:'认识Innatia',article:'start',steps:[files,
    {id:'chunks',label:'查看Chunks',text:'原始资料整理后会生成知识切片。打开Chunks看看。'},
    {id:'calendar',label:'打开Calendar',text:'进入Calendar，查看内容排期和写作进度。'},
    {id:'home',label:'回到工作台',text:'点击Inna回到首页，继续已有任务或创建新任务。'},
    {id:'intro-done',label:'熟悉工作台',text:'之后可以从这里创建任务，也可以在Help Center重新开启指引。'}]},
  knowledge:{title:'建立我的知识库',article:'upload',steps:[files,...knowledgeSteps]},
  seo:{title:'创建第一篇SEO文章',article:'seo-start',steps:[launch,...seoSteps,...finish]},
  geo:{title:'创建第一篇GEO文章',article:'geo-start',steps:[launch,...geoSteps,...finish]},
};

export const guideNames=Object.keys(guides);
export function guideStorageKey(userId){
  return 'inna-guide:v1:'+encodeURIComponent(userId);
}

// Only stable step names are stored. Never serialize drafts, sources, queries or DOM.
export function restoreGuide(raw){
  const initial={active:'welcome',records:{}};
  if(!raw)return initial;
  try{
    const saved=JSON.parse(raw);
    const records={};
    for(const name of guideNames){
      const record=saved?.records?.[name];
      if(!guides[name].steps.some(s=>s.id===record?.step))continue;
      if(['paused','skipped','done'].includes(record.status))
        records[name]={step:record.step,status:record.status};
    }
    const active=guideNames.includes(saved?.active)&&records[saved.active]?.status==='paused'?saved.active:'';
    return {active,records};
  }catch{return initial;}
}
export function changeGuide(state,name,command,step=''){
  if(!guideNames.includes(name))return state;
  const steps=guides[name].steps;
  const current=state.records[name];
  const first=steps[0].id;
  const status=command==='skip'?'skipped':command==='finish'?'done':'paused';
  const active=command==='start'||command==='resume'||command==='visit'?name:'';
  let next=current?.step||first;
  if(command==='start')next=first;
  if(command==='visit'||command==='finish'){
    if(state.active!==name)return state;
    const position=steps.findIndex(s=>s.id===step);
    if(position<0||command==='finish'&&position!==steps.length-1)return state;
    // Navigation back to a form does not discard subsequent progress.
    if(position>=steps.findIndex(s=>s.id===next))next=step;
  }
  if(state.active===active&&current?.step===next&&current.status===status)return state;
  return {active,records:{...state.records,[name]:{step:next,status}}};
}

// Resolve against rendered controls, including optional paths such as manual volume import.
export function guideTarget(name,saved,view,taskType,visible){
  if(name==='welcome'){
    if(view==='content'&&visible.includes('launch'))return {target:'launch',text:'从这里创建第一个任务。',step:''};
    return null;
  }
  if(!guideNames.includes(name))return null;
  const steps=guides[name].steps;
  const index=steps.findIndex(s=>s.id===saved);
  const fallback=(target,text)=>visible.includes(target)?{target,text,step:''}:null;
  const point=(step,target=step)=>({target,step,text:steps.find(s=>s.id===step).text});
  if(name==='intro'){
    if(view==='content'&&(saved==='home'||saved==='intro-done')&&visible.includes('launch'))return point('intro-done','launch');
    const target=steps[Math.max(0,index)].id;
    const onPage={files:'library',chunks:'knowledge',calendar:'calendar'};
    const goal=onPage[target]===view?steps[index+1].id:target;
    if(goal==='home'&&view==='content')return null;
    return visible.includes(goal)?point(goal):fallback('home','返回Inna继续认识工作台。');
  }
  const matches=steps.map(s=>s.id).filter(id=>visible.includes(id)&&
    (!id.startsWith('article-')||String(taskType??'').toLowerCase()===name));
  const match=matches.at(-1);
  if(name==='knowledge'){
    if(match==='kb-upload'&&index>=steps.findIndex(s=>s.id==='kb-open')&&visible.includes('kb-find'))return fallback('kb-find','搜索之前的资料，打开文件继续整理。');
    if(match==='files'&&index>1)return fallback('files','回到Files，打开之前的资料继续整理。');
    return match?point(match):null;
  }
  if(match==='seo-campaign'&&index>=steps.findIndex(s=>s.id==='seo-keywords')&&visible.includes('seo-saved'))
    return fallback('seo-saved','打开已保存的关键词研究，继续分析或规划。');
  if(match&&match!=='launch')return point(match);
  if(visible.includes('busy'))return null;
  if(index>=steps.findIndex(s=>s.id===name+'-schedule')){
    if(view==='calendar'&&visible.includes('series'))return fallback('series','打开之前的内容系列，继续确认排期或查看写作任务。');
    if(view==='calendar')return fallback('home','回到Inna，从任务列表打开对应的排期或文稿。');
    return fallback('calendar','在Calendar中打开对应的系列或写作任务，接着上次的进度。');
  }
  if(match==='launch'&&index>1)return fallback('launch',name==='seo'?'打开SEO，可新建任务或从Saved Insights继续已保存的研究。':'选择GEO，继续研究你的问题。');
  return match?point(match):fallback('home','先回到Inna首页，再创建任务。');
}
