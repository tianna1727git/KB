import {stripEditorialNotes,stripReferences} from './article-output.mjs';
import {finishFAQ} from './article-faq.mjs';
import {appendCTAs,validateArticleLinks} from './content-cta.mjs';
import {citationCheck} from './knowledge.mjs';
import {publicProofGaps} from './seo-proof.mjs';
import {writerCheck} from './seo-quality.mjs';
import {normalizeEditorial} from './seo-editorial.mjs';
import {seoAudit} from './content-rules.mjs';
import {publicationPath} from './seo-publication.mjs';
import {isPublicEvidence} from './usage-scope.mjs';

export const seoQuestionFormat='通常2–3条有依据的追问，1–5条均可；不适用或没有可靠答案时返回空数组';

// The API and offline handoff must give the writer the same vetted material,
// not just the platform rules. A match is a lead, not proof of applicability.
export function writerContext(task){
  if(task.taskType==='GEO')return {};
  const bindings=(task.materials||[]).map(material=>{
    const references=(task.referenceMappings||[]).filter(r=>r.materialId===material.id).map(r=>r.reference);
    return {material:material.materialRef,references:[...new Set(references)]};
  }).filter(row=>row.material&&row.references.length);
  const references=(task.evidence||[]).filter(s=>isPublicEvidence(s)&&s.body?.trim?.()).map(s=>s.ref);
  return {
    faqEntries:task.faqEntries||[],
    sourceGuide:{references,bindings,availability:task.referenceDiagnostics?.note||'',
      policy:references.length?'逐项核对原文、条件、地区和时效，再在正文及问答相应段落标注实际用到的[S#]。':
        '暂无可核验的公开证据。避免无依据的结论，关键缺口填入missing，不要生成引用或网址。'}
  };
}

const vague=/^(?:点击这里|这里|点击查看|了解更多|查看更多|详情|阅读原文)$/;
function cleanGeneratedBody(markdown,title,seo){
  const links=new Set((seo?.links||[]).map(item=>item.url).filter(Boolean));
  const kept=new Set(),lines=[];
  let fence='',depth=1;
  for(let line of stripEditorialNotes(stripReferences(markdown)).split(/\r?\n/)){
    const marker=line.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
    if(marker||fence){
      if(!fence)fence=marker;
      else if(line.trim()===fence)fence='';
      lines.push(line);continue;
    }
    const heading=line.match(/^(#{1,6})[ \t]+(.+)$/);
    if(heading){
      if(heading[1]==='#'&&(!lines.some(v=>v.trim())||heading[2].trim()===title))continue;
      depth=Math.max(2,Math.min(depth+1,heading[1].length));
      line='#'.repeat(depth)+' '+heading[2];
    }
    // Do not invent an anchor or a sentence about an unseen destination.
    // Only remove empty navigation lines or unwrap a link, keeping the prose.
    const solo=line.match(/^\s*(?:[-*]\s*)?(?:(?:延伸阅读|相关阅读|推荐阅读|了解更多)\s*[：:]\s*)?\[([^\]\n]+)\]\(([^)\n]+)\)[。.]?\s*$/);
    if(solo&&links.has(solo[2])&&(/相关阅读|延伸阅读|推荐阅读|了解更多/.test(line)||vague.test(solo[1])))continue;
    line=line.replace(/(?<!!)\[([^\]\n]+)\]\(([^)\n]+)\)/g,(whole,label,url)=>{
      if(!links.has(url))return whole;
      if(kept.has(url)||url===seo?.original?.url)return label;
      // A vague inline anchor needs a contextual rewrite, not blind deletion.
      kept.add(url);return whole;
    });
    lines.push(line);
  }
  const body=lines.join('\n').trim();
  if(!body)throw Error('未生成有效正文，请检查写作素材。');
  return '# '+title+'\n\n'+body;
}

