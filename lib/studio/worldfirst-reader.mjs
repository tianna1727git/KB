import pages from './worldfirst-1688-snapshot.json' with {type:'json'};
import {requiredSiteURLs} from './official-site.mjs';

const domain='https://www.worldfirst.com.cn';
const normalize=url=>url?.replace(/\/index\.html$|\/$/,'');
export function addWorldFirstPages(matches,inventory,sources){
 const available=new Map();
 for(const source of sources){
  if(!source.enabled||source.type!=='website')continue;
  for(const url of requiredSiteURLs(source))available.set(url,source);
 }
 const relevant=pages.filter(page=>available.has(domain+page.path));
 const keys=new Set(relevant.map(page=>normalize(domain+page.path)));
 const saved=new Map(inventory.filter(row=>keys.has(normalize(row.url))&&row.content?.trim()).map(row=>[normalize(row.url),row]));
 const entries=relevant.map(page=>{
  const url=domain+page.path,source=available.get(url);
  const fresh=saved.get(normalize(url));
  if(fresh)return {...fresh,matched:['1688']};
  return {id:'worldfirst:'+page.path,title:page.title,url,sourceId:source.id,sourceName:source.name,sourceType:'website',publishedAt:page.publishedAt,content:page.content,matched:['1688'],snapshotDate:'2026-12-11'};
 });
 return [...entries,...matches.filter(row=>!keys.has(normalize(row.url)))];
}
