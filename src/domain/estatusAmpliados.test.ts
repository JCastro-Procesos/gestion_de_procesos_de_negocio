import {describe,expect,it} from 'vitest';
import type {Activity,Stage} from './model';
import {deriveStageFromActivities,progressForActivityStatus} from './activityProgress';
import {isInactive,withActivityStatus} from './portfolio';
import {statusTone} from './projectStatus';
const act=(id:string,status:Activity['status'],progress:number):Activity=>({id,name:id,deliverable:'',ownerId:'u',startDate:'2026-01-01',dueDate:'2026-01-02',status,progress});
const stage=(activities:Activity[]):Stage=>({id:'s',projectId:'p',order:1,name:'E',objective:'',startDate:'2026-01-01',dueDate:'2026-01-02',status:'En curso',progress:0,activities} as Stage);
describe('estatus ampliados',()=>{
 it('En espera, Congelada y Cancelada conservan el avance',()=>{
  for(const s of ['En espera','Congelada','Cancelada'] as const){expect(progressForActivityStatus(s,40)).toBe(40);expect(withActivityStatus(act('a','En curso',40),s).progress).toBe(40)}
 });
 it('congeladas y canceladas no cuentan en el avance de la etapa',()=>{
  const r=deriveStageFromActivities(stage([act('a','Completada',100),act('b','Cancelada',0),act('c','Congelada',0)]));
  expect(r.progress).toBe(100);expect(r.status).toBe('Completada');
 });
 it('etapa con todo cancelado o congelado',()=>{
  expect(deriveStageFromActivities(stage([act('a','Cancelada',0)])).status).toBe('Cancelada');
  expect(deriveStageFromActivities(stage([act('a','Cancelada',0),act('b','Congelada',0)])).status).toBe('Congelada');
 });
 it('todas en espera → etapa en espera',()=>{expect(deriveStageFromActivities(stage([act('a','En espera',10)])).status).toBe('En espera')});
 it('clasificación',()=>{expect(isInactive('Congelada')).toBe(true);expect(isInactive('En espera')).toBe(false);expect(statusTone('En espera')).toBe('waiting')});
});
