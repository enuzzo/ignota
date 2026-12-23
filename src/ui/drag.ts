/** A row that scrolls sideways: a thumb moves it by itself, a wheel and a dragging mouse do the same. */
export function drag(row: HTMLElement) {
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

/** A pull up or down anywhere on `area`, with a thumb or a mouse. It counts as a pull only when it is clearly vertical. */
export function pull(area: HTMLElement, up: () => void, down: () => void) {
  let from: PointerEvent | undefined, pulled = false;
  area.addEventListener('pointerdown', (e) => {
    pulled = false;
    from = e.isPrimary && !e.button ? e : undefined;
  });
  window.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.pointerId) return;
    const rise = from.clientY - e.clientY;
    if (Math.abs(rise) < 34 || Math.abs(rise) < 1.4 * Math.abs(e.clientX - from.clientX)) return;
    from = undefined;
    pulled = true;
    (rise > 0 ? up : down)();
  });
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => (from = undefined));
  // The finger that pulled lifts over a photograph: that is not a choice.
  area.addEventListener('click', (e) => {
    if (!pulled) return;
    pulled = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
}
