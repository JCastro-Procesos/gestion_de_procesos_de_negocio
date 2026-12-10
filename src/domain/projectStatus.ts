/**
 * ProcessOne · Estatus de proyecto fuera de la operación activa.
 *  · Congelado       → pausado; se ve en el portafolio con otro color, pero no genera trabajo pendiente.
 *  · Cancelado       → ya no se hará.
 *  · No participamos → se decidió no participar.
 * Son funciones puras: no cambian el modelo guardado ni el avance oficial.
 */
import type {Project, ProjectStatus} from './model';

export const FROZEN_STATUS: ProjectStatus = 'Congelado';
export const DROPPED_STATUSES: readonly ProjectStatus[] = ['Cancelado', 'No participamos'];
export const OFF_OPERATION_STATUSES: readonly ProjectStatus[] = [FROZEN_STATUS, ...DROPPED_STATUSES];

export const isFrozen = (p: Pick<Project, 'status'>) => p.status === FROZEN_STATUS;
/** Cancelado o «No participamos». */
export const isDropped = (p: Pick<Project, 'status'>) => DROPPED_STATUSES.includes(p.status);
/** Congelado, cancelado o «No participamos»: no entra en «Mi trabajo» ni en alertas. */
export const isOffOperation = (p: Pick<Project, 'status'>) => OFF_OPERATION_STATUSES.includes(p.status);
/** Proyecto que sigue vivo: ni terminado ni fuera de la operación. */
export const isLiveProject = (p: Pick<Project, 'status'>) => p.status !== 'Completado' && !isOffOperation(p);

export type StatusTone = 'frozen' | 'dropped' | 'waiting' | 'done' | 'normal';
export const statusTone = (status: ProjectStatus): StatusTone => status === FROZEN_STATUS ? 'frozen' : DROPPED_STATUSES.includes(status) ? 'dropped' : status === 'En espera' ? 'waiting' : status === 'Completado' ? 'done' : 'normal';

/** Conteo por clasificación para el panel ejecutivo (solo número y clasificación). */
export function offOperationCounts(projects: readonly Pick<Project, 'status'>[]) {
  return OFF_OPERATION_STATUSES.map(status => ({ status, count: projects.filter(p => p.status === status).length }));
}
/** Proyectos que se muestran con detalle: todos menos los cancelados / «No participamos». */
export const withoutDropped = <T extends Pick<Project, 'status'>>(projects: readonly T[]): T[] => projects.filter(p => !isDropped(p));
