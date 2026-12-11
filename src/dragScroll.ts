/** Permite arrastrar con el mouse las filas de tarjetas deslizables (.pd-g3) y usar la rueda como desplazamiento horizontal. */
export function enableDragScroll() {
  if (typeof document === 'undefined') return;
  let el: HTMLElement | null = null, startX = 0, startLeft = 0, moved = false;
  document.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    const t = (e.target as HTMLElement).closest?.('.pd-grid.pd-g3') as HTMLElement | null;
    if (!t || t.scrollWidth <= t.clientWidth) return;
    el = t; startX = e.pageX; startLeft = t.scrollLeft; moved = false;
  });
  document.addEventListener('mousemove', e => {
    if (!el) return;
    const dx = e.pageX - startX;
    if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add('is-dragging'); }
    if (moved) el.scrollLeft = startLeft - dx;
  });
  const end = () => { if (el) { el.classList.remove('is-dragging'); } el = null; };
  document.addEventListener('mouseup', end);
  document.addEventListener('mouseleave', end);
  // Un arrastre no debe contar como clic sobre la tarjeta
  document.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  document.addEventListener('wheel', e => {
    const t = (e.target as HTMLElement).closest?.('.pd-grid.pd-g3') as HTMLElement | null;
    if (!t || t.scrollWidth <= t.clientWidth || !e.shiftKey) return;
    t.scrollLeft += e.deltaY || e.deltaX; e.preventDefault();
  }, {passive: false});
}
