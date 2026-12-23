import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {today,plus} from '../lib/studio/seo-board';
type Entry={id:string;date:string;mode:string;title:string;board:string;keyword:string};
type Props={entries:Entry[];date:string;move:(d:string)=>void;open:(e:Entry)=>void};
const modes=['日','周','月'];
export function ContentCalendar({entries,date,move,open}:Props){
 const [mode,set]=useState('月');
 const month=date.slice(0,7),first=month+'-01',start=mode==='月'?first:date;
 const offset=mode==='日'?0:new Date(start).getUTCDay();
 const days=mode==='日'?1:mode==='周'?7:7*Math.ceil((offset+new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate())/7);
 const dates=Array.from({length:days},(_,i)=>plus(start,i-offset));
 const shift=(n:number)=>move(mode==='月'?plus(first,n<0?-1:32).slice(0,7)+'-01':plus(date,n*(mode==='日'?1:7)));
 const label=(s:string)=>s.slice(0,4)+'年'+Number(s.slice(5,7))+'月';
 const inspect=(d:string)=>{move(d);set('日')};
 const now=today();
 return <section className="schedule" aria-label="发文日历">
  <div className="schedule-bar">
   <button onClick={()=>move(today())}>今天</button>
   <button aria-label={'上一'+mode} onClick={()=>shift(-1)}><ChevronLeft size={16}/></button>
   <button aria-label={'下一'+mode} onClick={()=>shift(1)}><ChevronRight size={16}/></button>
   <span aria-live="polite">{mode==='周'?dates[0]+' 至 '+dates[6]:label(date)+(mode==='日'?Number(date.slice(-2))+'日':'')}</span>
   <div>{modes.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>set(m)}>{m}</button>)}</div>
  </div>
  <div className="schedule-scroll"><div className="schedule-grid" data-mode={mode}>
   {mode!=='日'&&[...'日一二三四五六'].map(d=><span key={d}>周{d}</span>)}
   {dates.map(d=>{
    const events=entries.filter(e=>e.date===d);
    return <div key={d} data-muted={mode==='月'&&!d.startsWith(month)}>
     <button className="schedule-date" aria-current={d===now?'date':undefined} aria-label={d+'，'+events.length+'篇'} onClick={()=>inspect(d)}>{Number(d.slice(-2))}</button>
     {events.slice(0,mode==='月'?2:undefined).map(e=><button className="schedule-item" key={e.board+':'+e.id} title={e.keyword+' · '+e.title} onClick={()=>open(e)}>{e.mode} · {e.title}</button>)}
     {mode==='月'&&events.length>2&&<button onClick={()=>inspect(d)}>还有{events.length-2}篇</button>}
    </div>
   })}
  </div></div>
 </section>;
}
