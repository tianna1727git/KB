'use client';
import {AlertCircle,Check,Info,X} from 'lucide-react';
import './ui-feedback.css';

type Props={children:React.ReactNode;tone?:'info'|'success'|'error';variant?:'inline'|'toast';id?:string;onDismiss?:()=>void};
/** Persistent inline feedback for forms; dismissible capsules for transient notices. */
export function UIFeedback({children,tone='info',variant='inline',id,onDismiss}:Props){
 const Icon=tone==='error'?AlertCircle:tone==='success'?Check:Info;
 return <div id={id} className="ui-feedback" data-tone={tone} data-variant={variant} role={tone==='error'?'alert':'status'}>
  <span className="ui-feedback-icon"><Icon size={16} aria-hidden="true"/></span>
  <span className="ui-feedback-text">{children}</span>
  {onDismiss&&<button type="button" className="ui-feedback-close" aria-label="关闭提示" onClick={onDismiss}><X size={15} aria-hidden="true"/></button>}
 </div>;
}
