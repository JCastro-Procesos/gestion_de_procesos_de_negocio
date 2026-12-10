import type {AlignmentCatalog} from './alignment';
export type Semaforo = 'Verde' | 'Amarillo' | 'Rojo';
export type ProjectStatus = 'Por iniciar' | 'En diagnóstico' | 'En ejecución' | 'En validación' | 'Bloqueado' | 'En espera' | 'Completado' | 'Congelado' | 'Cancelado' | 'No participamos';
/** Nota libre en una actividad, tarea o proyecto. Se guarda con el espacio compartido. */
export interface Note { id: string; text: string; authorName: string; authorId?: string; createdAt: string; }
export type StageStatus = 'Por iniciar' | 'En curso' | 'En revisión' | 'Bloqueada' | 'En espera' | 'Congelada' | 'Cancelada' | 'Completada';
export type TaskStatus = 'Por Hacer' | 'En Proceso' | 'En Revisión' | 'Completado';
export type TaskPriority = 'Baja' | 'Media' | 'Alta' | 'Urgente';
export type RaidType = 'Riesgo' | 'Supuesto' | 'Incidencia' | 'Dependencia' | 'Decisión';
export type RaidSeverity = 'Baja' | 'Media' | 'Alta' | 'Crítica';
export type RaidStatus = 'Abierto' | 'En tratamiento' | 'Escalado' | 'Cerrado';

export interface Methodology { id: number; name: string; description: string; when: string; tools: string[]; outputs: string[]; result: string; }
export interface ActivityOrigin { kind: 'Metodología' | 'Macroiniciativa'; sourceKeys?: string[]; sourceNames?: string[]; templateId: number; version: number; activityId: number | string; incorporatedAt: string; }
export interface ActivityTask { id: string; title: string; done: boolean; }
export interface Activity { deliverableId?:string; tasks?:ActivityTask[]; notes?:Note[]; acceptanceCriteria?:string; estimatedDays?:number; origin?: ActivityOrigin; id: string; name: string; deliverable: string; ownerId: string; startDate: string; dueDate: string; status: StageStatus; progress: number; evidenceUrl?: string; verifiedBy?: string; verifiedAt?: string; }
export interface Stage { weighted?: boolean; id: string; projectId: string; order: number; name: string; objective: string; startDate: string; dueDate: string; status: StageStatus; progress: number; activities: Activity[]; }
export interface Project { notes?: Note[]; deliverables?: Deliverable[]; manualInputs?: ManualInputs; id: string; name: string; area: string; priority?: 'Baja' | 'Media' | 'Alta'; scopeAreas?: string[]; ownerId: string; sponsor: string; methodologyId: number;
  initiativeId?: number | null; isProgram?: boolean; status: ProjectStatus; semaforo: Semaforo; startDate: string; dueDate: string; goal: string; description: string; createdAt: string; updatedAt: string; problemStatement?: string; parentProjectId?: string; blockerReason?: string; planType?: 'Tecnológico' | 'Documentación' | 'Optimización'; externalCalendarEventId?: string; }
export type DeliverableStatus = 'Propuesto' | 'Aprobado' | 'En elaboración' | 'Entregado' | 'Rechazado';
/** Entregable registrado en un proyecto y asociado a una etapa. Viene del catálogo de la metodología o se propone y espera aprobación. */
export interface Deliverable { id: string; stageId: string; name: string; source: 'Catálogo' | 'Propuesto'; status: DeliverableStatus; ownerId?: string; dueDate?: string; evidenceUrl?: string; description?: string; proposedBy?: string; proposedAt?: string; decidedBy?: string; decidedAt?: string; }
/** Datos que solo el equipo conoce y que alimentan el manual del proyecto. Una regla o cambio por renglón. */
export interface ManualInputs { decisionRules?: string; operationChanges?: string; support?: string; }
export interface Subtask { id: string; title: string; done: boolean; }
export interface Task { notes?: Note[]; id: string; projectId: string; stageId: string; title: string; description: string; assigneeId: string; status: TaskStatus; priority: TaskPriority; estimatedHours: number; actualHours: number; startDate: string; dueDate: string; subtasks: Subtask[]; externalToDoTaskId?: string; externalToDoListId?: string; timerStartedAt?: string; blockedByTaskIds?: string[]; }
export interface RaidItem { automationKey?:string; automationFingerprint?:string; id: string; projectId: string; type: RaidType; severity: RaidSeverity; description: string; ownerId: string; dueDate: string; status: RaidStatus; response: string; createdAt: string; relatedTaskId?: string; relatedStageId?: string; }
export interface TeamMember { id: string; name: string; role: string; capacityHours: number; email: string; color: string; }
export interface TimeLog { id: string; taskId: string; memberId: string; startedAt: string; endedAt: string; seconds: number; source: 'Temporizador' | 'Manual'; note: string; }
export interface GraphSettings { tenantId: string; clientId: string; redirectUri: string; accountType: 'organizations' | 'common'; }
export interface PerformanceIndicator { id:string;projectId:string;name:string;target:number;actual:number;unit:string;direction:'increase'|'decrease';updatedAt:string; }
export interface Workspace { projectControls?:import('./projectControls').ProjectControls; automationSettings?:import('./automation').AutomationSettings; alignmentCatalog?:AlignmentCatalog; indicators?: PerformanceIndicator[]; schemaVersion: 1; workspaceName: string; projects: Project[]; stages: Stage[]; tasks: Task[]; raids: RaidItem[]; members: TeamMember[]; timeLogs: TimeLog[]; graphSettings: GraphSettings; graphConnectedName: string; graphAccountId: string; }
export type WorkspaceAction = (current: Workspace) => Workspace;
