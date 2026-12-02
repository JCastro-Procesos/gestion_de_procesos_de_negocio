import {useMemo, useState, type FormEvent} from 'react';
import {ChevronLeft, ChevronRight, Plus} from 'lucide-react';
import type {Project, Task, TaskStatus, Workspace} from '../../domain/model';
import {TASK_STATUSES} from '../../domain/portfolio';
import {dueDateOverdue} from '../../domain/metrics';
import {addDaysIso, isoDay, todayIso, weekEndIso} from '../../domain/workFilters';
import {Avatar, PriorityBadge, dateLabel} from '../../components/ui';
import {Empty} from '../../components/pd';

interface Common {tasks: Task[]; workspace: Workspace; onOpen: (t: Task) => void; onStatus: (t: Task, s: TaskStatus) => void}
const progressOf = (t: Task) => t.status === 'Completado' ? 100 : t.subtasks.length ? Math.round(t.subtasks.filter(s => s.done).length / t.subtasks.length * 100) : t.status === 'En Revisión' ? 85 : t.status === 'En Proceso' ? 50 : 0;
const statusDot = (s: TaskStatus) => s === 'Completado' ? 'ok' : s === 'En Proceso' ? 'run' : s === 'En Revisión' ? 'rev' : 'todo';
const projName = (ws: Workspace, id: string) => ws.projects.find(p => p.id === id)?.name ?? 'Proyecto no encontrado';

/** Lista agrupada por estado, al estilo ClickUp: encabezado plegable, filas compactas y alta rápida al pie de cada grupo. */
export function TaskListView({tasks, workspace, onOpen, onStatus, projects, defaultProjectId, onQuickAdd}: Common & {projects: Project[]; defaultProjectId: string; onQuickAdd: (title: string, status: TaskStatus, projectId: string) => void}) {
  const [closed, setClosed] = useState<string[]>(['Completado']);
  const [adding, setAdding] = useState<TaskStatus | null>(null);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const pid = projectId && projects.some(p => p.id === projectId) ? projectId : defaultProjectId || projects[0]?.id || '';
  const submit = (e: FormEvent, status: TaskStatus) => { e.preventDefault(); const t = title.trim(); if (!t || !pid) return; onQuickAdd(t, status, pid); setTitle(''); };
  return <div className="po-tl">
    {TASK_STATUSES.map(status => {
      const rows = tasks.filter(t => t.status === status);
      const isClosed = closed.includes(status);
      return <section key={status} className="po-tl-group" aria-label={status}>
        <h4><button type="button" aria-expanded={!isClosed} onClick={() => setClosed(c => isClosed ? c.filter(x => x !== status) : [...c, status])}><span className={`po-tl-dot ${statusDot(status)}`}/>{status}<em>{rows.length}</em></button>
          <button type="button" className="po-tl-plus" aria-label={`Agregar tarea en ${status}`} onClick={() => { setAdding(status); setClosed(c => c.filter(x => x !== status)); }}><Plus size={14}/></button></h4>
        {!isClosed && <>
          {rows.length > 0 && <div className="po-tl-head" aria-hidden="true"><span>Nombre</span><span>Responsable</span><span>Vence</span><span>Importancia</span><span>Avance</span></div>}
          {rows.map(t => {
            const m = workspace.members.find(x => x.id === t.assigneeId);
            const late = dueDateOverdue(t.dueDate, t.status);
            const stage = workspace.stages.find(s => s.id === t.stageId);
            return <div key={t.id} className="po-tl-row">
              <span className="po-tl-name"><button type="button" className={`po-tl-check ${t.status === 'Completado' ? 'done' : ''}`} aria-label={t.status === 'Completado' ? 'Reabrir tarea' : 'Completar tarea'} onClick={() => onStatus(t, t.status === 'Completado' ? 'Por Hacer' : 'Completado')}/>
                <button type="button" className="po-tl-title" onClick={() => onOpen(t)}><b className={t.status === 'Completado' ? 'done' : ''}>{t.title}</b><small>{projName(workspace, t.projectId)}{stage ? ` · ${stage.name}` : ''}{t.subtasks.length ? ` · ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length} subtareas` : ''}{(t.notes?.length ?? 0) > 0 ? ` · 💬 ${t.notes?.length}` : ''}</small></button></span>
              <span className="po-tl-owner">{m ? <><Avatar name={m.name} color={m.color} size="sm"/>{m.name.split(' ')[0]}</> : <em>Sin asignar</em>}</span>
              <span className={late ? 'po-tl-late' : ''}>{t.dueDate ? dateLabel(t.dueDate) : '—'}</span>
              <span><PriorityBadge value={t.priority}/></span>
              <span className="po-tl-prog"><i style={{width: `${progressOf(t)}%`}}/><b>{progressOf(t)}%</b></span>
            </div>;
          })}
          {adding === status
            ? <form className="po-tl-add" onSubmit={e => submit(e, status)}><input autoFocus aria-label="Nombre de la nueva tarea" placeholder="Nombre de la tarea y Enter…" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setAdding(null); setTitle(''); } }}/>
                <select aria-label="Proyecto de la nueva tarea" value={pid} onChange={e => setProjectId(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <button type="submit" className="button button-primary" disabled={!title.trim() || !pid}>Agregar</button><button type="button" className="button button-secondary" onClick={() => { setAdding(null); setTitle(''); }}>Cancelar</button></form>
            : <button type="button" className="po-tl-addbtn" onClick={() => setAdding(status)}><Plus size={13}/> Agregar tarea</button>}
        </>}
      </section>;
    })}
  </div>;
}

