import {rank,canUse} from './knowledge.mjs';
export const FAQ_MISSING='FAQ不足3条；请补充可核验依据或重新生成FAQ。';
const plain=value=>String(value||'').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/\[[SM]\d+\]/g,'').replace(/^#{1,6}\s*/gm,'').replace('适用条件（关联建议，需确认）：','适用条件：').trim();
export function faqCandidates(keyword,chunks,documents){
 const candidates=[];
 for(const k of chunks){const d=documents.find(d=>d.id===k.docId);if(d?.libraryCategory!=='FAQ'||!canUse(k,documents)||k.purpose==='rule')continue;
 const body=k.body||k.statement||'',lines=body.split('\n');let question='',answer=[];
 const emit=()=>{const a=plain(answer.join('\n'));if(question&&a.length>=15&&a.length<=4000)candidates.push({...k,faqQuestion:question,faqAnswer:a,title:question,body:question+'\n'+a,source:d.source,sourceVersion:d.sourceVersion||1,libraryCategory:'FAQ'});};
 for(const line of lines){const q=plain(line).replace(/^\*\*|\*\*$/g,'');if(q.length<180&&/[？?]$/.test(q)&&!/^[-|]/.test(q)){emit();question=q;answer=[];}else if(question)answer.push(line);}emit();
 // A question used as the slice title is also a valid complete Q/A.
 if(!question&&/[？?]$/.test(k.title||'')){const a=plain(body);if(a.length>=15&&a.length<=4000)candidates.push({...k,faqQuestion:k.title,faqAnswer:a,title:k.title,body:k.title+'\n'+a,source:d.source,sourceVersion:d.sourceVersion||1,libraryCategory:'FAQ'});}
 }
 const unique=[...new Map(candidates.map(c=>[c.faqQuestion+'\n'+c.faqAnswer,c])).values()];
 return rank(keyword,unique,3);
}
export function faqSection(entries){const unique=[...new Map((entries||[]).map(e=>{const question=String(e.faqQuestion||e.question||'').trim(),answer=String(e.faqAnswer||e.answer||'').trim();return [question,{question,answer,materialRef:e.materialRef}];}).filter(([question,e])=>question&&e.answer)).values()].slice(0,5);return unique.length?'## 常见问题（FAQ）\n\n'+unique.map(e=>'### '+e.question+'\n\n'+e.answer+(e.materialRef?' ['+e.materialRef+']':'')).join('\n\n'):'';}
export function appendFAQ(markdown,entries,generated=[]){
 // Generated FAQs are replaced by source-backed questions, never model memory.
 const lines=String(markdown).split('\n');let skip=false,depth=0;const kept=[];
 for(const line of lines){const h=line.match(/^(#{1,6})\s+(.+)$/);if(h&&h[1].length>=2&&/^(?:FAQ\b|常见问题|常见问答|常见疑问)/i.test(h[2])){skip=true;depth=h[1].length;continue;}if(skip&&h&&h[1].length<=depth)skip=false;if(!skip)kept.push(line);}
 return [kept.join('\n').trim(),faqSection([...(entries||[]),...(generated||[])])].filter(Boolean).join('\n\n');
}

// SEO drafts may contain questions in markdown, in the structured field, or both.
// Only interpret a standalone FAQ heading; “常见问题排查步骤” is a regular section.
const faqHeading=/^##[ \t]+(?:常见(?:问题|问答|疑问)(?:\s*[(（]FAQ[)）])?|FAQ(?:\s*[(（]常见问题[)）])?)\s*[:：]?\s*$/i;
const questionKey=q=>q.normalize('NFKC').replace(/\s+/g,'').replace(/\?$/,'').toLowerCase();
const withoutMarkers=s=>s.replace(/\[[SM]\d+\]/g,'').replace(/\s+/g,'');
function seoQuestions(markdown,ctas=[]){
 const kept=[],questions=[];
 const lines=String(markdown).split(/\r?\n/);
 let inFaq=false,question='',answer=[],fence='',sections=0;
 const emit=()=>{
   const value=answer.join('\n').trim();
   if(question)questions.push({question,answer:value});
   question='';answer=[];
 };
 for(const line of lines){
   const marker=line.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
   if(fence || marker){
     (question?answer:kept).push(line);
     if(!fence)fence=marker;
     else if(marker?.startsWith(fence) && line.trim()===marker)fence='';
     continue;
   }
   if(/^#{1,2}[ \t]+/.test(line)){
     if(inFaq)emit();
     inFaq=faqHeading.test(line);
     if(inFaq){sections++;continue;}
   }
   // CTA blocks are inserted before the FAQ is assembled. Keep them outside answers.
   if(!inFaq || ctas.some(c=>line.trim()==='['+c.label+']('+c.url+')')){kept.push(line);continue;}
   const heading=line.match(/^###[ \t]+(.+)$/);
   const bold=line.match(/^\s*(?:[-*] |\d+[.)、]\s*)?\*\*(.+[?？])\*\*\s*$/);
   if(heading || bold){
     emit();
     question=(heading?.[1]||bold[1]).trim().replace(/^\*\*(.+)\*\*$/,'$1');
   }else if(question)answer.push(line);
   else if(line.trim())kept.push(line);
 }
 emit();
 return {body:kept.join('\n').trim(),questions,sections};
}

function finishSeoFAQ(article,task,generated){
 const {body,questions}=seoQuestions(article.markdown,article.ctas);
 const selected=new Map();
 for(const item of [...generated,...questions]){
   const question=item.question.trim(),answer=item.answer.trim(),key=questionKey(question);
   if(!answer)continue;
   const prior=selected.get(key);
   if(!prior)selected.set(key,{question,answer});
   else if(withoutMarkers(prior.answer)===withoutMarkers(answer)){
     for(const ref of answer.match(/\[S\d+\]/g)||[])if(!prior.answer.includes(ref))prior.answer+=' '+ref;
   }
 }
 if(selected.size>5)throw Error('FAQ超过5条，请合并重复问题后再提交。');
 const entries=[];
 const values=[...selected.values()].map(item=>{
   const source=task.faqEntries?.find(e=>e.faqQuestion===item.question);
   if(!source)return item;
   entries.push(source);
   // Never transfer a citation to a different answer when restoring approved wording.
   const refs=withoutMarkers(item.answer)===withoutMarkers(source.faqAnswer)
     ? [...new Set(item.answer.match(/\[S\d+\]/g)||[])].join(' ') : '';
   return {...source,faqAnswer:source.faqAnswer+(refs?' '+refs:'')};
 });
 article.markdown=[body,faqSection(values)].filter(Boolean).join('\n\n');
 return entries;
}

export function finishFAQ(article,task,output){
 const optional=task.faqPolicyVersion===2;
 const generated=output.faq??[];
 if(!Array.isArray(generated)||generated.length>5||generated.some(v=>typeof v?.question!=='string'||!v.question.trim()||typeof v.answer!=='string'||!v.answer.trim()))throw Error('请检查常见问题和回答的格式。');
 const entries=optional?finishSeoFAQ(article,task,generated):task.faqEntries;
 if(!optional){
   const answers=generated.filter(v=>!entries?.some(e=>e.faqQuestion===v.question.trim())).map(({question,answer})=>({question,answer}));
   article.markdown=appendFAQ(article.markdown,entries,answers);
 }
 validateFAQ({faqPolicyVersion:task.faqPolicyVersion,faqEntries:entries},article.markdown);
 return {faqPolicyVersion:task.faqPolicyVersion,faqEntries:entries};
}

export function validateFAQ(task,markdown){
 if(!task.faqPolicyVersion)return;
 if(task.faqPolicyVersion===2){
   const {questions,sections}=seoQuestions(markdown);
   if(!sections)return;
   if(sections!==1||!questions.length||questions.length>5||questions.some(q=>!q.answer))
     throw Error('FAQ可省略；如保留，请填写1至5条完整问答。');
   for(const row of questions){
     const entry=task.faqEntries?.find(e=>e.faqQuestion===row.question);
     if(entry&&!row.answer.includes(entry.faqAnswer))throw Error('请保留所选FAQ的完整回答，或移除该问题。');
   }
   return;
 }
 const value=String(markdown).trim(),match=value.match(/^##\s+(?:常见问题|常见问答|FAQ).*$/im);
 if(!match){
   throw Error('文章缺少FAQ部分，请补充有依据的常见问题。');
 }
 const faq=value.slice(match.index).split(/\n##\s/)[0];
 const count=[...faq.matchAll(/^###\s+.+$/gm)].length,hasLibraryFAQ=!!task.faqEntries?.length;
 if(count<1||count>5||(!hasLibraryFAQ&&count<3))throw Error(hasLibraryFAQ?'FAQ须保留匹配知识中的问答。':'没有FAQ知识时，请生成3–5个基于本文和来源的问题。');
 const required=faqSection(task.faqEntries).replace(/^##\s+[^\n]+\n\n/,'').trim();
 if(required&&!faq.includes(required))throw Error('FAQ须保留匹配知识中的完整问答；请重新生成FAQ后再保存。');
}
