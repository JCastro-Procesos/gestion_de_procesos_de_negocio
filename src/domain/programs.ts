import type {Project, Semaforo, Stage, Workspace} from './model';
import {applyDeliverableWeights} from './deliverableWeights';
import {officialProjectProgress} from './projectProgress';
import {isOffOperation} from './projectStatus';

/**
 * Programa y proyectos componentes (estructura de portafolio → programa → proyecto).
 * El programa NO se ejecuta con etapas, actividades ni tareas: se define y se le da seguimiento por el avance de sus
 * proyectos componentes. Para que todos los reportes de avance sigan funcionando, el programa lleva una sola etapa
 * técnica de seguimiento cuyo avance se calcula solo.
 */
export const isProgram = (p: Pick<Project, 'isProgram'>) => !!p.isProgram;
export const PROGRAM_STAGE_PREFIX = 'program-tracking-';
export const programStageId = (projectId: string) => PROGRAM_STAGE_PREFIX + projectId;

export function programStage(project: Pick<Project, 'id' | 'startDate' | 'dueDate'>): Stage {
  return {id: programStageId(project.id), projectId: project.id, order: 1, name: 'Seguimiento del programa', objective: 'Avance consolidado de los proyectos componentes.',
    startDate: project.startDate, dueDate: project.dueDate, status: 'Por iniciar', progress: 0, activities: [], weighted: true};
}
export const componentsOf = (projects: readonly Project[], programId: string) => projects.filter(p => p.parentProjectId === programId && !p.isProgram);

const SEMAFORO_RANK: Record<Semaforo, number> = {Verde: 0, Amarillo: 1, Rojo: 2};
/** Peor semáforo entre los componentes en operación. */
export function worstSemaforo(items: readonly Pick<Project, 'semaforo'>[]): Semaforo {
  return items.reduce<Semaforo>((worst, p) => (SEMAFORO_RANK[p.semaforo] > SEMAFORO_RANK[worst] ? p.semaforo : worst), 'Verde');
}

/** Avance del programa: promedio simple de sus componentes en operación (los congelados y cancelados no cuentan). */
export function programProgress(ws: Pick<Workspace, 'projects' | 'stages'>, program: Project): number {
  const live = componentsOf(ws.projects, program.id).filter(c => !isOffOperation(c));
  if (!live.length) return 0;
  return Math.round(live.reduce((n, c) => n + officialProjectProgress(ws.stages.filter(s => s.projectId === c.id), c.planType), 0) / live.length);
}

/** Recalcula avance, estado de seguimiento y semáforo de cada programa. Devuelve el mismo espacio si nada cambia. */
export function applyProgramRollup(ws: Workspace): Workspace {
  const programs = ws.projects.filter(isProgram);
  if (!programs.length) return ws;
  let stages = ws.stages, projects = ws.projects, changed = false;
  for (const program of programs) {
    const comps = componentsOf(ws.projects, program.id);
    const live = comps.filter(c => !isOffOperation(c));
    const progress = programProgress(ws, program);
    const status: Stage['status'] = !live.length ? 'Por iniciar' : live.every(c => c.status === 'Completado') ? 'Completada' : progress > 0 ? 'En curso' : 'Por iniciar';
    const mine = stages.filter(s => s.projectId === program.id);
    const base = mine[0] ?? programStage(program);
    const nextStage: Stage = {...base, progress, status, weighted: true};
    if (!mine.length) { stages = [...stages, nextStage]; changed = true; }
    else if (base.progress !== progress || base.status !== status || !base.weighted) { stages = stages.map(s => s.id === base.id ? nextStage : s); changed = true; }
    const semaforo = live.length ? worstSemaforo(live) : program.semaforo;
    if (semaforo !== program.semaforo) { projects = projects.map(p => p.id === program.id ? {...p, semaforo} : p); changed = true; }
  }
  return changed ? {...ws, stages, projects} : ws;
}
/** Todo lo que se deriva automáticamente: ponderación por entregables y avance de programas. */
export const applyDerived = (ws: Workspace): Workspace => applyProgramRollup(applyDeliverableWeights(ws));
