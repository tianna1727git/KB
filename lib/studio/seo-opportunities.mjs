import {isBrandTerm,isPlatformTerm,outsidePlatforms,platformKeys} from './keyword-parts.mjs';
import {key,invalidCore} from './campaign.mjs';
import {clusterScope} from './cluster-selection.mjs';
import {productMatches} from './brands.mjs';
import {writingQuestion} from './keyword-focus.mjs';
import {assess} from './research-fit.mjs';
import {editorialTask,researchKind,researchLabels} from './research-category.mjs';
import {flowOf} from './transaction-role.mjs';
import {normalizedKeyword} from './seo-keywords.mjs';

// A stale response may carry a measurement for another keyword. Retain
// the snapshot in storage, but don't display it or send it to planning.
export function exactMeasures(row){
  const recorded=row.metrics?.baiduMarketing?.keyword;
  if(!recorded||normalizedKeyword(recorded)===normalizedKeyword(row.keyword))return row;
  const metrics={...row.metrics};
  delete metrics.baiduMarketing;
  return {...row,metrics};
}

export const categoryLabels={brand:'品牌词', product:'产品词', scenario:'业务场景词', industry:'行业热搜词', other:'其他'};
export const defaultSettings={
  brand:{ctr:60,uv:80},product:{ctr:60,uv:80},scenario:{ctr:10,uv:85},
  industry:{ctr:1,uv:75},other:{ctr:1,uv:75}
};

function classify(keyword,brand){
  const word=key(keyword);
  if(isBrandTerm(keyword,brand))return 'brand';
  if(isPlatformTerm(keyword)||/^[a-z][a-z0-9-]+api$/.test(word))return 'industry';
  if(/派安盈|payoneer|(?:^|[^a-z])payo(?![a-z])/.test(word))return 'brand';
  if(/^(aiapi|海外软件|ai设计工具|ai应用开发|deepgramapi|跨境支付|跨境收款|跨境付款|跨境电商|国际支付|外贸收款|跨境电商平台|跨境结算|跨境汇款|海外支付)$/.test(word))return 'industry';
  if(/收款账户|p卡|随心付|全球付款|收款请求|优汇解决方案|跨境收单|速盈收|虚拟信用卡|商业万事达卡|多币种账户/.test(word))return 'product';
  if(/充值|续费|付费|付款|收款|扣款|支付|订阅|刷卡|绑卡|结算|换汇|汇兑|汇损|退税|直采|提现|回款|对账|收单|转账|收汇|结汇|采购|货款|汇款/.test(word))return 'scenario';
  return 'other';
}

// Persisted forecast profiles include separate product rates and legacy
// overrides. A new business label must never recalculate an older forecast.
function categories(keyword,override,scope){
  const legacy=classify(keyword,scope.brand);
  const kind=researchKind(keyword,scope.brand);
  const discovery=scope.clusters[0]?.researchVersion>=3;
  const forecast=!discovery?legacy:kind==='brand'&&legacy==='product'?'product':kind;
  const display=override==='product'?'brand':override==='other'?'industry':override||kind;
  return {category:override||forecast,researchCategory:researchLabels[display],researchKind:display,
    industryOnly:discovery&&kind==='industry'};
}

const validURL=url=>{
  try{
    const parsed=new URL(url);
    return /^https?:$/.test(parsed.protocol)&&!parsed.username&&!parsed.password&&!parsed.port&&parsed.hostname.includes('.')?parsed.href:'';
  }catch{return '';}
};
function position(value){
  const pair=/^([1-5])-(10|[1-9])$/.exec(String(value).trim());
  if(pair)return (Number(pair[1])-1)*10+Number(pair[2]);
  return /^[1-9]\d?$/.test(String(value))&&Number(value)<=50?Number(value):null;
}
// Provider position is "page-index" (10 results/page), not a decimal.
export function snapshotFromSerp(group){
  const results=(group.results||[]).map(item=>({
    url:validURL(item.url),title:String(item.title||'').slice(0,120),rank:position(item.rank)
  })).filter(r=>!!r.url).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
  const match=results.find(r=>/^(?:www\.)?payoneer\.cn$/.test(new URL(r.url).hostname));
  const state=match?.rank?'ranked':match||!results.some(r=>r.rank)?'failed':'outside';
  return {keyword:group.keyword,queriedAt:group.queriedAt||'',state,rank:match?.rank??null,url:match?.url||'',
    results:results.filter(r=>r.rank&&r.rank<=10).map(r=>({...r,url:r.url.length<=600?r.url:''})).slice(0,10)};
}

