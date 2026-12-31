'use client';
import {useMemo,useState} from 'react';
import {ChevronDown,Copy,Check} from 'lucide-react';
import {seoAudit} from '../lib/studio/content-rules.mjs';
import {publicationKeywords,publicationPath} from '../lib/studio/seo-publication.mjs';
import './seo-publication.css';

type Draft=Record<string,unknown>&{
  markdown:string;seoTitle:string;metaDescription?:string;
  referenceDiagnostics?:{note?:string};
};

function CopyURL({url}:{url:string}){
  const [status,setStatus]=useState('');
  async function copy(){
    try{
      await navigator.clipboard.writeText(url);
      setStatus('已复制');
    }catch{
      setStatus('请选中网址复制');
    }
  }
  return <>
    <button type="button" aria-label="复制网址" onClick={copy} title="复制网址">
      {status==='已复制'?<Check size={15}/>:<Copy size={15}/>}
    </button>
    <span role="status">{status}</span>
  </>;
}

export function SeoPublication({task,changed}:{task:Draft;changed:boolean}){
  const path=publicationPath(task);
  const audit=useMemo(()=>seoAudit(task,task.markdown),[task]);
  const secondary=publicationKeywords(task).slice(1);
  const locations=[['SEO 标题',audit.hasTitleKeyword],['H1',audit.hasH1Keyword],
    ['首段',audit.hasIntroKeyword],['描述',audit.hasDescriptionKeyword]]
    .filter(([,matched])=>matched).map(([label])=>label);
  return <section className="seo-publication" aria-label="SEO 信息">
    <h3>SEO 信息{changed&&<span>未保存的修改</span>}</h3>
    <dl>
      <dt>SEO 标题</dt>
      <dd><strong>{task.seoTitle||'待填写'}</strong></dd>
      <dt>页面描述</dt>
      <dd>{String(task.metaDescription||'').trim()||'待填写'}</dd>
      <dt>主关键词</dt>
      <dd><strong>{audit.keyword||'待确认'}</strong>
        {!!secondary.length&&<span className="seo-secondary">辅助词：{secondary.join('、')}</span>}
      </dd>
      <dt>{path.existing?'原文目录':'建议目录'}</dt>
      <dd>{[path.section,path.directory||'待确认'].filter(Boolean).join(' · ')}
        {!path.directory&&<span className="seo-secondary">{path.note}</span>}
      </dd>
      <dt>{path.existing?'原文 URL':'建议 URL'}</dt>
      <dd>
        {path.url?<div className="seo-publication-url">
          {path.existing?<a href={path.url} target="_blank" rel="noopener noreferrer">{path.url}</a>:<span>{path.url}</span>}
          <CopyURL key={path.url} url={path.url}/>
        </div>:path.directory?path.note:path.slug?'网址标识：'+path.slug:'待核实'}
        {!!path.url&&<div className="seo-path-note">{path.note}</div>}
      </dd>
    </dl>
    <details>
      <summary>
        <span>页面自检{audit.warnings.length>0?' · '+audit.warnings.length+' 项待核对':''}</span>
        <span>主词 {audit.occurrences} 次 · 分词占比 {audit.wordCount?audit.density+'%':'—'}</span>
        <span>站内链接 {audit.internalLinkCount} · 公开引用 {audit.publicSourceCount} · FAQ {audit.faqCount}</span>
        <ChevronDown aria-hidden="true" size={16}/>
      </summary>
      <div className="seo-check-note">
        <p>主关键词匹配位置：{locations.join('、')||'未直接匹配'}。全文共 {audit.h1Count} 个 H1。</p>
        <p>{audit.note} 共 {audit.wordCount} 词（{audit.wordMethod}）。仅供检查遗漏或重复，不设达标比例。</p>
        {!!audit.warnings.length&&<ul>{audit.warnings.map((line:string,i:number)=><li key={i}>{line}</li>)}</ul>}
      </div>
    </details>
    {task.referenceDiagnostics?.note&&!audit.publicSourceCount&&
      <p className="seo-source-note">{task.referenceDiagnostics.note}</p>}
  </section>;
}
