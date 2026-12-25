/**
 * The film gate: the part of the frame that is seen. The picture shows through a window cut in the sheet, and on a phone
 * the sheet covers up to half of the screen. What lies under it is not drawn, and those pixels go to the picture.
 */
export const gate = {
  /** Shares of the frame, y down. */
  left: 0, top: 0, right: 1, bottom: 1,
  /** A photograph is taken of the whole frame, whatever the page shows of it. */
  whole: false,
};

/** Keeps the gate on the window. While the window moves the frame is drawn whole: nothing may be missing at its edge. */
export function watchGate(pane: HTMLElement) {
  let still = 0;
  const open = () => Object.assign(gate, { left: 0, top: 0, right: 1, bottom: 1 });
  const measure = () => {
    const { left, top, right, bottom } = pane.getBoundingClientRect();
    if (right - left < 8 || bottom - top < 8) return open();
    Object.assign(gate, { left: left / innerWidth, top: top / innerHeight, right: right / innerWidth, bottom: bottom / innerHeight });
  };
  const moved = () => {
    open();
    clearTimeout(still);
    still = window.setTimeout(measure, 260);
  };
  new ResizeObserver(moved).observe(pane);
  addEventListener('resize', moved);
}
