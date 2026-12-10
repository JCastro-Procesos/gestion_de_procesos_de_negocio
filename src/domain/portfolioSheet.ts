import type {Project, Workspace} from './model';
import {activityItems, currentStage, projectIsComplete, taskItems} from './portfolio';
import {officialProjectProgress} from './projectProgress';
import {controlsFor} from './projectControls';
import {coverage} from './deliverables';

/** Una fila de la hoja de portafolio: lo editable viene del proyecto; el resto se calcula solo con lo que el equipo registra. */
export interface SheetRow {
  project: Project; stageLabel: string; progress: number;
  activitiesDone: number; activitiesTotal: number; tasksOpen: number; overdue: number;
  stagesWithDeliverable: number; stagesTotal: number; pendingApproval: number;
  approved: number; spent: number; balance: number;
}

export function sheetRow(ws: Workspace, project: Project): SheetRow {
  const stages = ws.stages.filter(s => s.projectId === project.id);
  const ids = new Set([project.id]);
  const acts = activityItems(ws, {projectIds: ids}), tasks = taskItems(ws, {projectIds: ids});
  const cur = currentStage(stages);
  const cov = coverage(project, stages);
  const budget = controlsFor(ws).budgets[project.id] ?? {approved: 0, hourRate: 0, expenses: []};
  const paid = budget.expenses.filter(e => e.type === 'Pagado').reduce((n, e) => n + e.amount, 0);
  const committed = budget.expenses.filter(e => e.type === 'Comprometido').reduce((n, e) => n + e.amount, 0);
  const labor = ws.tasks.filter(t => t.projectId === project.id).reduce((n, t) => n + t.actualHours, 0) * budget.hourRate;
  const spent = paid + committed + labor;
  return {
    project, progress: officialProjectProgress(stages, project.planType),
    stageLabel: project.status === 'Completado' || projectIsComplete(stages) ? 'Completado' : cur ? `${cur.order}. ${cur.name}` : 'Sin etapas',
    activitiesDone: acts.filter(a => a.status === 'Completada').length, activitiesTotal: acts.length,
    tasksOpen: tasks.filter(t => t.status !== 'Completada').length, overdue: [...acts, ...tasks].filter(i => i.overdue).length,
    stagesWithDeliverable: cov.filter(c => c.hasDeliverable).length, stagesTotal: cov.length, pendingApproval: cov.reduce((n, c) => n + c.pendingApproval, 0),
    approved: budget.approved, spent, balance: budget.approved - spent,
  };
}

export type SheetKey = 'name' | 'status' | 'owner' | 'priority' | 'dueDate' | 'stage' | 'progress' | 'overdue' | 'deliverables' | 'approved' | 'balance';
export function sortRows(rows: SheetRow[], key: SheetKey, dir: 1 | -1, ownerName: (p: Project) => string): SheetRow[] {
  const val = (r: SheetRow): string | number => ({name: r.project.name.toLowerCase(), status: r.project.status, owner: ownerName(r.project).toLowerCase(), priority: ['Alta', 'Media', 'Baja'].indexOf(r.project.priority ?? 'Media'), dueDate: r.project.dueDate || '9999', stage: r.stageLabel, progress: r.progress, overdue: r.overdue, deliverables: r.stagesTotal ? r.stagesWithDeliverable / r.stagesTotal : 0, approved: r.approved, balance: r.balance})[key];
  return [...rows].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
}

export function totals(rows: SheetRow[]) {
  const avg = rows.length ? Math.round(rows.reduce((n, r) => n + r.progress, 0) / rows.length) : 0;
  return {projects: rows.length, avgProgress: avg, overdue: rows.reduce((n, r) => n + r.overdue, 0), approved: rows.reduce((n, r) => n + r.approved, 0), spent: rows.reduce((n, r) => n + r.spent, 0), balance: rows.reduce((n, r) => n + r.balance, 0)};
}

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
/** CSV para abrir en Excel; las celdas que empiezan con = + - @ se neutralizan para evitar fórmulas inyectadas. */
export function toCsv(rows: SheetRow[], ownerName: (p: Project) => string): string {
  const safe = (v: string) => /^[=+\-@]/.test(v) ? `'${v}` : v;
  const head = ['Proyecto', 'Responsable', 'Estado', 'Prioridad', 'Inicio', 'Fin', 'Etapa actual', 'Avance %', 'Actividades', 'Tareas abiertas', 'Vencidos', 'Etapas con entregable', 'Presupuesto MXN', 'Gasto y compromisos MXN', 'Saldo MXN'];
  const lines = rows.map(r => [safe(r.project.name), safe(ownerName(r.project)), r.project.status, r.project.priority ?? 'Media', r.project.startDate, r.project.dueDate, r.stageLabel, r.progress, `${r.activitiesDone}/${r.activitiesTotal}`, r.tasksOpen, r.overdue, `${r.stagesWithDeliverable}/${r.stagesTotal}`, r.approved, Math.round(r.spent), Math.round(r.balance)].map(csvCell).join(','));
  return '﻿' + [head.map(csvCell).join(','), ...lines].join('\n');
}
