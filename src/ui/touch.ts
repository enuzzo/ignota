/**
 * Safari on a phone enlarges the page when two taps follow each other, or when a second finger rests on the bars, and
 * pays no attention to the viewport that forbids it. Here two quick taps are two taps. The animal keeps its own pinch
 * (it is on the picture), and the pages of text keep the browser's.
 */
export function steady() {
  const reading = (e: Event) => (e.target as Element | null)?.closest?.('#guide, #record');
  let last = 0;
  document.addEventListener('touchend', (e) => {
    const quick = e.timeStamp - last < 400;
    last = e.timeStamp;
    if (!quick || e.touches.length || !e.cancelable || reading(e)) return;
    e.preventDefault();
    // Without its default the second tap would be lost: a stepper is often tapped fast.
    const finger = e.changedTouches[0], under = document.elementFromPoint(finger.clientX, finger.clientY);
    const button = (e.target as Element).closest<HTMLElement>('button, a');
    if (button && button.contains(under)) button.click();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => { if (!reading(e)) e.preventDefault(); }, { passive: false });
}
