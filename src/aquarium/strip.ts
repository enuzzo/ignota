/** A row that scrolls sideways: a thumb moves it by itself, a wheel and a dragging mouse do the same. */
export function strip(row: HTMLElement) {
  row.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) row.scrollLeft += e.deltaY;
    e.stopPropagation();
  }, { passive: true });
  let from = 0, start = 0, held = false, dragged = false;
  row.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button) return;
    held = true;
    from = e.clientX;
    start = row.scrollLeft;
  });
  window.addEventListener('pointermove', (e) => {
    if (!held) return;
    if (Math.abs(e.clientX - from) > 6) dragged = true;
    if (dragged) row.scrollLeft = start + from - e.clientX;
  });
  window.addEventListener('pointerup', () => (held = false));
  row.addEventListener('click', (e) => {
    if (dragged) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
}
