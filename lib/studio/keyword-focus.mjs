import {key} from './campaign.mjs';
import {aiCampaign, vendorOf} from './campaign-relevance.mjs';

// A family groups searches for presentation. Never use its key to join metrics.
const question=/怎么|如何|怎样|什么|哪些|哪个|多少|多久|能否|可否|是否|[吗呢么？?]$/;
const card=/派安盈随心付|payoneer随心付|payo随心付/;
const subscription=/订阅|续订|退订|续费|subscription/;
const titles=new Map(['ChatGPT','Claude','Gemini','Cursor','GitHub Copilot','Windsurf',
 'Midjourney','Lovart','HeyGen','Kling AI','ElevenLabs','OpenRouter','OpenAI',
 'Deepgram','Novita AI','Lambda Cloud','DeepSeek','Perplexity','Anthropic','RunwayML']
 .map(name=>[key(name),name]));

function aiHead(text){
 if(card.test(text))return '派安盈随心付';
 const vendor=vendorOf(text);
 const name=titles.get(vendor)||vendor;
 if(/api|接口/.test(text)){
  if(name&&/充值/.test(text))return name+' API充值';
  return '';
 }
 if(name){
  if(subscription.test(text))return name+'订阅';
  if(/充值/.test(text))return name+'充值';
  return '';
 }
 if(/^(?:海外|境外)?ai(?:平台|工具|软件)?订阅/.test(text))return 'AI订阅';
 return '';
}

// Only generate a shorter phrase at the suggestion stage. In research results
// a representative must itself be a candidate, never an invented data row.
export function suggestedHead(topic,word){
 if(!aiCampaign(topic))return word;
 return aiHead(key(word))||word;
}

export function keywordFocus(topic,clusters){
 const ai=aiCampaign(topic);
 const defined=new Map();
 for(const cluster of clusters)for(const word of cluster.terms){
  if(!defined.has(key(word)))defined.set(key(word),word);
 }
 const describe=word=>{
  const id=key(word);
  const head=ai?aiHead(id):'';
  const variant=head&&key(head)!==id;
  const label=head&&!variant?head:defined.get(id)||word;
  // Unknown provider phrases need a compact, unambiguous intent of their
  // own before they can stand beside editor-approved search terms.
  const query=question.test(id)||/[，。！]/.test(id);
  const compactAI=/^(?:ai|ai平台|ai工具|ai软件|大模型)(?:订阅|付费|充值|支付|绑卡|采购|扣款|账单|费用|api)$/.test(id);
  const core=!query&&!variant&&(defined.has(id)||!!head||
    (ai?compactAI:!/[a-z]{2,}/.test(id)&&id.length<=6));
  return {id,label,core,head:key(head)};
 };
 const roots=[...defined.keys()].filter(id=>id.length>=3&&describe(id).core)
  .sort((a,b)=>b.length-a.length);
 function annotate(rows){
  const available=new Map();
  for(const r of rows){
   const item=describe(r.keyword);
   r.displayKeyword=item.label;
   r.core=item.core&&!r.reviewOnly&&!r.filtered;
   if(r.core)available.set(item.id,r);
  }
  for(const r of rows){
   if(r.core||r.filtered||r.reviewOnly)continue;
   const {id,head}=describe(r.keyword);
   const root=roots.find(t=>id.includes(t)&&available.has(t)&&vendorOf(id)===vendorOf(t)&&
    available.get(t).clusters.some(c=>r.clusters.includes(c)));
   const parent=available.get(head)||available.get(root);
   if(parent)r.parentKeyword=parent.keyword;
  }
  return rows;
 }
 return {annotate,isCore:word=>describe(word).core};
}