export function prepareDelivery(task,output,candidates){
  if(typeof output.title!=='string'||typeof output.markdown!=='string'||!output.markdown.trim()||
    output.markdown.length>60000||!Array.isArray(output.missing)||output.missing.some(line=>typeof line!=='string'))throw Error('正文格式无效');
  const geo=task.taskType==='GEO',seo=task.writingBrief?.seo;
  const title=task.selectedTitle?.title||output.title.trim();
  if(!title||title.length>200||/[\r\n]/.test(title))throw Error('文章标题需为单行且不超过200字。');
  const body=geo?stripReferences(output.markdown):cleanGeneratedBody(output.markdown,title,seo);
  const article=appendCTAs(body,output.ctaIds||[],candidates,Date.now(),output.ctaPlacements||[]);
  const faq=finishFAQ(article,task,output);
  if(!article.markdown.trim()||article.markdown.length>60000)throw Error('请检查合并问答后的正文长度。');
  citationCheck(article.markdown,task.evidence||[],task.materials||[]);
  validateArticleLinks(article.markdown,task.evidence||[],article.ctas,seo?.links);
  const draft={...article,...faq,title,materials:task.materials,seoTitle:geo?output.seoTitle:title,
    metaDescription:output.metaDescription,slug:output.slug,missing:output.missing,
    secondaryKeywords:Array.isArray(output.secondaryKeywords)?output.secondaryKeywords.filter(v=>typeof v==='string').slice(0,12):[]};
  if(!geo){
    draft.metaDescription=typeof draft.metaDescription==='string'?draft.metaDescription.trim().slice(0,1000):'';
    draft.slug=typeof draft.slug==='string'?draft.slug.trim().slice(0,200):'';
    const gaps=publicProofGaps({...task,...draft},task.writingBrief?.genre||output.editorial?.genre);
    const pending=writerCheck(output.editorial?.selfCheck).rows
      .filter(row=>row.status==='待核实').map(row=>row.action);
    draft.missing=[...new Set([...gaps,...pending,...draft.missing])].slice(0,50);
  }
  return draft;
}

// Validate the assembled reader version, including the approved FAQ and CTAs.
// Do not trigger a rewrite just for keyword density, optional links or FAQ count.
function inspectDraft(task,output,ctas){
  const draft=prepareDelivery(task,output,ctas);
  const current={...task,...draft};
  const {selfCheck,promises,genre}=normalizeEditorial(output,current);
  const {fixes}=seoAudit(current,draft.markdown);
  const route=publicationPath(current);
  if(!route.existing&&route.directory&&!route.url)fixes.push('补齐有效的英文网址标识，不要填写目录。');
  if(!genre||!promises.length)fixes.push('按主稿型列出具体标题承诺及其正文位置。');
  for(const row of promises)if(row.status!=='已兑现')fixes.push('核对承诺：'+row.promise);
  const incomplete=selfCheck.rows.filter(r=>r.status==='未完成');
  if(incomplete.length)fixes.push('补做自检：'+incomplete.map(r=>r.name).join('、'));
  for(const row of selfCheck.rows)if(row.status==='待核实'&&row.id!=='evidence')fixes.push(row.name+'：'+row.action);
  const gaps=publicProofGaps(current,genre);
  fixes.push(...gaps);
  const fulfilled=promises.filter(p=>p.status==='已兑现').map(p=>p.promise);
  return {draft,output,fixes:[...new Set(fixes)],gaps,fulfilled,incomplete:incomplete.length};
}

export async function deliverWriting(task,initial,ctas,revise){
  if(task.taskType==='GEO')return {draft:prepareDelivery(task,initial,ctas),output:initial,detail:''};
  let first,fixes;
  try{
    first=inspectDraft(task,initial,ctas);
    fixes=first.fixes;
    if(!fixes.length)return {...first,detail:'已完成八维自检'};
  }catch(error){
    if(!initial?.markdown||typeof initial.markdown!=='string'||initial.markdown.length>60000)throw error;
    fixes=[error.message];
  }
  // One correction at most within this write action. Never send an unvalidated
  // replacement to review or lose a usable first draft on a provider failure.
  try{
    const next=await revise({draft:initial,fixes});
    const corrected=inspectDraft(task,next,ctas);
    if(first&&(corrected.incomplete>first.incomplete||
      corrected.gaps.some(gap=>!first.gaps.includes(gap))||
      corrected.fulfilled.length<first.fulfilled.length||
      corrected.fixes.length>first.fixes.length||
      !task.selectedTitle?.title&&corrected.draft.title!==first.draft.title))throw Error('修订结果未通过复核。');
    if(corrected.fixes.length){
      corrected.draft.missing=[...new Set([...corrected.fixes,...corrected.draft.missing])].slice(0,50);
    }
    return {...corrected,detail:corrected.fixes.length?'已尝试自动修正，仍有待核实项':'已自动修正并完成八维自检'};
  }catch(error){
    if(!first)throw error;
    first.draft.missing=[...new Set(['自动修正未通过复核，请核对初稿：'+fixes.slice(0,3).join('；'),...first.draft.missing])].slice(0,50);
    return {...first,detail:'自动修正未通过复核，已保留初稿'};
  }
}
