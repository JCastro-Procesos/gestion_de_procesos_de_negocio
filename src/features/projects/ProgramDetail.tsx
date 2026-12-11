import {useState} from 'react';
import {ArrowLeft, Edit3, FolderTree, Plus, X} from 'lucide-react';
import type {Project, Workspace} from '../../domain/model';
import {componentsOf, programProgress} from '../../domain/programs';
import {officialProjectProgress} from '../../domain/projectProgress';
import {isOffOperation} from '../../domain/projectStatus';
import {Bar, Empty, ProjectStatusPill, Ring, Stat, shortDate} from '../../components/pd';
import {Avatar, Button, TrafficBadge} from '../../components/ui';

/** Ficha de un Programa: se define y se le da seguimiento por el avance de sus proyectos componentes (sin etapas, actividades ni tareas propias). */
export function ProgramDetail({workspace, project, canEdit, onBack, onEdit, onOpen, onLink, onNewComponent}: {
  workspace: Workspace; project: Project; canEdit: boolean; onBack: () => void; onEdit: () => void; onOpen: (id: string) => void;
  onLink: (componentId: string, programId: string) => void; onNewComponent: () => void;
}) {
  const [pick, setPick] = useState('');
  const comps = componentsOf(workspace.projects, project.id);
  const live = comps.filter(c => !isOffOperation(c));
  const progress = programProgress(workspace, project);
  const owner = workspace.members.find(m => m.id === project.ownerId);
  const progressOf = (c: Project) => officialProjectProgress(workspace.stages.filter(s => s.projectId === c.id), c.planType);
  const candidates = workspace.projects.filter(p => !p.isProgram && p.id !== project.id && p.parentProjectId !== project.id);
  return <div className="page-stack">
    <div className="detail-back-row"><button className="back-link" onClick={onBack}><ArrowLeft size={15}/> Volver al portafolio</button>
      <div className="detail-actions">{canEdit && <Button onClick={onEdit}><Edit3 size={14}/> Editar programa</Button>}</div></div>
    <section className="pd-panel po-program-hero" aria-label="Programa">
      <div className="po-program-hero-main">
        <span className="pd-eyebrow"><FolderTree size={14}/> Programa · {project.area}</span>
        <h1>{project.name}</h1>
        <p>{project.goal || 'Aún no se ha registrado el objetivo del programa.'}</p>
        <div className="po-program-badges"><ProjectStatusPill status={project.status}/><TrafficBadge value={project.semaforo}/></div>
        <dl className="po-program-meta">
          <div><dt>Responsable</dt><dd><Avatar name={owner?.name || 'Sin asignar'} color={owner?.color} size="sm"/> {owner?.name || 'Sin asignar'}</dd></div>
          <div><dt>Patrocinador</dt><dd>{project.sponsor || 'Por definir'}</dd></div>
          <div><dt>Inicio</dt><dd>{shortDate(project.startDate)}</dd></div>
          <div><dt>Fecha objetivo</dt><dd>{shortDate(project.dueDate)}</dd></div>
        </dl>
      </div>
      <div className="po-program-hero-ring"><Ring value={progress} size={104} label={`Avance del programa ${progress} por ciento`}/><small>Avance del programa</small></div>
    </section>
    <div className="pd-grid pd-g3 po-program-stats">
      <Stat label="Proyectos componentes" value={comps.length} note={`${live.length} en operación`}/>
      <Stat label="Avance consolidado" value={`${progress}%`} note="Promedio de los componentes en operación" tone="teal"/>
      <Stat label="Completados" value={comps.filter(c => c.status === 'Completado').length} note="Estatus Completado" tone="violet"/>
    </div>
    <section className="pd-panel" aria-label="Definición del programa">
      <h3>Definición y seguimiento</h3>
      <div className="po-program-def">
        <div><b>Objetivo</b><p>{project.goal || 'Por definir'}</p></div>
        <div><b>Alcance</b><p>{project.description || 'Por definir'}</p></div>
        <div><b>Forma de seguimiento</b><p>Por avance de los proyectos componentes. Cada componente pesa igual; los congelados y cancelados no cuentan. El semáforo toma el peor de los componentes.</p></div>
      </div>
    </section>
    <section className="pd-panel" aria-label="Proyectos componentes">
      <div className="po-program-head"><h3>Proyectos componentes <em>{comps.length}</em></h3>
        {canEdit && <div className="po-program-actions">
          <Button variant="primary" onClick={onNewComponent}><Plus size={14}/> Nuevo proyecto componente</Button>
          <select className="input compact-input" aria-label="Vincular un proyecto existente" value={pick} onChange={e => { const id = e.target.value; setPick(''); if (id) onLink(id, project.id); }}>
            <option value="">Vincular proyecto existente…</option>{candidates.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
      </div>
      {comps.length ? <div className="pd-list">{comps.map(c => {
        const o = workspace.members.find(m => m.id === c.ownerId);
        return <div key={c.id} className="po-program-row">
          <button type="button" className="pd-row" onClick={() => onOpen(c.id)}>
            <span className="po-program-row-name"><strong>{c.name}</strong><small>{c.area} · {o?.name.split(' ')[0] ?? 'Sin responsable'} · {shortDate(c.dueDate)}</small></span>
            <span className="po-program-row-bar"><Bar value={progressOf(c)}/><small>{progressOf(c)}%</small></span>
            <span className="po-program-row-state"><ProjectStatusPill status={c.status}/>{!isOffOperation(c) && <TrafficBadge value={c.semaforo}/>}</span>
          </button>
          {canEdit && <button type="button" className="icon-button" aria-label={`Quitar ${c.name} del programa`} title="Quitar del programa" onClick={() => onLink(c.id, '')}><X size={14}/></button>}
        </div>;
      })}</div> : <Empty title="Aún no hay proyectos componentes" text="Crea un proyecto nuevo dentro del programa o vincula uno que ya exista."/>}
    </section>
  </div>;
}
