import {describe,expect,it} from 'vitest';
import {isDropped,isFrozen,isLiveProject,isOffOperation,offOperationCounts,statusTone,withoutDropped} from './projectStatus';
const p=(status:any)=>({status});
describe('estatus fuera de operación',()=>{
  it('clasifica congelados, cancelados y no participamos',()=>{
    expect(isFrozen(p('Congelado'))).toBe(true);
    expect(isDropped(p('Cancelado'))).toBe(true);
    expect(isDropped(p('No participamos'))).toBe(true);
    expect(isDropped(p('Congelado'))).toBe(false);
    expect(['Congelado','Cancelado','No participamos'].every(s=>isOffOperation(p(s)))).toBe(true);
    expect(isOffOperation(p('En ejecución'))).toBe(false);
  });
  it('un proyecto vivo no está completado ni fuera de operación',()=>{
    expect(isLiveProject(p('En ejecución'))).toBe(true);
    expect(isLiveProject(p('Completado'))).toBe(false);
    expect(isLiveProject(p('Congelado'))).toBe(false);
  });
  it('cuenta por clasificación y oculta los descartados',()=>{
    const list=[p('Congelado'),p('Cancelado'),p('Cancelado'),p('No participamos'),p('Por iniciar')];
    expect(offOperationCounts(list)).toEqual([{status:'Congelado',count:1},{status:'Cancelado',count:2},{status:'No participamos',count:1}]);
    expect(withoutDropped(list)).toHaveLength(2);
    expect(statusTone('Congelado')).toBe('frozen');
    expect(statusTone('Cancelado')).toBe('dropped');
    expect(statusTone('Completado')).toBe('done');
    expect(statusTone('En ejecución')).toBe('normal');
  });
});
