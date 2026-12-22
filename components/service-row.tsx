'use client';
import {ChevronDown, type LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';

type ServiceProps={
  title:string; description:string; icon:LucideIcon; children:ReactNode;
  status?:string; ready?:boolean; initialOpen?:boolean;
};

export function ServiceRow({title,description,icon:Icon,status,ready,children,initialOpen}:ServiceProps){
  return <details className="integration-row" open={initialOpen}>
    <summary>
      <span className="service-icon"><Icon size={18} aria-hidden/></span>
      <span className="integration-copy"><strong>{title}</strong><small>{description}</small></span>
      {status&&<span className="integration-state" data-ready={ready}>{status}</span>}
      <ChevronDown className="integration-arrow" size={16} aria-hidden/>
    </summary>
    <div className="integration-body">{children}</div>
  </details>;
}
