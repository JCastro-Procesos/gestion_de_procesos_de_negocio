import type {Project} from '../../domain/model';
import {useSharedControls} from '../../app/ProjectControlsContext';
import {NoteComposer, Notes, newId} from '../tasks/WorkItemDrawer';

/** Notas del proyecto (bitácora de decisiones, acuerdos y contexto), compartidas por el equipo. */
export function ProjectNotesPanel({project, authorName}: {project: Project; authorName: string}) {
  const shared = useSharedControls();
  const notes = project.notes ?? [];
  const save = (next: typeof notes) => { void shared.update(w => ({...w, projects: w.projects.map(p => p.id === project.id ? {...p, notes: next} : p)})); };
  return <section className="po-proj-notes" aria-label="Notas del proyecto"><div className="po-proj-notes-body"><Notes notes={notes} onRemove={id => save(notes.filter(n => n.id !== id))}/></div>
    {shared.canEdit && !shared.blocked && <NoteComposer onAdd={text => save([...notes, {id: newId('note'), text, authorName, createdAt: new Date().toISOString()}])}/>}</section>;
}
