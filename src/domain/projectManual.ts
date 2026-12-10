import type {Project, Workspace} from './model';
import {catalogFor} from './alignment';
import {methodFor} from './methodologies';
import {controlsFor} from './projectControls';
import {officialProjectProgress} from './projectProgress';
import {isActive} from './deliverables';

/** Texto neutro del manual: se arma con lo registrado en el proyecto. Dato faltante = "Sin datos"; lo propuesto = "Propuesta · en validación". */
export type ManualBlock =
  | {kind: 'p'; text: string}
  | {kind: 'bullets'; items: string[]}
  | {kind: 'table'; head: string[]; rows: string[][]}
  | {kind: 'h3'; text: string};
export interface ManualSection {id: string; title: string; blocks: ManualBlock[]}
export interface ProjectManual {title: string; subtitle: string; cover: [string, string][]; sections: ManualSection[]; version: string}

export const NO_DATA = 'Sin datos';
export const PROPOSED = 'Propuesta · en validación';
const lines = (v?: string) => (v ?? '').split('\n').map(x => x.trim()).filter(Boolean);
const t = (v?: string | null) => (v && v.trim() ? v.trim() : NO_DATA);
const day = (iso?: string) => { if (!iso) return NO_DATA; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-MX', {day: 'numeric', month: 'long', year: 'numeric'}); };
const money = (v: number) => new Intl.NumberFormat('es-MX', {style: 'currency', currency: 'MXN'}).format(v);

export function buildManual(ws: Workspace, project: Project, now = new Date()): ProjectManual {
  const cat = catalogFor(ws);
  const method = {...methodFor(project.methodologyId), ...cat.methodologies.find(m => m.id === project.methodologyId)};
  const stages = ws.stages.filter(s => s.projectId === project.id).sort((a, b) => a.order - b.order);
  const owner = ws.members.find(m => m.id === project.ownerId)?.name;
  const memberName = (id?: string) => ws.members.find(m => m.id === id)?.name ?? 'Sin asignar';
  const delivs = project.deliverables ?? [];
  const controls = controlsFor(ws);
  const benefits = controls.benefits.filter(b => b.projectId === project.id);
  const budget = controls.budgets[project.id];
  const progress = officialProjectProgress(stages, project.planType);
  const stageByName = (re: RegExp) => stages.find(s => re.test(s.name));
  const acts = stages.flatMap(s => s.activities.map(a => ({stage: s, a})));
  const decisions = ws.raids.filter(r => r.projectId === project.id && r.type === 'Decisión');
  const rules = lines(project.manualInputs?.decisionRules), changes = lines(project.manualInputs?.operationChanges), support = lines(project.manualInputs?.support);
  const people = new Map<string, Set<string>>();
  const addRole = (id: string | undefined, role: string) => { if (!id) return; people.set(id, (people.get(id) ?? new Set()).add(role)); };
  addRole(project.ownerId, 'Responsable del proyecto');
  acts.forEach(({a}) => addRole(a.ownerId, 'Responsable de actividades'));
  ws.tasks.filter(x => x.projectId === project.id).forEach(x => addRole(x.assigneeId, 'Responsable de tareas'));
  delivs.forEach(d => addRole(d.ownerId, 'Responsable de entregables'));
  const delivRows = (list: typeof delivs) => list.map(d => { const st = stages.find(s => s.id === d.stageId); return [st ? `${st.order}. ${st.name}` : NO_DATA, d.name, d.status === 'Propuesto' ? PROPOSED : d.status, memberName(d.ownerId), d.evidenceUrl || NO_DATA]; });
  const design = stageByName(/dise[ñn]o|to-be/i), close = stageByName(/cierre/i), diag = stageByName(/diagn|as-is/i);
  const sections: ManualSection[] = [
    {id: 's1', title: '1. Resumen del proyecto', blocks: [{kind: 'table', head: ['Campo', 'Detalle'], rows: [['Proyecto', project.name], ['Área líder', t(project.area)], ['Patrocinador', t(project.sponsor)], ['Responsable', t(owner)], ['Metodología', method.name], ['Estado', project.status], ['Inicio', day(project.startDate)], ['Fin planeado', day(project.dueDate)], ['Avance oficial', `${progress}%`]]}, {kind: 'p', text: `Resultado esperado: ${t(project.goal)}`}]},
    {id: 's2', title: '2. Contexto y análisis', blocks: [{kind: 'h3', text: 'Problema o necesidad'}, {kind: 'p', text: t(project.problemStatement)}, {kind: 'h3', text: 'Contexto'}, {kind: 'p', text: t(project.description)}, {kind: 'h3', text: 'Diagnóstico'}, {kind: 'p', text: diag ? t(diag.objective) : NO_DATA}, ...(diag && diag.activities.length ? [{kind: 'bullets' as const, items: diag.activities.map(a => `${a.name} — ${t(a.deliverable)}`)}] : [])]},
    {id: 's3', title: '3. Solución', blocks: [
      {kind: 'h3', text: '3.1 Inventario de entregables'}, delivs.filter(isActive).length ? {kind: 'table', head: ['Etapa', 'Entregable', 'Estado', 'Responsable', 'Evidencia'], rows: delivRows(delivs.filter(isActive))} : {kind: 'p', text: NO_DATA},
      {kind: 'h3', text: '3.2 Reglas de decisión clave'}, ...(rules.length || decisions.length ? [{kind: 'bullets' as const, items: [...rules, ...decisions.map(d => `${d.description}${d.response ? ` — ${d.response}` : ''}`)]}] : [{kind: 'p' as const, text: NO_DATA}]),
      {kind: 'h3', text: '3.3 Responsables'}, {kind: 'table', head: ['Persona', 'Rol en el proyecto'], rows: [...people.entries()].map(([id, roles]) => [memberName(id), [...roles].join(', ')])},
      {kind: 'h3', text: '3.4 Formatos'}, delivs.filter(d => d.status === 'Propuesto').length ? {kind: 'bullets', items: delivs.filter(d => d.status === 'Propuesto').map(d => `${d.name} — ${PROPOSED}`)} : {kind: 'p', text: NO_DATA}]},
    {id: 's4', title: '4. Qué cambia en la operación', blocks: [...(changes.length ? [{kind: 'bullets' as const, items: changes}] : [{kind: 'p' as const, text: design ? t(design.objective) : NO_DATA}]), ...(design && design.activities.length ? [{kind: 'bullets' as const, items: design.activities.map(a => `${a.name} — ${t(a.deliverable)}`)}] : [])]},
    {id: 's5', title: '5. Ruta de implementación', blocks: [{kind: 'table', head: ['Etapa', 'Inicio', 'Fin', 'Estado', 'Avance'], rows: stages.map(s => [`${s.order}. ${s.name}`, day(s.startDate), day(s.dueDate), s.status, `${s.progress}%`])}, {kind: 'h3', text: 'Actividades'}, acts.length ? {kind: 'table', head: ['Etapa', 'Actividad', 'Responsable', 'Entrega', 'Estado'], rows: acts.map(({stage, a}) => [`${stage.order}. ${stage.name}`, a.name, memberName(a.ownerId), day(a.dueDate), a.status])} : {kind: 'p', text: NO_DATA}]},
    {id: 's6', title: '6. Medición y beneficio', blocks: [{kind: 'h3', text: '6.1 Presupuesto (MXN)'}, budget ? {kind: 'p', text: `Presupuesto autorizado: ${money(budget.approved)}. Costo por hora: ${money(budget.hourRate)}.`} : {kind: 'p', text: NO_DATA}, {kind: 'h3', text: '6.2 Indicadores'}, {kind: 'p', text: `Avance oficial del proyecto: ${progress}%.`}, {kind: 'h3', text: '6.3 Beneficios'}, benefits.length ? {kind: 'table', head: ['Beneficio', 'Esperado (propuesta)', 'Real'], rows: benefits.map(b => [b.name, `${b.target} ${b.unit}`, b.actual ? `${b.actual} ${b.unit}` : 'Pendiente'])} : {kind: 'p', text: NO_DATA}]},
    {id: 's7', title: '7. Decisiones y bitácora', blocks: [{kind: 'h3', text: '7.1 Bitácora del proyecto'}, (project.notes ?? []).length ? {kind: 'table', head: ['Fecha', 'Autor', 'Nota'], rows: (project.notes ?? []).map(n => [day(n.createdAt), n.authorName || 'Equipo', n.text])} : {kind: 'p', text: NO_DATA}]},
    {id: 's8', title: '8. Soporte y cierre', blocks: [{kind: 'p', text: `Responsable de soporte: ${t(owner)}.`}, ...(support.length ? [{kind: 'bullets' as const, items: support}] : []), {kind: 'p', text: close ? t(close.objective) : NO_DATA}, ...(close && close.activities.length ? [{kind: 'bullets' as const, items: close.activities.map(a => `${a.name} — ${t(a.deliverable)} (${a.status})`)}] : [])]},
    {id: 's9', title: '9. Anexos y versiones', blocks: [{kind: 'h3', text: '9.1 Índice de anexos'}, delivs.length ? {kind: 'table', head: ['Etapa', 'Entregable', 'Estado', 'Responsable', 'Evidencia'], rows: delivRows(delivs.filter(d => d.status !== 'Rechazado'))} : {kind: 'p', text: NO_DATA},
      {kind: 'h3', text: '9.2 Documentos fuente'}, acts.some(({a}) => a.evidenceUrl) ? {kind: 'bullets', items: acts.filter(({a}) => a.evidenceUrl).map(({a}) => `${a.name}: ${a.evidenceUrl}`)} : {kind: 'p', text: NO_DATA},
      {kind: 'h3', text: '9.3 Control de versiones'}, {kind: 'table', head: ['Versión', 'Fecha', 'Descripción'], rows: [['v0.5 borrador', day(now.toISOString()), 'Generado automáticamente con la información registrada en ProcessOne']]}]},
  ];
  return {title: project.name, subtitle: `Manual de proyecto · ${method.name}`, version: 'v0.5 borrador', sections,
    cover: [['Responsable', t(owner)], ['Patrocinador', t(project.sponsor)], ['Estado', project.status], ['Generado', day(now.toISOString())]]};
}
