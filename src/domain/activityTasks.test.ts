import {describe,expect,it} from 'vitest';
import {progressFromTasks,withActivityTasks} from './activityProgress';
import type {Activity} from './model';
const base:Activity={id:'a',name:'A',deliverable:'',ownerId:'',startDate:'',dueDate:'',status:'Por iniciar',progress:0};
const t=(id:string,done:boolean)=>({id,title:id,done});
describe('avance por tareas de la actividad',()=>{
 it('sin tareas no calcula',()=>expect(progressFromTasks([])).toBeNull());
 it('pondera por igual',()=>expect(progressFromTasks([t('1',true),t('2',false),t('3',false)])).toBe(33));
 it('al avanzar pasa a En curso',()=>{const a=withActivityTasks(base,[t('1',true),t('2',false)]);expect(a.progress).toBe(50);expect(a.status).toBe('En curso')});
 it('todas hechas completa la actividad',()=>{const a=withActivityTasks(base,[t('1',true),t('2',true)]);expect(a.progress).toBe(100);expect(a.status).toBe('Completada')});
 it('agregar una tarea a una actividad completada la reabre',()=>{const a=withActivityTasks({...base,status:'Completada',progress:100},[t('1',true),t('2',false)]);expect(a.status).toBe('En curso');expect(a.progress).toBe(50)});
 it('respeta Bloqueada',()=>{const a=withActivityTasks({...base,status:'Bloqueada'},[t('1',true),t('2',false)]);expect(a.status).toBe('Bloqueada')});
});