function terms(report,scope=clusterScope(report.campaign?.topic||report.keyword,report.campaign?.clusters)){
  const seeds=new Set((report.campaign?.seeds||[]).map(key));
  const rows=new Map();
  for(const row of scope.screen([
    ...(report.demand?.keywords||[]),...(report.importedKeywords||[]),
    ...(report.campaign?.seeds||[]).map(keyword=>({keyword})),
    ...scope.clusters.flatMap(c=>c.terms.map(keyword=>({keyword})))
  ])){
    const id=key(row.keyword);
    if(!id||rows.has(id))continue;
    const fit=row.fit||assess(row.keyword,report.audience);
    const researchNote=scope.researchNote(row.keyword);
    rows.set(id,{keyword:row.keyword,seed:seeds.has(id),metrics:exactMeasures(row).metrics,expanded:!!(row.seeds?.length||row.expandedFrom||row.metrics),fit,
      ...(scope.focus?{clusters:scope.names(row),reviewOnly:!!researchNote,researchNote}:{})});
  }
  return rows;
}

function validNumber(value,min,max){
  return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
}

// The browser may update its choices and monthly measures, never provider
// snapshots, computed UVs or terms that weren't in this campaign.
export function normalizeOpportunities(changes,report={}){
  if(!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length||
      Object.keys(changes).some(k=>!['settings','entries'].includes(k)))throw Error('请提交关键词或预测参数');
  const output={};
  if('settings' in changes){
    output.settings={};
    for(const id of Object.keys(defaultSettings)){
      const v=changes.settings?.[id];
      if(!validNumber(v?.ctr,0,100)||!validNumber(v?.uv,0,100))throw Error('点击率与访客比例须为 0–100%');
      output.settings[id]={ctr:v.ctr,uv:v.uv};
    }
  }
  if('entries' in changes){
    const known=terms(report),seen=new Set();
    if(!Array.isArray(changes.entries)||changes.entries.length>known.size)throw Error('请核对关键词数量');
    output.entries=changes.entries.map(entry=>{
      const id=key(entry?.keyword);
      if(!known.has(id)||seen.has(id))throw Error('关键词重复或不属于本次研究');
      seen.add(id);
      const row={keyword:known.get(id).keyword};
      if(normalizedKeyword(entry.keyword)!==normalizedKeyword(row.keyword))
        throw Error('关键词写法与研究记录不一致，请核对空格。');
      if(entry.category!=null){
        if(typeof entry.category!=='string'||!Object.hasOwn(categoryLabels,entry.category))throw Error('请选择有效的关键词分类');
        row.category=entry.category;
      }
      if(entry.selected!=null){
        if(typeof entry.selected!=='boolean')throw Error('请重新勾选关键词');
        row.selected=entry.selected&&!['D','E'].includes(known.get(id).fit.grade);
      }
      for(const field of ['volume','currentUV','clicks','averageRank']){
        if(entry[field]==null)continue;
        if(field==='volume'&&entry.volume==='<5'){row.volume='<5';continue;}
        const rank=field==='averageRank';
        if(!validNumber(entry[field],rank?1:0,rank?1e5:1e12)||(!rank&&!Number.isInteger(entry[field])))
          throw Error(row.keyword+'：排名应至少为 1，月搜索量、点击和 UV 应为非负整数');
        row[field]=entry[field];
      }
      if(row.volume!=null||row.currentUV!=null||row.clicks!=null||row.averageRank!=null){
        if(typeof entry.source!=='string'||!entry.source.trim()||entry.source.length>100)throw Error(row.keyword+'：请填写数据来源');
        if(typeof entry.period!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(entry.period))throw Error(row.keyword+'：请填写数据月份，如 2026-11');
        row.source=entry.source.trim();
        row.period=entry.period;
      }
      return row;
    });
  }
  return output;
}

function estimate(category,setting,rank,volume,clicks,baseline){
  const {ctr,uv}=setting;
  const top=['brand','product'].includes(category)?3:category==='scenario'?10:null;
  const target=top===3?'1–3':top===10?'4–10':'10+';
  const achieved=rank!=null&&top!=null&&rank<=top;
  // A "10+" goal is not specific enough for the difficulty matrix.
  const difficulty=rank==null||!top?null:achieved?1:
    top===3?(rank<=10?1.5:rank<=20?2:rank<=50?3:4):(rank<=20?1.5:rank<=50?2:3);
  const targetClicks=volume==null?null:volume*ctr/100;
  const potential=targetClicks==null?null:targetClicks*uv/100;
  const current=baseline??(clicks==null?null:clicks*uv/100);
  return {target,difficulty,achieved,ctr,uv,
    targetUV:potential==null?null:Math.round(potential),
    forecastClicks:difficulty&&targetClicks!=null?Math.round(targetClicks/difficulty):null,
    forecastUV:difficulty&&potential!=null?Math.round(potential/difficulty):null,
    currentUV:current==null?null:Math.round(current),derivedUV:baseline==null&&clicks!=null,
    gain:difficulty&&potential!=null&&current!=null?Math.round(Math.max(0,potential-current)/difficulty):null};
}

