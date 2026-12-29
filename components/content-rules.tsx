'use client';
import {useState} from 'react';
import {SEO_RULES} from '../lib/studio/content-rules.mjs';
import {channels, EditorialProfileDialog, roleNames, roles, type AgentSelection} from './editorial-profile-dialog';
export function ContentRules() {
  const [selected,setSelected]=useState<AgentSelection|null>(null);
  return <section className="panel settings-panel content-rules">
    <h2>内容规则</h2>
    {channels.map(channel=><div className="actions profile-links" key={channel}>
      <b>{channel.toUpperCase()}</b>
      {roles.map(role=><button type="button" key={role} aria-label={'查看和编辑'+channel.toUpperCase()+roleNames[role]+'Agent规则'}
        aria-haspopup="dialog" onClick={()=>setSelected({channel,role})}>{roleNames[role]}</button>)}
    </div>)}
    <details><summary>官网文章框架</summary><pre>{SEO_RULES.template}</pre></details>
    <details><summary>SEO参考资料</summary>{SEO_RULES.sources.map(s=><p key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></p>)}</details>
    {selected&&<EditorialProfileDialog {...selected} onClose={()=>setSelected(null)}/>}
  </section>;
}
