import {createContext, useContext} from 'react';

/** Referencia a una actividad (dentro de una etapa) o a una tarea para abrirla en el panel lateral. */
export type WorkItemRef =
  | {kind: 'activity'; projectId: string; stageId: string; id: string}
  | {kind: 'task'; id: string};

interface DrawerApi {open: (ref: WorkItemRef) => void; close: () => void; current: WorkItemRef | null}
const DrawerContext = createContext<DrawerApi>({open() {}, close() {}, current: null});
export const WorkItemDrawerProvider = DrawerContext.Provider;
/** Cualquier pantalla abre el detalle a la derecha con `open(...)` sin recibir manejadores por props. */
export const useWorkItemDrawer = () => useContext(DrawerContext);
export const sameRef = (a: WorkItemRef | null, b: WorkItemRef | null) => !!a && !!b && a.kind === b.kind && a.id === b.id;