// A seed is a discovery request, not a vote to create a page.
// Volume, business fit, incremental UV, ranking, action and audience: 30/25/20/10/10/5.
function prioritize(r){
 const v=r.volume;
 if(!r.filtered&&!r.reviewOnly&&(writingQuestion(r.keyword)||(r.parentKeyword&&(v==null||v<5))))
  r={...r,planningEligible:false,writingReference:true,researchNote:'可在相关正文或FAQ中回应，不单独规划或预测流量。'};
 if(!r.planningEligible)return {...r,aligned:false,product:undefined,score:0,forecastUV:null,gain:null,forecastClicks:null,targetUV:null,
   achieved:false,target:'',difficulty:null,
   tier:r.filtered?'已过滤':r.industryOnly||r.writingReference||r.category==='brand'||isPlatformTerm(r.keyword)?'仅研究':'需复核',
   reason:r.filtered?r.fit.reason:r.researchNote||'需确认与具体产品或业务场景的关联，暂不计入预计流量。',
   recommended:false,selected:!r.filtered&&r.explicit&&r.selected};
 const direct=r.fit.grade==='A'||r.fit.grade==='B';
 const relevant=direct&&(r.editorial||!!r.product&&r.aligned)&&r.category!=='industry';
 const actionable=r.editorial||/订阅|申请|续费|绑卡|开通|充值|付款|支付|收款|采购|换汇|随心付/.test(r.keyword);
 const rank=r.rank??r.averageRank;
 const volume=v>=500?30:v>=100?24:v>=30?17:v>=5?8:0;
 const gain=r.gain>0?Math.min(20,Math.round(4*Math.log2(1+r.gain))):0;
 const position=r.achieved?0:rank!=null?(rank<=20?10:6):r.state==='outside'?3:0;
 const score=volume+(relevant?(r.fit.grade==='A'?25:21):direct?12:4)+gain+position+
  (actionable?10:0)+(r.fit.audienceMatch?5:0);
 const low=r.belowFive||v!=null&&v<5;
 const recommended=r.core&&relevant&&!r.achieved&&v>=30&&score>=45;
 const tier=low?'低搜索量':v==null?'待验证':r.achieved?'维护':
  v<30?'低搜索量':!relevant?'需复核':recommended?(v>=500?'重点':'优先'):'观察';
 const reason=low?'月均搜索量不足5，建议并入相关内容。':
  v==null?'补充月均搜索量后评估流量机会。':r.achieved?'已达到目标排名，优先维护已有页面。':
  v<30?'适合作为补充问题，结合主词覆盖。':!relevant?'需确认搜索需求能否自然关联产品或服务。':
  '月均搜索量'+v+(r.editorial?'，符合所选读者任务':'，关联'+r.product.title)+(r.gain!=null?'，预计新增月UV'+r.gain:'')+'。';
 if(!r.core)return {...r,tier:low?'低搜索量':r.achieved?'维护':v==null?'待验证':'观察',score,
  reason:low||r.achieved?reason:'适合作为补充问题，按需单独勾选。',recommended:false,selected:r.explicit&&r.selected};
 return {...r,tier,score,reason,recommended,selected:r.explicit?r.selected:recommended};
}

// Match the same reader task at intent ranking and again after title edits.
// A non-product topic cannot be used to endorse a transaction or service.
export function editorialTitle(row,title,campaign){
  if(!row?.editorial||!row.selected||!row.planningEligible||!title||invalidCore(title,campaign)||
     !editorialTask(title)||flowOf(title)!=='unknown'||assess(title).grade==='A'||outsidePlatforms(platformKeys(row.keyword),title))return false;
  const simplify=s=>key(s).replace(/怎么|如何|新手|的|在|做|进行|：|，|、/g,'');
  return simplify(title).includes(simplify(row.keyword));
}

