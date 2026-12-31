'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronDown,ChevronLeft,Plus,CalendarDays} from 'lucide-react';
import './writing-home.css';
import {reviewEvents} from '../lib/studio/seo-review.mjs';
import {today} from '../lib/studio/seo-board';
import {sidebarMotion} from './sidebar-springs';

type Event={id:string;title:string;audience?:string;date:string;taskId?:string;status:string;overdue:boolean;locked:boolean;updated:string;channel?:string};
type Series={id:string;keyword:string;audience?:string;confirmed:boolean;events:Event[];taskType?:'GEO'|'SEO'};
type Task={id:string;title:string;keyword?:string;platform?:string;audience?:string;state:string;updated:string;taskType?:string;
 writingBrief?:{boardId?:string;boardItem?:string};schedule?:Event&{board:string};};
type Props={onHelp:()=>void;view?:'content'|'library'|'knowledge'|'calendar'|'task'|'settings';children?:React.ReactNode;launch?:React.ReactNode;tasks:Task[];boards?:Series[];onSchedule?:(board:string,item:string)=>void;user?:{name:string;email:string};onNavigate:(view:string)=>void;onOpen:(id:string)=>void};
const statuses:Record<string,string>={waiting:'In Progress',running:'In Progress',done:'Completed',failed:'Attention'};
const pageSize=10;
const filters=['All','Scheduled','Completed','In Progress','Attention'];
const scheduleLabels:Record<string,string>={'待生成 Brief':'Brief pending','Brief 待确认':'Review Brief','写作中':'Writing','待审核':'In Review','待发布':'To Publish','已发布':'Published','需处理':'Attention'};

function combineTasks(tasks:Task[],boards:Series[]){
 const byId=new Map(tasks.map(t=>[t.id,t]));
 const scheduled=new Map<string,Task>();
 for(const b of boards){
  if(!b.confirmed)continue;
  const followUps=reviewEvents(b,today()).map(e=>({...e,locked:e.completed}));
  for(const e of [...b.events,...followUps] as Event[]){
   const key=b.id+':'+e.id;
   const writing=e.taskId&&byId.get(e.taskId);
   const state=e.locked?'done':e.overdue||e.status==='需处理'?'failed':'waiting';
   scheduled.set(key,{...(writing||{}),id:e.taskId||'scheduled:'+key,state,
    title:writing?writing.title:e.title,keyword:b.keyword,platform:e.channel||'官网',audience:e.audience||b.audience,taskType:b.taskType||'SEO',
    updated:e.updated,schedule:{...e,board:b.id}});
  }
 }
 // After a Brief becomes a writing task, the exact same row now opens it.
 // Manuscripts from title selection remain accessible inside the parent batch.
 const other=tasks.filter(t=>{
  const ref=t.writingBrief;
  return !ref?.boardId||!scheduled.has(ref.boardId+':'+ref.boardItem);
 });
 return [...other,...scheduled.values()].sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated)||(a.schedule?.date||'').localeCompare(b.schedule?.date||''));
}

function MenuIcon({name}:{name:'writing'|'files'|'knowledge'|'calendar'|'settings'|'help'}){
 return <svg aria-hidden="true" focusable="false" fill="currentColor"><use href={'/workspace-menu.svg#'+name}/></svg>;
}

