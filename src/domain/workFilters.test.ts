import {describe,expect,it} from 'vitest';
import {addDaysIso,dateBucket,importanceOf,importanceRank,matchesDate,weekEndIso} from './workFilters';
// 2026-12-02 es miércoles; su semana termina el domingo 2026-12-06.
const T='2026-12-02';
describe('filtros de fecha',()=>{
  it('calcula el fin de semana',()=>{expect(weekEndIso(T)).toBe('2026-12-06');expect(weekEndIso('2026-12-06')).toBe('2026-12-06');expect(weekEndIso('2026-12-07')).toBe('2026-12-13')});
  it('filtra por vencidas, hoy, semana, mes y sin fecha',()=>{
    expect(matchesDate('2026-12-01','overdue',T)).toBe(true);expect(matchesDate(T,'overdue',T)).toBe(false);
    expect(matchesDate(T,'today',T)).toBe(true);expect(matchesDate('2026-12-06','week',T)).toBe(true);expect(matchesDate('2026-12-07','week',T)).toBe(false);
    expect(matchesDate('2027-01-02','month',T)).toBe(false);expect(matchesDate('2026-12-31','month',T)).toBe(true);
    expect(matchesDate('','nodate',T)).toBe(true);expect(matchesDate('','overdue',T)).toBe(false);expect(matchesDate('', 'all',T)).toBe(true);
  });
  it('filtra por rango con límites abiertos',()=>{
    expect(matchesDate('2026-12-10','range',T,'2026-12-05','2026-12-15')).toBe(true);
    expect(matchesDate('2026-12-20','range',T,'2026-12-05','2026-12-15')).toBe(false);
    expect(matchesDate('2026-12-20','range',T,'2026-12-05','')).toBe(true);
  });
  it('agrupa en secciones tipo Asana',()=>{
    expect(dateBucket('',T)).toBe('nodate');expect(dateBucket('2026-11-30',T)).toBe('overdue');expect(dateBucket(T,T)).toBe('today');
    expect(dateBucket('2026-12-05',T)).toBe('week');expect(dateBucket('2026-12-09',T)).toBe('nextweek');expect(dateBucket('2026-12-20',T)).toBe('later');
  });
  it('suma días respetando el cambio de mes',()=>{expect(addDaysIso('2026-12-31',1)).toBe('2027-01-01')});
});
describe('importancia',()=>{
  it('usa la propia, luego la del proyecto, luego Media',()=>{
    expect(importanceOf('Urgente','Baja')).toBe('Urgente');expect(importanceOf(undefined,'Alta')).toBe('Alta');expect(importanceOf(undefined,undefined)).toBe('Media');
    expect(importanceRank('Urgente')).toBeLessThan(importanceRank('Baja'));
  });
});
