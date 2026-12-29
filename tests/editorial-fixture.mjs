export function editorialFixture(quote){
  const claim={promise:'说明操作前的核对项',location:quote,evidence:'[M1]账户主体、地区和平台条件',status:'已兑现'};
  const author={genre:'操作教程',promises:[claim]};
  const review=t=>({summary:'素材条件保留，未添加公开引用。',issues:[],missing:[],editorial:{
   draftVersion:t.draftVersion,genre:author.genre,genreReview:'操作条件段可核对三项前提。',genrePassed:true,factsVerified:true,specialReview:false,
   promises:[{...claim,id:'P1',reason:'正文明确说明账户、地区和平台条件。'}],
   dimensions:['专业性','深度','可读性','合规性'].map(name=>({name,status:'符合',reason:'仅提醒核对条件，不承诺资格。'})),rechecks:[]}
  });
  return {author,review};
}
