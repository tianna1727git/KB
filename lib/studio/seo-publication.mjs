import {official} from './site-review.mjs';

const text=value=>typeof value==='string'?value.trim():'';
const origin='https://www.payoneer.cn';
const validSlug=value=>value.length<=200&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

// The campaign may contain several articles. Only this page's terms belong in its metadata.
export function publicationKeywords(task){
  const terms=[text(task.writingBrief?.seo?.coreKeyword)||text(task.keyword),
    ...(Array.isArray(task.secondaryKeywords)?task.secondaryKeywords:[])];
  const seen=new Set();
  return terms.map(text).filter(term=>{
    const key=term.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  }).slice(0,20);
}

// A section is an editorial label, not a URL fragment. Only use known article
// routes; never turn a product link, reference site or model-supplied path into a URL.
const blog={name:'官网博客',directory:'/blogs/',section:/行业分析|行业洞察|行业趋势|跨境趋势|引领者观|外汇前瞻|跨境收付/};
// Academy articles use platform-specific paths, not a generic /academy/ path.
const academy=[
  {name:'亚马逊',directory:'/amazon/',section:/亚马逊|\bamazon\b/i},
  {name:'TikTok Shop',directory:'/tiktok-shop/',section:/\btik[ -]?tok[ -]?shop\b/i},
  {name:'美客多',directory:'/mercado-libre/',section:/美客多|\bmercado[ -]?libre\b/i},
];
const routes=[
  blog,...academy,
  {name:'产品指南',directory:'/product-guides/',section:/产品(?:操作|使用)?指南|产品教程|product[- ]guides/i},
  {name:'客户案例',directory:'/customer-stories/',section:/客户案例|客户故事|customer[- ]stories/i},
  {name:'媒体中心',directory:'/media-center/',section:/媒体中心|media[- ]center/i},
];
function suggestedRoute(section,keyword){
  if(/^(?:官网)?(?:博客|博客文章|blogs?)(?:$|\s*[·:：/])/i.test(section))return blog;
  const matches=routes.filter(row=>row.section.test(section));
  if(matches.length)return matches.length===1?matches[0]:null;
  if(!section||/^(?:跨境电商|电商)?学院$/.test(section)){
    const platforms=academy.filter(row=>row.section.test(keyword));
    if(platforms.length>1)return null;
    if(platforms.length&&(section||keyword.search(platforms[0].section)===0))return platforms[0];
  }
  return section?null:blog;
}

export function publicationPath(task,rawSlug=task.slug){
  const brief=task.writingBrief||{},seo=brief.seo||{};
  const plan=brief.plannedArticle||task.plannedArticle||{};
  const section=text(brief.section)||text(plan.section);
  const mode=seo.mode||plan.operation||plan.placement?.mode;
  const original=seo.original?.url||plan.originalPage||plan.placement?.url;
  if(mode==='优化'||mode==='保留'||(!mode&&original)){
    const url=official(original);
    const path=url&&new URL(url).pathname.replace(/\/+$/,'');
    if(!path||routes.some(row=>row.directory===path+'/'))return {existing:true,section,directory:'',url:'',slug:'',note:'请先核实原文网址，避免重复建页。'};
    const directory=path.slice(0,path.lastIndexOf('/')+1);
    return {existing:true,section,directory,url,slug:path.slice(directory.length),note:'沿用原文网址，不新建页面。'};
  }
  const route=suggestedRoute(section,text(seo.coreKeyword)||text(task.keyword));
  const slug=text(rawSlug);
  const directory=route?.directory||'';
  const url=directory&&validSlug(slug)?origin+directory+slug+(directory===blog.directory?'':'/'):'';
  const note=!directory?'未匹配到唯一的官网目录，请核对栏目与平台。':
    !url?'请用小写英文字母、数字和连字符填写网址标识。':
      (academy.includes(route)&&!route.section.test(section)?'根据主关键词建议收录到'+route.name+'栏目。':
        !section?'未指定栏目，暂按官网博客推荐。':'')+'发布前请在 CMS 核对目录和网址是否可用。';
  return {existing:false,section:section||route?.name||'',directory,url,slug,note};
}
