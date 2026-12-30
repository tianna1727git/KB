import {aiSpend} from './campaign-relevance.mjs';
import {platformName} from './keyword-parts.mjs';
import {resolveProducts} from './organization-policy.mjs';
import {aiPayments,cardAlias} from './brands.mjs';

export const businessRules=[
 ['理解派安盈业务','根据栏目定位和读者任务判断是否需要产品信息。涉及产品时核对 availableKnowledge 中的适用市场、主体和限制。关键词命中不证明支持某平台或支付方式。'],
 ['评估业务相关性','查量后，在内容规划阶段依据初筛和目标读者复核意图。A 核心、B 场景优先，C 仅在有证据时补充，D 泛词和 E 无关词不推荐。只用相关词的指标，不能把种子词流量当成具体场景需求。'],
 ['识别客户场景','说明谁在何地遇到什么问题、需要掌握什么或作出什么决定。涉及交易时区分买家付款、供应商收款与卖家回款。未指定受众时标为假设。'],
 ['提出业务拓词','内容规划时在 expansionIdeas 给出最多三个未返回的具体搜索短语，基于目标客户、市场和痛点，不添加指标，不用作需求证据。'],
 ['评估商业价值','结合读者决策阶段与官网内容缺口解释推荐原因。流量不能替代业务匹配，证据不足允许没有推荐。'],
 ['交付业务建议','每个选题的 businessBrief 填写场景、学习或决策阶段、下一步建议和待核实事项。只有读者任务需要产品且有对应 knowledgeIds 支撑时才填写产品和切入位置，否则留空。禁止承诺费率、可用性或效果。']
];
export function effectiveRules(rules){
 const names=new Set(rules.map(([name])=>name));
 return [...rules,...businessRules.filter(([name])=>!names.has(name))];
}

const normalize=value=>String(value||'').normalize('NFKC').trim().toLowerCase();
const roles=[/海外买家|海外采购|境外买家|海外公司/,/卖家|电商|独立站|亚马逊|amazon|shopee/,/外贸|出口商|供应商|工厂/,/自由职业|出海服务|freelanc/];
export function assess(keyword,audience=''){
 const word=normalize(keyword), text=word.replace(/\s/g,'');
 const match=roles.some(role=>role.test(text)&&role.test(normalize(audience)));
 const brand=/派安盈|payoneer|(?:^|[^a-z])payo(?![a-z])/.test(word)||cardAlias.test(text);
 const cross=/海外|跨境|境外|外贸|外币|外汇|国际贸易|出口商|全球电商|美元|外卡|出海|crossborder/.test(text);
 const money=/收款|付款|支付|结汇|换汇|汇率|回款|提现|汇款|结算|对账|收单|打款|转账|资金管理|payout|payment|(?:收入|货款|款项)(?:到账|入账)/.test(text);
 const trade=/采购|供应商|进货|货源|供应链|卖家|买家|电商|独立站|店铺|贸易|批发|货款|freelanc/.test(text);
 const fit=(grade,reason)=>({grade,reason:reason+(match&&grade<='C'?' · 匹配目标读者':'') ,audienceMatch:match});
 if(/影视|电影网|小游戏|博彩|彩票|黄页网|^\d{5,}$/.test(text))return fit('E','娱乐、目录或疑似数字噪声');
 if(/官网入口|官网$|登录|下载|网址/.test(text)&&!money)return fit('D','平台导航意图');
 if(brand||resolveProducts(word).length&&(!/checkout/.test(text)||cross||money))return fit('A','品牌或产品词命中，适用性需核实');
 if(money&&(cross||/供应商|货款|1688|亚马逊|amazon|独立站/.test(text)))return fit('A','跨境或平台收付款需求');
 if(/1688.{0,8}(?:直采|采购退款|采购部分退款|采购汇兑损失)|跨境直采|全球付款|电商收款|店铺收款|本地收款/.test(text)||
   platformName(text)&&/收款|回款|提现|结算|打款|到账|入账/.test(text))
  return fit('B','采购付款或平台收款场景，需核实产品适用条件');
 if(/^(cursor|githubcopilot|windsurf|midjourney|lovart|heygen|elevenlabs|gemini|openrouter|lambdacloud)(会员|plus)?(订阅|续费|充值|付款|支付|扣款|绑卡)/.test(text))
  return fit('B','工具订阅或充值场景，需核实平台接受条件');
 if(/^(aiapi|deepgramapi|ai应用开发|ai设计工具|取消订阅|自动续费|软件订阅)$/.test(text))
  return fit('C','行业或订阅管理需求，需核对企业付款场景');
 if(aiPayments.test(text)||aiSpend(text))return fit('B','AI 工具订阅及用量支出，需核对支付条件');
 if(/选品|开店教程|运营技巧/.test(text))return fit('C','经营话题，需结合栏目和读者任务核对');
 if((cross&&trade)||/跨境电商|海外仓|出口退税|外贸|跨境物流|海外营销|海外广告|海外独立站|跨境卖家|出海企业|跨境采购/.test(text))return fit('B','跨境经营场景');
 if(money||trade||cross||match||/亚马逊|amazon|shopee|shopify/.test(text))return fit('C','潜在业务关联，需结合意图复核');
 return fit('D','缺少明确业务线索，保留供复核');
}

export function rankTerms(rows,audience){
 return rows.map(row=>({...row,fit:assess(row.keyword,audience)}))
  .sort((a,b)=>a.fit.grade.localeCompare(b.fit.grade)||Number(b.fit.audienceMatch)-Number(a.fit.audienceMatch));
}
export function businessBrief(raw,fit,materials){
 const read=key=>typeof raw?.[key]==='string'?raw[key].trim().slice(0,160):'';
 const product=read('product');
 const supported=normalize(product).length>=2&&materials.some(item=>normalize(item.title+' '+item.excerpt).includes(normalize(product)));
 return {grade:fit.grade,reason:fit.reason,scenario:read('scenario'),stage:read('stage'),
  product:supported?product:'',placement:supported?read('placement'):'',cta:supported?read('cta'):'',
  verify:read('verify')||(supported?'核对产品适用市场、主体及限制后再引用':'核对关键事实、资料时效与适用范围')};
}
