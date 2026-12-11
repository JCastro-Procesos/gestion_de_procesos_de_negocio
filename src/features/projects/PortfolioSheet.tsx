import {useMemo, useState} from 'react';
import {ArrowDown, ArrowUp, Download, ExternalLink} from 'lucide-react';
import type {Project, ProjectStatus, Workspace} from '../../domain/model';
import {controlsFor} from '../../domain/projectControls';
import {sheetRow, sortRows, toCsv, totals, type SheetKey} from '../../domain/portfolioSheet';
import {isOffOperation} from '../../domain/projectStatus';
import {useSharedControls} from '../../app/ProjectControlsContext';
import {ProjectStatusPill} from '../../components/pd';
import {TrafficBadge} from '../../components/ui';

const STATUSES: ProjectStatus[] = ['Por iniciar', 'En diagnóstico', 'En ejecución', 'En validación', 'Bloqueado', 'En espera', 'Completado', 'Congelado', 'Cancelado', 'No participamos'];
const money = (v: number) => new Intl.NumberFormat('es-MX', {style: 'currency', currency: 'MXN', maximumFractionDigits: 0}).format(v);
const COLS: {key: SheetKey; label: string; auto?: boolean; num?: boolean}[] = [
  {key: 'name', label: 'Proyecto'}, {key: 'owner', label: 'Responsable'}, {key: 'status', label: 'Estado'}, {key: 'priority', label: 'Prioridad'},
  {key: 'dueDate', label: 'Inicio → Fin'}, {key: 'stage', label: 'Etapa actual', auto: true}, {key: 'progress', label: 'Avance', auto: true, num: true},
  {key: 'overdue', label: 'Vencidos', auto: true, num: true}, {key: 'deliverables', label: 'Entregables', auto: true},
  {key: 'approved', label: 'Presupuesto MXN', num: true}, {key: 'balance', label: 'Saldo MXN', auto: true, num: true},
];

