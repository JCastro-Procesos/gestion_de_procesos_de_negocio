import type {Activity,Deliverable,Stage,Workspace} from './model';
import {isActive} from './deliverables';
import {deriveStageFromActivities} from './activityProgress';

/**
 * Ponderación por entregables. Dentro de una etapa que tiene entregables vigentes, cada entregable pesa lo mismo
 * y su peso se reparte entre las actividades ligadas a él. Una actividad sin entregable pesa como una unidad propia
 * (igual que antes). Sin entregables vigentes, la etapa conserva el promedio simple de sus actividades.
 */
const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
const clamp = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0);
const isLive = (a: Activity) => a.status !== 'Congelada' && a.status !== 'Cancelada';

export interface StageUnit { kind: 'entregable' | 'actividad'; id: string; label: string; progress: number; weight: number; activities: number }

export function stageUnits(stage: Stage, deliverables: readonly Deliverable[]): StageUnit[] {
  const active = deliverables.filter(d => d.stageId === stage.id && isActive(d));
  if (!active.length) return [];
  const live = stage.activities.filter(isLive);
  const ids = new Set(active.map(d => d.id));
  const units: Omit<StageUnit, 'weight'>[] = active.map(d => {
    const linked = live.filter(a => a.deliverableId === d.id);
    const avg = linked.length ? linked.reduce((n, a) => n + clamp(a.progress), 0) / linked.length : 0;
    return { kind: 'entregable' as const, id: d.id, label: d.name, activities: linked.length, progress: d.status === 'Entregado' ? 100 : avg };
  });
  live.filter(a => !a.deliverableId || !ids.has(a.deliverableId)).forEach(a => units.push({ kind: 'actividad', id: a.id, label: a.name, activities: 1, progress: clamp(a.progress) }));
  const weight = units.length ? 100 / units.length : 0;
  return units.map(u => ({ ...u, weight }));
}
/** Avance de la etapa según sus entregables; null si la etapa no tiene entregables vigentes. */
export function weightedStageProgress(stage: Stage, deliverables: readonly Deliverable[]): number | null {
  const units = stageUnits(stage, deliverables);
  return units.length ? Math.round(units.reduce((n, u) => n + u.progress * u.weight / 100, 0)) : null;
}

/** Liga por nombre las actividades sin entregable cuyo texto de entregable coincide con uno (y solo uno) de la etapa. Devuelve el mismo arreglo si nada cambia. */
export function autoLinkActivities(activities: Activity[], stageDeliverables: readonly Deliverable[]): Activity[] {
  const active = stageDeliverables.filter(isActive);
  if (!active.length) return activities;
  let changed = false;
  const next = activities.map(a => {
    if (a.deliverableId || !a.deliverable?.trim()) return a;
    const text = norm(a.deliverable);
    const hits = active.filter(d => { const n = norm(d.name); return n === text || (n.length >= 4 && (text.includes(n) || n.includes(text))); });
    if (hits.length !== 1) return a;
    changed = true;
    return { ...a, deliverableId: hits[0].id };
  });
  return changed ? next : activities;
}

/** Recalcula ligas y avance de las etapas con entregables. Devuelve el mismo espacio si nada cambia (no genera guardados de más). */
export function applyDeliverableWeights(ws: Workspace): Workspace {
  let changed = false;
  const stages = ws.stages.map(stage => {
    const project = ws.projects.find(p => p.id === stage.projectId);
    if (project?.isProgram) return stage; // su avance lo calcula el programa a partir de sus componentes
    const mine = (project?.deliverables ?? []).filter(d => d.stageId === stage.id);
    const linked = autoLinkActivities(stage.activities, mine);
    let next: Stage = linked === stage.activities ? stage : { ...stage, activities: linked };
    const wp = weightedStageProgress(next, mine);
    if (wp !== null) { if (next.progress !== wp || !next.weighted) next = { ...next, progress: wp, weighted: true }; }
    else if (next.weighted) { const { weighted: _w, ...rest } = deriveStageFromActivities(next); next = rest as Stage; }
    if (next !== stage) changed = true;
    return next;
  });
  return changed ? { ...ws, stages } : ws;
}
