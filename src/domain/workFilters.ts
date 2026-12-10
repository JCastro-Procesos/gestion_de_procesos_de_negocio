/**
 * ProcessOne · Filtros y agrupaciones compartidas por «Mi trabajo» y «Tareas del equipo»:
 * fecha, importancia y secciones por fecha al estilo Asana. Funciones puras, sin efectos.
 */
export type DateFilter = 'all' | 'overdue' | 'today' | 'week' | 'month' | 'nodate' | 'range';
export const DATE_FILTERS: readonly { id: DateFilter; label: string }[] = [
  { id: 'all', label: 'Cualquier fecha' }, { id: 'overdue', label: 'Vencidas' }, { id: 'today', label: 'Hoy' },
  { id: 'week', label: 'Esta semana' }, { id: 'month', label: 'Próximos 30 días' }, { id: 'nodate', label: 'Sin fecha' }, { id: 'range', label: 'Rango…' },
];
export const IMPORTANCE_ORDER = ['Urgente', 'Alta', 'Media', 'Baja'] as const;
export type Importance = typeof IMPORTANCE_ORDER[number];
export const importanceRank = (value: string | undefined) => { const i = IMPORTANCE_ORDER.indexOf((value ?? 'Media') as Importance); return i < 0 ? 2 : i; };
/** Importancia de un elemento: la prioridad propia (tareas) o la del proyecto (actividades). */
export const importanceOf = (own: string | undefined, projectPriority: string | undefined): Importance =>
  (IMPORTANCE_ORDER as readonly string[]).includes(own ?? '') ? own as Importance : (IMPORTANCE_ORDER as readonly string[]).includes(projectPriority ?? '') ? projectPriority as Importance : 'Media';

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => isoDay(new Date());
export function addDaysIso(iso: string, days: number) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + days); return isoDay(d); }
/** Domingo de la semana (lunes a domingo) que contiene la fecha. */
export function weekEndIso(iso: string) { const d = new Date(iso + 'T12:00:00'); const dow = (d.getDay() + 6) % 7; return addDaysIso(iso, 6 - dow); }

export function matchesDate(due: string | undefined, filter: DateFilter, today = todayIso(), from = '', to = ''): boolean {
  if (filter === 'all') return true;
  if (filter === 'nodate') return !due;
  if (!due) return false;
  switch (filter) {
    case 'overdue': return due < today;
    case 'today': return due === today;
    case 'week': return due >= today && due <= weekEndIso(today);
    case 'month': return due >= today && due <= addDaysIso(today, 30);
    case 'range': return (!from || due >= from) && (!to || due <= to);
  }
}

export type DateBucket = 'overdue' | 'today' | 'week' | 'nextweek' | 'later' | 'nodate';
export const DATE_BUCKETS: readonly { id: DateBucket; label: string }[] = [
  { id: 'overdue', label: 'Atrasadas' }, { id: 'today', label: 'Hoy' }, { id: 'week', label: 'Esta semana' },
  { id: 'nextweek', label: 'Próxima semana' }, { id: 'later', label: 'Más adelante' }, { id: 'nodate', label: 'Sin fecha' },
];
export function dateBucket(due: string | undefined, today = todayIso()): DateBucket {
  if (!due) return 'nodate';
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  const end = weekEndIso(today);
  if (due <= end) return 'week';
  if (due <= addDaysIso(end, 7)) return 'nextweek';
  return 'later';
}
