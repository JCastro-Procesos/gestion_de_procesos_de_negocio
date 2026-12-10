import type {Deliverable, DeliverableStatus, Project, Stage} from './model';

const newId = () => `deliv-${crypto.randomUUID()}`;
const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');

/** Entregables del catálogo de la metodología que todavía no se registraron en esa etapa. */
export function availableFromCatalog(catalog: string[], project: Project, stageId: string): string[] {
  const used = new Set((project.deliverables ?? []).filter(d => d.stageId === stageId).map(d => norm(d.name)));
  return catalog.filter(name => !used.has(norm(name)));
}

export function fromCatalog(name: string, stageId: string, author: string, now = new Date().toISOString()): Deliverable {
  return {id: newId(), stageId, name: name.trim(), source: 'Catálogo', status: 'En elaboración', proposedBy: author, proposedAt: now};
}
/** Un entregable nuevo no entra al plan hasta que Gerencia lo apruebe. */
export function proposed(name: string, stageId: string, author: string, description = '', now = new Date().toISOString()): Deliverable {
  return {id: newId(), stageId, name: name.trim(), source: 'Propuesto', status: 'Propuesto', description: description.trim() || undefined, proposedBy: author, proposedAt: now};
}
export function decide(d: Deliverable, approve: boolean, by: string, now = new Date().toISOString()): Deliverable {
  return {...d, status: approve ? 'En elaboración' : 'Rechazado', decidedBy: by, decidedAt: now};
}
export const canSetStatus = (d: Deliverable, next: DeliverableStatus) => d.status !== 'Propuesto' && d.status !== 'Rechazado' && next !== 'Propuesto' && next !== 'Rechazado';
/** Aprobado cuenta para el plan: todo lo que no está pendiente de decisión ni rechazado. */
export const isActive = (d: Deliverable) => d.status !== 'Propuesto' && d.status !== 'Rechazado';

export interface StageCoverage {stageId: string; stageName: string; order: number; total: number; delivered: number; pendingApproval: number; hasDeliverable: boolean}
/** Regla del negocio: cada etapa debe tener al menos un entregable vigente. */
export function coverage(project: Project, stages: Stage[]): StageCoverage[] {
  const list = project.deliverables ?? [];
  return [...stages].sort((a, b) => a.order - b.order).map(st => {
    const mine = list.filter(d => d.stageId === st.id);
    const active = mine.filter(isActive);
    return {stageId: st.id, stageName: st.name, order: st.order, total: active.length, delivered: active.filter(d => d.status === 'Entregado').length, pendingApproval: mine.filter(d => d.status === 'Propuesto').length, hasDeliverable: active.length > 0};
  });
}
