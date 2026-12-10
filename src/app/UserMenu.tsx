import {useEffect,useRef,useState} from 'react';
import {ChevronDown,LogOut,UserRound} from 'lucide-react';
import {AnimalAvatar} from '../components/pd/Animal';
import type {SaveStatus} from './useSharedWorkspace';
import type {TeamMember} from '../domain/model';

const SAVE_LABEL:Record<SaveStatus,string>={loading:'Conectando…',saving:'Guardando…',saved:'Guardado',conflict:'Conflicto',error:'Sin guardar'};

export function SaveDot({status}:{status:SaveStatus}){
 return <span className={`po-save-dot po-save-${status}`} role="status" aria-live="polite" title={status==='saved'?'Datos confirmados en el servidor':SAVE_LABEL[status]}><i aria-hidden="true"/>{SAVE_LABEL[status]}</span>;
}

export function UserMenu({name,avatar,isAdmin,onProfile,onLogout,viewerId,members,onViewer}:{name:string;avatar?:string;isAdmin:boolean;onProfile:()=>void;onLogout?:()=>void|Promise<void>;viewerId:string;members:TeamMember[];onViewer:(id:string)=>void}){
 const [open,setOpen]=useState(false),[working,setWorking]=useState(false),ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;
  const click=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false)};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};
  document.addEventListener('mousedown',click);document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('mousedown',click);document.removeEventListener('keydown',key)};
 },[open]);
 const first=(name||'').trim().split(/\s+/)[0]||'';
 return <div className="po-user-menu" ref={ref}>
  <button type="button" className="po-user-trigger" aria-haspopup="menu" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
   <AnimalAvatar emoji={avatar} name={name||'IT'} size={30}/><span className="po-user-hello">Hola, <b>{first}</b></span><ChevronDown size={14} aria-hidden="true"/>
  </button>
  {open&&<div className="po-user-pop" role="menu">
   <button type="button" role="menuitem" onClick={()=>{setOpen(false);onProfile()}}><UserRound size={15} aria-hidden="true"/> Mi perfil</button>
   {isAdmin&&<label className="po-user-viewer"><span>Ver como (perfil local)</span><select aria-label="Perfil local" value={viewerId} onChange={e=>onViewer(e.target.value)}><option value="">Equipo</option>{members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.role==='Dirección'?'Perfil':m.role}</option>)}</select></label>}
   {onLogout&&<button type="button" role="menuitem" className="po-user-logout" disabled={working} onClick={async()=>{setWorking(true);try{await onLogout()}finally{setWorking(false)}}}><LogOut size={15} aria-hidden="true"/> {working?'Cerrando…':'Cerrar sesión'}</button>}
  </div>}
 </div>;
}
