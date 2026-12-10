import type {Activity,ActivityTask,Stage,StageStatus} from './model';
/** A workflow state determines a default percentage; completion is the only 100% state. */
export function progressForActivityStatus(status:StageStatus,current?:number):number{
 switch(status){case 'En espera':case 'Congelada':case 'Cancelada':return Math.max(0,Math.min(100,current??0));case 'Por iniciar':return 0;case 'En curso':return 50;case 'En revisión':return 90;case 'Completada':return 100;case 'Bloqueada':return 0;default:return 0}
}
export function deriveStageFromActivities(stage:Stage):Stage{
 const items:Activity[]=stage.activities;
 if(!items.length)return stage;
 /* Las actividades congeladas o canceladas no cuentan para el avance ni para el estado de la etapa. */
 const live=items.filter(a=>a.status!=='Congelada'&&a.status!=='Cancelada');
 if(!live.length){const status:StageStatus=items.every(a=>a.status==='Cancelada')?'Cancelada':'Congelada';return {...stage,progress:stage.progress,status};}
 const progress=Math.round(live.reduce((sum,a)=>sum+Math.max(0,Math.min(100,a.progress)),0)/live.length);
 const status:StageStatus=live.every(a=>a.status==='Completada')?'Completada':live.some(a=>a.status==='Bloqueada')?'Bloqueada':live.some(a=>a.status==='En revisión')?'En revisión':live.every(a=>a.status==='En espera')?'En espera':live.every(a=>a.status==='Por iniciar')?'Por iniciar':'En curso';
 return {...stage,progress,status};
}

/** Avance de una actividad según sus tareas: cada tarea pesa igual (hechas / total). Sin tareas devuelve null. */
export function progressFromTasks(tasks:ActivityTask[]|undefined):number|null{
 if(!tasks||!tasks.length)return null;
 return Math.round(tasks.filter(t=>t.done).length/tasks.length*100);
}
/** Aplica nuevas tareas a la actividad y recalcula avance y estado. Respeta Bloqueada y En revisión mientras no se complete todo. */
export function withActivityTasks(activity:Activity,tasks:ActivityTask[]):Activity{
 const progress=progressFromTasks(tasks);
 if(progress===null)return {...activity,tasks:[]};
 let status:StageStatus=activity.status;
 if(progress===100)status='Completada';
 else if(status==='Completada')status='En curso';
 else if(progress>0&&status==='Por iniciar')status='En curso';
 return {...activity,tasks,progress,status};
}