export function opportunityRows(report){
  const data=report.opportunities||{};
  const entries=new Map((data.entries||[]).map(row=>[normalizedKeyword(row.keyword),row]));
  const history=new Map();
  const serp=report.demand?.serp?.results||report.searchResults||[];
  for(const snap of [...serp.map(snapshotFromSerp),...(data.snapshots||[])]){
    const id=normalizedKeyword(snap.keyword);
    if(!history.has(id))history.set(id,new Map());
    history.get(id).set(snap.queriedAt,snap);
  }
  const matches=new Map();
  for(const group of report.keywordClusters||[])for(const match of group.brandMatches||(group.brandMatch?[group.brandMatch]:[])){
    for(const term of match.terms||[]){
      const k=key(term);
      if(!matches.has(k)||match.priority===0)matches.set(k,{title:match.title,url:validURL(match.url)});
    }
  }
  const scope=clusterScope(report.campaign?.topic||report.keyword,report.campaign?.clusters);
  const result=Array.from(terms(report,scope),([id,row])=>{
    const spelling=normalizedKeyword(row.keyword);
    const entry=entries.get(spelling)||{};
    const snapshots=Array.from(history.get(spelling)?.values()||[]).sort((a,b)=>String(b.queriedAt||'').localeCompare(String(a.queriedAt||'')));
    const latest=snapshots[0];
    const state=latest?.state||'missing';
    const rank=state==='ranked'?latest.rank:null;
    const averageRank=entry.averageRank??null;
    // An edit is an override; the immutable API snapshot stays on the keyword.
    const snapshot=row.metrics?.baiduMarketing;
    const automatic=entry.volume==null&&snapshot?.volume!=null;
    const raw=entry.volume??snapshot?.volume;
    const belowFive=raw==='<5';
    const volume=belowFive?null:raw??null,clicks=entry.clicks??null;
    const timestamp=Date.parse(snapshot?.queriedAt);
    const volumePeriod=automatic&&Number.isFinite(timestamp)?
      new Date(timestamp+8*3600000).toISOString().slice(0,7):entry.period;
    const classification=categories(row.keyword,entry.category,scope);
    const {category,industryOnly}=classification;
    const filtered=['D','E'].includes(row.fit.grade);
    const selected=!filtered&&(entry.selected??(row.seed||(!row.clusters&&['A','B'].includes(row.fit.grade))));
    const owners=row.clusters?report.campaign.clusters.filter(c=>c.product&&row.clusters.includes(c.name)):[];
    const owner=owners.find(c=>(c.productTerms??(c.researchVersion>=3?[]:c.terms)).some(t=>key(t)===id))||
      owners.find(c=>c.productTerms||c.researchVersion>=3?productMatches({title:c.product,url:c.url},row.keyword):
        c.terms.some(t=>!scope.researchNote(t)&&key(t).length>=3&&id.includes(key(t))));
    // Discovery provenance alone is not evidence that an expansion fits.
    const editorial=scope.editorial(row);
    const aligned=!editorial&&(!!matches.get(id)||!!owner);
    const basis=rank??(state==='outside'?Infinity:averageRank);
    const planningEligible=!filtered&&!row.reviewOnly&&!industryOnly&&scope.canPlan(row)&&['A','B'].includes(row.fit.grade)&&
      category!=='industry'&&(aligned||row.clusters?.length>0);
    return {...row,...classification,...(scope.focus?{planningEligible}:{}),...(editorial?{editorial}:{}),aligned,belowFive,automatic,volumePeriod,entry,selected,filtered,explicit:typeof entry.selected==='boolean',volume,clicks,
      state,rank,averageRank,url:latest?.url||'',history:snapshots,product:editorial?undefined:matches.get(id)??(aligned&&owner?{title:owner.product,url:validURL(owner.url)}:undefined),
      ...estimate(category,data.settings?.[category]||defaultSettings[category],basis,volume,clicks,entry.currentUV)};
  });
  if(!scope.focus)return result;
  scope.focus.annotate(result);
  const pc=r=>Number(r.metrics?.baidutrafficwords?.pcSearchVolume??r.metrics?.longkeyword?.pcSearchVolume??-1);
  const order=['重点','优先','观察','待验证','维护','低搜索量','仅研究','需复核','已过滤'];
  const orderBySeed=new Map((report.campaign.seeds||[]).map((term,i)=>[key(term),i]));
  const seedIndex=r=>orderBySeed.get(key(r.keyword))??Infinity;
  return result.map(prioritize).sort((a,b)=>Number(b.core)-Number(a.core)||order.indexOf(a.tier)-order.indexOf(b.tier)||
    b.score-a.score||b.volume-a.volume||seedIndex(a)-seedIndex(b)||pc(b)-pc(a));
}
