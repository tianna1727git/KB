// Use the saved campaign snapshot even if Settings later changes. Legacy
// campaigns have only an audience label and no reader IDs.
export function articleReader(campaign,article){
 const readers=campaign?.readers;
 if(!readers?.length||article?.geo)return;
 if(!article?.readerId&&readers.length===1)return readers[0];
 return readers.find(reader=>reader.id===article?.readerId);
}

export function readerLabel(reader){
 return reader?reader.name+'｜'+reader.title:'';
}

export function writingAudience(saved,article){
 const campaign=saved.report.campaign;
 const persona=articleReader(campaign,article);
 if(!persona){
  if(!article?.geo&&campaign?.readers?.length){
   throw Object.assign(Error('请先在内容规划中确认本篇主读者。'),{code:409});
  }
  return {campaign,audience:saved.audience};
 }
 return {persona,audience:readerLabel(persona),campaign:{...campaign,readers:[persona]}};
}
