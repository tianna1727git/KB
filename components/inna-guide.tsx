'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {compactGuideText,guides,guideTarget} from '../lib/studio/inna-guide.mjs';

export type GuideName=keyof typeof guides;
export type Progress={active:string;records:Partial<Record<GuideName,{step:string;status:'paused'|'done'|'skipped'}>>};
type Point={node:HTMLElement;host:HTMLElement;step:string;text:string};
type Props={active:GuideName|'welcome';saved:string;view:string;taskType:string;
  onAction:(action:'pause'|'skip'|'visit'|'finish'|'seo'|'geo',step?:string)=>void;onMenu:()=>void};

function visible(node:HTMLElement){
  return !node.closest('[hidden],[inert],[aria-hidden="true"]')&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
}

function findPoint({active,saved,view,taskType}:Pick<Props,"active"|"saved"|"view"|"taskType">):Point|null{
  const modal=Array.from(document.querySelectorAll<HTMLElement>('dialog[open],[role="dialog"][aria-modal="true"],[role="dialog"][data-state="open"]')).filter(visible).at(-1);
  const host=modal||document.body;
  const anchors=new Map<string,HTMLElement>();
  host.querySelectorAll<HTMLElement>('[data-guide]').forEach(node=>{
    if(visible(node))anchors.set(node.dataset.guide!,node);
  });
  const ids=Array.from(anchors.keys());
  if(view!=='calendar'&&document.querySelector('.research-workspace'))ids.push('busy');
  const match=guideTarget(active,saved,view,taskType,ids);
  const node=match&&anchors.get(match.target);
  if(!node||!match)return null;
  return {node,host,step:match.step,text:compactGuideText(node.dataset.guideText||match.text)};
}

// A control may be inside a scrolled panel within a dialog. Only illuminate
// the part the user can actually see, never the page behind the panel.
function visibleRect(node:HTMLElement,width:number,height:number){
  const rect=node.getBoundingClientRect();
  let left=Math.max(0,rect.left),top=Math.max(0,rect.top);
  let right=Math.min(width,rect.right),bottom=Math.min(height,rect.bottom);
  for(let parent=node.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
    const {overflowX,overflowY}=getComputedStyle(parent);
    if(overflowX==='visible'&&overflowY==='visible')continue;
    const bounds=parent.getBoundingClientRect();
    if(overflowX!=='visible'){
      left=Math.max(left,bounds.left+parent.clientLeft);
      right=Math.min(right,bounds.left+parent.clientLeft+parent.clientWidth);
    }
    if(overflowY!=='visible'){
      top=Math.max(top,bounds.top+parent.clientTop);
      bottom=Math.min(bottom,bounds.top+parent.clientTop+parent.clientHeight);
    }
  }
  return new DOMRect(left,top,Math.max(0,right-left),Math.max(0,bottom-top));
}

// Place the note outside small dialogs where possible. A manual popover keeps the
// arrow above scroll containers without making the rest of the page inert.
function place(box:HTMLDivElement,{node,host}:Point){
  const W=document.documentElement.clientWidth,H=window.visualViewport?.height??window.innerHeight,edge=12;
  const r=visibleRect(node,W,H),modal=host!==document.body?host.getBoundingClientRect():null;
  const hidden=!r.width||!r.height;
  box.dataset.away=String(hidden);
  const spot=box.querySelector<HTMLElement>('.ig-spotlight');
  if(spot&&!hidden){
    const gap=5;
    Object.assign(spot.style,{left:r.left-gap+'px',top:r.top-gap+'px',
      width:r.width+gap*2+'px',height:r.height+gap*2+'px'});
  }
  const w=box.offsetWidth,h=box.offsetHeight;
  const clamp=(n:number,max:number)=>Math.max(edge,Math.min(max-edge,n));
  const cx=Math.max(edge,Math.min(W-edge,r.x+r.width/2)),cy=Math.max(edge,Math.min(H-edge,r.y+r.height/2));
  let x=0,y=0,tx=0,ty=0,sx=0,sy=0;
  const right=modal?Math.max(modal.right,r.right):r.right;
  const left=modal?Math.min(modal.left,r.left):r.left;
  if(hidden){
    box.style.left=clamp(W-w-20,W-w)+'px';box.style.top=clamp(H-h-20,H-h)+'px';return;
  }
  const launch=node.dataset.guide==='launch';
  const roomOnRight=W-right>w+88,roomOnLeft=left>w+88;
  const preferRight=right-r.right<=r.left-left;
  if((roomOnRight&&preferRight||roomOnLeft&&!preferRight)||(!modal&&(roomOnLeft||roomOnRight))){
    const after=roomOnRight&&(preferRight||!roomOnLeft);
    x=after?right+72:left-w-72;
    if(launch)x=clamp(x+Math.min(150,Math.max(0,W-x-w-edge)),W-w);
    y=clamp(launch?r.bottom-h+10:cy-h/2-6,H-h);
    sx=after?x-4:x+w+4;sy=y+Math.min(h/2,36);
    tx=after?r.right+10:r.left-10;ty=cy;
  }else{
    let high=modal?.top??r.top,low=modal?.bottom??r.bottom;
    if(Math.max(high,H-low)<h+55){high=r.top;low=r.bottom;}
    const below=high<h+55||(!modal&&H-low>high)||(modal&&low-r.bottom<r.top-high&&H-low>=h+55);
    x=clamp(cx-w/2+(cx<W/2?45:-45),W-w);
    y=clamp(below?low+43:high-h-43,H-h);
    sx=x+w/2;sy=below?y-2:y+h+2;
    tx=cx;ty=below?r.bottom+10:r.top-10;
  }
  box.style.left=x+'px';box.style.top=y+'px';
  const startX=sx-x,startY=sy-y,endX=tx-x,endY=ty-y;
  const dx=tx-sx,dy=ty-sy;
  const bend=Math.min(40,Math.hypot(dx,dy)*.42);
  const midX=startX+dx*.6+(Math.abs(dx)<Math.abs(dy)?bend:0);
  const midY=startY+dy*.55+(Math.abs(dx)>=Math.abs(dy)?bend:0);
  const theta=Math.atan2(endY-midY,endX-midX);
  const wing=(a:number,len:number)=>[endX-len*Math.cos(theta+a),endY-len*Math.sin(theta+a)].join(' ');
  box.querySelector('.ig-line')?.setAttribute('d',`M${startX} ${startY} Q${midX} ${midY} ${endX} ${endY} M${wing(.45,12)} L${endX} ${endY} ${wing(-.48,10)}`);
}

