import type {ManualInputs, Project} from '../../domain/model';
import {useSharedControls} from '../../app/ProjectControlsContext';

const FIELDS: {key: keyof ManualInputs; label: string; hint: string}[] = [
  {key: 'decisionRules', label: 'Reglas de decisión clave (manual 3.2)', hint: 'Una regla por renglón. Ej.: Si el monto supera $50,000 se requiere contrato.'},
  {key: 'operationChanges', label: 'Qué cambia en la operación (manual 4)', hint: 'Un cambio por renglón: qué se hacía antes y qué se hará ahora.'},
  {key: 'support', label: 'Soporte y cierre (manual 8)', hint: 'Quién da soporte, cómo se escalan dudas y qué se transfiere al cerrar.'},
];

/** Información que solo el equipo conoce y que alimenta el manual; se guarda al salir de cada campo. */
export function ProjectManualInputsPanel({project}: {project: Project}) {
  const shared = useSharedControls();
  const locked = !shared.canEdit || shared.blocked;
  const save = (key: keyof ManualInputs, value: string) => { void shared.update(w => ({...w, projects: w.projects.map(p => p.id === project.id ? {...p, manualInputs: {...p.manualInputs, [key]: value.trim() || undefined}} : p)})); };
  return <div className="po-minputs">{FIELDS.map(f => <label key={f.key}><b>{f.label}</b><small>{f.hint}</small>
    <textarea rows={3} disabled={locked} defaultValue={project.manualInputs?.[f.key] ?? ''} key={project.manualInputs?.[f.key] ?? ''} onBlur={e => { if (e.target.value.trim() !== (project.manualInputs?.[f.key] ?? '')) save(f.key, e.target.value); }}/></label>)}</div>;
}
