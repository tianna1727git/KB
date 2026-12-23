'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronDown,ChevronLeft,Plus} from 'lucide-react';
import './writing-home.css';
import {sidebarMotion} from './sidebar-springs';

type Task={id:string;title:string;keyword?:string;platform?:string;audience?:string;state:string;updated:string;taskType?:string};
type Props={view?:'content'|'library'|'knowledge'|'calendar'|'task'|'settings';children?:React.ReactNode;launch?:React.ReactNode;tasks:Task[];user?:{name:string;email:string};onNavigate:(view:string)=>void;onOpen:(id:string)=>void};
const statuses:Record<string,string>={waiting:'In Progress',running:'In Progress',done:'Completed',failed:'Attention'};
const pageSize=10;
const filters=['All','Completed','In Progress','Attention'];

function MenuIcon({name}:{name:'writing'|'files'|'knowledge'|'calendar'|'settings'|'help'}){
 return <svg aria-hidden="true" focusable="false" fill="currentColor"><use href={'/workspace-menu.svg#'+name}/></svg>;
}

export function WritingHome({view='content',children,launch,tasks,user,onNavigate,onOpen}:Props){
 const [collapsed,setCollapsed]=useState(false);
 const [filter,setFilter]=useState('All'),[selected,setSelected]=useState<string[]>([]);
 const [fileCount,setFileCount]=useState<number|null>(null);
 const [page,setPage]=useState(1);
 const selectAll=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/studio/library',{signal:controller.signal}).then(async r=>{
   if(r.ok){const data=await r.json() as Record<string,any>;if(Array.isArray(data.files))setFileCount(data.files.length);}
  }).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 const recent=[...tasks].sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated));
 const matches=recent.filter(t=>filter==='All'||statuses[t.state]===filter);
 const pages=Math.max(1,Math.ceil(matches.length/pageSize));
 const currentPage=Math.min(page,pages);
 const visible=matches.slice((currentPage-1)*pageSize,currentPage*pageSize);
 const allSelected=visible.length>0&&visible.every(t=>selected.includes(t.id));
 useEffect(()=>{if(selectAll.current)selectAll.current.indeterminate=!allSelected&&visible.some(t=>selected.includes(t.id));},[allSelected,visible,selected]);
 return <div className="inna-home" data-view={view} data-collapsed={collapsed} style={{...sidebarMotion,'--side-index':Math.max(0,['content','library','knowledge','calendar'].indexOf(view==='task'?'content':view))} as React.CSSProperties}>
  <div className="inna-profile">
   <button type="button" className="inna-account" popoverTarget="writing-account" disabled={!user} aria-label={user?'Account: '+user.name:'Account'}>
    <span className="inna-avatar" aria-hidden="true">{user?.name?.slice(0,1)||'·'}</span><span>{user?.name}</span><ChevronDown size={15}/>
   </button>
   <div id="writing-account" popover="auto"><strong>{user?.name}</strong><small>{user?.email}</small><a href="/auth/logout" target="_top">Log out</a></div>
  </div>
  <aside id="inna-sidebar" className="inna-side">
   <div className="inna-nav">
    <div className="inna-nav-heading"><b className="inna-brand">Innatia<span>.</span></b>
     <button className="inna-toggle" type="button" aria-controls="inna-sidebar" aria-expanded={!collapsed} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} title={collapsed?'Expand sidebar':'Collapse sidebar'} onClick={()=>setCollapsed(!collapsed)}><ChevronLeft/></button>
    </div>
    <div className="inna-menu"><span aria-hidden="true" className="inna-menu-highlight"/>
    <button title="Inna" aria-current={view==='content'||view==='task'?'page':undefined} onClick={()=>{if(view!=='content'||launch)onNavigate('content');setFilter('All');setPage(1);}}><MenuIcon name="writing"/><span className="inna-nav-label">Inna</span></button>
    <button aria-label="Files" title="Files" aria-current={view==='library'?'page':undefined} disabled={!user} onClick={()=>onNavigate('library')}><MenuIcon name="files"/><span className="inna-nav-label">Files</span>{fileCount!==null&&<span className="inna-count">{fileCount}</span>}</button>
    <button title="Chunks" aria-current={view==='knowledge'?'page':undefined} disabled={!user} onClick={()=>onNavigate('knowledge')}><MenuIcon name="knowledge"/><span className="inna-nav-label">Chunks</span></button>
    <button title="Calendar" aria-current={view==='calendar'?'page':undefined} disabled={!user} onClick={()=>onNavigate('calendar')}><MenuIcon name="calendar"/><span className="inna-nav-label">Calendar</span></button>
    </div>
   </div>
   <details className="inna-recents" open><summary>Recents<ChevronDown/></summary>
    <div>{recent.slice(0,10).map(t=><button key={t.id} title={t.title} onClick={()=>onOpen(t.id)}>{t.title}</button>)}</div>
   </details>
   <div className="inna-bottom">
    <button className="inna-settings-entry" type="button" title="Settings" aria-current={view==='settings'?'page':undefined} disabled={!user} onClick={()=>onNavigate('settings')}><MenuIcon name="settings"/><span className="inna-nav-label">Settings</span></button>
    <details><summary title="Help Center" onClick={()=>setCollapsed(false)}><MenuIcon name="help"/><span className="inna-nav-label">Help Center</span><ChevronDown/></summary><p>使用Let’s Inna创建写作任务，点击View继续处理已有任务。</p></details>
   </div>
  </aside>
  <main className="inna-main">
   {launch}
   {children ? <div className={'inna-section inna-'+view}>{children}</div> : <>
   <header className="inna-welcome"><small>Welcome back</small><h1>Innatia.</h1><p>Turn Knowledge &amp; Insights into B2B Content.</p><button disabled={!user} onClick={()=>onNavigate('compose')}><Plus size={17}/>Let's Inna</button></header>
   <div className="inna-filters" role="group" aria-label="Task status">{filters.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);setPage(1);}}>{f}</button>)}</div>
   <div className="inna-table"><div className="inna-scroll"><table className="inna-records"><thead><tr><th><input ref={selectAll} type="checkbox" aria-label="Select visible tasks" checked={allSelected} disabled={!visible.length} onChange={()=>setSelected(allSelected?selected.filter(id=>!visible.some(t=>t.id===id)):[...new Set([...selected,...visible.map(t=>t.id)])])}/></th>{['Task Title','Task Type','Channel','TA','Status','Updated','Action'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{visible.map(t=><tr key={t.id} data-selected={selected.includes(t.id)}><td><input type="checkbox" aria-label={'Select '+t.title} checked={selected.includes(t.id)} onChange={e=>setSelected(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/></td><td title={t.title}>{t.title}</td><td title={t.taskType||'SEO'}>{t.taskType||'SEO'}</td><td title={t.platform}>{t.platform}</td><td title={t.audience}>{t.audience||'—'}</td><td><span className="inna-status">{statuses[t.state]||t.state}</span></td><td><time dateTime={t.updated}>{new Date(t.updated).toLocaleString('sv-SE')}</time></td><td><button onClick={()=>onOpen(t.id)} aria-label={'View '+t.title}>View</button></td></tr>)}</tbody></table>{!visible.length&&<p className="inna-empty">{!user?'Loading tasks…':tasks.length?'No matching tasks.':'No tasks yet.'}</p>}</div>
    {pages>1&&<nav className="inna-pages" aria-label="Task pages">
     <button disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Previous</button>
     <span aria-live="polite">{currentPage} / {pages}</span>
     <button disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>Next</button>
    </nav>}
   </div>
   </>}
  </main>
 </div>;
}
