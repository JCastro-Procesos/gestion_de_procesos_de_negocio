import {describe, expect, it} from 'vitest';
import type {Project, Stage} from './model';
import {availableFromCatalog, coverage, decide, fromCatalog, proposed} from './deliverables';

const stage = (id: string, order: number): Stage => ({id, projectId: 'p', order, name: 'E' + order, objective: '', startDate: '', dueDate: '', status: 'Por iniciar', progress: 0, activities: []});
const project = (deliverables: Project['deliverables']) => ({id: 'p', deliverables} as Project);

describe('entregables', () => {
  it('no ofrece del catálogo lo que ya está registrado en la etapa (sin distinguir mayúsculas)', () => {
    const p = project([fromCatalog('Mapa AS-IS validado', 's1', 'Ana')]);
    expect(availableFromCatalog(['mapa as-is  validado', 'Diseño TO-BE'], p, 's1')).toEqual(['Diseño TO-BE']);
    expect(availableFromCatalog(['Mapa AS-IS validado'], p, 's2')).toEqual(['Mapa AS-IS validado']);
  });
  it('un entregable propuesto no cuenta hasta que se aprueba', () => {
    const st = [stage('s1', 1), stage('s2', 2)];
    const pr = proposed('Informe especial', 's1', 'Ana');
    expect(pr.status).toBe('Propuesto');
    expect(coverage(project([pr]), st)[0]).toMatchObject({hasDeliverable: false, pendingApproval: 1});
    const ok = decide(pr, true, 'Gerencia');
    expect(ok.status).toBe('En elaboración');
    expect(coverage(project([ok]), st)[0]).toMatchObject({hasDeliverable: true, total: 1, pendingApproval: 0});
    expect(decide(pr, false, 'Gerencia').status).toBe('Rechazado');
  });
  it('cuenta los entregados por etapa', () => {
    const d = {...fromCatalog('X', 's1', 'Ana'), status: 'Entregado' as const};
    expect(coverage(project([d, fromCatalog('Y', 's1', 'Ana')]), [stage('s1', 1)])[0]).toMatchObject({total: 2, delivered: 1});
  });
});
