import {SEO_QUALITY} from '../lib/studio/seo-quality.mjs';
export function qualityFixture(){
  return {rows:SEO_QUALITY.map(({id,max,name})=>({id,score:max,reason:name+'：根据当前示例和操作条件核实。'}))};
}
export function editorialFixture(quote){
  const claim={promise:'说明操作前的核对项',location:quote,evidence:'[M1]账户主体、地区和平台条件',status:'已兑现'};
  const author={genre:'操作教程',promises:[claim],selfCheck:{
    rows:SEO_QUALITY.map(({id,name})=>({id,status:'通过',action:name+'：已核对示例和前提。'}))
  }};
  const review=t=>({summary:'素材条件保留，未添加公开引用。',issues:[],missing:[],editorial:{
   draftVersion:t.draftVersion,quality:qualityFixture(),genre:author.genre,genreReview:'操作条件段可核对三项前提。',genrePassed:true,factsVerified:true,specialReview:false,
   promises:[{...claim,id:'P1',reason:'正文明确说明账户、地区和平台条件。'}],
   dimensions:['专业性','深度','可读性','合规性'].map(name=>({name,status:'符合',reason:'仅提醒核对条件，不承诺资格。'})),rechecks:[]}
  });
  return {author,review};
}
