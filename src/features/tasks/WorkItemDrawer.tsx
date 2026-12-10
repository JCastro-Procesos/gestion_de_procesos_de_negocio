import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Check, CheckSquare2, ExternalLink, Send, Square, Trash2, TriangleAlert, X} from 'lucide-react';
import type {Activity, ActivityTask, Note, Stage, StageStatus, Task, TaskPriority, TaskStatus, Workspace} from '../../domain/model';
import {STAGE_STATUS_ORDER, TASK_STATUSES, withActivityStatus} from '../../domain/portfolio';
import {withActivityTasks} from '../../domain/activityProgress';
import {importanceOf} from '../../domain/workFilters';
import {isOffOperation} from '../../domain/projectStatus';
import type {WorkItemRef} from '../../app/WorkItemDrawerContext';
import {ProgressBar} from '../../components/ui';

const PRIORITIES: TaskPriority[] = ['Baja', 'Media', 'Alta', 'Urgente'];
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const stamp = (iso: string) => { try { return new Date(iso).toLocaleString('es-MX', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); } catch { return ''; } };

/** Campo de texto que guarda al salir del campo (o con Enter en una línea), para no escribir en el espacio compartido en cada tecla. */
function CommitText({value, onCommit, multiline, label, placeholder, type = 'text', className = ''}: {value: string; onCommit: (v: string) => void; multiline?: boolean; label: string; placeholder?: string; type?: string; className?: string}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => { if (draft !== value) onCommit(draft); };
  return multiline
    ? <textarea className={`po-drawer-input ${className}`} aria-label={label} placeholder={placeholder} rows={3} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}/>
    : <input className={`po-drawer-input ${className}`} aria-label={label} placeholder={placeholder} type={type} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}/>;
}

function Field({label, children}: {label: string; children: ReactNode}) {
  return <div className="po-drawer-row"><span className="po-drawer-label">{label}</span><div className="po-drawer-value">{children}</div></div>;
}

export function Notes({notes, onRemove}: {notes: Note[]; onRemove: (id: string) => void}) {
  return <section className="po-drawer-section" aria-label="Notas">
    <h4>Notas <em>{notes.length}</em></h4>
    {notes.length === 0 && <p className="po-drawer-empty">Aún no hay notas. Escribe la primera abajo.</p>}
    <ol className="po-notes">{notes.map(n => <li key={n.id}><div><b>{n.authorName || 'Equipo'}</b><time dateTime={n.createdAt}>{stamp(n.createdAt)}</time><button type="button" aria-label="Eliminar nota" title="Eliminar nota" onClick={() => { if (window.confirm('¿Eliminar esta nota?')) onRemove(n.id); }}><Trash2 size={13}/></button></div><p>{n.text}</p></li>)}</ol>
  </section>;
}

export function NoteComposer({onAdd}: {onAdd: (text: string) => void}) {
  const [text, setText] = useState('');
  const send = () => { const t = text.trim(); if (!t) return; onAdd(t); setText(''); };
  return <footer className="po-drawer-composer">
    <textarea aria-label="Agregar una nota" placeholder="Agrega una nota…" rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }}/>
    <button type="button" className="po-drawer-send" disabled={!text.trim()} onClick={send} aria-label="Guardar nota" title="Guardar nota (Ctrl + Enter)"><Send size={16}/></button>
  </footer>;
}

interface Props {
  workspace: Workspace; target: WorkItemRef | null; authorName: string; onClose: () => void; onOpenProject: (id: string) => void;
  onSaveTask: (task: Task, isNew: boolean) => void; onUpdateActivity: (stage: Stage, activity: Activity) => void;
  onRegisterBlocker: (projectId: string, stageId: string, activityId: string, description: string) => void;
}

