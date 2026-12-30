// Shared by Settings, writer and reviewer. A model can judge individual rows,
// but cannot choose the weights, overall score, threshold or release decision.
export const QUALITY_VERSION='seo-quality-v1';
export const SEO_QUALITY=[
  {id:'intent',name:'搜索意图满足度',max:20,criteria:'首段直接回答核心问题。读者能按标题和摘要的承诺完成操作、判断或选择，知道适用条件和例外。'},
  {id:'depth',name:'内容专业性与深度',max:20,criteria:'按栏目、读者与稿型解释依据和取舍。步骤有完成标志，比较口径一致，算例可复算，结论经得起反例检验。'},
  {id:'value',name:'信息增量与原创价值',max:15,criteria:'提供有依据的判断方法、实例、清单或新洞察。区别于素材复述，不虚构实测、采访或个人经验。'},
  {id:'evidence',name:'事实准确性与权威性',max:15,criteria:'关键主张有获准引用、可追溯且适用的一手依据。核对地区、主体、日期和数据口径，区分事实、推断与假设。'},
  {id:'page',name:'页面 SEO 优化',max:10,criteria:'标题、H1、摘要与正文主题一致。主关键词或自然等义表达清晰，目录与网址符合栏目；不以固定密度或字数打分。'},
  {id:'readability',name:'内容结构与可读性',max:10,criteria:'小标题有序，段落易扫读，列表、表格与问答按需使用。只补充正文未解答且有依据的常见问题。'},
  {id:'links',name:'内链与用户旅程',max:5,criteria:'在读者需要下一步时，用描述目标的文字自然链接已核实页面。无合适内链时给出可执行的下一步，不凑链接。'},
  {id:'brand',name:'品牌相关性与转化',max:5,criteria:'品牌只在能帮读者解决问题时出现，说明边界。下一步符合读者阶段；无关时不强加产品、交易场景或转化按钮。'}
];
export const QUALITY_BANDS=[
  {min:95,label:'优质样本'},
  {min:90,label:'可交人工终审'},
  {min:85,label:'写作优化'},
  {min:75,label:'针对性重写'},
  {min:0,label:'重新研究与组织'}
];
export const PASS_SCORE=90;
const ids=SEO_QUALITY.map(d=>d.id).join('|');
export const SELF_CHECK_SCHEMA={rows:[{id:ids,status:'通过|已修正|待核实',action:'本版可核对的依据、已完成的改动或具体缺口'}]};
export const SCORE_SCHEMA={rows:[{id:ids,score:'该项得分，0 到对应满分的整数',reason:'用本版原句、章节或具体缺失位置说明判断与扣分原因'}]};

export function qualityInstructions(writer){
  return '\n八维质量标准（'+QUALITY_VERSION+'）：\n'+
    SEO_QUALITY.map(d=>d.id+' · '+d.name+'（'+d.max+'分）：'+d.criteria).join('\n')+
    '\nrows 必须包含八项，每项 id 取上方对应的英文标识，仅返回一次。不得虚构依据。事实错误、缺必要原始依据、引用未授权、品牌或法务违规、未兑现标题、严重排版或链接问题均须阻断。'+
    (writer?
      '在交稿前逐项检查初稿，直接修正有依据可处理的问题，再核对修订后的标题承诺、出处与版式。仅提交修正后的定稿。在 editorial.selfCheck.rows 简记最终结果，已修正要写明改动的位置和结果；缺资料时收窄主张，仍无法解决的标待核实并列入 missing。不要自评分、不要将检查记录或编辑建议放入正文。':
      '只按收到的当前稿件独立评分。在 editorial.quality.rows 逐项给整数分与具体依据；完整且可核实才得满分，有缺口按影响程度扣分，完全未满足给零分。不输出总分，不向阈值凑分。无必要的 FAQ、内链或品牌露出不扣分。四项核验是独立的发布条件，不重复计分。阻断项必须记录为 high 或 medium 的 issues，需专项确认时标明。');
}

const note=v=>typeof v==='string'?v.trim().slice(0,600):'';
function one(rows,id){
  const matched=Array.isArray(rows)?rows.filter(r=>r?.id===id):[];
  return matched.length===1?matched[0]:null;
}

export function writerCheck(input){
  const rows=SEO_QUALITY.map(({id,name})=>{
    const item=one(input?.rows,id),action=note(item?.action);
    return action&&['通过','已修正','待核实'].includes(item.status)
      ?{id,name,status:item.status,action}:{id,name,status:'未完成',action:'缺少本项自检记录。'};
  });
  return {rows,corrected:rows.some(r=>r.status==='已修正')};
}

export function scoreQuality(input){
  const items=input?.rows;
  const rows=SEO_QUALITY.map(({id,name,max})=>{
    const item=one(items,id),reason=note(item?.reason);
    const score=reason&&Number.isInteger(item.score)&&item.score>=0&&item.score<=max?item.score:null;
    return {id,name,max,score,reason:score===null?'需重新审核：缺少有效得分或依据。':reason};
  });
  const complete=items?.length===rows.length&&rows.every(r=>r.score!==null);
  const total=complete?rows.reduce((sum,r)=>sum+r.score,0):null;
  const label=complete?QUALITY_BANDS.find(b=>total>=b.min).label:'评分不完整';
  return {version:QUALITY_VERSION,rows,total,label};
}

export function passedQuality(quality){
  if(quality?.version!==QUALITY_VERSION||!Array.isArray(quality.blockers)||quality.blockers.length)return false;
  const {total}=scoreQuality(quality);
  return total!==null&&total===quality.total&&total>=PASS_SCORE;
}