export function WritingHome({onHelp,view='content',children,launch,tasks,boards=[],user,onNavigate,onOpen,onSchedule}:Props){
 const [collapsed,setCollapsed]=useState(false);
 const [filter,setFilter]=useState('All'),[selected,setSelected]=useState<string[]>([]);
 const [kind,setKind]=useState('All');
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
 const recent=combineTasks(tasks,boards);
 const open=(t:Task)=>t.schedule&&!t.schedule.taskId?onSchedule?.(t.schedule.board,t.schedule.id):onOpen(t.id);
 const matches=recent.filter(t=>(kind==='All'||kind===(t.taskType||'SEO'))&&
   (filter==='All'||(filter==='Scheduled'?t.schedule&&!t.schedule.locked:statuses[t.state]===filter)));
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
    <button data-guide="home" title="Inna" aria-current={view==='content'||view==='task'?'page':undefined} onClick={()=>{if(view!=='content'||launch)onNavigate('content');setFilter('All');setKind('All');setPage(1);}}><MenuIcon name="writing"/><span className="inna-nav-label">Inna</span></button>
    <button aria-label="Files" data-guide="files" title="Files" aria-current={view==='library'?'page':undefined} disabled={!user} onClick={()=>onNavigate('library')}><MenuIcon name="files"/><span className="inna-nav-label">Files</span>{fileCount!==null&&<span className="inna-count">{fileCount}</span>}</button>
    <button data-guide="chunks" title="Chunks" aria-current={view==='knowledge'?'page':undefined} disabled={!user} onClick={()=>onNavigate('knowledge')}><MenuIcon name="knowledge"/><span className="inna-nav-label">Chunks</span></button>
    <button data-guide="calendar" title="Calendar" aria-current={view==='calendar'?'page':undefined} disabled={!user} onClick={()=>onNavigate('calendar')}><MenuIcon name="calendar"/><span className="inna-nav-label">Calendar</span></button>
    </div>
   </div>
   <details className="inna-recents" open><summary>Recents<ChevronDown/></summary>
    <div>{recent.slice(0,10).map(t=><button key={t.id} title={t.title} onClick={()=>open(t)}>{t.title}</button>)}</div>
   </details>
   <div className="inna-bottom">
    <button className="inna-settings-entry" type="button" data-guide="settings" title="Settings" aria-current={view==='settings'?'page':undefined} disabled={!user} onClick={()=>onNavigate('settings')}><MenuIcon name="settings"/><span className="inna-nav-label">Settings</span></button>
    <button className="inna-settings-entry" type="button" title="Help Center" aria-label="Help Center" aria-haspopup="dialog" disabled={!user} onClick={onHelp}><MenuIcon name="help"/><span className="inna-nav-label">Help Center</span></button>
   </div>
  </aside>
  <main className="inna-main">
   {launch}
   {children ? <div className={'inna-section inna-'+view}>{children}</div> : <>
   <header className="inna-welcome"><small>Welcome back</small><h1>Innatia.</h1><p>Turn Knowledge &amp; Insights into B2B Content.</p><button data-guide="launch" disabled={!user} onClick={()=>onNavigate('compose')}><Plus size={17}/>Let's Inna</button></header>
   <div className="inna-task-filters">
    <div className="inna-filters" role="group" aria-label="Task status">{filters.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);setPage(1);}}>{f}</button>)}</div>
    <div className="inna-filters" role="group" aria-label="Task type">{['All','SEO','GEO'].map(f=><button key={f} aria-pressed={f===kind} onClick={()=>{setKind(f);setPage(1);}}>{f==='All'?'All types':f}</button>)}</div>
   </div>
   <div className="inna-table"><div className="inna-scroll"><table className="inna-records"><thead><tr><th><input ref={selectAll} type="checkbox" aria-label="Select visible tasks" checked={allSelected} disabled={!visible.length} onChange={()=>setSelected(allSelected?selected.filter(id=>!visible.some(t=>t.id===id)):[...new Set([...selected,...visible.map(t=>t.id)])])}/></th>{['Task Title','Task Type','Channel','TA','Status','Updated','Action'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{visible.map(t=><tr key={t.id} data-selected={selected.includes(t.id)}><td><input type="checkbox" aria-label={'Select '+t.title} checked={selected.includes(t.id)} onChange={e=>setSelected(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/></td><td title={t.title}><span className="inna-task-title">{t.title}</span>
     {t.schedule&&<button className="inna-planned-date" title={t.keyword+' · '+t.schedule.date}
       aria-label={'Open calendar: '+t.title+' '+t.schedule.date} onClick={()=>onSchedule?.(t.schedule!.board,t.schedule!.id)}>
       <CalendarDays aria-hidden="true" size={12}/><time dateTime={t.schedule.date}>{t.schedule.date}</time>
       {t.schedule.overdue&&' · Overdue'}</button>}
     </td><td title={t.taskType||'SEO'}><span className="inna-task-kind" data-kind={t.taskType||'SEO'}>{t.taskType||'SEO'}</span></td><td title={t.platform}>{t.platform}</td><td title={t.audience}>{t.audience||'—'}</td><td><span className="inna-status">{t.schedule?scheduleLabels[t.schedule.status]||t.schedule.status:statuses[t.state]||t.state}</span></td><td><time dateTime={t.updated}>{new Date(t.updated).toLocaleString('sv-SE')}</time></td><td><button onClick={()=>open(t)} aria-label={'View '+t.title}>View</button></td></tr>)}</tbody></table>{!visible.length&&<p className="inna-empty">{!user?'Loading tasks…':recent.length?'No matching tasks.':'No tasks yet.'}</p>}</div>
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
