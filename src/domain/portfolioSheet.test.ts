import {describe, expect, it} from 'vitest';
import type {Project, Workspace} from './model';
import {sortRows, toCsv, totals, type SheetRow} from './portfolioSheet';

const row = (name: string, progress: number, balance = 0, overdue = 0): SheetRow => ({project: {id: name, name, status: 'En ejecución', priority: 'Media', startDate: '', dueDate: ''} as Project, stageLabel: '1. Inicio', progress, activitiesDone: 1, activitiesTotal: 2, tasksOpen: 0, overdue, stagesWithDeliverable: 1, stagesTotal: 6, pendingApproval: 0, approved: 100, spent: 100 - balance, balance});
describe('hoja de portafolio', () => {
  it('ordena y totaliza', () => {
    const rows = [row('B', 20, 10, 1), row('A', 80, -5, 2)];
    expect(sortRows(rows, 'name', 1, () => '').map(r => r.project.name)).toEqual(['A', 'B']);
    expect(sortRows(rows, 'progress', -1, () => '').map(r => r.project.name)).toEqual(['A', 'B']);
    expect(totals(rows)).toMatchObject({projects: 2, avgProgress: 50, overdue: 3, approved: 200, balance: 5});
  });
  it('neutraliza fórmulas en el CSV', () => {
    const csv = toCsv([row('=HYPERLINK("x")', 10)], () => '+cmd');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`"'+cmd"`);
  });
});
void (null as unknown as Workspace);
