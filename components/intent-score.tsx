'use client';
import {useId,useState} from 'react';
import {CircleHelp} from 'lucide-react';
import {intentScale as scale} from '../lib/studio/intent-ranking.mjs';
import {seoMetric,seoText} from './seo-display';
import './intent-score.css';

type Intent=Record<string,any>;

function ScoreDetails({result}:{result:Intent}){
  const {breakdown:b,scoreBasis:basis,trafficPeak:peak,useMonthly,score,gap}=result;
  const traffic=useMonthly?result.monthly:result.pc;
  const trafficRule=useMonthly?'取计入关键词中最高的月均搜索量，不累加。':'合计计入关键词的PC预估流量，不含移动端。';
  const rows:[string,number|null,number,string][]=[
    ['业务相关性',b.business,scale.business,
      '「'+seoText(basis.keyword)+'」属于'+(basis.grade==='A'?'A类核心业务词':'B类场景相关词')+
      '。A类得'+scale.business+'分，B类得'+scale.scenario+'分。'+
      (basis.editorial?'本组按读者任务和选题匹配，无需关联产品。':'')],
    [useMonthly?'月均搜索量':'PC预估流量',b.traffic,scale.traffic,
      trafficRule+(traffic==null?'本组没有可计分的数值。':
        peak===0?'本轮最高值为0，本项计0分。':
        '本组为'+seoMetric(traffic)+'，本轮通过验证的组中最高为'+seoMetric(peak)+'。')],
    ['转化潜力',b.conversion,scale.conversion,'初步了解、比较方案、明确办理或操作，分别得0、7.5、15分。'],
    ['读者匹配',b.persona,scale.persona,'与目标读者的职责不匹配、场景相近、直接匹配，分别得0、5、10分。'],
    ['SEO机会',b.seo,scale.seo,'百度自然搜索结果已充分覆盖、存在部分缺口、有明确缺口，分别得0、5、10分。'+
      (gap?'本组缺口：'+seoText(gap):'缺少有效搜索样本或缺口说明时不计分。')]
  ];
  const parts=rows.flatMap(([,v])=>v==null?[]:[seoMetric(v,1)]);
  return <>
    <div className="intent-score-total"><strong>本组得分：{parts.length>1&&parts.join(' + ')+' = '}{seoMetric(score,1)}分</strong>
      <span>满分100分。达到{scale.priority}分为「优先推荐」，低于{scale.priority}分为「建议布局」。</span>
    </div>
    <dl>
      {rows.map(([name,points,max,description])=><div key={name}>
        <dt>{name}</dt>
        <dd><b>{points==null?'未计分':seoMetric(points,1)} / {max}</b><span>{description}</span></dd>
      </div>)}
    </dl>
    <p>五项得分相加，缺少依据的项目不加分。后三项由研究策划Agent评估。预测月UV和增量机会不计入总分。</p>
    {traffic!=null&&peak>0&&<p>流量得分按对数折算：{scale.traffic} × ln(1 + {seoMetric(traffic)}) ÷ ln(1 + {seoMetric(peak)}) ≈ {seoMetric(b.traffic,1)}分。</p>}
  </>;
}

export function IntentScore({result}:{result:Intent}){
  const [open,setOpen]=useState(false);
  const id=useId();
  const {group,score,label}=result;
  return <>
    <div className="intent-score">
      <span className="intent-badge" data-top={label==='优先推荐'}>{label}{score!=null&&' · '+seoMetric(score,1)+'分'}</span>
      <button type="button" className="topic-help-toggle" aria-expanded={open} aria-controls={id}
        aria-label={seoText(group.name||group.coreKeyword)+'的评分说明'}
        onClick={()=>setOpen(!open)} onKeyDown={e=>{
          if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);}
        }}>
        <CircleHelp size={16} aria-hidden="true"/>
      </button>
    </div>
    <div id={id} className="intent-score-panel" hidden={!open}>
      {open&&(score==null?<p><strong>本组暂不评分。</strong>{seoText(result.reason)}</p>:<ScoreDetails result={result}/>)}
    </div>
  </>;
}
