import {describe,expect,it} from 'vitest';
import type {Project,Stage,Workspace} from './model';
import {applyDerived,applyProgramRollup,componentsOf,programProgress,programStage,worstSemaforo} from './programs';
import {officialProjectProgress} from './projectProgress';
const proj=(id:string,extra:Partial<Project>={}):Project=>({id,name:id,area:'A',ownerId:'u',sponsor:'',methodologyId:0,status:'En ejecución',semaforo:'Verde',startDate:'2026-01-01',dueDate:'2026-02-01',goal:'',description:'',createdAt:'',updatedAt:'',...extra} as Project);
const stg=(projectId:string,progress:number):Stage=>({id:'s-'+projectId,projectId,order:1,name:'E',objective:'',startDate:'',dueDate:'',status:'En curso',progress,activities:[]});
const ws=(projects:Project[],stages:Stage[]):Workspace=>({projects,stages} as unknown as Workspace);
describe('programas',()=>{
 const program=proj('P',{isProgram:true});
 const base=()=>ws([program,proj('A',{parentProjectId:'P',semaforo:'Amarillo'}),proj('B',{parentProjectId:'P'}),proj('X')],[stg('A',60),stg('B',20),stg('X',100)]);
 it('encuentra componentes y calcula el promedio',()=>{expect(componentsOf(base().projects,'P').map(p=>p.id)).toEqual(['A','B']);expect(programProgress(base(),program)).toBe(40)});
 it('congelados y cancelados no cuentan',()=>{const w=base();w.projects[2]={...w.projects[2],status:'Congelado'};expect(programProgress(w,program)).toBe(60)});
 it('el rollup crea la etapa técnica, fija el avance y el peor semáforo, y es idempotente',()=>{
  const out=applyProgramRollup(base());
  const st=out.stages.find(s=>s.projectId==='P')!;
  expect(st.progress).toBe(40);expect(st.weighted).toBe(true);
  expect(officialProjectProgress(out.stages.filter(s=>s.projectId==='P'))).toBe(40);
  expect(out.projects.find(p=>p.id==='P')!.semaforo).toBe('Amarillo');
  expect(applyProgramRollup(out)).toBe(out);expect(applyDerived(out)).toBe(out);
 });
 it('sin programas no cambia nada',()=>{const w=ws([proj('A')],[stg('A',10)]);expect(applyProgramRollup(w)).toBe(w)});
 it('peor semáforo',()=>{expect(worstSemaforo([{semaforo:'Verde'},{semaforo:'Rojo'},{semaforo:'Amarillo'}])).toBe('Rojo');expect(worstSemaforo([])).toBe('Verde')});
 it('etapa técnica del programa',()=>{expect(programStage({id:'P',startDate:'a',dueDate:'b'}).id).toBe('program-tracking-P')});
});
