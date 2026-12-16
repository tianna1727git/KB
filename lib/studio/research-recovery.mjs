const normalize=term=>term.normalize('NFKC').toLowerCase().replace(/[\s，。？！?！]/g,'');

export function researchGaps(demand){
 const rows=demand?.keywords||[];
 const relevant=rows.filter(row=>['A','B'].includes(row.fit?.grade));
 const metrics=(relevant.length?relevant:rows).flatMap(row=>Object.values(row.metrics||{}))
  .flatMap(metric=>[metric.pcSearchVolume,metric.mobileSearchVolume])
  .filter(value=>value!=null&&String(value).trim()!==''&&Number.isFinite(Number(value)));
 return {total:rows.length,recommended:relevant.length,traffic:!metrics.length?'missing':metrics.some(n=>Number(n)>0)?'positive':'zero',
  limited:rows.length<4||!relevant.length||!metrics.some(n=>Number(n)>0)};
}

// Suggestions are search hypotheses only. Never put them in the provider's results.
export function nextIdeas(keyword,demand,ideas=[],imports=[]){
 const attempts=demand?.expansions||[];
 if(attempts.length>=3)return [];
 const seen=new Set([keyword,...[...(demand?.keywords||[]),...imports,...attempts].map(row=>row.keyword)].map(normalize));
 const broader=[];
 if(researchGaps(demand).limited||attempts.at(-1)?.count===0){
  const root=keyword.replace(/(是什么意思|什么意思|怎么操作|操作流程|流程图|靠谱吗|收费吗|教程|实操|攻略|指南|[？?])+$/g,'').trim();
  if(/直采|采购|进货|货源|1688/.test(root)){
   if(/1688/.test(root))broader.push('1688跨境采购','1688海外采购');
   broader.push('跨境采购','供应商付款','海外采购');
  }else if(/收款|回款|收汇/.test(root))broader.push('跨境收款','海外收款','外贸收款');
  else if(/支付|付款|汇款/.test(root))broader.push('跨境付款','供应商付款','跨境支付');
  else if(/结汇|换汇|汇率/.test(root))broader.push('跨境结算','外贸结汇');
  if(root)broader.push(root);
 }
 // Keep room for a model suggestion when it adds a distinct customer angle.
 const first=broader.splice(0,2);
 const result=[];
 for(const term of [...first,...ideas,...broader]){
  const key=normalize(term);
  if(!key||seen.has(key)||new TextEncoder().encode(term).length>120)continue;
  seen.add(key);
  result.push(term);
  if(result.length===3)break;
 }
 return result;
}

export function lookupIssue(message){
 if(/10006|暂无数据|无匹配数据/.test(message))return 'empty';
 if(/额度|余额|次数不足|欠费|配额|quota/i.test(message))return 'quota';
 if(/配置|密钥|api.?key|授权|权限|HTTP 40[13]/i.test(message))return 'config';
 if(/timeout|timed out|超时/i.test(message))return 'timeout';
 return 'failed';
}
