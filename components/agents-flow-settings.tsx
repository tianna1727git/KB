/// <reference types="vite/client" />
'use client';
import {useState} from 'react';
import {ArrowRight,Bot,ChevronRight,Workflow} from 'lucide-react';
import {KnowledgeAgentDialog} from './knowledge-agent-dialog';
import {channels, descriptions, EditorialProfileDialog, roleNames, roles, type AgentSelection} from './editorial-profile-dialog';
import publisherSource from '../lib/studio/publishing.mjs?raw';

type Agent={id:string,name:string,role:string,tools:string[]};
type Props={agents:Agent[],config:Record<string,any>,onNavigate:(view:string)=>void,onSettings:()=>void};
const tools={
  seo:{research:['关键词簇','搜索意图','官网核对'],writer:['标题承诺','稿型标准','正文与摘要'],checker:['证据核验','质量检查','修改建议']},
  geo:{research:['问题拆解','引用分析','系列规划'],writer:['独立答案','品牌提及','渠道规范'],checker:['问题覆盖','事实核验','渠道适配']},
};
const flows=[
  ['知识入库Flow','将资料整理成可追溯的知识切片','上传资料','Agent整理','结果确认','正式入库'],
  ['SEO文章生产Flow','从搜索需求到官网文稿','研究关键词','确认选题与依据','选择标题并生成','人工审核与导出'],
  ['GEO文章生产Flow','从目标提示词到渠道文稿','确认提示词','分析引用与规划','按渠道起草','人工审核与导出'],
];
function display(text:string) {
  return text.replace(/(?<=[\u3400-\u9fff]) +(?=[A-Za-z0-9])|(?<=[A-Za-z0-9]) +(?=[\u3400-\u9fff])/g,'');
}
export function AgentsFlowSettings({agents,config,onNavigate,onSettings}:Props) {
  const [selected,setSelected]=useState<AgentSelection|null>(null);
  const [knowledge,setKnowledge]=useState(false);
  const [publisher,setPublisher]=useState(false);
  function modelLink(configured:boolean) {
    return <button type="button" className="text-btn model-config-link" onClick={onSettings}>
      <i className={configured?'live-dot':'idle-dot'}/>{configured?'模型已配置 · 管理':'等待模型配置 · 去配置'}<ChevronRight size={14}/>
    </button>;
  }
  return <>
    <div className="page-heading"><div><h1>Agents</h1><p>按任务类型查看和编辑规则。SEO与GEO分别保存，互不影响。</p></div></div>
    {channels.map(channel=><section key={channel} aria-label={channel.toUpperCase()+'规则'} className="editorial-group">
      <div className="section-title"><h2>{channel.toUpperCase()}</h2><span>{channel==='seo'?'官网搜索需求':'提示词与引用'}</span></div>
      <div className="agent-cards">{roles.map(role=>{
        const name=channel.toUpperCase()+roleNames[role]+'Agent';
        return <section className="panel agent-card" key={role}>
          <header className="agent-card-heading">
            <div className={'agent-icon '+role}><Bot size={25}/></div>
            <button type="button" aria-label={'查看和编辑'+name+'规则'} aria-haspopup="dialog" onClick={()=>setSelected({channel,role})}>查看和编辑规则</button>
          </header>
          <h2>{name}</h2><p>{descriptions[channel][role]}</p>
          <div className="tag-list">{tools[channel][role].map(tag=><span key={tag}>{tag}</span>)}</div>
          <footer>{modelLink(!!config.model)}</footer>
        </section>;
      })}</div>
    </section>)}
    <div className="section-title"><h2>共用服务</h2></div>
    <div className="agent-cards">{agents.filter(a=>['ingestion','publisher'].includes(a.id)).map(agent=><section className="panel agent-card" key={agent.id}>
      <header className="agent-card-heading">
        <div className={'agent-icon '+agent.id}><Bot size={25}/></div>
        {agent.id==='ingestion'?<button type="button" className="text-btn" aria-haspopup="dialog" onClick={()=>setKnowledge(true)}>查看执行规则与代码</button>:
          <button type="button" className="text-btn" aria-expanded={publisher} aria-controls="agent-spec-publisher" onClick={()=>setPublisher(!publisher)}>{publisher?'收起':'查看'}执行规则与代码</button>}
      </header>
      <h2>{display(agent.name)}</h2><p>{display(agent.role)}</p>
      <div className="tag-list">{agent.tools.map(tool=><span key={tool}>{display(tool)}</span>)}</div>
      <footer>{agent.id==='publisher'?<button type="button" className="text-btn" onClick={onSettings}>查看发布设置<ChevronRight size={14}/></button>:modelLink(!!config.knowledgeModel)}</footer>
      {agent.id==='publisher'&&<div className="agent-spec" id="agent-spec-publisher" hidden={!publisher}>
        <div className="agent-spec-grid"><section><h3>输入</h3><p>人工审核通过的正文、SEO字段、CTA与公开引用</p></section><section><h3>输出</h3><p>ZCMS blog字段交接包</p></section></div>
        <p className="agent-rule-summary">仅整理已审核内容并校验字段。Stage API尚未接入，不自动发布。</p>
        <section className="agent-code"><h3>实现代码 · publishing.mjs</h3><pre tabIndex={0}>{publisherSource}</pre></section>
      </div>}
    </section>)}</div>
    {selected&&<EditorialProfileDialog {...selected} onClose={()=>setSelected(null)}/>}
    {knowledge&&<KnowledgeAgentDialog onClose={()=>setKnowledge(false)}/>}
    <div className="section-title"><h2>固定工作流</h2><span>每一步都保留人工确认</span></div>
    {flows.map((flow,index)=><section className="panel flow-card" key={flow[0]}>
      <div><span className="flow-icon"><Workflow size={22}/></span><div><h2>{flow[0]}</h2><p>{flow[1]}</p></div><button onClick={()=>onNavigate(index===0?'library':'content')}>开始任务<ArrowRight size={14}/></button></div>
      <div className="flow-visual">{flow.slice(2).map((step,i)=><div key={step}><span>{String(i+1).padStart(2,'0')}</span><b>{step}</b>{i<3&&<ArrowRight size={18}/>}</div>)}</div>
    </section>)}
    <p className="subtle">模型未配置时，Agent不会执行模型步骤；发布Agent当前仅生成交接包。</p>
  </>;
}
