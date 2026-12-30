'use client';

import {useRef,useState} from 'react';
import {Check,ChevronDown,Copy,ExternalLink} from 'lucide-react';
import type {parseManualVolumes} from '../lib/studio/manual-volumes.mjs';
import {baiduWordLength} from '../lib/studio/seo-keywords.mjs';
import {seoMetric} from './seo-display';
import {UIFeedback} from './ui-feedback';

type Props={
  words:string[]; parsed:ReturnType<typeof parseManualVolumes>;
  text:string; month:string; onText:(text:string)=>void; onMonth:(month:string)=>void;
};

export function ManualVolumes({words,parsed,text,month,onText,onMonth}:Props){
  const {entries,missing,unknown,duplicates,errors}=parsed;
  const [copyState,setCopyState]=useState<'idle'|'copied'|'select'>('idle');
  const [onlyMissing,setOnlyMissing]=useState(false);
  const list=useRef<HTMLTextAreaElement>(null);
  const hasText=!!text.trim();
  const partial=missing.length>0&&entries.length>0;
  const subset=onlyMissing&&partial;
  const shown=subset?missing:words;
  const long=shown.filter(word=>baiduWordLength(word)>40);
  const volumes=new Map(entries.map(e=>[e.keyword,e.volume]));
  async function copy(){
    const field=list.current;
    if(!field)return;
    const value=field.value;
    try{
      await navigator.clipboard.writeText(value);
      if(field.value===value)setCopyState('copied');
    }catch{
      field.focus();field.select();setCopyState('select');
    }
  }
  return <section className="manual-volumes" aria-label="手动查量">
    <div className="volume-columns">
      <section className="term-panel">
        <div className="term-heading">
          <strong>1.复制关键词<span>{shown.length}个</span></strong>
          <div className="term-filters">
            {partial&&<button type="button" aria-pressed={subset} onClick={()=>{setOnlyMissing(!subset);setCopyState('idle')}}>只看缺失</button>}
            <button type="button" className="launch-primary" data-guide={!hasText&&copyState==='idle'?'seo-volume':undefined} onClick={copy}>
              {copyState==='copied'?<Check size={15}/>:<Copy size={15}/>}{copyState==='copied'?'已复制':subset?'复制缺失词':'复制全部'}
            </button>
          </div>
        </div>
        <small>在<a href="https://www2.baidu.com/" target="_blank" rel="noopener noreferrer">百度营销<ExternalLink size={13}/></a>打开「关键词规划师」，粘贴关键词查询月均搜索量。</small>
        <textarea ref={list} rows={6} readOnly spellCheck={false} aria-label="待查询关键词" value={shown.join('\n')} onFocus={e=>e.target.select()}/>
        {copyState==='select'&&<small role="status">已选中清单，请按Ctrl+C或⌘C复制。</small>}
        {!!long.length&&<small>以下关键词可能超出百度长度限制，建议返回精简：{long.join('、')}</small>}
      </section>
      <section className="term-panel">
        <div className="term-heading">
          <strong>2.粘贴查询结果</strong>
          <label>数据月份<input aria-label="数据月份" type="month" required value={month} onChange={e=>onMonth(e.target.value)}/></label>
        </div>
        <small>复制「关键词」和「月均搜索量」两列，或粘贴带表头的整张表。可分批追加。</small>
        <textarea data-guide={!hasText&&copyState!=='idle'?'seo-volume':undefined}
          data-guide-text={copyState==='select'?'按 Ctrl+C 或 ⌘C 复制关键词，到百度查量后粘贴结果。':'从百度复制「关键词」和「月均搜索量」两列，粘贴到这里。'}
          rows={6} aria-label="粘贴查询结果" spellCheck={false} value={text} aria-invalid={!!errors.length}
          onPaste={e=>{
            const field=e.currentTarget,chunk=e.clipboardData.getData('text/plain');
            if(field.selectionStart!==text.length||!text.trim()||text.endsWith('\n')||
              !/[\t,，\n]/.test(chunk.trim())||/^[\r\n]/.test(chunk))return;
            e.preventDefault();
            setCopyState('idle');
            onText(text+'\n'+chunk.replace(/\r\n?/g,'\n'));
          }}
          placeholder={'关键词\t月均搜索量\n'+words[0]+'\t…'} onChange={e=>{setCopyState('idle');onText(e.target.value)}}/>
        {!month&&<small role="alert">请选择数据月份。</small>}
      </section>
    </div>
    {hasText&&<section className="term-panel">
      <div className="term-heading">
        <strong data-guide="seo-volume" data-guide-text={errors.length||!entries.length?'请先检查关键词和搜索量是否一一对应。':!month?'请在上方选择数据月份。':'核对数据月份和匹配结果，再确认分析。'} aria-live="polite">3.核对结果<span>已匹配{entries.length}/{words.length}</span></strong>
        <div className="term-filters"><button type="button" onClick={()=>{onText('');setOnlyMissing(false);setCopyState('idle')}}>清空结果</button></div>
      </div>
      {!!errors.length&&<UIFeedback tone="error">{errors[0]}{errors.length>1&&'另有'+(errors.length-1)+'处需核对。'}</UIFeedback>}
      {!errors.length&&!entries.length&&<UIFeedback tone="error">未匹配到搜索量，请同时复制关键词和月均搜索量。</UIFeedback>}
      {!!unknown.length&&<details className="seed-details"><summary>已忽略{unknown.length}个清单外关键词<ChevronDown size={14}/></summary><small>{unknown.join('、')}</small></details>}
      {!!duplicates&&<small>已合并{duplicates}条重复数据。</small>}
      {partial&&<small>还有{missing.length}个词缺少搜索量，可选择「只看缺失」补查，或先用已匹配的数据分析。</small>}
      <div className="volume-preview">
        <table aria-label="月均搜索量核对结果"><thead><tr><th>关键词</th><th>月均搜索量</th></tr></thead>
          <tbody>{words.map(word=><tr key={word}><td>{word}</td><td>{seoMetric(volumes.get(word))}</td></tr>)}</tbody>
        </table>
      </div>
      <small>「/」表示暂无数据，「&lt;5」保留为区间，两者均不按0计算。确认后按已设参数评估流量和选题优先级。</small>
    </section>}
  </section>;
}