function Note({point,props}:{point:Point;props:Props}){
  const {active,onAction,onMenu}=props;
  const box=useRef<HTMLDivElement>(null);
  const welcome=active==='welcome';
  const steps=welcome?[]:guides[active].steps;
  const index=steps.findIndex(s=>s.id===(point.step||props.saved));
  const final=!welcome&&point.step===steps[steps.length-1].id;
  useLayoutEffect(()=>{
    const el=box.current!;
    if(!el.isConnected||!point.node.isConnected)return;
    if(el.showPopover&&!el.matches(':popover-open'))el.showPopover();
    let frame=0;
    const move=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>place(el,point));};
    place(el,point);
    const observer=new ResizeObserver(move);
    observer.observe(point.node);observer.observe(el);observer.observe(point.host);
    document.addEventListener('scroll',move,true);
    document.addEventListener('transitionend',move,true);
    window.addEventListener('resize',move);
    window.visualViewport?.addEventListener('resize',move);
    window.visualViewport?.addEventListener('scroll',move);
    return ()=>{
      cancelAnimationFrame(frame);observer.disconnect();
      document.removeEventListener('scroll',move,true);document.removeEventListener('transitionend',move,true);window.removeEventListener('resize',move);
      window.visualViewport?.removeEventListener('resize',move);
      window.visualViewport?.removeEventListener('scroll',move);
      if(el.hidePopover&&el.matches(':popover-open'))el.hidePopover();
    };
  },[point]);
  return <div ref={box} data-welcome={welcome} popover="manual" className="inna-guide" role="region" aria-label="Inna Guide">
    {!welcome&&<div className="ig-spotlight" aria-hidden="true"/>}
    <svg aria-hidden="true" width="1" height="1"><path className="ig-line" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
    <div className="ig-caption"><b>Inna Guide</b>{!welcome&&<span>{index+1}/{steps.length}</span>}
      {welcome&&<button type="button" aria-label="关闭新手提示" onClick={()=>onAction('skip')}><X size={15}/></button>}</div>
    <div className="ig-copy" role="status">{point.text}</div>
    <div className="ig-tools">
      <button className="ig-locate" type="button" onClick={()=>point.node.scrollIntoView({block:'center',inline:'nearest'})}>定位到这一步</button>
      {welcome?<button type="button" onClick={onMenu}>查看任务指引</button>:final?
        <button type="button" onClick={()=>onAction('finish',point.step)}>完成指引</button>:
        <><button type="button" onClick={()=>onAction('pause')}>暂停</button>
        <button type="button" onClick={()=>onAction('skip')}>跳过指引</button></>}
    </div>
  </div>;
}

export function InnaGuide(props:Props){
  const {active,saved,view,taskType,onAction}=props;
  const [point,setPoint]=useState<Point|null>(null);
  useEffect(()=>{
    let frame=0;
    function sync(){
      const next=findPoint({active,saved,view,taskType});
      setPoint(old=>old?.node===next?.node&&old?.text===next?.text&&old?.step===next?.step&&old?.host===next?.host?old:next);
      if(next?.step&&next.step!==saved)onAction('visit',next.step);
    }
    function queue(){cancelAnimationFrame(frame);frame=requestAnimationFrame(sync);}
    function choose(event:MouseEvent){
      const target=(event.target as Element)?.closest<HTMLElement>('[data-guide]')?.dataset.guide;
      if(active==='welcome'&&target)onAction('skip');
      if(active==='seo'&&target==='geo-type')onAction('geo');
      if(active==='geo'&&target==='seo-type')onAction('seo');
    }
    const observer=new MutationObserver(queue);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','aria-hidden','inert','data-state','data-step','data-guide','data-guide-text','class']});
    document.addEventListener('click',choose,true);window.addEventListener('resize',queue);
    sync();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener('click',choose,true);window.removeEventListener('resize',queue);};
  },[active,saved,view,taskType,onAction]);
  return point&&point.node.isConnected?createPortal(<Note point={point} props={props}/>,point.host):null;
}