/** Hoja de portafolio tipo Smartsheet: una fila por proyecto; se edita en la celda y las columnas calculadas se actualizan solas. */
export function PortfolioSheet({workspace, projects, onOpenProject}: {workspace: Workspace; projects: Project[]; onOpenProject: (id: string) => void}) {
  const shared = useSharedControls();
  const [sort, setSort] = useState<{key: SheetKey; dir: 1 | -1}>({key: 'dueDate', dir: 1});
  const ownerName = (p: Project) => workspace.members.find(m => m.id === p.ownerId)?.name ?? 'Sin responsable';
  const rows = useMemo(() => sortRows(projects.map(p => sheetRow(workspace, p)), sort.key, sort.dir, ownerName), [workspace, projects, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const tot = totals(rows);
  const locked = !shared.canEdit || shared.blocked;
  const patch = (id: string, change: Partial<Project>) => { void shared.update(w => ({...w, projects: w.projects.map(p => p.id === id ? {...p, ...change, updatedAt: new Date().toISOString()} : p)})); };
  const setBudget = (id: string, approved: number) => { void shared.update(w => { const c = controlsFor(w); const b = c.budgets[id] ?? {approved: 0, hourRate: 0, expenses: []}; return {...w, projectControls: {...c, budgets: {...c.budgets, [id]: {...b, approved: Math.max(0, approved)}}}}; }); };
  const download = () => { const url = URL.createObjectURL(new Blob([toCsv(rows, ownerName)], {type: 'text/csv;charset=utf-8'})); const a = document.createElement('a'); a.href = url; a.download = `portafolio-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url); };
  const th = (c: typeof COLS[number]) => <th key={c.key} className={`${c.num ? 'num' : ''} ${c.key === 'name' ? 'sticky' : ''}`} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
    <button type="button" onClick={() => setSort(s => ({key: c.key, dir: s.key === c.key ? (s.dir === 1 ? -1 : 1) : 1}))}>{c.label}{c.auto && <i title="Se calcula solo">auto</i>}{sort.key === c.key && (sort.dir === 1 ? <ArrowUp size={12}/> : <ArrowDown size={12}/>)}</button></th>;
  return <div className="po-sheet-wrap">
    <p className="pd-hint">Edita directamente en la hoja: responsable, estado, prioridad, fechas y presupuesto. Las columnas marcadas <i className="po-auto-tag">auto</i> se calculan con lo que el equipo registra en actividades, tareas y entregables.{locked && ' Tu perfil solo puede consultar.'}</p>
    <div className="po-sheet-tools"><span>{tot.projects} proyecto{tot.projects === 1 ? '' : 's'} · avance medio {tot.avgProgress}%</span><button type="button" className="button button-secondary" onClick={download}><Download size={14}/> Descargar CSV</button></div>
    <div className="po-sheet-scroll" tabIndex={0} role="region" aria-label="Hoja de portafolio"><table className="po-sheet">
      <thead><tr>{COLS.map(th)}<th/></tr></thead>
      <tbody>{rows.map(r => { const p = r.project; const off = isOffOperation(p);
        return <tr key={p.id} className={off ? 'off' : ''}>
          <td className="sticky"><input aria-label={`Nombre de ${p.name}`} disabled={locked} defaultValue={p.name} key={p.name} onBlur={e => { const v = e.target.value.trim(); if (v && v !== p.name) patch(p.id, {name: v}); else e.target.value = p.name; }}/></td>
          <td><select aria-label={`Responsable de ${p.name}`} disabled={locked} value={p.ownerId} onChange={e => patch(p.id, {ownerId: e.target.value})}><option value="">Sin responsable</option>{workspace.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></td>
          <td><select aria-label={`Estado de ${p.name}`} disabled={locked} value={p.status} onChange={e => patch(p.id, {status: e.target.value as ProjectStatus})}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>{off && <ProjectStatusPill status={p.status} quiet/>}</td>
          <td><select aria-label={`Prioridad de ${p.name}`} disabled={locked} value={p.priority ?? 'Media'} onChange={e => patch(p.id, {priority: e.target.value as Project['priority']})}><option>Alta</option><option>Media</option><option>Baja</option></select></td>
          <td className="dates"><input type="date" aria-label={`Inicio de ${p.name}`} disabled={locked} value={p.startDate} onChange={e => patch(p.id, {startDate: e.target.value})}/><input type="date" aria-label={`Fin de ${p.name}`} disabled={locked} value={p.dueDate} onChange={e => patch(p.id, {dueDate: e.target.value})}/></td>
          <td className="auto">{r.stageLabel}</td>
          <td className="auto num"><span className="po-sheet-bar"><i style={{width: `${r.progress}%`}}/></span>{r.progress}%</td>
          <td className={`auto num ${r.overdue ? 'late' : ''}`}>{r.overdue}</td>
          <td className={`auto ${r.stagesWithDeliverable < r.stagesTotal ? 'warn' : ''}`}>{r.stagesWithDeliverable}/{r.stagesTotal} etapas{r.pendingApproval ? ` · ${r.pendingApproval} por aprobar` : ''}</td>
          <td className="num"><input type="number" min="0" step="1000" aria-label={`Presupuesto de ${p.name}`} disabled={locked} defaultValue={r.approved} key={r.approved} onBlur={e => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== r.approved) setBudget(p.id, v); }}/></td>
          <td className={`auto num ${r.balance < 0 ? 'late' : ''}`}>{money(r.balance)}</td>
          <td><span className="po-sheet-end">{!off && <TrafficBadge value={p.semaforo}/>}<button type="button" className="po-drawer-icon" aria-label={`Abrir ${p.name}`} title="Abrir proyecto" onClick={() => onOpenProject(p.id)}><ExternalLink size={15}/></button></span></td>
        </tr>; })}</tbody>
      <tfoot><tr><td className="sticky">Totales</td><td/><td/><td/><td/><td/><td className="num">{tot.avgProgress}%</td><td className="num">{tot.overdue}</td><td/><td className="num">{money(tot.approved)}</td><td className="num">{money(tot.balance)}</td><td/></tr></tfoot>
    </table></div>
  </div>;
}
