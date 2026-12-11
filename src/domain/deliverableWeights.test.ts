import {describe,expect,it} from 'vitest';
import type {Activity,Deliverable,Project,Stage,Workspace} from './model';
import {applyDeliverableWeights,autoLinkActivities,stageUnits,weightedStageProgress} from './deliverableWeights';
import {officialStageProgress} from './projectProgress';
const act=(id:string,progress:number,extra:Partial<Activity>={}):Activity=>({id,name:id,deliverable:'',ownerId:'u',startDate:'2026-01-01',dueDate:'2026-01-02',status:'En curso',progress,...extra});
const del=(id:string,name:string,status:Deliverable['status']='En elaboración'):Deliverable=>({id,stageId:'s1',name,source:'Catálogo',status});
const stage=(activities:Activity[]):Stage=>({id:'s1',projectId:'p1',order:1,name:'E',objective:'',startDate:'2026-01-01',dueDate:'2026-01-02',status:'En curso',progress:0,activities});
describe('ponderación por entregables',()=>{
 it('sin entregables vigentes no pondera',()=>{expect(weightedStageProgress(stage([act('a',50)]),[])).toBeNull();expect(weightedStageProgress(stage([act('a',50)]),[del('d','X','Propuesto')])).toBeNull()});
 it('cada entregable pesa igual y reparte su peso entre sus actividades',()=>{
  const st=stage([act('a1',100,{deliverableId:'d1'}),act('a2',0,{deliverableId:'d1'}),act('a3',100,{deliverableId:'d2'})]);
  expect(weightedStageProgress(st,[del('d1','Uno'),del('d2','Dos')])).toBe(75); // (50 + 100) / 2
  expect(stageUnits(st,[del('d1','Uno'),del('d2','Dos')]).map(u=>u.weight)).toEqual([50,50]);
 });
 it('actividad sin entregable pesa como unidad propia; entregable sin actividades avanza al entregarse',()=>{
  const st=stage([act('a1',100),act('a2',0,{deliverableId:'d1'})]);
  expect(weightedStageProgress(st,[del('d1','Uno'),del('d2','Dos','Entregado')])).toBe(67); // (0+100+100)/3
 });
 it('congeladas y canceladas no cuentan',()=>{
  const st=stage([act('a1',100,{deliverableId:'d1'}),act('a2',0,{deliverableId:'d1',status:'Cancelada'})]);
  expect(weightedStageProgress(st,[del('d1','Uno')])).toBe(100);
 });
 it('liga por nombre solo si hay una coincidencia',()=>{
  const ds=[del('d1','Diagnóstico AS-IS'),del('d2','Mapa TO-BE')];
  const r=autoLinkActivities([act('a',0,{deliverable:'Diagnóstico AS-IS'}),act('b',0,{deliverable:'otra cosa'})],ds);
  expect(r[0].deliverableId).toBe('d1');expect(r[1].deliverableId).toBeUndefined();
  const same=[act('c',0,{deliverable:'nada'})];expect(autoLinkActivities(same,ds)).toBe(same);
 });
 it('applyDeliverableWeights marca la etapa, el avance oficial la respeta y es idempotente',()=>{
  const project={id:'p1',deliverables:[del('d1','Uno'),del('d2','Dos')]} as unknown as Project;
  const ws={projects:[project],stages:[stage([act('a1',100,{deliverable:'Uno'})])]} as unknown as Workspace;
  const out=applyDeliverableWeights(ws);
  expect(out.stages[0].weighted).toBe(true);expect(out.stages[0].progress).toBe(50);expect(officialStageProgress(out.stages[0])).toBe(50);
  expect(applyDeliverableWeights(out)).toBe(out);
 });
 it('al quitar los entregables vuelve al promedio simple',()=>{
  const project={id:'p1',deliverables:[]} as unknown as Project;
  const ws={projects:[project],stages:[{...stage([act('a1',100),act('a2',0)]),weighted:true,progress:10}]} as unknown as Workspace;
  const out=applyDeliverableWeights(ws);expect(out.stages[0].weighted).toBeUndefined();expect(out.stages[0].progress).toBe(50);
 });
});