/** Panel lateral derecho con el detalle de una actividad o tarea, al estilo Asana / ClickUp. Se edita sin salir de la pantalla. */
export function WorkItemDrawer(props: Props) {
  const {workspace, target, onClose} = props;
  const ref = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const key = target ? target.kind + ':' + target.id : '';
  useEffect(() => {
    if (!target) return;
    const prev = document.activeElement;
    if (prev instanceof HTMLElement && !ref.current?.contains(prev)) trigger.current = prev;
    ref.current?.focus({preventScroll: true});
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-backdrop')) { onClose(); trigger.current?.focus?.({preventScroll: true}); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;
  const task = target.kind === 'task' ? workspace.tasks.find(t => t.id === target.id) : undefined;
  const stage = target.kind === 'activity' ? workspace.stages.find(s => s.id === target.stageId) : undefined;
  const activity = stage?.activities.find(a => a.id === target.id);
  const found = target.kind === 'task' ? !!task : !!activity;
  const close = () => { onClose(); trigger.current?.focus?.({preventScroll: true}); };
  return <aside ref={ref} tabIndex={-1} className="po-drawer" role="complementary" aria-label={target.kind === 'task' ? 'Detalle de la tarea' : 'Detalle de la actividad'}>
    {!found
      ? <div className="po-drawer-missing"><button type="button" className="po-drawer-icon" onClick={close} aria-label="Cerrar detalle"><X size={18}/></button><p>Este elemento ya no está disponible. Puede haberse eliminado o movido.</p></div>
      : target.kind === 'task' && task
        ? <TaskBody key={key} {...props} task={task} onClose={close}/>
        : stage && activity ? <ActivityBody key={key} {...props} stage={stage} activity={activity} onClose={close}/> : null}
  </aside>;
}

function Top({done, doneLabel, onToggle, projectId, onOpenProject, onClose, disabled}: {done: boolean; doneLabel: string; onToggle: () => void; projectId: string; onOpenProject: (id: string) => void; onClose: () => void; disabled?: boolean}) {
  return <header className="po-drawer-top">
    <button type="button" className={`po-done-btn ${done ? 'done' : ''}`} aria-pressed={done} disabled={disabled} onClick={onToggle}><Check size={15} aria-hidden="true"/>{done ? 'Finalizada' : doneLabel}</button>
    <span className="grow"/>
    <button type="button" className="po-drawer-icon" onClick={() => onOpenProject(projectId)} aria-label="Abrir el proyecto" title="Abrir el proyecto"><ExternalLink size={17}/></button>
    <button type="button" className="po-drawer-icon" onClick={onClose} aria-label="Cerrar detalle" title="Cerrar (Esc)"><X size={18}/></button>
  </header>;
}

function Breadcrumb({workspace, projectId, stageName, onOpenProject}: {workspace: Workspace; projectId: string; stageName?: string; onOpenProject: (id: string) => void}) {
  const p = workspace.projects.find(x => x.id === projectId);
  return <div className="po-drawer-crumb">
    <button type="button" onClick={() => onOpenProject(projectId)}>{p?.name ?? 'Proyecto no encontrado'}</button>{stageName && <><span aria-hidden="true">›</span><span>{stageName}</span></>}
    {p && isOffOperation(p) && <span className="pd-status frozen" style={{marginLeft: 8}}>{p.status}</span>}
  </div>;
}


/** Lista de tareas de una actividad; el avance de la actividad se recalcula solo con las tareas hechas. */
function ActivityTasks({tasks, onChange}: {tasks: ActivityTask[]; onChange: (tasks: ActivityTask[]) => void}) {
  const [text, setText] = useState('');
  const done = tasks.filter(t => t.done).length;
  const add = () => { const title = text.trim(); if (!title) return; onChange([...tasks, {id: newId('atask'), title, done: false}]); setText(''); };
  return <section className="po-drawer-section po-atasks"><h4>Tareas <em>{tasks.length ? `${done}/${tasks.length}` : '0'}</em></h4>
    {tasks.length > 0 && <div className="po-atasks-bar" aria-hidden="true"><i style={{width: `${Math.round(done / tasks.length * 100)}%`}}/></div>}
    <ul className="po-atasks-list">{tasks.map(t => <li key={t.id} className={t.done ? 'done' : ''}>
      <button type="button" className="po-atasks-check" role="checkbox" aria-checked={t.done} aria-label={`${t.done ? 'Reabrir' : 'Completar'} ${t.title}`} onClick={() => onChange(tasks.map(x => x.id === t.id ? {...x, done: !x.done} : x))}>{t.done && <Check size={12}/>}</button>
      <span>{t.title}</span>
      <button type="button" className="po-atasks-del" aria-label={`Eliminar ${t.title}`} onClick={() => onChange(tasks.filter(x => x.id !== t.id))}><Trash2 size={14}/></button>
    </li>)}</ul>
    <div className="po-atasks-add"><input className="po-drawer-input" aria-label="Nueva tarea de la actividad" placeholder="Agregar una tarea y presionar Enter…" value={text} maxLength={160} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}/><button type="button" className="button button-secondary" disabled={!text.trim()} onClick={add}>Agregar</button></div>
    <small className="po-drawer-hint">{tasks.length ? 'El avance de la actividad se calcula solo: cada tarea aporta lo mismo.' : 'Al agregar tareas, el avance de la actividad se calcula solo.'}</small>
  </section>;
}

function ActivityBody({workspace, stage, activity, authorName, onClose, onOpenProject, onUpdateActivity, onRegisterBlocker}: Props & {stage: Stage; activity: Activity}) {
  const [blocking, setBlocking] = useState(false), [reason, setReason] = useState('');
  const project = workspace.projects.find(p => p.id === stage.projectId);
  const save = (patch: Partial<Activity>) => onUpdateActivity(stage, {...activity, ...patch});
  const setStatus = (status: StageStatus) => {
    if (status === 'Bloqueada') { setBlocking(true); return; }
    const own = activity.tasks ?? [];
    if (own.length) {
      // Con tareas, el avance sale de ellas: completar marca todas; reabrir deja pendiente la última.
      if (status === 'Completada') { onUpdateActivity(stage, {...withActivityTasks(activity, own.map(t => ({...t, done: true}))), status}); return; }
      const reopened = activity.status === 'Completada' && own.every(t => t.done) ? own.map((t, i) => i === own.length - 1 ? {...t, done: false} : t) : own;
      onUpdateActivity(stage, {...withActivityTasks({...activity, status}, reopened), status}); return;
    }
    onUpdateActivity(stage, withActivityStatus(activity, status));
  };
  const setProgress = (n: number) => { const p = Math.max(0, Math.min(100, n)); save({progress: p, status: p === 100 ? 'Completada' : p === 0 ? 'Por iniciar' : 'En curso'}); };
  const done = activity.status === 'Completada';
  const notes = activity.notes ?? [];
  const aTasks = activity.tasks ?? [];
  const setTasks = (tasks: ActivityTask[]) => onUpdateActivity(stage, withActivityTasks(activity, tasks));
  const importance = importanceOf(undefined, project?.priority);
  return <>
    <Top done={done} doneLabel="Marcar como finalizada" onToggle={() => setStatus(done ? 'En curso' : 'Completada')} projectId={stage.projectId} onOpenProject={onOpenProject} onClose={onClose}/>
    <div className="po-drawer-body">
      <span className="po-drawer-kind">Actividad</span>
      <CommitText className="po-drawer-title" label="Nombre de la actividad" value={activity.name} onCommit={v => v.trim() && save({name: v.trim()})}/>
      <Breadcrumb workspace={workspace} projectId={stage.projectId} stageName={`${stage.order}. ${stage.name}`} onOpenProject={onOpenProject}/>
      <div className="po-drawer-fields">
        <Field label="Responsable"><select className="po-drawer-input" aria-label="Responsable" value={activity.ownerId} onChange={e => save({ownerId: e.target.value})}><option value="">Sin asignar</option>{workspace.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="Fecha de entrega"><div className="po-drawer-dates"><input className="po-drawer-input" type="date" aria-label="Inicio" value={activity.startDate} onChange={e => save({startDate: e.target.value})}/><span aria-hidden="true">→</span><input className="po-drawer-input" type="date" aria-label="Fecha de entrega" value={activity.dueDate} onChange={e => save({dueDate: e.target.value})}/></div></Field>
        <Field label="Estado"><div className="po-drawer-inline"><select className="po-drawer-input" aria-label="Estado" value={activity.status} onChange={e => setStatus(e.target.value as StageStatus)}>{STAGE_STATUS_ORDER.map(s => <option key={s} disabled={s === 'Bloqueada' && activity.status === 'Bloqueada'}>{s}</option>)}</select>{activity.status !== 'Bloqueada' && activity.status !== 'Completada' && <button type="button" className="po-drawer-chip warn" onClick={() => setBlocking(true)}><TriangleAlert size={13}/> Reportar bloqueo</button>}</div></Field>
        <Field label="Avance"><div className="po-drawer-progress"><input type="range" min="0" max="100" aria-label="Avance" disabled={aTasks.length > 0} title={aTasks.length ? 'Se calcula con las tareas de la actividad' : undefined} value={activity.progress} onChange={e => setProgress(Number(e.target.value))}/><b>{activity.progress}%</b></div></Field>
        <Field label="Importancia"><span className={`itm-priority-pill itm-priority-${importance.toLowerCase()}`} title="Hereda la prioridad del proyecto">{importance}</span></Field>
        {activity.origin && <Field label="Origen"><span>{activity.origin.sourceNames?.join(' + ') || activity.origin.kind} · versión {activity.origin.version}</span></Field>}
      </div>
      {blocking && <div className="po-drawer-block" role="group" aria-label="Reportar bloqueo"><label>Describe la causa, el impacto y qué se necesita para desbloquearla<textarea className="po-drawer-input" rows={3} value={reason} onChange={e => setReason(e.target.value)}/></label><div><button type="button" className="button button-secondary" onClick={() => { setBlocking(false); setReason(''); }}>Cancelar</button><button type="button" className="button button-primary" disabled={reason.trim().length < 10} onClick={() => { onRegisterBlocker(stage.projectId, stage.id, activity.id, reason); setBlocking(false); setReason(''); }}>Registrar bloqueo</button></div><small>Se crea una incidencia en Riesgos y la actividad queda bloqueada.</small></div>}
      <ActivityTasks tasks={aTasks} onChange={setTasks}/>
      <section className="po-drawer-section"><h4>Entregable</h4>
        <CommitText multiline label="Entregable de la actividad" placeholder="Resultado o evidencia aceptable" value={activity.deliverable} onCommit={v => save({deliverable: v})}/>
        {activity.acceptanceCriteria && <p className="po-drawer-hint"><b>Criterio de aceptación:</b> {activity.acceptanceCriteria}</p>}
        <label className="po-drawer-label2">Enlace de evidencia (HTTPS)<CommitText type="url" label="Enlace de evidencia" placeholder="https://…" value={activity.evidenceUrl ?? ''} onCommit={v => save({evidenceUrl: v})}/></label>
        {activity.evidenceUrl?.startsWith('https://') && <a className="po-drawer-link" href={activity.evidenceUrl} target="_blank" rel="noopener noreferrer">Ver evidencia ↗</a>}
      </section>
      <Notes notes={notes} onRemove={id => save({notes: notes.filter(n => n.id !== id)})}/>
    </div>
    <NoteComposer onAdd={text => save({notes: [...notes, {id: newId('note'), text, authorName, createdAt: new Date().toISOString()}]})}/>
  </>;
}

function TaskBody({workspace, task, authorName, onClose, onOpenProject, onSaveTask}: Props & {task: Task}) {
  const [subtask, setSubtask] = useState('');
  const save = (patch: Partial<Task>) => onSaveTask({...task, ...patch}, false);
  const stages = workspace.stages.filter(s => s.projectId === task.projectId).sort((a, b) => a.order - b.order);
  const stage = stages.find(s => s.id === task.stageId);
  const done = task.status === 'Completado';
  const notes = task.notes ?? [];
  const subDone = task.subtasks.filter(s => s.done).length;
  const preds = (task.blockedByTaskIds ?? []).map(id => workspace.tasks.find(t => t.id === id)).filter((t): t is Task => !!t);
  const toggleSub = (id: string) => save({subtasks: task.subtasks.map(s => s.id === id ? {...s, done: !s.done} : s)});
  return <>
    <Top done={done} doneLabel="Marcar como finalizada" onToggle={() => save({status: done ? 'Por Hacer' : 'Completado'})} projectId={task.projectId} onOpenProject={onOpenProject} onClose={onClose}/>
    <div className="po-drawer-body">
      <span className="po-drawer-kind">Tarea</span>
      <CommitText className="po-drawer-title" label="Nombre de la tarea" value={task.title} onCommit={v => v.trim() && save({title: v.trim()})}/>
      <Breadcrumb workspace={workspace} projectId={task.projectId} stageName={stage ? `${stage.order}. ${stage.name}` : 'Sin etapa'} onOpenProject={onOpenProject}/>
      <div className="po-drawer-fields">
        <Field label="Responsable"><select className="po-drawer-input" aria-label="Responsable" value={task.assigneeId} onChange={e => save({assigneeId: e.target.value})}><option value="">Sin asignar</option>{workspace.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="Fecha de entrega"><div className="po-drawer-dates"><input className="po-drawer-input" type="date" aria-label="Inicio" value={task.startDate} onChange={e => save({startDate: e.target.value})}/><span aria-hidden="true">→</span><input className="po-drawer-input" type="date" aria-label="Fecha compromiso" value={task.dueDate} onChange={e => save({dueDate: e.target.value})}/></div></Field>
        <Field label="Estado"><select className="po-drawer-input" aria-label="Estado" value={task.status} onChange={e => save({status: e.target.value as TaskStatus})}>{TASK_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Importancia"><select className="po-drawer-input" aria-label="Importancia" value={task.priority} onChange={e => save({priority: e.target.value as TaskPriority})}>{PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Etapa"><select className="po-drawer-input" aria-label="Etapa" value={task.stageId} onChange={e => save({stageId: e.target.value})}><option value="">Sin etapa</option>{stages.map(s => <option key={s.id} value={s.id}>{s.order}. {s.name}</option>)}</select></Field>
        <Field label="Horas"><div className="po-drawer-dates"><label className="po-drawer-mini">Estimadas<input className="po-drawer-input" type="number" min="0" step="0.25" value={task.estimatedHours} onChange={e => save({estimatedHours: Math.max(0, Number(e.target.value))})}/></label><label className="po-drawer-mini">Reales<input className="po-drawer-input" type="number" min="0" step="0.25" value={task.actualHours} onChange={e => save({actualHours: Math.max(0, Number(e.target.value))})}/></label></div></Field>
        {preds.length > 0 && <Field label="Depende de"><span>{preds.map(p => `${p.title} (${p.status})`).join(' · ')}</span></Field>}
      </div>
      <section className="po-drawer-section"><h4>Descripción</h4><CommitText multiline label="Descripción de la tarea" placeholder="¿De qué se trata esta tarea?" value={task.description} onCommit={v => save({description: v})}/></section>
      <section className="po-drawer-section"><h4>Subtareas <em>{subDone} / {task.subtasks.length}</em></h4>
        {task.subtasks.length > 0 && <ProgressBar value={task.subtasks.length ? subDone / task.subtasks.length * 100 : 0}/>}
        <ul className="po-subtasks">{task.subtasks.map(s => <li key={s.id}><button type="button" className={s.done ? 'done' : ''} aria-pressed={s.done} onClick={() => toggleSub(s.id)}>{s.done ? <CheckSquare2 size={16}/> : <Square size={16}/>}<span>{s.title}</span></button><button type="button" className="po-subtask-x" aria-label={`Quitar subtarea ${s.title}`} onClick={() => save({subtasks: task.subtasks.filter(x => x.id !== s.id)})}><X size={13}/></button></li>)}</ul>
        <form className="po-drawer-addsub" onSubmit={e => { e.preventDefault(); const t = subtask.trim(); if (!t) return; save({subtasks: [...task.subtasks, {id: newId('subtask'), title: t, done: false}]}); setSubtask(''); }}><input className="po-drawer-input" aria-label="Agregar subtarea" placeholder="Agregar subtarea…" value={subtask} onChange={e => setSubtask(e.target.value)}/><button type="submit" className="button button-secondary" disabled={!subtask.trim()}>Agregar</button></form>
      </section>
      <Notes notes={notes} onRemove={id => save({notes: notes.filter(n => n.id !== id)})}/>
    </div>
    <NoteComposer onAdd={text => save({notes: [...notes, {id: newId('note'), text, authorName, createdAt: new Date().toISOString()}]})}/>
  </>;
}