/** Calendario mensual con las tareas por fecha de entrega. */
export function TaskCalendarView({tasks, workspace, onOpen}: Common) {
  const [offset, setOffset] = useState(0);
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + offset);
  const first = isoDay(base);
  const monthLabel = base.toLocaleDateString('es-MX', {month: 'long', year: 'numeric'});
  const gridStart = addDaysIso(first, -((base.getDay() + 6) % 7));
  const days = Array.from({length: 42}, (_, i) => addDaysIso(gridStart, i));
  const byDay = useMemo(() => { const m = new Map<string, Task[]>(); for (const t of tasks) if (t.dueDate) m.set(t.dueDate, [...(m.get(t.dueDate) ?? []), t]); return m; }, [tasks]);
  const today = todayIso();
  const noDate = tasks.filter(t => !t.dueDate && t.status !== 'Completado');
  return <div className="po-cal">
    <div className="po-cal-nav"><button type="button" aria-label="Mes anterior" onClick={() => setOffset(offset - 1)}><ChevronLeft size={16}/></button><strong style={{textTransform: 'capitalize'}}>{monthLabel}</strong><button type="button" aria-label="Mes siguiente" onClick={() => setOffset(offset + 1)}><ChevronRight size={16}/></button><button type="button" onClick={() => setOffset(0)}>Hoy</button></div>
    <div className="po-cal-grid" role="grid" aria-label={`Calendario de ${monthLabel}`}>
      {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => <div key={d} className="po-cal-dow" role="columnheader">{d}</div>)}
      {days.map(d => { const list = byDay.get(d) ?? []; const inMonth = d.slice(0, 7) === first.slice(0, 7);
        return <div key={d} role="gridcell" className={`po-cal-day ${inMonth ? '' : 'out'} ${d === today ? 'today' : ''}`}><span className="po-cal-n">{Number(d.slice(8))}</span>
          {list.slice(0, 3).map(t => <button key={t.id} type="button" className={`po-cal-task ${statusDot(t.status)}`} title={`${t.title} · ${projName(workspace, t.projectId)}`} onClick={() => onOpen(t)}>{t.title}</button>)}
          {list.length > 3 && <small>+{list.length - 3} más</small>}</div>; })}
    </div>
    {noDate.length > 0 && <p className="po-hint">{noDate.length} tarea{noDate.length === 1 ? '' : 's'} abierta{noDate.length === 1 ? '' : 's'} sin fecha de entrega no aparece{noDate.length === 1 ? '' : 'n'} en el calendario.</p>}
  </div>;
}

