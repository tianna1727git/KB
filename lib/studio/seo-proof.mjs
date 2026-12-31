import {isPublicEvidence} from './usage-scope.mjs';
import {readerMarkdown,stripReferences} from './article-output.mjs';

// Do not treat the H1, an endnote, a link target or an example of Markdown
// syntax as a citation. Authority and applicability still need editorial review.
export const proofText=value=>value.replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g,'$1');
export function proofBlocks(task){
  const body=stripReferences(readerMarkdown(task))
    .replace(/^\x60{3}[^\n]*\n[\s\S]*?^\x60{3}.*$/gm,'\n\n')
    .replace(/\x60[^\x60\n]*\x60/g,'')
    .replace(/^#{1,6}[ \t]+.*$/gm,'\n\n');
  return proofText(body).split(/\n\s*\n/).map(v=>v.trim()).filter(Boolean);
}

const keyFact=/(?:费率|税率|利率|手续费|注册费|提现费|年费|服务费|限额|关税|最低金额|市场规模|市场份额|渗透率|增长率|同比增长|同比下降|开户门槛|保证金|时效|月活用户|交易额)[^。！？\n]{0,16}?\d+(?:[.,]\d+)*\s*(?:[%％]|个?基点|元|美元|欧元|英镑|万|亿|小时|个?工作日|天|分钟|人)|(?:政策|新规|法规|条例|法案|法令|条款).{0,20}(?:于|自|从)\s*20\d\d年.{0,14}(?:起施行|生效|实施|执行)|(?:平台|海关|税务局|监管机构|官方)(?:明确)?(?:规定|要求|禁止|强制)(?:所有|商家|卖家|企业|申请人|用户|必须)/;
const hypothetical=/^(?:[-*>\d.、\s]+)?(?:算例|举例|例[：:]|示例|假设|以.{1,18}为例|仅为演示)/;
export function publicProofGaps(task,genre,blocks=proofBlocks(task)){
  if(task.taskType==='GEO')return [];
  const usable=new Set((task.evidence||[]).filter(s=>s&&isPublicEvidence(s)&&s.body?.trim?.()).map(s=>s.ref));
  const cited=block=>[...block.matchAll(/\[(S\d+)\]/g)].some(m=>usable.has(m[1]));
  const gaps=[];
  if(genre==='政策或资格'&&!blocks.some(cited))gaps.push('政策或资格稿需在适用条件旁标明发布方的公开原文。');
  for(const block of blocks){
    if(cited(block))continue;
    const claim=block.split(/(?<=[。！？；])|\n/).find(line=>keyFact.test(line)&&!hypothetical.test(line.trim())&&!/[?？]$/.test(line.trim()));
    if(claim)gaps.push('请给“'+claim.trim().slice(0,65)+'”补充同段公开依据；若为算例，请明确假设并区别于实际规定。');
    if(gaps.length>=6)break;
  }
  return gaps;
}
