// Keep the stored query, URLs and English word boundaries intact.
export function seoText(value?:string|null){
  return String(value??'').replace(/(\p{Script=Han})[\p{Zs}\t]+(?=[A-Za-z0-9])|([A-Za-z0-9])[\p{Zs}\t]+(?=\p{Script=Han})/gu,'$1$2');
}

export const noData='/';

export function seoMetric(value?:number|string|null,maximumFractionDigits=2){
  if(value==null||value===''||value==='—'||value===noData)return noData;
  if(typeof value==='string')return value.trim()||noData;
  return Number.isFinite(value)?value.toLocaleString('zh-CN',{maximumFractionDigits}):noData;
}