/** Línea de tiempo (Gantt) simple por tarea, agrupada visualmente por proyecto. */
export function TaskGanttView({tasks, workspace, onOpen}: Common) {
  const rows = tasks.filter(t => t.startDate && t.dueDate).sort((a, b) => a.projectId.localeCompare(b.projectId) || a.startDate.localeCompare(b.startDate));
  if (!rows.length) return <Empty title="Sin tareas con fechas" text="Para ver el Gantt, las tareas necesitan fecha de inicio y de entrega."/>;
  const all = rows.flatMap(t => [t.startDate, t.dueDate]).sort();
  const t0 = Date.parse(all[0] + 'T12:00:00'), t1 = Date.parse(all[all.length - 1] + 'T12:00:00'), DAY = 86400000;
  const span = Math.max(DAY, t1 - t0 + DAY);
  const todayPos = (Date.parse(todayIso() + 'T12:00:00') - t0) / span * 100;
  return <div className="po-gantt" style={{overflowX: 'auto'}}><div style={{minWidth: 720}}>
    <div className="po-gantt-scale"><span>{dateLabel(all[0])}</span><span>{dateLabel(all[all.length - 1])}</span></div>
    {rows.slice(0, 120).map(t => { const left = Math.max(0, (Date.parse(t.startDate + 'T12:00:00') - t0) / span * 100); const w = Math.max(1.2, (Date.parse(t.dueDate + 'T12:00:00') - Date.parse(t.startDate + 'T12:00:00') + DAY) / span * 100);
      return <div key={t.id} className="po-gantt-row"><button type="button" className="po-gantt-label" onClick={() => onOpen(t)} title={projName(workspace, t.projectId)}><b>{t.title}</b><small>{projName(workspace, t.projectId)}</small></button>
        <div className="po-gantt-track">{todayPos >= 0 && todayPos <= 100 && <i className="po-gantt-today" style={{left: `${todayPos}%`}}/>}<button type="button" className={`po-gantt-bar ${statusDot(t.status)} ${dueDateOverdue(t.dueDate, t.status) ? 'late' : ''}`} style={{left: `${left}%`, width: `${Math.min(w, 100 - left)}%`}} onClick={() => onOpen(t)} aria-label={`${t.title}: ${dateLabel(t.startDate)} a ${dateLabel(t.dueDate)}`}><span style={{width: `${progressOf(t)}%`}}/></button></div></div>; })}
    {rows.length > 120 && <p className="po-hint">Se muestran las primeras 120 tareas; usa los filtros para acotar.</p>}
  </div></div>;
}

/** Bloqueos: tareas vencidas o de proyectos con incidencias críticas abiertas. */
export function TaskBlocksView({tasks, workspace, onOpen}: Common) {
  const blocked = tasks.filter(t => t.status !== 'Completado' && (dueDateOverdue(t.dueDate, t.status) || workspace.raids.some(r => r.projectId === t.projectId && r.status !== 'Cerrado' && r.type === 'Incidencia' && r.severity === 'Crítica')));
  if (!blocked.length) return <Empty title="Sin bloqueos detectados" text="No hay tareas vencidas ni incidencias críticas abiertas en los proyectos de estas tareas."/>;
  const week = weekEndIso(todayIso());
  return <div className="po-blocks">{blocked.map(t => { const late = dueDateOverdue(t.dueDate, t.status); const crit = workspace.raids.some(r => r.projectId === t.projectId && r.status !== 'Cerrado' && r.type === 'Incidencia' && r.severity === 'Crítica');
    return <button key={t.id} type="button" className="po-block-card" onClick={() => onOpen(t)}><b>{t.title}</b><span>{projName(workspace, t.projectId)} · vence {t.dueDate ? dateLabel(t.dueDate) : 'sin fecha'} · {t.status}</span><small>{late ? 'Vencida' : ''}{late && crit ? ' · ' : ''}{crit ? 'Incidencia crítica abierta en el proyecto' : ''}{!late && !crit && t.dueDate <= week ? 'Vence esta semana' : ''}</small></button>; })}
    <p className="po-hint">Las incidencias críticas se detectan a nivel de proyecto; no implican que cada tarea esté bloqueada.</p></div>;
}
