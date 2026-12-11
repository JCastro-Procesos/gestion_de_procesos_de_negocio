import {useState} from 'react';
import {Check, ChevronDown, CircleAlert, Link2, Plus, X} from 'lucide-react';
import type {Deliverable, DeliverableStatus, Project, Stage, Workspace} from '../../domain/model';
import {availableFromCatalog, canSetStatus, coverage, decide, fromCatalog, proposed} from '../../domain/deliverables';
import {useSharedControls} from '../../app/ProjectControlsContext';
import {stageUnits} from '../../domain/deliverableWeights';

const STATUS_TONE: Record<DeliverableStatus, string> = {'Propuesto': 'warn', 'Aprobado': 'ok', 'En elaboración': 'run', 'Entregado': 'ok', 'Rechazado': 'off'};
const EDITABLE: DeliverableStatus[] = ['En elaboración', 'Entregado'];

/** Entregables del proyecto por etapa: se eligen del catálogo de la metodología o se proponen y esperan aprobación de Gerencia. */
export function ProjectDeliverablesPanel({workspace, project, stages, catalog, authorName, stageId}: {workspace: Workspace; project: Project; stages: Stage[]; catalog: string[]; authorName: string; stageId?: string}) {
  /* Con stageId se muestra dentro de la tarjeta de esa etapa (sin encabezado propio y siempre abierto). */
  const embedded = !!stageId;
  const shared = useSharedControls();
  const [open, setOpen] = useState(false);
  const [openStages, setOpenStages] = useState<Set<string>>(new Set());
  const toggleStage = (id: string) => setOpenStages(cur => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const [adding, setAdding] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [mode, setMode] = useState<'catalogo' | 'nuevo'>('catalogo');
  const [name, setName] = useState(''), [desc, setDesc] = useState('');
  const list = project.deliverables ?? [];
  const cov = coverage(project, stages);
  const missing = cov.filter(c => !c.hasDeliverable);
  const visible = embedded ? cov.filter(c => c.stageId === stageId) : cov;
  const isOpen = embedded || open;
  const saveAll = (next: Deliverable[]) => { void shared.update(w => ({...w, projects: w.projects.map(p => p.id === project.id ? {...p, deliverables: next, updatedAt: new Date().toISOString()} : p)})); };
  const patch = (id: string, change: Partial<Deliverable>) => saveAll(list.map(d => d.id === id ? {...d, ...change} : d));
  const reset = () => { setAdding(null); setPicks([]); setName(''); setDesc(''); setMode('catalogo'); };
  const add = (stageId: string) => {
    if (mode === 'catalogo') { if (!picks.length) return; saveAll([...list, ...picks.map(n => fromCatalog(n, stageId, authorName))]); }
    else { if (name.trim().length < 3) return; const nuevo = proposed(name, stageId, authorName, desc); saveAll([...list, shared.canAuthorize ? decide(nuevo, true, authorName) : nuevo]); }
    reset();
  };
  const disabled = !shared.canEdit || shared.blocked;
  return <section className={`po-deliv ${isOpen ? 'is-open' : 'is-closed'} ${embedded ? 'po-deliv-embedded' : ''}`} aria-label="Entregables del proyecto">
    {!embedded && <button type="button" className="po-deliv-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span className="po-deliv-toggle-text"><span className="po-deliv-title">Entregables del proyecto</span>{open && <span className="po-deliv-desc">Cada etapa debe tener al menos un entregable. Elígelos del marco de trabajo de la metodología o propón uno nuevo; los propuestos esperan la aprobación de Gerencia.</span>}</span>
      <span className={`po-deliv-count ${missing.length ? 'warn' : 'ok'}`}>{cov.length - missing.length} de {cov.length} etapas con entregable</span>
      <ChevronDown size={18} className="po-deliv-chevron" aria-hidden="true"/></button>}
    {isOpen && !embedded && missing.length > 0 && <p className="po-deliv-alert" role="status"><CircleAlert size={15}/> Falta entregable en: {missing.map(m => m.stageName).join(' · ')}</p>}
    {isOpen && visible.map(c => {
      const stage = stages.find(s => s.id === c.stageId)!;
      const items = list.filter(d => d.stageId === c.stageId);
      const options = availableFromCatalog(catalog, project, c.stageId);
      const stageOpen = embedded || openStages.has(c.stageId) || adding === c.stageId;
      const unitOf = new Map(stageUnits(stage, list).map(u => [u.id, u]));
      return <div key={c.stageId} className="po-deliv-stage">
        <h4>{embedded ? <span className="po-deliv-stage-title"><span className={`po-deliv-dot ${c.hasDeliverable ? 'ok' : 'warn'}`}/>Entregables de la etapa<em>{c.delivered}/{c.total} entregados{!c.hasDeliverable ? ' · falta al menos uno' : ''}</em></span> : <button type="button" className="po-deliv-stage-toggle" aria-expanded={stageOpen} onClick={() => toggleStage(c.stageId)}><ChevronDown size={15} className="po-deliv-chevron" aria-hidden="true"/><span className={`po-deliv-dot ${c.hasDeliverable ? 'ok' : 'warn'}`}/>{stage.order}. {stage.name}<em>{c.delivered}/{c.total} entregados</em></button>}
          <button type="button" className="po-deliv-add" disabled={disabled} onClick={() => { setOpenStages(cur => new Set(cur).add(c.stageId)); setAdding(adding === c.stageId ? null : c.stageId); setPicks([]); setMode(options.length ? 'catalogo' : 'nuevo'); }}><Plus size={14}/> Agregar entregable</button></h4>
        {stageOpen && items.length === 0 && adding !== c.stageId && <p className="po-deliv-empty">Aún no hay entregable en esta etapa.</p>}
        {stageOpen && items.map(d => <div key={d.id} className={`po-deliv-row ${d.status === 'Rechazado' ? 'rejected' : ''}`}>
          <div className="po-deliv-main"><b>{d.name}</b><small>{(() => { const u = unitOf.get(d.id); return u ? `Pesa ${Math.round(u.weight)}% de la etapa · ${u.activities ? `${u.activities} actividad${u.activities === 1 ? '' : 'es'} ligada${u.activities === 1 ? '' : 's'}` : 'sin actividades ligadas (avanza al marcarlo Entregado)'} · ` : ''; })()}{d.source === 'Catálogo' ? 'Del catálogo de la metodología' : `Propuesto por ${d.proposedBy || 'el equipo'}`}{d.description ? ` · ${d.description}` : ''}{d.decidedBy ? ` · ${d.status === 'Rechazado' ? 'Rechazado' : 'Aprobado'} por ${d.decidedBy}` : ''}</small></div>
          {d.status === 'Propuesto' || d.status === 'Rechazado'
            ? <span className="po-deliv-actions"><span className={`po-deliv-pill ${STATUS_TONE[d.status]}`}>{d.status === 'Propuesto' ? 'Pendiente de aprobación' : 'Rechazado'}</span>
                {d.status === 'Propuesto' && shared.canAuthorize && <><button type="button" className="po-deliv-ok" onClick={() => saveAll(list.map(x => x.id === d.id ? decide(x, true, authorName) : x))}><Check size={13}/> Aprobar</button><button type="button" className="po-deliv-no" onClick={() => saveAll(list.map(x => x.id === d.id ? decide(x, false, authorName) : x))}><X size={13}/> Rechazar</button></>}
                {d.status === 'Rechazado' && !disabled && <button type="button" className="po-deliv-no" onClick={() => saveAll(list.filter(x => x.id !== d.id))}>Quitar</button>}</span>
            : <span className="po-deliv-actions">
                <select aria-label={`Estado de ${d.name}`} disabled={disabled} value={d.status} onChange={e => { const s = e.target.value as DeliverableStatus; if (canSetStatus(d, s)) patch(d.id, {status: s}); }}>{(d.status === 'Aprobado' ? ['Aprobado', ...EDITABLE] : EDITABLE).map(s => <option key={s}>{s}</option>)}</select>
                <select aria-label={`Responsable de ${d.name}`} disabled={disabled} value={d.ownerId ?? ''} onChange={e => patch(d.id, {ownerId: e.target.value || undefined})}><option value="">Sin responsable</option>{workspace.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                <label className="po-deliv-link"><Link2 size={13}/><input type="url" aria-label={`Enlace de evidencia de ${d.name}`} placeholder="https://… evidencia" disabled={disabled} defaultValue={d.evidenceUrl ?? ''} onBlur={e => { const v = e.target.value.trim(); if (v !== (d.evidenceUrl ?? '')) patch(d.id, {evidenceUrl: v || undefined}); }}/></label>
                {d.evidenceUrl?.startsWith('https://') && <a href={d.evidenceUrl} target="_blank" rel="noopener noreferrer">Ver ↗</a>}
                {!disabled && <button type="button" className="po-deliv-no" aria-label={`Quitar ${d.name}`} onClick={() => { if (window.confirm(`¿Quitar el entregable “${d.name}”?`)) saveAll(list.filter(x => x.id !== d.id)); }}><X size={13}/></button>}</span>}
        </div>)}
        {stageOpen && adding === c.stageId && <form className="po-deliv-form" onSubmit={e => { e.preventDefault(); add(c.stageId); }}>
          <div className="po-deliv-modes" role="tablist"><button type="button" role="tab" aria-selected={mode === 'catalogo'} className={mode === 'catalogo' ? 'on' : ''} onClick={() => setMode('catalogo')} disabled={!options.length}>Del catálogo ({options.length})</button><button type="button" role="tab" aria-selected={mode === 'nuevo'} className={mode === 'nuevo' ? 'on' : ''} onClick={() => setMode('nuevo')}>Proponer uno nuevo</button></div>
          {mode === 'catalogo'
            ? <div className="po-deliv-picks" role="group" aria-label="Entregables del catálogo"><small>Marca los entregables que esta etapa necesita:</small>{options.map(o => <label key={o} className={picks.includes(o) ? 'on' : ''}><input type="checkbox" checked={picks.includes(o)} onChange={e => setPicks(cur => e.target.checked ? [...cur, o] : cur.filter(x => x !== o))}/>{o}</label>)}</div>
            : <><input aria-label="Nombre del entregable propuesto" placeholder="Nombre del entregable" value={name} onChange={e => setName(e.target.value)}/><input aria-label="Para qué sirve" placeholder="¿Para qué sirve? (opcional)" value={desc} onChange={e => setDesc(e.target.value)}/><small>{shared.canAuthorize ? 'Se agrega aprobado porque tu perfil puede autorizar.' : 'Quedará como “Propuesto” hasta que Gerencia lo apruebe.'}</small></>}
          <div><button type="button" className="button button-secondary" onClick={reset}>Cancelar</button><button type="submit" className="button button-primary" disabled={mode === 'catalogo' ? !picks.length : name.trim().length < 3}>{mode === 'catalogo' ? (picks.length > 1 ? `Agregar ${picks.length} entregables` : 'Agregar') : shared.canAuthorize ? 'Agregar' : 'Proponer'}</button></div>
        </form>}
      </div>;
    })}
  </section>;
}
