import {describe, expect, it} from 'vitest';
import {DEMO_WORKSPACE} from '../data/demo';
import {NO_DATA, PROPOSED, buildManual} from './projectManual';
import {proposed} from './deliverables';

describe('manual del proyecto', () => {
  const ws = structuredClone(DEMO_WORKSPACE);
  const project = ws.projects[0];
  it('trae las 9 secciones del formato y marca lo que falta como "Sin datos"', () => {
    const m = buildManual(ws, {...project, problemStatement: undefined});
    expect(m.sections.map(s => s.title.split('.')[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(JSON.stringify(m.sections[1])).toContain(NO_DATA);
    expect(m.title).toBe(project.name);
  });
  it('los entregables propuestos aparecen como propuesta en validación y no en el inventario', () => {
    const stage = ws.stages.find(s => s.projectId === project.id)!;
    const m = buildManual(ws, {...project, deliverables: [proposed('Formato nuevo', stage.id, 'Ana')]});
    const s3 = JSON.stringify(m.sections[2]);
    expect(s3).toContain(PROPOSED);
    expect(JSON.stringify(m.sections[2].blocks[1])).toContain(NO_DATA);
  });
});

describe('datos capturados por el equipo', () => {
  it('reglas y cambios llenan las secciones 3.2 y 4', () => {
    const ws = structuredClone(DEMO_WORKSPACE);
    const m = buildManual(ws, {...ws.projects[0], manualInputs: {decisionRules: 'Regla A\nRegla B', operationChanges: 'Antes X, ahora Y', support: 'Mesa de ayuda'}});
    expect(JSON.stringify(m.sections[2])).toContain('Regla B');
    expect(JSON.stringify(m.sections[3])).toContain('ahora Y');
    expect(JSON.stringify(m.sections[7])).toContain('Mesa de ayuda');
  });
});
